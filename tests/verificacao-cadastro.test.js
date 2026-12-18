import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { ErroActo } from '../server/acto.js';
import { consultarAmbiente, listarAcessos } from '../server/verificacaoCadastro/consulta.js';
import { agregarClientes, estadoDoCliente, resultadoDoAmbiente } from '../src/features/Modulos/automacao-documentos/verificacao-cadastro/lib/agregacao.js';
import { montarResultadoFinal } from '../src/features/Modulos/automacao-documentos/verificacao-cadastro/lib/resultadoFinal.js';
import {
  correspondencia, cpfValido, exibirCpf, exibirEmail, formatarCpf, resumirCriterio, resumirResultados, validarCriterio,
} from '../src/features/Modulos/automacao-documentos/verificacao-cadastro/lib/validacao.js';

const CPF = '529.982.247-25';
const CPF_OUTRO = '111.444.777-35';

test('valida CPF, e-mail e nome e exibe os identificadores completos', () => {
  assert.equal(cpfValido(CPF), true);
  assert.equal(cpfValido('529.982.247-24'), false);
  assert.equal(cpfValido('111.111.111-11'), false);
  assert.equal(formatarCpf('52998224725'), CPF);
  assert.equal(formatarCpf('5299'), '529.9');
  assert.equal(exibirCpf(CPF), CPF);
  assert.equal(exibirCpf('123'), '—');
  assert.equal(exibirCpf(null), '—');
  assert.equal(exibirEmail(' maria.silva@sp.gov.br '), 'maria.silva@sp.gov.br');
  assert.equal(exibirEmail(null), '—');
  assert.deepEqual(validarCriterio({ tipo: 'cpf', valor: CPF }), { ok: true, tipo: 'cpf', valor: '52998224725' });
  assert.equal(validarCriterio({ tipo: 'cpf', valor: '123' }).ok, false);
  assert.deepEqual(validarCriterio({ tipo: 'email', valor: ' Maria@SP.gov.br ' }), { ok: true, tipo: 'email', valor: 'maria@sp.gov.br' });
  assert.equal(validarCriterio({ tipo: 'email', valor: 'sem-arroba' }).ok, false);
  assert.deepEqual(validarCriterio({ tipo: 'nome', valor: '  José   da  SILVA ' }), { ok: true, tipo: 'nome', valor: 'jose da silva' });
  assert.equal(validarCriterio({ tipo: 'nome', valor: 'ab' }).ok, false);
  assert.equal(validarCriterio({ tipo: 'nome', valor: 'a'.repeat(121) }).ok, false);
  assert.equal(validarCriterio({ tipo: 'outro', valor: 'x' }).ok, false);
  assert.equal(resumirCriterio('cpf', '52998224725'), `CPF · ${CPF}`);
  assert.equal(resumirCriterio('email', 'maria@sp.gov.br'), 'E-mail · maria@sp.gov.br');
});

test('correspondência: CPF e e-mail exatos, nome exato ou parcial', () => {
  const usuario = { nome: 'José', sobrenome: 'da Silva', cpf: CPF, email: 'jose@sp.gov.br', emailConcatenado: 'extra@sp.gov.br' };
  assert.equal(correspondencia({ tipo: 'cpf', valor: '52998224725' }, usuario), 'exata');
  assert.equal(correspondencia({ tipo: 'cpf', valor: '11144477735' }, usuario), null);
  assert.equal(correspondencia({ tipo: 'email', valor: 'jose@sp.gov.br' }, usuario), 'exata');
  assert.equal(correspondencia({ tipo: 'email', valor: 'extra@sp.gov.br' }, usuario), 'exata');
  assert.equal(correspondencia({ tipo: 'nome', valor: 'jose da silva' }, usuario), 'exata');
  assert.equal(correspondencia({ tipo: 'nome', valor: 'jose silva' }, usuario), 'parcial');
  assert.equal(correspondencia({ tipo: 'nome', valor: 'maria' }, usuario), null);
  assert.equal(correspondencia({ tipo: 'cpf', valor: '52998224725' }, null), null);
});

test('resumo conta encontrados, não encontrados, não verificados e pendentes', () => {
  const resultados = { a: { estado: 'encontrado' }, b: { estado: 'nao_encontrado' }, c: { estado: 'acesso_necessario' }, d: { estado: 'nao_verificado' }, e: { estado: 'revisar' } };
  assert.deepEqual(resumirResultados(['a', 'b', 'c', 'd', 'e', 'f'], resultados),
    { encontrados: 1, naoEncontrados: 1, naoVerificados: 2, revisar: 1, pendentes: 1 });
});

function criarActoSimulado({ estruturas, integrantes, buscas = () => [], clientes = [{ id: 8, chave: 'Cliente A' }], falhaLogin = null, falhaEstrutura = () => false, falhaCliente = () => false, consultaPendente = () => false }) {
  const chamadas = [];
  return {
    chamadas,
    async entrar(usuario, senha, destino) {
      chamadas.push({ tipo: 'entrar', destino });
      if (falhaLogin) throw falhaLogin;
      return { ambiente: destino, clientes, preScoped: false, clientId: null };
    },
    async selecionarCliente(sessao, id) {
      if (falhaCliente(id)) throw new ErroActo('Cliente indisponível.');
      sessao.clientId = String(id);
    },
    async consultar(sessao, caminho, _method, _body, signal) {
      chamadas.push({ tipo: 'consultar', caminho, cliente: sessao.clientId });
      if (caminho.startsWith('/api/Estrutura/Pesquisar?')) return { result: true, data: estruturas[sessao.clientId] ?? [] };
      const url = new URL(caminho, 'http://x');
      if (caminho.startsWith('/api/Estrutura/PesquisarUsuarios?')) return { result: true, data: buscas(sessao.clientId, url.searchParams.get('nome')) };
      const codigo = url.searchParams.get('codEstrutura');
      if (falhaEstrutura(codigo)) throw new ErroActo('Falha', 502);
      if (consultaPendente(codigo)) {
        return new Promise((resolve, reject) => {
          const cancelar = () => reject(signal.reason || new Error('Consulta abortada.'));
          if (signal.aborted) cancelar();
          else signal.addEventListener('abort', cancelar, { once: true });
        });
      }
      return { result: true, data: integrantes[`${sessao.clientId}:${codigo}`] ?? [] };
    },
  };
}

const estruturas = {
  8: [
    { codEstrutura: 1, nome: 'Secretaria' },
    { codEstrutura: 2, nome: 'Departamento', codEstruturaPai: 1 },
    { codEstrutura: 3, nome: 'Outro setor' },
  ],
};
const maria = { codUsuario: 10, nome: 'Maria', sobrenome: 'Exemplo da Silva', cpf: CPF, email: 'maria@sp.gov.br', senha: 'segredo-hash', atribuivelGestor: 1 };
const integrantes = { '8:1': [maria], '8:2': [{ ...maria, atribuivelGestor: 0 }, { codUsuario: 11, nome: 'Outro', sobrenome: 'Nome', cpf: CPF_OUTRO, email: 'outro@sp.gov.br' }], '8:3': [] };
const criterioCpf = { tipo: 'cpf', valor: '52998224725' };
const credenciais = { usuario: 'operador', senha: 'senha-operador', ambiente: 'acto' };

test('encontra por CPF e para no primeiro acerto quando não pediu estruturas', async () => {
  const acto = criarActoSimulado({ estruturas, integrantes });
  const resultado = await consultarAmbiente({ acto, ...credenciais, criterio: criterioCpf });
  assert.equal(resultado.estado, 'encontrado');
  assert.equal(resultado.correspondencias[0].nome, 'Maria Exemplo da Silva');
  assert.equal(resultado.correspondencias[0].cpf, CPF);
  assert.equal(resultado.correspondencias[0].email, 'maria@sp.gov.br');
  assert.deepEqual(resultado.correspondencias[0].estruturas, []);
  const texto = JSON.stringify(resultado);
  assert.ok(!texto.includes('segredo-hash') && !texto.includes('senha-operador'));
});

test('busca por e-mail mostra o endereço completo alternativo e indica CPF ausente', async () => {
  const email = 'alternativo@sp.gov.br';
  const acto = criarActoSimulado({ estruturas, integrantes: {}, buscas: () => [
    { codUsuario: 12, nome: 'Pessoa', sobrenome: 'Exemplo', cpf: null, email: '', emailConcatenado: email, senha: 'segredo-hash' },
  ] });
  const resultado = await consultarAmbiente({ acto, ...credenciais, criterio: { tipo: 'email', valor: email } });
  assert.equal(resultado.estado, 'encontrado');
  assert.equal(resultado.correspondencias[0].email, email);
  assert.equal(resultado.correspondencias[0].cpf, '—');
  assert.ok(!JSON.stringify(resultado).includes('segredo-hash'));
});

test('lista estruturas com caminho e vínculo quando pedido, varrendo todas', async () => {
  const acto = criarActoSimulado({ estruturas, integrantes });
  const resultado = await consultarAmbiente({ acto, ...credenciais, criterio: criterioCpf, incluirEstruturas: true, incluirGrupos: true });
  assert.equal(resultado.estado, 'encontrado');
  const lista = resultado.correspondencias[0].estruturas.sort((a, b) => a.codigo.localeCompare(b.codigo));
  assert.deepEqual(lista.map((e) => [e.codigo, e.caminho, e.gestor]), [['1', ['Secretaria'], true], ['2', ['Secretaria', 'Departamento'], false]]);
  assert.equal(acto.chamadas.filter((c) => c.caminho?.includes('PesquisarUsuariosPorEstrutura')).length, 3);
  assert.equal(resultado.grupos.estado, 'nao_consultado');
});

test('estrutura sem resposta em 20 segundos é ignorada e as demais continuam', async () => {
  const lista = Array.from({ length: 8 }, (_, indice) => ({ codEstrutura: indice + 1, nome: `Setor ${indice + 1}` }));
  const acto = criarActoSimulado({
    estruturas: { 8: lista },
    integrantes: {},
    consultaPendente: (codigo) => codigo === '3',
  });
  const progresso = [];

  const resultado = await consultarAmbiente({
    acto,
    ...credenciais,
    criterio: { tipo: 'cpf', valor: '00000000191' },
    timeoutEstruturaMs: 20,
    aoProgresso: (evento) => { if (evento.clienteId) progresso.push(evento); },
  });

  const consultasEstrutura = acto.chamadas.filter((chamada) => chamada.caminho?.includes('PesquisarUsuariosPorEstrutura'));
  assert.equal(consultasEstrutura.length, 8);
  assert.equal(progresso.at(-1).feitas, 8);
  assert.equal(progresso.at(-1).total, 8);
  assert.equal(resultado.estado, 'nao_verificado');
  assert.equal(resultado.parcial, true);
  assert.match(resultado.motivo, /não foi concluída em todos/i);
});

test('sem correspondência só vira "não encontrado" quando toda a varredura respondeu', async () => {
  const completo = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes }), ...credenciais, criterio: { tipo: 'cpf', valor: '00000000191' } });
  assert.equal(completo.estado, 'nao_encontrado');
  assert.equal(completo.parcial, false);
  const comFalha = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes, falhaEstrutura: (c) => c === '3' }), ...credenciais, criterio: { tipo: 'cpf', valor: '00000000191' } });
  assert.equal(comFalha.estado, 'nao_verificado');
  const semEstruturas = await consultarAmbiente({ acto: criarActoSimulado({ estruturas: {}, integrantes }), ...credenciais, criterio: criterioCpf });
  assert.equal(semEstruturas.estado, 'nao_verificado');
  const clienteInacessivel = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes, falhaCliente: () => true }), ...credenciais, criterio: criterioCpf });
  assert.equal(clienteInacessivel.estado, 'nao_verificado');
});

test('acerto com falhas em outras estruturas continua "encontrado", mas parcial', async () => {
  const resultado = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes, falhaEstrutura: (c) => c === '3' }), ...credenciais, criterio: criterioCpf, incluirEstruturas: true });
  assert.equal(resultado.estado, 'encontrado');
  assert.equal(resultado.parcial, true);
  assert.match(resultado.motivo, /parcial/);
});

test('nome com mais de uma pessoa pede revisão; uma só continua ressalvada', async () => {
  const dois = { '8:1': [{ codUsuario: 1, nome: 'Ana', sobrenome: 'Lima', cpf: CPF, email: 'a@sp.gov.br' }, { codUsuario: 2, nome: 'Ana', sobrenome: 'Lima Souza', cpf: CPF_OUTRO, email: 'b@sp.gov.br' }] };
  const ambigua = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes: dois }), ...credenciais, criterio: { tipo: 'nome', valor: 'ana lima' } });
  assert.equal(ambigua.estado, 'revisar');
  assert.equal(ambigua.correspondencias.length, 2);
  const unica = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes }), ...credenciais, criterio: { tipo: 'nome', valor: 'maria exemplo' } });
  assert.equal(unica.estado, 'encontrado');
  assert.match(unica.motivo, /nome/i);
});

test('mesma pessoa em dois clientes não vira ambiguidade e cada cliente é consultado', async () => {
  const clientes = [{ id: 8, chave: 'Cliente A' }, { id: 9, chave: 'Cliente B' }];
  const acto = criarActoSimulado({
    clientes, estruturas: { 8: estruturas[8], 9: [{ codEstrutura: 7, nome: 'Setor B' }] },
    integrantes: { ...integrantes, '9:7': [{ ...maria, codUsuario: 99 }] },
  });
  const resultado = await consultarAmbiente({ acto, ...credenciais, criterio: { tipo: 'nome', valor: 'maria exemplo da silva' } });
  assert.equal(resultado.estado, 'encontrado');
  assert.deepEqual(resultado.correspondencias.map((c) => c.cliente), ['Cliente A', 'Cliente B']);
  assert.equal(resultado.clientes.length, 2);
  assert.deepEqual(resultado.clientes.map((c) => c.estado), ['encontrado', 'encontrado']);
});

test('não para no primeiro cliente: cada cliente (ex.: Osasco) é consultado e aparece com seu próprio resultado', async () => {
  const clientes = [{ id: 1, chave: 'ACTO' }, { id: 2, chave: 'Gestão Urbana Osasco' }, { id: 3, chave: 'Prefeitura Municipal de Osasco' }, { id: 4, chave: 'Santos - Cidade Inteligente' }];
  const acto = criarActoSimulado({
    clientes,
    estruturas: Object.fromEntries(clientes.map((c) => [c.id, [{ codEstrutura: 10 + c.id, nome: `Setor ${c.id}` }]])),
    integrantes: { '1:11': [maria], '3:13': [{ ...maria, codUsuario: 77 }], '4:14': [] },
    falhaCliente: (id) => String(id) === '2',
  });
  const eventos = [];
  const resultado = await consultarAmbiente({ acto, ...credenciais, criterio: criterioCpf, aoClientes: (lista) => eventos.push(['clientes', lista.length]), aoCliente: (c) => eventos.push(['cliente', c.nome, c.estado]) });
  assert.deepEqual(resultado.clientes.map((c) => [c.nome, c.estado]), [
    ['ACTO', 'encontrado'], ['Gestão Urbana Osasco', 'nao_verificado'], ['Prefeitura Municipal de Osasco', 'encontrado'], ['Santos - Cidade Inteligente', 'nao_encontrado'],
  ]);
  assert.equal(resultado.estado, 'encontrado');
  assert.equal(resultado.parcial, true);
  assert.deepEqual(resultado.correspondencias.map((c) => c.cliente), ['ACTO', 'Prefeitura Municipal de Osasco']);
  assert.deepEqual(eventos[0], ['clientes', 4]);
  assert.equal(eventos.filter(([tipo]) => tipo === 'cliente').length, 4);
  const consultados = new Set(acto.chamadas.filter((c) => c.tipo === 'consultar').map((c) => c.cliente));
  assert.deepEqual([...consultados].sort(), ['1', '3', '4']);
});

test('acha quem está cadastrado no cliente mas não pertence a nenhuma estrutura', async () => {
  const acto = criarActoSimulado({ estruturas, integrantes: { '8:1': [], '8:2': [], '8:3': [] }, buscas: (cliente, termo) => (termo === '529.982.247-25' ? [{ ...maria }] : []) });
  const resultado = await consultarAmbiente({ acto, ...credenciais, criterio: criterioCpf });
  assert.equal(resultado.estado, 'encontrado');
  assert.equal(resultado.clientes[0].correspondencias[0].nome, 'Maria Exemplo da Silva');
  assert.equal(acto.chamadas.filter((c) => c.caminho?.includes('PesquisarUsuariosPorEstrutura')).length, 0);
  const texto = JSON.stringify(resultado);
  assert.equal(resultado.clientes[0].correspondencias[0].cpf, CPF);
  assert.equal(resultado.clientes[0].correspondencias[0].email, 'maria@sp.gov.br');
  assert.ok(!texto.includes('segredo-hash'));
  // busca falhando não derruba a varredura das estruturas
  const comBuscaQuebrada = criarActoSimulado({ estruturas, integrantes });
  const original = comBuscaQuebrada.consultar;
  comBuscaQuebrada.consultar = async (sessao, caminho, ...resto) => {
    if (caminho.startsWith('/api/Estrutura/PesquisarUsuarios?')) throw new ErroActo('Falha', 502);
    return original(sessao, caminho, ...resto);
  };
  assert.equal((await consultarAmbiente({ acto: comBuscaQuebrada, ...credenciais, criterio: criterioCpf })).estado, 'encontrado');
});

test('nova tentativa pode ser limitada a um cliente e a lista de acessos mostra os clientes', async () => {
  const clientes = [{ id: 1, chave: 'ACTO' }, { id: 2, chave: 'Gestão Urbana Osasco' }];
  const acto = criarActoSimulado({ clientes, estruturas: { 1: estruturas[8], 2: estruturas[8] }, integrantes: { '2:1': [maria] } });
  const resultado = await consultarAmbiente({ acto, ...credenciais, criterio: criterioCpf, clienteId: 2 });
  assert.deepEqual(resultado.clientes.map((c) => c.nome), ['Gestão Urbana Osasco']);
  assert.ok(acto.chamadas.every((c) => c.cliente !== '1'));
  assert.equal((await consultarAmbiente({ acto, ...credenciais, criterio: criterioCpf, clienteId: 99 })).estado, 'nao_verificado');
  assert.deepEqual(await listarAcessos({ acto, ...credenciais }), { ambiente: 'acto', estado: 'ok', motivo: '', clientes: [{ id: '1', nome: 'ACTO' }, { id: '2', nome: 'Gestão Urbana Osasco' }] });
  assert.equal((await listarAcessos({ acto: criarActoSimulado({ estruturas, integrantes, falhaLogin: new ErroActo('Recusado', 401) }), ...credenciais })).estado, 'acesso_necessario');
  assert.equal((await listarAcessos({ acto: criarActoSimulado({ estruturas, integrantes, falhaLogin: new ErroActo('Fora', 502) }), ...credenciais })).estado, 'indisponivel');
});

test('agregação por cliente: revisar só entre pessoas diferentes, nunca "não encontrado" com cliente sem resposta', () => {
  const pessoa = (nome, cpf) => ({ nome, cpf, email: 'a•••@x.gov', exata: false, estruturas: [] });
  const achado = (nome, pessoas) => ({ nome, estado: 'encontrado', correspondencias: pessoas, parcial: false });
  assert.equal(agregarClientes([achado('A', [pessoa('Ana Lima', '•••.•••.•••-11')]), achado('B', [pessoa('Ana Lima', '•••.•••.•••-11')])], 'nome').estado, 'encontrado');
  assert.equal(agregarClientes([achado('A', [pessoa('Ana Lima', '•••.•••.•••-11')]), achado('B', [pessoa('Ana Lima Souza', '•••.•••.•••-22')])], 'nome').estado, 'revisar');
  const semResposta = { nome: 'C', estado: 'nao_verificado', correspondencias: [], parcial: true };
  assert.equal(agregarClientes([{ nome: 'A', estado: 'nao_encontrado', correspondencias: [] }, semResposta], 'cpf').estado, 'nao_verificado');
  assert.equal(agregarClientes([{ nome: 'A', estado: 'nao_encontrado', correspondencias: [] }], 'cpf').estado, 'nao_encontrado');
  assert.equal(estadoDoCliente(achado('A', [pessoa('Ana', '•••.•••.•••-11'), pessoa('Ana B', '•••.•••.•••-22')]), 'nome'), 'revisar');
  const dados = { fase: 'concluido', resultado: { ambiente: 'acto' }, clientes: { 1: { fase: 'concluido', resultado: achado('A', [pessoa('Ana', '•••.•••.•••-11')]) } } };
  assert.equal(resultadoDoAmbiente(dados, 'cpf').estado, 'encontrado');
  assert.equal(resultadoDoAmbiente({ ...dados, clientes: { 1: { fase: 'consultando' } } }, 'cpf'), null);
  assert.equal(resultadoDoAmbiente({ fase: 'concluido', resultado: { estado: 'acesso_necessario' }, clientes: {} }, 'cpf').estado, 'acesso_necessario');
});

test('resultado final reúne contagem, ambientes, clientes e identificadores completos', () => {
  const pessoa = { nome: 'Ana Lima', cpf: CPF, email: 'ana@x.gov', exata: true, estruturas: [] };
  const estado = {
    acto: { fase: 'concluido', clientes: {
      1: { id: '1', nome: 'ACTO', fase: 'concluido', resultado: { nome: 'ACTO', estado: 'encontrado', correspondencias: [pessoa] } },
      2: { id: '2', nome: 'Osasco', fase: 'concluido', resultado: { nome: 'Osasco', estado: 'nao_encontrado', correspondencias: [] } },
    } },
    santos: { fase: 'concluido', clientes: {} },
  };
  const resultados = { acto: resultadoDoAmbiente(estado.acto, 'cpf'), santos: { estado: 'nao_verificado', motivo: 'Sem resposta.' } };
  const final = montarResultadoFinal({ ambientes: ['acto', 'santos'], estado, resultados, tipo: 'cpf', rotuloDe: (chave) => chave.toUpperCase() });
  assert.deepEqual([final.contagem.encontrados, final.contagem.naoVerificados, final.totalPessoas], [1, 1, 1]);
  assert.deepEqual(final.ambientes.map((a) => [a.rotulo, a.rotuloEstado]), [['ACTO', 'Encontrado'], ['SANTOS', 'Não foi possível verificar']]);
  assert.deepEqual(final.ambientes[0].clientes.map((c) => [c.nome, c.rotuloEstado, c.pessoas.length]), [['ACTO', 'Encontrado', 1], ['Osasco', 'Não encontrado', 0]]);
  assert.equal(final.ambientes[0].clientes[0].pessoas[0].cpf, CPF);
  assert.equal(final.ambientes[0].clientes[0].pessoas[0].email, 'ana@x.gov');
});

test('login recusado é "acesso necessário"; falha de rede é "não verificado"; ambiente inválido sobe', async () => {
  const recusado = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes, falhaLogin: new ErroActo('Recusado', 401) }), ...credenciais, criterio: criterioCpf });
  assert.equal(recusado.estado, 'acesso_necessario');
  assert.match(recusado.motivo, /não indica/);
  const indisponivel = await consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes, falhaLogin: new ErroActo('Fora do ar', 502) }), ...credenciais, criterio: criterioCpf });
  assert.equal(indisponivel.estado, 'nao_verificado');
  await assert.rejects(consultarAmbiente({ acto: criarActoSimulado({ estruturas, integrantes, falhaLogin: new ErroActo('Ambiente ACTO inválido.', 400) }), ...credenciais, criterio: criterioCpf }), (erro) => erro.status === 400);
});

test('rota exige sessão, valida entrada, transmite NDJSON, não ecoa credenciais e bloqueia credenciais recusadas', async (t) => {
  let falhaLogin = null;
  const simulado = criarActoSimulado({ estruturas, integrantes });
  const acto = {
    ...simulado,
    async entrar(usuario, senha, destino) {
      if (usuario === 'invalido') throw new ErroActo('Recusado', 401);
      if (falhaLogin) throw falhaLogin;
      return simulado.entrar(usuario, senha, destino);
    },
    selecionarCliente: simulado.selecionarCliente,
    consultar: simulado.consultar,
  };
  const server = createServer(criarApp({ acto }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (corpo, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(corpo) });
  const consulta = { ambiente: 'acto', usuario: 'operador', senha: 'senha-operador', tipo: 'cpf', valor: CPF };
  assert.equal((await fetch(`${base}/api/verificacao-cadastro/consultar`, post(consulta))).status, 401);
  const { token } = await (await fetch(`${base}/api/auth/login`, post({ username: 'teste', password: 'teste', destino: 'acto' }))).json();
  for (const invalido of [{ ...consulta, valor: '123' }, { ...consulta, tipo: 'rg' }, { ...consulta, senha: '' }, { ...consulta, usuario: 'x'.repeat(300) }]) {
    assert.equal((await fetch(`${base}/api/verificacao-cadastro/consultar`, post(invalido, token))).status, 400);
  }
  const resposta = await fetch(`${base}/api/verificacao-cadastro/consultar`, post(consulta, token));
  assert.equal(resposta.status, 200);
  assert.match(resposta.headers.get('content-type'), /ndjson/);
  const texto = await resposta.text();
  assert.ok(!texto.includes('senha-operador') && !texto.includes('segredo-hash'));
  const linhas = texto.trim().split('\n').map((linha) => JSON.parse(linha));
  const ultima = linhas.at(-1);
  assert.equal(ultima.tipo, 'resultado');
  assert.equal(ultima.resultado.estado, 'encontrado');
  assert.equal(ultima.resultado.correspondencias[0].cpf, CPF);
  assert.equal(ultima.resultado.correspondencias[0].email, 'maria@sp.gov.br');
  assert.ok(linhas.some((linha) => linha.tipo === 'progresso'));

  for (let i = 0; i < 3; i++) {
    const recusada = await (await fetch(`${base}/api/verificacao-cadastro/consultar`, post({ ...consulta, ambiente: 'manaus', usuario: 'invalido' }, token))).text();
    assert.equal(JSON.parse(recusada.trim().split('\n').at(-1)).resultado.estado, 'acesso_necessario');
  }
  assert.equal((await fetch(`${base}/api/verificacao-cadastro/consultar`, post({ ...consulta, ambiente: 'manaus', usuario: 'invalido' }, token))).status, 429);
  assert.equal((await fetch(`${base}/api/verificacao-cadastro/consultar`, post(consulta, token))).status, 200);

  // login automático em todos os ambientes: lista os clientes sem consultar ninguém e conta credenciais recusadas
  assert.equal((await fetch(`${base}/api/verificacao-cadastro/acessos`, post({ ambiente: 'acto', usuario: 'operador', senha: 'senha-operador' }))).status, 401);
  const acessoOk = await fetch(`${base}/api/verificacao-cadastro/acessos`, post({ ambiente: 'acto', usuario: 'operador', senha: 'senha-operador' }, token));
  assert.deepEqual(await acessoOk.json(), { ambiente: 'acto', estado: 'ok', motivo: '', clientes: [{ id: '8', nome: 'Cliente A' }] });
  const acessoRecusado = await (await fetch(`${base}/api/verificacao-cadastro/acessos`, post({ ambiente: 'creasp', usuario: 'invalido', senha: 'x' }, token))).json();
  assert.equal(acessoRecusado.estado, 'acesso_necessario');
  assert.equal((await fetch(`${base}/api/verificacao-cadastro/acessos`, post({ ambiente: 'creasp', usuario: 'operador' }, token))).status, 400);
  assert.ok(!JSON.stringify(acessoRecusado).includes('invalido'));
});
