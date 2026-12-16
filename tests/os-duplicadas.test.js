import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { carregarGrid, compararOs, filtrarPorData } from '../src/features/Modulos/automacao-documentos/automacao/verificacao-os-duplicada/consultaDuplicadas.js';
import { nomeStatus } from '../src/features/Modulos/automacao-documentos/automacao/verificacao-os-duplicada/statusOs.js';

test('exibe o status real ou indica quando não foi informado', () => {
  assert.equal(nomeStatus(0), 'Pendente');
  assert.equal(nomeStatus('1'), 'Em atendimento');
  assert.equal(nomeStatus('Finalizado'), 'Finalizado');
  assert.equal(nomeStatus(null), 'Não informado');
  assert.equal(nomeStatus({}), 'Formato de status não suportado');
});

test('filtra pela data de abertura, incluindo os limites e avisando sobre datas ausentes', () => {
  const registros = [
    { seqFluxo: 1, dataAbertura: '01/02/2024 23:59' },
    { seqFluxo: 2, dataAbertura: '29/02/2024 00:00' },
    { seqFluxo: 3, dataAbertura: '01/03/2024 12:00' },
    { seqFluxo: 4, dataAbertura: null },
    { seqFluxo: 5, dataAbertura: '31/02/2024' },
  ];
  assert.deepEqual(filtrarPorData(registros, '', '').registros, registros);
  const filtrados = filtrarPorData(registros, '2024-02-01', '2024-02-29');
  assert.deepEqual(filtrados.registros.map(os => os.seqFluxo), [1, 2]);
  assert.equal(filtrados.semData, 2);
  assert.deepEqual(filtrarPorData(registros, '2024-03-01', '').registros.map(os => os.seqFluxo), [3]);
  assert.deepEqual(filtrarPorData(registros, '', '2024-02-01').registros.map(os => os.seqFluxo), [1]);
  assert.throws(() => filtrarPorData(registros, '2024-03-01', '2024-02-01'), /período/);
  assert.throws(() => filtrarPorData(registros, '2023-02-29', ''), /período/);
});

test('compara todos os campos normalizados, excluindo campos vazios e recusando valores complexos', () => {
  const os = (seqFluxo, nome, documento) => ({ seqFluxo, valores: { nome, documento } });
  const registros = [os(1, ' ANA ', '123'), os(2, 'ana', '123'), os(3, 'ana', '456'), os(4, '', '123')];
  const resultado = compararOs(registros, ['nome', 'documento']);
  assert.deepEqual(resultado.grupos.map(g => g.map(item => item.seqFluxo)), [[1, 2]]);
  assert.equal(resultado.ignoradas, 1);
  assert.throws(() => compararOs([os(5, {}, '123')], ['nome']), /não pode ser comparado/);
  assert.equal(compararOs([{ seqFluxo: 6, valores: {} }], ['toString']).ignoradas, 1);
  assert.throws(() => compararOs(registros, []), /pelo menos um campo/);
});

test('lê todas as páginas e interrompe análise em páginas incompletas, OS repetida ou colunas alteradas', async (t) => {
  let modo = 'normal';
  const statusConsultados = [];
  const linhas = (inicio, quantidade) => Array.from({ length: quantidade }, (_, i) => ({ seqFluxo: inicio + i, valores: { nome: 'teste' } }));
  t.mock.method(globalThis, 'fetch', async (_url, opcoes) => {
    const { pagina, codStatus } = JSON.parse(opcoes.body);
    statusConsultados.push(codStatus);
    const solicitacoes = pagina === 0 ? linhas(1, 100) : linhas(modo === 'repetida' ? 1 : 101, modo === 'incompleta' ? 0 : 1);
    return new Response(JSON.stringify({ totalRegistros: 101, colunas: [{ col: modo === 'colunas' && pagina ? 'outro' : 'nome', tit: 'Nome:' }], solicitacoes }));
  });
  const session = { token: 'teste' };
  const progresso = [];
  const dados = await carregarGrid(session, 42, undefined, (lidas, total) => progresso.push([lidas, total]));
  assert.equal(dados.registros.length, 101);
  assert.equal(dados.totalAlterado, false);
  assert.equal(dados.colunas.find(c => c.col === 'nome').tit, 'Nome');
  assert.deepEqual(progresso, [[100, 101], [101, 101]]);
  assert.deepEqual(statusConsultados, [-2, -2]);
  statusConsultados.length = 0;
  await carregarGrid(session, 42, undefined, undefined, 0);
  assert.deepEqual(statusConsultados, [0, 0]);
  for (modo of ['incompleta', 'repetida', 'colunas']) await assert.rejects(carregarGrid(session, 42), /incompleta|mais de uma vez|mudaram/);
});

test('continua quando o total aumenta ou diminui e evita contar a mesma OS duas vezes', async (t) => {
  const linhas = (inicio, quantidade) => Array.from({ length: quantidade }, (_, i) => ({ seqFluxo: inicio + i, valores: { nome: 'teste' } }));
  let paginas;
  t.mock.method(globalThis, 'fetch', async (_url, opcoes) => {
    const pagina = JSON.parse(opcoes.body).pagina;
    assert.ok(paginas[pagina], `Página inesperada: ${pagina}`);
    return new Response(JSON.stringify({ ...paginas[pagina], colunas: [{ col: 'nome', tit: 'Nome' }] }));
  });
  const session = { token: 'teste' };
  paginas = [
    { totalRegistros: 101, solicitacoes: linhas(1, 100) },
    { totalRegistros: 202, solicitacoes: linhas(101, 100) },
    { totalRegistros: 202, solicitacoes: linhas(201, 2) },
  ];
  const progresso = [];
  let dados = await carregarGrid(session, 42, undefined, (...args) => progresso.push(args));
  assert.equal(dados.registros.length, 202);
  assert.equal(dados.totalAlterado, true);
  assert.deepEqual(progresso.at(-1), [202, 202, true]);

  paginas = [
    { totalRegistros: 101, solicitacoes: linhas(1, 100) },
    { totalRegistros: 99, solicitacoes: [] },
  ];
  dados = await carregarGrid(session, 42);
  assert.equal(dados.registros.length, 100);
  assert.equal(dados.totalAlterado, true);

  paginas = [
    { totalRegistros: 101, solicitacoes: linhas(1, 100) },
    { totalRegistros: 102, solicitacoes: linhas(100, 2) },
  ];
  dados = await carregarGrid(session, 42);
  assert.equal(dados.registros.length, 101);
  assert.equal(dados.totalAlterado, true);

  paginas[1] = { totalRegistros: 102, solicitacoes: linhas(101, 1) };
  dados = await carregarGrid(session, 42);
  assert.equal(dados.registros.length, 101);
  assert.equal(dados.totalAlterado, true);
});

test('conserva colunas inferidas e identifica a ausência de metadados em páginas diferentes', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url, opcoes) => {
    const pagina = JSON.parse(opcoes.body).pagina;
    const primeiro = pagina === 0;
    const solicitacoes = Array.from({ length: primeiro ? 100 : 1 }, (_, i) => ({
      seqFluxo: pagina * 100 + i + 1, valores: { '123~456': 'teste' },
    }));
    return new Response(JSON.stringify({
      totalRegistros: 101, solicitacoes,
      colunasInformadas: !primeiro,
      colunas: [{ col: '123~456', tit: primeiro ? 'Campo 123~456' : 'Nome real' }],
    }));
  });
  const dados = await carregarGrid({ token: 'teste' }, 42);
  assert.equal(dados.colunasInferidas, true);
  assert.equal(dados.colunas.find(c => c.col === '123~456').tit, 'Nome real');
  assert.equal(dados.registros.length, 101);
});

test('consulta vários serviços em todas as páginas e reúne campos de serviços diferentes', async (t) => {
  const chamadas = [];
  t.mock.method(globalThis, 'fetch', async (_url, opcoes) => {
    const body = JSON.parse(opcoes.body);
    chamadas.push(body);
    const pagina = body.pagina;
    return new Response(JSON.stringify({
      totalRegistros: 101,
      colunas: [{ col: pagina ? '456~789' : '123~456', tit: pagina ? 'Outro campo' : 'Nome' }],
      solicitacoes: Array.from({ length: pagina ? 1 : 100 }, (_, i) => ({
        seqFluxo: pagina * 100 + i + 1,
        codCatalogo: pagina ? 13094 : 13044,
        valores: { status: pagina ? 'Em atendimento' : 'Pendente' },
      })),
    }));
  });
  const dados = await carregarGrid({ token: 'teste' }, [13044, 13094, 13044], undefined, undefined, -1);
  assert.deepEqual(chamadas, [
    { codCatalogos: [13044, 13094], pagina: 0, codStatus: -1 },
    { codCatalogos: [13044, 13094], pagina: 1, codStatus: -1 },
  ]);
  assert.equal(dados.registros.length, 101);
  assert.equal(dados.registros[0].codCatalogo, 13044);
  assert.equal(dados.registros.at(-1).valores.status, 'Em atendimento');
  assert.ok(dados.colunas.some(c => c.col === '123~456'));
  assert.ok(dados.colunas.some(c => c.col === '456~789'));
  await assert.rejects(carregarGrid({ token: 'teste' }, []), /ao menos um serviço/);
  await assert.rejects(carregarGrid({ token: 'teste' }, [13044, 'inválido']), /código válido/);
  assert.equal(chamadas.length, 2);
});

test('rota consulta pendentes de vários serviços juntos e rejeita seleção inválida', async (t) => {
  const chamadas = [];
  const acto = {
    async entrar() { return { clientes: [{ id: 8 }], preScoped: true, clientId: 8 }; },
    async consultar(_sessao, _caminho, _metodo, corpo) {
      chamadas.push(corpo);
      const incluiGestao = corpo.CodCatalogos.includes(13044);
      return { data: { totalRegistros: incluiGestao ? 1 : 0, colunas: [], solicitacoes: incluiGestao ? [{
        seqFluxo: 23, codCatalogo: '13044', servico: 'Gestão', status: 'Pendente', privado: 'segredo',
      }] : [] } };
    },
  };
  const server = createServer(criarApp({ acto }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const login = await fetch(`${base}/api/auth/login`, post({ username: 'teste', password: 'teste', destino: 'acto' }));
  const { token } = await login.json();
  const consultar = body => fetch(`${base}/api/automacao/os-duplicadas/grid`, post(body, token));
  const individual = await consultar({ codCatalogo: 13094, codStatus: -1 });
  assert.equal((await individual.json()).totalRegistros, 0);
  for (const pagina of [0, 1]) {
    const resposta = await consultar({ codCatalogos: [13044, 13094, 13044], codStatus: -1, pagina });
    assert.equal(resposta.status, 200);
    const dados = await resposta.json();
    assert.equal(dados.totalRegistros, 1);
    assert.deepEqual(dados.solicitacoes, [{
      seqFluxo: 23, codCatalogo: '13044', servico: 'Gestão', dataAbertura: null, valores: { status: 'Pendente' },
    }]);
    assert.deepEqual(chamadas.at(-1).CodCatalogos, [13044, 13094]);
    assert.deepEqual(chamadas.at(-1).CodCatalogosTodos, [13044, 13094]);
    assert.equal(chamadas.at(-1).codStatus, -1);
    assert.equal(chamadas.at(-1).paginaAtual, pagina);
  }
  for (const codCatalogos of [[], null, 13044, [0], [-1], ['13044'], [13044, null], [1.5]]) {
    assert.equal((await consultar({ codCatalogos, codStatus: -1 })).status, 400);
  }
  assert.equal(chamadas.length, 3);
});

test('rota de grid exige sessão, valida status e não expõe outros campos', async (t) => {
  const chamadas = [];
  let respostaActo = { data: { totalRegistros: 1, colunas: [{ col: '123~456', tit: 'CPF:' }], solicitacoes: [{ seqFluxo: 23, '123~456': '123', descStatus: 'Encerrada', dataCriacaoFmt: '01/02/2024 23:59', privado: 'segredo' }] } };
  const acto = {
    async entrar() { return { clientes: [{ id: 8 }], preScoped: true, clientId: 8 }; },
    async consultar(_sessao, caminho, metodo, corpo) {
      chamadas.push({ caminho, metodo, corpo });
      return respostaActo;
    },
  };
  const server = createServer(criarApp({ acto }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  assert.equal((await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42 }))).status, 401);
  const login = await fetch(`${base}/api/auth/login`, post({ username: 'teste', password: 'teste', destino: 'acto' }));
  const { token } = await login.json();
  assert.equal((await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42, pagina: -1 }, token))).status, 400);
  const resposta = await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42, pagina: 2 }, token));
  assert.deepEqual(await resposta.json(), { totalRegistros: 1, colunas: [{ col: '123~456', tit: 'CPF:' }], colunasInformadas: true, solicitacoes: [{ seqFluxo: 23, dataAbertura: '01/02/2024 23:59', valores: { '123~456': '123', status: 'Encerrada' } }] });
  assert.equal(chamadas[0].corpo.codStatus, -2);
  assert.equal(chamadas[0].corpo.paginaAtual, 2);
  assert.equal(chamadas[0].corpo.tamanhoPagina, 100);
  for (const codStatus of [-2, -1, 0, 1, 2, 3]) {
    const filtrada = await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42, codStatus }, token));
    assert.equal(filtrada.status, 200);
    assert.equal(chamadas.at(-1).corpo.codStatus, codStatus);
  }
  const totalChamadas = chamadas.length;
  for (const codStatus of [4, -3, '1', null]) {
    assert.equal((await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42, codStatus }, token))).status, 400);
  }
  assert.equal(chamadas.length, totalChamadas);

  respostaActo = { data: { totalRegistros: 1, solicitacoes: [{ seqFluxo: 23, '123~456': '123', status: 0, privado: 'segredo' }] } };
  const semColunas = await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42 }, token));
  assert.deepEqual(await semColunas.json(), { totalRegistros: 1, colunas: [{ col: '123~456', tit: 'Campo 123~456' }], colunasInformadas: false, solicitacoes: [{ seqFluxo: 23, dataAbertura: null, valores: { status: 0, '123~456': '123' } }] });
  respostaActo = { data: { totalRegistros: 0, solicitacoes: [] } };
  const vazio = await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42, codStatus: -1 }, token));
  assert.equal(vazio.status, 200);
  assert.deepEqual(await vazio.json(), { totalRegistros: 0, colunas: [], colunasInformadas: false, solicitacoes: [] });
  respostaActo = { data: { solicitacoes: [], colunas: [] } };
  const semTotal = await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42 }, token));
  assert.equal(semTotal.status, 502);
  assert.match((await semTotal.json()).error, /total válido/);
  respostaActo = { data: { totalRegistros: 1, colunas: [] } };
  const semLista = await fetch(`${base}/api/automacao/os-duplicadas/grid`, post({ codCatalogo: 42 }, token));
  assert.equal(semLista.status, 502);
  assert.match((await semLista.json()).error, /lista de OSs/);
});
