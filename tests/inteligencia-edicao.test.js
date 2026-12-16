import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { ErroActo } from '../server/acto.js';

const BASE = '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/';
const { ErroHttp } = await import(BASE + 'services/actoEstruturas.js');
const edicao = await import(BASE + 'services/edicaoService.js');
const { lerLocais, lerEntidades } = await import(BASE + 'lib/detalhesActo.js');

const sessao = { ambiente: 'acto', token: 'token-de-teste' };
const fetchReal = globalThis.fetch;

// Simula o proxy do módulo: o navegador envia { metodo, caminho, consulta?, corpo? } e recebe a resposta do ACTO.
function capturar(resposta) {
  const envios = [];
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(url, '/api/inteligencia/acto');
    assert.equal(opcoes.headers.Authorization, 'Bearer token-de-teste');
    const pedido = JSON.parse(opcoes.body);
    envios.push(pedido);
    const saida = await resposta(pedido, envios.length);
    return saida instanceof Response ? saida : Response.json(saida);
  };
  return envios;
}
const ok = (data = true) => ({ result: true, message: '', data });
const erro = (status, mensagem) => new Response(JSON.stringify({ error: mensagem }), { status });

test('validar, renomear, criar e excluir estrutura enviam exatamente o contrato observado no ACTO', async () => {
  let envios = capturar(() => ok(true));
  assert.equal(await edicao.validarNome(sessao, { codEstrutura: 0, nome: 'NOVA' }), true);
  assert.equal(await edicao.validarNome(sessao, { codEstrutura: 456, nome: 'UNIDADE', descricao: 'DESCRIÇÃO' }), true);
  assert.deepEqual(envios, [
    { metodo: 'POST', caminho: '/api/Estrutura/Validar', corpo: { codEstrutura: 0, nome: 'NOVA' } },
    { metodo: 'POST', caminho: '/api/Estrutura/Validar', corpo: { codEstrutura: 456, nome: 'UNIDADE', descricao: 'DESCRIÇÃO' } }
  ]);

  envios = capturar(() => ok({ codEstrutura: 456, nome: 'UNIDADE' }));
  await edicao.renomearEstrutura(sessao, { codEstrutura: '456', nome: 'UNIDADE', descricao: 'DESCRIÇÃO' });
  assert.deepEqual(envios[0], { metodo: 'POST', caminho: '/api/Estrutura/Renomear', corpo: { codEstrutura: 456, nome: 'UNIDADE', descricao: 'DESCRIÇÃO' } });

  envios = capturar(() => ok({ estruturaDetalhes: { codEstruturaPai: 456, codEstrutura: 789 }, estruturaServico: { codEstrutura: 789 } }));
  assert.equal(await edicao.criarEstrutura(sessao, { codEstruturaPai: '456', nome: 'FILHA', descricao: 'DESC' }), 789);
  assert.deepEqual(envios[0], {
    metodo: 'PUT', caminho: '/api/Estrutura/Atualizar',
    corpo: { estruturaDetalhes: { codEstruturaPai: 456 }, estruturaServico: { nome: 'FILHA', descricao: 'DESC', ativo: 1 } }
  });

  envios = capturar(() => ok(true));
  await edicao.excluirEstrutura(sessao, { codEstrutura: '789', motivo: 'Duplicada' });
  assert.deepEqual(envios[0], { metodo: 'DELETE', caminho: '/api/Estrutura/Excluir', corpo: { id: 789, motivo: 'Duplicada' } });
});

test('Validar: data:false é recusa do nome e resposta sem booleano é incerta', async () => {
  capturar(() => ok(false));
  assert.equal(await edicao.validarNome(sessao, { codEstrutura: 0, nome: 'REPETIDO' }), false);
  capturar(() => ok({}));
  await assert.rejects(edicao.validarNome(sessao, { codEstrutura: 0, nome: 'X' }), e => e instanceof edicao.ErroGravacao && e.incerto);
});

test('opções da estrutura: grupo de trabalho e operadores na distribuição (contrato lido no código do ACTO)', async () => {
  const envios = capturar(() => ok(true));
  await edicao.definirGrupoTrabalho(sessao, { codEstrutura: 15, grupoTrabalho: true });
  await edicao.definirGrupoTrabalho(sessao, { codEstrutura: 15, grupoTrabalho: false });
  await edicao.definirOperadoresDistribuicao(sessao, { codEstrutura: 15, habDistribuicao: true });
  assert.deepEqual(envios.map(e => [e.metodo, e.caminho, e.corpo]), [
    ['POST', '/api/Estrutura/AtualizarGrupoTrabalho', { codEstrutura: 15, grupoTrabalho: 1 }],
    ['POST', '/api/Estrutura/AtualizarGrupoTrabalho', { codEstrutura: 15, grupoTrabalho: 0 }],
    ['POST', '/api/Estrutura/AlterarHabDistrib', { habDistribuicao: 1, codEstrutura: 15 }]
  ]);
});

test('integrantes: pesquisar (minúsculas), adicionar (código como texto), alterar opções (números) e remover', async () => {
  let envios = capturar(() => ok([{ codUsuario: 7, nome: 'ANA', sobrenome: 'LIMA' }, 'lixo', null]));
  const achados = await edicao.pesquisarUsuarios(sessao, { codEstrutura: 10, termo: '  AnA Lim ' });
  assert.equal(achados.length, 1);
  assert.deepEqual(envios[0], { metodo: 'GET', caminho: '/api/Estrutura/PesquisarUsuarios', consulta: { codEstrutura: '10', nome: 'ana lim' } });

  envios = capturar(() => ok(true));
  await edicao.adicionarIntegrante(sessao, { codUsuario: 7, codEstrutura: 10 });
  await edicao.definirOpcoesIntegrante(sessao, { codUsuario: 7, codEstrutura: 10, atribuivelGestor: true, perfilComercial: false });
  await edicao.removerIntegrante(sessao, { codUsuario: 7, codEstrutura: 10 });
  assert.deepEqual(envios.map(e => [e.metodo, e.caminho, e.corpo]), [
    ['POST', '/api/Estrutura/InserirUsuarioEstrutura', { codUsuario: '7', codestrutura: 10 }],
    ['POST', '/api/Estrutura/InserirUsuarioEstrutura', { codUsuario: 7, codestrutura: 10, atribuivelGestor: 1, perfilComercial: 0 }],
    ['DELETE', '/api/Estrutura/RemoverUsuarioEstrutura', { codUsuario: 7, codEstrutura: 10 }]
  ]);
});

test('locais e entidades: catálogos, inclusão por lista de códigos e remoção com o registro lido como consulta', async () => {
  let envios = capturar(() => ok([]));
  await edicao.listarLocais(sessao);
  await edicao.listarEntidades(sessao);
  assert.deepEqual(envios.map(e => [e.metodo, e.caminho, e.consulta]), [
    ['GET', '/api/Local/Pesquisar', { codContratoEntidade: '', local: '' }],
    ['GET', '/api/Entidade/PesquisarFiltro', { filtro: '', status: 'true' }]
  ]);

  envios = capturar(() => ok(true));
  await edicao.incluirLocais(sessao, { codEstrutura: 10, codigos: [3, 4, 3] });
  await edicao.incluirEntidades(sessao, { codEstrutura: 10, codigos: [8] });
  assert.deepEqual(envios.map(e => [e.metodo, e.caminho, e.consulta, e.corpo]), [
    ['POST', '/api/EstruturaLocal/Inserir', { codEstrutura: 10 }, [3, 4]],
    ['POST', '/api/EstruturaContratoEntidade/Inserir', { codEstrutura: 10 }, [8]]
  ]);

  // Remoção: os parâmetros vêm do registro lido (sem os campos só de exibição), o corpo é {}.
  const local = lerLocais([{ codEstruturaLocal: 5, codCliente: 191, codEstrutura: 10, codLocal: 3, nome: 'Sede', telefone: '1', ramal: '', endereco: 'Rua A', nomeFantasia: 'PM' }]).linhas[0];
  assert.deepEqual(local.remocao, { codEstruturaLocal: 5, codCliente: 191, codEstrutura: 10, codLocal: 3, ramal: '', endereco: 'Rua A', nomeFantasia: 'PM' });
  const entidade = lerEntidades([{ codContratoEntidade: 8, codCliente: 191, codEstrutura: 10, razaoSocial: 'PM', cnpj: '1', email: 'a@b.c', nomeFantasia: 'PREF' }]).linhas[0];
  assert.deepEqual(entidade.remocao, { codContratoEntidade: 8, codCliente: 191, codEstrutura: 10, nomeFantasia: 'PREF' });
  envios = capturar(() => ok(true));
  await edicao.removerLocal(sessao, { codEstrutura: 10, registro: local.remocao });
  await edicao.removerEntidade(sessao, { codEstrutura: 10, registro: entidade.remocao });
  assert.deepEqual(envios.map(e => [e.metodo, e.caminho, e.consulta, e.corpo]), [
    ['POST', '/api/EstruturaLocal/RemoverLocalEstrutura', local.remocao, {}],
    ['POST', '/api/EstruturaContratoEntidade/RemoverEntidade', entidade.remocao, {}]
  ]);
  for (const valor of envios.flatMap(e => Object.values(e.consulta))) assert.ok(['string', 'number', 'boolean'].includes(typeof valor), 'o proxy só aceita escalares');
});

test('códigos inválidos e registro de outra estrutura nunca chegam ao ACTO', async () => {
  const envios = capturar(() => ok(true));
  for (const ruim of [0, -1, 1.5, 'abc', '', null, undefined, true]) {
    await assert.rejects(edicao.excluirEstrutura(sessao, { codEstrutura: ruim, motivo: 'x' }), edicao.ErroGravacao);
    await assert.rejects(edicao.renomearEstrutura(sessao, { codEstrutura: ruim, nome: 'x', descricao: 'y' }), edicao.ErroGravacao);
    await assert.rejects(edicao.criarEstrutura(sessao, { codEstruturaPai: ruim, nome: 'x', descricao: 'y' }), edicao.ErroGravacao);
  }
  await assert.rejects(edicao.removerIntegrante(sessao, { codUsuario: 'x', codEstrutura: 10 }), edicao.ErroGravacao);
  await assert.rejects(edicao.adicionarIntegrante(sessao, { codUsuario: 7, codEstrutura: 'x' }), edicao.ErroGravacao);
  await assert.rejects(edicao.pesquisarUsuarios(sessao, { codEstrutura: 0, termo: 'ana' }), edicao.ErroGravacao);
  await assert.rejects(edicao.incluirLocais(sessao, { codEstrutura: 10, codigos: [] }), /ao menos um/);
  await assert.rejects(edicao.incluirLocais(sessao, { codEstrutura: 10, codigos: [3, 'x'] }), edicao.ErroGravacao);
  await assert.rejects(edicao.removerLocal(sessao, { codEstrutura: 10, registro: { codLocal: 3, codEstrutura: 99 } }), /não é confirmado como vinculado/);
  // Falha fechada: registro que não informa a estrutura também não é removido.
  await assert.rejects(edicao.removerLocal(sessao, { codEstrutura: 10, registro: { codLocal: 3 } }), /não é confirmado como vinculado/);
  await assert.rejects(edicao.removerEntidade(sessao, { codEstrutura: 10, registro: { codContratoEntidade: 8, codEstrutura: null } }), /não é confirmado como vinculado/);
  await assert.rejects(edicao.removerEntidade(sessao, { codEstrutura: 10, registro: { codEstrutura: 10 } }), edicao.ErroGravacao);
  await assert.rejects(edicao.removerEntidade(sessao, { codEstrutura: 10, registro: {} }), edicao.ErroGravacao);
  await assert.rejects(edicao.removerEntidade(sessao, { codEstrutura: 10, registro: null }), edicao.ErroGravacao);
  assert.deepEqual(envios, [], 'nenhuma chamada foi feita');
});

test('erros de gravação: recusa explícita (4xx/422) não é incerta; 5xx, rede e resposta fora do formato são; nada é repetido', async () => {
  const casos = [
    ['result:false do ACTO', () => ({ result: false, message: 'Sem permissão' }), { texto: /Sem permissão/, incerto: false }],
    ['HTTP 400', () => erro(400, 'dados inválidos'), { texto: /dados inválidos/, incerto: false }],
    ['HTTP 422 (recusa do ACTO pelo proxy)', () => erro(422, 'O ACTO recusou a operação (HTTP 400). Nome inválido'), { texto: /Nome inválido/, incerto: false }],
    ['HTTP 403 (par fora da lista do proxy)', () => erro(403, 'Operação não permitida neste módulo.'), { texto: /não permitida/, incerto: false }],
    ['HTTP 500', () => erro(500, 'erro interno'), { texto: /erro interno/, incerto: true }],
    ['HTTP 502 (5xx do ACTO pelo proxy)', () => erro(502, 'O ACTO recusou a operação (HTTP 503).'), { texto: /503/, incerto: true }],
    ['sem result', () => ({ data: true }), { texto: /fora do formato/, incerto: true }],
    ['corpo nulo', () => new Response('null', { status: 200 }), { texto: /vazia/, incerto: true }]
  ];
  for (const [nome, resposta, esperado] of casos) {
    const envios = capturar(resposta);
    await assert.rejects(edicao.excluirEstrutura(sessao, { codEstrutura: 1, motivo: 'x' }), e => {
      assert.ok(e instanceof edicao.ErroGravacao, nome);
      assert.match(e.message, esperado.texto, nome);
      assert.equal(e.incerto, esperado.incerto, nome);
      return true;
    });
    assert.equal(envios.length, 1, `${nome}: nenhuma repetição automática`);
  }
});

test('falha de rede e tempo esgotado são incertos e sem repetição; 401 sobe como ErroHttp', async () => {
  let tentativas = 0;
  globalThis.fetch = async () => { tentativas++; throw new TypeError('fetch failed'); };
  await assert.rejects(edicao.excluirEstrutura(sessao, { codEstrutura: 1, motivo: 'x' }), e => e instanceof edicao.ErroGravacao && e.incerto);
  assert.equal(tentativas, 1);

  tentativas = 0;
  globalThis.fetch = async (_, opcoes) => { tentativas++; opcoes.signal.throwIfAborted(); throw new DOMException('tempo esgotado', 'TimeoutError'); };
  await assert.rejects(edicao.definirGrupoTrabalho(sessao, { codEstrutura: 1, grupoTrabalho: true }), e => e instanceof edicao.ErroGravacao && e.incerto);
  assert.equal(tentativas, 1);

  const envios = capturar(() => erro(401, 'Sessão ACTO inválida ou expirada.'));
  await assert.rejects(edicao.removerIntegrante(sessao, { codUsuario: 1, codEstrutura: 2 }), e => e instanceof ErroHttp && e.status === 401);
  assert.equal(envios.length, 1);
});

test('ponta a ponta com o proxy real: 4xx do ACTO vira 422 (recusa) e 5xx vira 502 (incerto)', async (t) => {
  let resposta = { status: 200, corpo: { result: true, data: true } };
  const chamadas = [];
  const acto = {
    async entrar() { return { clientes: [{ id: 8 }], preScoped: true, clientId: 8 }; },
    async consultar(_sessao, caminho, metodo, corpo) {
      chamadas.push({ caminho, metodo, corpo });
      if (resposta.status >= 500) throw new ErroActo('O ACTO recusou a operação (HTTP 500).', 502);
      if (resposta.status >= 400) throw new ErroActo('O ACTO recusou a operação (HTTP 400).', 422);
      return resposta.corpo;
    }
  };
  const servidor = createServer(criarApp({ acto }));
  await new Promise(resolver => servidor.listen(0, '127.0.0.1', resolver));
  t.after(() => new Promise(resolver => servidor.close(resolver)));
  const origem = `http://127.0.0.1:${servidor.address().port}`;
  const post = corpo => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  const { token } = await (await fetchReal(`${origem}/api/auth/login`, post({ username: 'teste', password: 'teste', destino: 'acto' }))).json();

  globalThis.fetch = (url, opcoes) => fetchReal(origem + url, opcoes);
  t.after(() => { globalThis.fetch = fetchReal; });
  const real = { ambiente: 'acto', token };

  await edicao.removerIntegrante(real, { codUsuario: 7, codEstrutura: 10 });
  assert.deepEqual(chamadas[0], { caminho: '/api/Estrutura/RemoverUsuarioEstrutura', metodo: 'DELETE', corpo: { codUsuario: 7, codEstrutura: 10 } });
  await edicao.removerLocal(real, { codEstrutura: 10, registro: { codLocal: 3, codEstrutura: 10, ramal: '' } });
  assert.equal(chamadas[1].caminho, '/api/EstruturaLocal/RemoverLocalEstrutura?codLocal=3&codEstrutura=10&ramal=');
  assert.deepEqual(chamadas[1].corpo, {});

  resposta = { status: 400 };
  await assert.rejects(edicao.excluirEstrutura(real, { codEstrutura: 1, motivo: 'x' }), e => e instanceof edicao.ErroGravacao && !e.incerto);
  resposta = { status: 500 };
  await assert.rejects(edicao.excluirEstrutura(real, { codEstrutura: 1, motivo: 'x' }), e => e instanceof edicao.ErroGravacao && e.incerto);
});
