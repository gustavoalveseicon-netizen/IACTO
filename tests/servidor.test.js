import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { criarActo } from '../server/acto.js';

test('servidor exige sessão, limita cliente e devolve somente os campos da página solicitada', async (t) => {
  const chamadas = [];
  const acto = {
    async entrar() {
      return { clientes: [{ id: 8, valor: 10 }], preScoped: false, clientId: null };
    },
    async selecionarCliente(sessao, id) { sessao.clientId = id; },
    async consultar(sessao, caminho, method, body) {
      if (!sessao.clientId) throw new Error('cliente não selecionado');
      chamadas.push({ caminho, method, body });
      return { data: { totalRegistros: 11, totaisStatus: [], totaisEtapas: [], solicitacoes: [{ seqFluxo: 23, solicitante: 'Pessoa teste', dataSolicitacao: { $date: '2026-01-02T00:00:00Z' }, descStatus: 'Pendente', etapaAtual: 'Análise', executorAtual: 'Equipe', privada: true }, { seqFluxo: 24, dataCriacaoFmt: '02/01/2026' }] } };
    },
  };
  const server = createServer(criarApp({ acto }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const json = (body, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  assert.equal((await fetch(`${base}/api/acompanhamento/servicos`)).status, 401);
  const login = await fetch(`${base}/api/auth/login`, json({ username: 'teste', password: 'teste', destino: 'acto' }));
  const { token } = await login.json();
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.equal((await fetch(`${base}/api/auth/select-client`, json({ clientId: 99 }, token))).status, 403);
  assert.equal((await fetch(`${base}/api/auth/select-client`, json({ clientId: 8 }, token))).status, 200);
  assert.equal((await fetch(`${base}/api/acompanhamento/totais`, json({ codCatalogo: -1 }, token))).status, 400);
  assert.equal((await fetch(`${base}/api/acompanhamento/totais`, json({ codCatalogo: 42, pagina: -1 }, token))).status, 400);
  const resultado = await (await fetch(`${base}/api/acompanhamento/totais`, json({ codCatalogo: 42, pagina: 1 }, token))).json();
  assert.equal(resultado.data.totalRegistros, 11);
  assert.deepEqual(resultado.data.solicitacoes, [
    { seqFluxo: 23, solicitante: 'Pessoa teste', dataSolicitacao: '2026-01-02T00:00:00Z', status: 'Pendente', etapa: 'Análise', executorAtual: 'Equipe' },
    { seqFluxo: 24, solicitante: null, dataSolicitacao: '02/01/2026', status: null, etapa: null, executorAtual: null },
  ]);
  assert.deepEqual(chamadas[0].body.CodCatalogos, [42]);
  assert.equal(chamadas[0].body.paginaAtual, 1);
  assert.equal(chamadas[0].body.tamanhoPagina, 10);
  assert.equal((await fetch(`${base}/api/auth/logout`, json({}, token))).status, 200);
  assert.equal((await fetch(`${base}/api/acompanhamento/servicos`, { headers: { Authorization: `Bearer ${token}` } })).status, 401);
});

test('cliente ACTO usa login e seleção originais sem expor o bearer', async () => {
  const chamadas = [];
  const fetchFake = async (url, options) => {
    chamadas.push({ url, options });
    const body = chamadas.length === 1
      ? { access_token: 'segredo-teste', CODIGO_USUARIO: '1', PARAM_USER: JSON.stringify([{ tipo: 'CodCliente', id: 8 }]) }
      : { access_token: 'token-cliente' };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const acto = criarActo(fetchFake);
  const sessao = await acto.entrar('usuario', 'senha', 'acto');
  assert.equal(new URLSearchParams(chamadas[0].options.body).get('username'), 'usuario');
  assert.equal(chamadas[0].options.headers.param_user, 'CodCliente');
  await acto.selecionarCliente(sessao, 8);
  assert.equal(chamadas[1].options.headers.param_login, '8');
  assert.equal(sessao.bearerToken, 'token-cliente');
  await assert.rejects(acto.entrar('usuario', 'senha', 'constructor'), /Ambiente ACTO inválido/);
});

test('cancelar a página interrompe a consulta em andamento ao ACTO', async (t) => {
  let iniciouConsulta;
  let interrompeuConsulta;
  const iniciou = new Promise((resolve) => { iniciouConsulta = resolve; });
  const interrompeu = new Promise((resolve) => { interrompeuConsulta = resolve; });
  const acto = {
    async entrar() { return { clientes: [{ id: 8 }], preScoped: true, clientId: 8 }; },
    async consultar(_sessao, _caminho, _method, _body, signal) {
      iniciouConsulta();
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          interrompeuConsulta();
          reject(new Error('consulta cancelada'));
        }, { once: true });
      });
    },
  };
  const server = createServer(criarApp({ acto }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'teste', password: 'teste', destino: 'acto' }) });
  const { token } = await login.json();
  const controller = new AbortController();
  const leitura = fetch(`${base}/api/acompanhamento/totais`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ codCatalogo: 42, pagina: 0 }),
    signal: controller.signal,
  });
  await iniciou;
  controller.abort();
  await assert.rejects(leitura, { name: 'AbortError' });
  await Promise.race([interrompeu, new Promise((_, reject) => setTimeout(() => reject(new Error('Consulta não foi cancelada')), 2000))]);
});
