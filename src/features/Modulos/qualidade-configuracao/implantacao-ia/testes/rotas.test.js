import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarApp } from '../../../../../../server/app.js';

const BACKEND = 'https://os.acto.net.br';

// ACTO fictício: sessão e leituras usadas pelo BPMN.
function actoDeTeste() {
  return {
    async entrar(username, password, ambiente) {
      return { ambiente, refreshToken: 'refresh', bearerToken: 'bearer-da-sessao', codUsuario: '1', clientes: [{ id: 8, valor: 8, chave: 'Cliente' }], clientId: null, preScoped: false };
    },
    async selecionarCliente(sessao, clientId) { sessao.clientId = String(clientId); },
    async consultar(sessao, caminho) {
      if (caminho.startsWith('/api/Fluxo/Pesquisar?')) {
        return { result: true, data: { codFluxo: 3, nome: 'Poda', etapas: [{ codEtapa: 1, nome: 'Abertura', sequencia: 1 }, { codEtapa: 2, nome: 'Execução', sequencia: 2 }] } };
      }
      return { result: true, data: [] };
    },
  };
}

async function iniciar(t) {
  const dados = mkdtempSync(path.join(os.tmpdir(), 'impl-ia-'));
  let credenciais = [];
  const cofre = { ler: () => structuredClone(credenciais), gravar: (lista) => { credenciais = structuredClone(lista); } };
  const chamadas = [];
  const fetchReal = globalThis.fetch;
  globalThis.fetch = async (url, opcoes = {}) => {
    if (!String(url).startsWith(BACKEND)) return fetchReal(url, opcoes);
    chamadas.push({ url: String(url), method: opcoes.method, headers: opcoes.headers });
    return new Response(JSON.stringify({ result: true, data: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const handler = criarApp({ acto: actoDeTeste(), implantacaoIa: { cofre, env: { IACTO_DADOS_DIR: dados } } });
  const server = createServer(handler);
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(async () => {
    globalThis.fetch = fetchReal;
    handler.fechar();
    await new Promise((ok) => server.close(ok));
    rmSync(dados, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api/implantacao-ia`;
  const login = await (await fetchReal(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'operador', password: 'x', destino: 'acto' }),
  })).json();
  const headers = { Authorization: `Bearer ${login.token}`, 'Content-Type': 'application/json' };
  const chamar = (rota, corpo, metodo = corpo ? 'POST' : 'GET') => fetchReal(`${base}${rota}`, { method: metodo, headers, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  await chamar('/api/acto/select-client', { clientId: 8 });
  return { chamar, chamadas };
}

test('usa o login do servidor e repassa ao ACTO com o token da sessão, barrando exclusões da IA', async (t) => {
  const { chamar, chamadas } = await iniciar(t);
  const status = await (await chamar('/api/auth/status')).json();
  assert.equal(status.hasSession, true);
  assert.equal(status.clientId, '8');

  const ok = await chamar('/api/acto/forward', { url: `${BACKEND}/api/Fluxo/PesquisarFluxoPrimeiros`, method: 'GET', headers: { Authorization: 'Bearer do-navegador' } });
  assert.equal(ok.status, 200);
  assert.equal(chamadas[0].headers.Authorization, 'Bearer bearer-da-sessao');

  const barrado = await chamar('/api/acto/forward', { url: `${BACKEND}/api/Fluxo/Excluir`, method: 'DELETE', headers: { 'X-SIGA-Origem': 'ia' }, body: '{}' });
  assert.equal(barrado.status, 403);
  const externo = await chamar('/api/acto/forward', { url: 'https://exemplo.invalid/api/x' });
  assert.equal(externo.status, 400);
  assert.equal(chamadas.length, 1);
});

test('carrega skills, protege a edição, lê anexos e informa a IA', async (t) => {
  const { chamar } = await iniciar(t);
  const cardapio = await (await chamar('/api/siga/isis/cardapio')).json();
  assert.ok(cardapio.skills.length >= 15);
  assert.ok(cardapio.agentes.length >= 5);
  assert.equal((await chamar('/api/siga/isis/skills/gerar-bpmn', { texto: 'x' }, 'PUT')).status, 403);

  const texto = 'Levantamento de requisitos do serviço de poda de árvores.';
  const anexo = await (await chamar('/api/extrair-doc', { nome: 'ata.txt', base64: Buffer.from(texto).toString('base64') })).json();
  assert.equal(anexo.texto, texto);
  assert.equal((await (await chamar('/api/siga/ai-config')).json()).configurada, false);
  assert.equal((await (await chamar('/api/siga/ghe/status')).json()).conectado, false);
  assert.equal((await chamar('/api/siga/ghe/chat', { messages: [{ role: 'user', content: 'oi' }] })).status, 401);
});

test('monta o planejamento em Word e o BPMN de um fluxo', async (t) => {
  const { chamar } = await iniciar(t);
  const plano = await chamar('/api/siga/isis/planejamento', {
    plano: { programa: { nome: 'Poda' }, servicos: [{ nome: 'Poda de árvore', fluxo: { etapas: [{ nome: 'Abertura' }] } }] }, meta: {},
  });
  assert.equal(plano.status, 200);
  assert.equal(Buffer.from(await plano.arrayBuffer()).subarray(0, 2).toString(), 'PK');

  const bpmn = await chamar('/api/auditoria/bpmn', { servico: { codFluxo: 3, clientId: 8, envKey: 'acto', nome: 'Poda' } });
  assert.equal(bpmn.status, 200);
  const xml = await bpmn.text();
  assert.match(xml, /bpmn:definitions/);
  assert.match(xml, /Execu/);
});
