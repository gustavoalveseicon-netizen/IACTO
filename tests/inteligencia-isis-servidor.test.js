import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { ErroActo } from '../server/acto.js';
import { LIMITES, estadoGhe, filtrarModelos, lerConfig, lerSse, ocultar, urlSegura, validarPedidoChat } from '../server/inteligencia/isis.js';
import { lerLinhasSse } from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/isis.js';

const TOKEN_GITHUB = `ghu_${'a1B2'.repeat(9)}`;
const TOKEN_COPILOT = 'tid=copilot-sessao-secreta;exp=9999999999';
const CODIGO_DISPOSITIVO = 'dispositivo-codigo-secreto-0123456789';
const codificador = new TextEncoder();

// GHE simulado por fetch: nenhuma rede real. `ajustes` muda o comportamento de cada rota por teste.
function criarGhe(ajustes = {}) {
  const chamadas = [];
  const respostaJson = (corpo, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });
  const stream = (blocos, { aoFim, sinal } = {}) => {
    const fila = [...blocos];
    return new Response(new ReadableStream({
      async pull(controle) {
        if (!fila.length) {
          if (aoFim === 'cair') return controle.error(new Error('rede caiu'));
          if (aoFim === 'pendurar') {
            await new Promise(resolve => sinal?.addEventListener('abort', resolve, { once: true }));
            return controle.error(new Error('abortado'));
          }
          return controle.close();
        }
        controle.enqueue(typeof fila[0] === 'string' ? codificador.encode(fila.shift()) : fila.shift());
      },
    }), { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  };
  const estado = { avisosPendentes: 1, chatsRecusados: 0, trocas: 0 };
  async function responder(url, init = {}) {
    const corpo = init.body ? JSON.parse(init.body) : undefined;
    const cabecalhos = init.headers || {};
    chamadas.push({ url, metodo: init.method || 'GET', corpo, cabecalhos, sinal: init.signal });
    if (url === 'https://eicon.ghe.com/login/device/code') {
      return ajustes.device?.(corpo) || respostaJson({ device_code: CODIGO_DISPOSITIVO, user_code: 'ABCD-1234', verification_uri: 'https://eicon.ghe.com/login/device', interval: 5, expires_in: 900 });
    }
    if (url === 'https://eicon.ghe.com/login/oauth/access_token') {
      if (ajustes.poll) return ajustes.poll(corpo, estado);
      if (estado.avisosPendentes-- > 0) return respostaJson({ error: 'authorization_pending' });
      return respostaJson({ access_token: TOKEN_GITHUB, token_type: 'bearer' });
    }
    if (url === 'https://api.eicon.ghe.com/user') return respostaJson({ login: 'maria' });
    if (url === 'https://api.eicon.ghe.com/copilot_internal/v2/token') {
      estado.trocas++;
      if (ajustes.troca) return ajustes.troca(estado, cabecalhos);
      return respostaJson({ token: TOKEN_COPILOT, expires_at: Math.floor(Date.now() / 1000) + 1800, chat_enabled: true, endpoints: { api: 'https://copilot-api.eicon.ghe.com' } });
    }
    if (url === 'https://copilot-api.eicon.ghe.com/models') {
      return respostaJson({ data: [
        { id: 'claude-sonnet-4.5', name: 'Claude Sonnet 4.5', capabilities: { type: 'chat', limits: { max_prompt_tokens: 128000, max_output_tokens: 16000 } } },
        { id: 'text-embedding-3', name: 'Embedding', capabilities: { type: 'embeddings' } },
        { id: 'so-responses', name: 'Só responses', capabilities: { type: 'chat' }, supported_endpoints: ['/responses'] },
        { id: 'interno', name: 'Interno', capabilities: { type: 'chat' }, model_picker_enabled: false },
        { id: 'gpt-x', name: 'GPT X', capabilities: { type: 'chat', limits: { max_output_tokens: 4000 } }, supported_endpoints: ['/chat/completions'] },
      ] });
    }
    if (url.endsWith('/chat/completions')) {
      if (ajustes.chat) return ajustes.chat(estado, init, { stream, respostaJson });
      return stream([
        `data: ${JSON.stringify({ choices: [{ delta: { content: 'Olá, ' } }] })}\n\n`,
        `data: ${JSON.stringify({ choices: [{ delta: { content: 'Ana.' }, finish_reason: 'stop' }], usage: { prompt_tokens: 7, completion_tokens: 3 } })}\n\n`,
        'data: [DONE]\n\n',
      ]);
    }
    return respostaJson({ message: 'rota inesperada' }, 404);
  }
  return { chamadas, responder, estado, stream, respostaJson };
}

async function subir(t, ghe, sessaoActo = { clientes: [{ id: 8 }], preScoped: true, clientId: 8 }) {
  const original = globalThis.fetch;
  globalThis.fetch = (url, init) => (String(url).startsWith('http://127.0.0.1') ? original(url, init) : ghe.responder(String(url), init));
  const acto = { async entrar() { return sessaoActo; } };
  const server = createServer(criarApp({ acto }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { globalThis.fetch = original; await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const chamar = (token, metodo, caminho, corpo, extra = {}) => fetch(`${base}/api/inteligencia/isis/${caminho}`, {
    method: metodo,
    headers: { ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra.headers },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: extra.signal,
  });
  const entrar = async usuario => (await (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: usuario, password: 'x', destino: 'acto' }) })).json()).token;
  return { base, chamar, entrar };
}

test('Ísis conecta e conversa sem selecionar cliente ACTO', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  const ghe = criarGhe();
  const api = await subir(t, ghe, { clientes: [{ id: 8 }, { id: 9 }], preScoped: false, clientId: null });
  const token = await api.entrar('ana');
  await conectar(api, token);
  assert.equal((await api.chamar(token, 'GET', 'modelos')).status, 200);
  const resposta = await api.chamar(token, 'POST', 'chat', pergunta);
  assert.equal(resposta.status, 200);
  assert.match(await resposta.text(), /Olá/);
});

const msg = (role, content) => ({ role, content });
const pergunta = { model: 'claude-sonnet-4.5', messages: [msg('system', 'Tela atual'), msg('user', 'Quantas estruturas?')] };

// Conecta pelo device flow até virar `conectado`, avançando o relógio entre as consultas.
async function conectar(api, token) {
  assert.equal((await api.chamar(token, 'POST', 'conexao/iniciar', {})).status, 200);
  mock.timers.tick(6000);
  const pendente = await (await api.chamar(token, 'POST', 'conexao/consultar', {})).json();
  assert.equal(pendente.pending, true);
  mock.timers.tick(6000);
  const pronto = await (await api.chamar(token, 'POST', 'conexao/consultar', {})).json();
  assert.equal(pronto.ok, true);
  return pronto;
}

test('fluxo device: código sem device_code, ritmo respeitado, troca de token e token do GitHub nunca na resposta', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  const ghe = criarGhe();
  const api = await subir(t, ghe);
  const respostas = [];
  const guardar = async resposta => { const texto = await resposta.text(); respostas.push(texto); return JSON.parse(texto); };

  assert.equal((await api.chamar(null, 'GET', 'status')).status, 401);
  const token = await api.entrar('ana');
  assert.deepEqual(await guardar(await api.chamar(token, 'GET', 'status')), { conectado: false, login: '', host: 'https://eicon.ghe.com' });
  const semConexao = await api.chamar(token, 'POST', 'chat', pergunta);
  assert.equal(semConexao.status, 409);
  assert.equal((await api.chamar(token, 'GET', 'modelos')).status, 409);
  assert.equal((await api.chamar(token, 'POST', 'conexao/consultar', {})).status, 400);

  const inicio = await guardar(await api.chamar(token, 'POST', 'conexao/iniciar', {}));
  assert.deepEqual(inicio, { user_code: 'ABCD-1234', verification_uri: 'https://eicon.ghe.com/login/device', interval: 5, expires_in: 900 });
  assert.equal(ghe.chamadas[0].corpo.scope, 'read:user');
  assert.match(ghe.chamadas[0].corpo.client_id, /^Iv1\./);

  // Antes do intervalo o servidor responde "pendente" sem incomodar o GitHub (evita slow_down).
  assert.deepEqual(await guardar(await api.chamar(token, 'POST', 'conexao/consultar', {})), { pending: true, slowDown: false, error: null });
  assert.equal(ghe.chamadas.filter(c => c.url.endsWith('/access_token')).length, 0);
  mock.timers.tick(6000);
  assert.equal((await guardar(await api.chamar(token, 'POST', 'conexao/consultar', {}))).pending, true);
  mock.timers.tick(6000);
  const pronto = await guardar(await api.chamar(token, 'POST', 'conexao/consultar', {}));
  assert.deepEqual(pronto, { ok: true, login: 'maria' });
  const consulta = ghe.chamadas.filter(c => c.url.endsWith('/access_token')).at(-1);
  assert.equal(consulta.corpo.device_code, CODIGO_DISPOSITIVO);
  assert.equal(consulta.corpo.grant_type, 'urn:ietf:params:oauth:grant-type:device_code');
  assert.equal(ghe.chamadas.find(c => c.url.endsWith('/user')).cabecalhos.Authorization, `token ${TOKEN_GITHUB}`);

  assert.deepEqual(await guardar(await api.chamar(token, 'GET', 'status')), { conectado: true, login: 'maria', host: 'https://eicon.ghe.com' });
  const { modelos } = await guardar(await api.chamar(token, 'GET', 'modelos'));
  assert.deepEqual(modelos, [
    { id: 'claude-sonnet-4.5', nome: 'Claude Sonnet 4.5', entrada: 128000, saida: 16000 },
    { id: 'gpt-x', nome: 'GPT X', entrada: 0, saida: 4000 },
  ]);
  const troca = ghe.chamadas.find(c => c.url.endsWith('/copilot_internal/v2/token'));
  assert.equal(troca.cabecalhos.Authorization, `token ${TOKEN_GITHUB}`);

  const chat = await api.chamar(token, 'POST', 'chat', {
    model: 'claude-sonnet-4.5',
    messages: [msg('system', 'Tela\nToken: ' + TOKEN_GITHUB), msg('user', 'CPF 123.456.789-09 e e-mail ana@exemplo.gov.br: quantas estruturas?')],
  });
  assert.equal(chat.status, 200);
  assert.match(chat.headers.get('content-type'), /text\/event-stream/);
  const sse = await chat.text();
  respostas.push(sse);
  const { eventos, resto } = lerLinhasSse(sse);
  assert.deepEqual(eventos, [{ t: 'Olá, ' }, { t: 'Ana.' }, { fim: true, cortado: false, usage: { entrada: 7, saida: 3 } }]);
  assert.equal(resto, '');

  const enviado = ghe.chamadas.filter(c => c.url.endsWith('/chat/completions')).at(-1);
  assert.equal(enviado.cabecalhos.Authorization, `Bearer ${TOKEN_COPILOT}`);
  assert.equal(enviado.corpo.stream, true);
  assert.equal(enviado.corpo.model, 'claude-sonnet-4.5');
  const textoEnviado = JSON.stringify(enviado.corpo.messages);
  assert.doesNotMatch(textoEnviado, /123\.456\.789-09|ana@exemplo|ghu_/);
  assert.match(textoEnviado, /«removido»/);
  assert.equal(ghe.estado.trocas, 1, 'a troca de token é reaproveitada entre modelos e chat');

  for (const texto of respostas) {
    assert.doesNotMatch(texto, new RegExp(`${TOKEN_GITHUB}|copilot-sessao-secreta|${CODIGO_DISPOSITIVO}`));
  }
});

test('cada sessão ACTO tem a própria conexão: A não usa a de B, e desconectar apaga tudo', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  const ghe = criarGhe();
  const api = await subir(t, ghe);
  const a = await api.entrar('ana');
  const b = await api.entrar('bia');

  await conectar(api, a);
  assert.equal((await (await api.chamar(a, 'GET', 'status')).json()).conectado, true);
  assert.equal((await (await api.chamar(b, 'GET', 'status')).json()).conectado, false);
  assert.equal((await api.chamar(b, 'POST', 'chat', pergunta)).status, 409);
  assert.equal((await api.chamar(b, 'GET', 'modelos')).status, 409);
  assert.equal((await api.chamar(a, 'POST', 'chat', pergunta)).status, 200);

  const chamadasAntes = ghe.chamadas.length;
  assert.deepEqual(await (await api.chamar(a, 'POST', 'desconectar', {})).json(), { ok: true });
  assert.equal((await (await api.chamar(a, 'GET', 'status')).json()).conectado, false);
  assert.equal((await api.chamar(a, 'POST', 'chat', pergunta)).status, 409);
  assert.equal(ghe.chamadas.length, chamadasAntes, 'depois de desconectar nada mais sai para o GHE');
  assert.equal((await (await api.chamar(b, 'GET', 'status')).json()).conectado, false);

  // Reconectar depois do logout exige novo código, e a sessão ACTO encerrada leva a conexão junto.
  ghe.estado.avisosPendentes = 1;
  await conectar(api, a);
  assert.equal((await api.chamar(a, 'POST', 'chat', pergunta)).status, 200);
  await fetch(`${api.base}/api/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${a}` } });
  assert.equal((await api.chamar(a, 'GET', 'status')).status, 401);
  const novo = await api.entrar('ana');
  assert.equal((await (await api.chamar(novo, 'GET', 'status')).json()).conectado, false);
});

test('o estado fica só na memória da sessão, fora de qualquer serialização', () => {
  const sessao = { ambiente: 'acto' };
  estadoGhe(sessao).tokenConta = TOKEN_GITHUB;
  assert.equal(sessao.ghe.tokenConta, TOKEN_GITHUB);
  assert.equal(JSON.stringify(sessao), '{"ambiente":"acto"}');
  assert.equal(JSON.stringify({ ...sessao }).includes('ghu_'), false);
});

test('erros do chat: validação do pedido, limites e conteúdo recusado antes do GHE', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  const ghe = criarGhe();
  const api = await subir(t, ghe);
  const token = await api.entrar('ana');
  await conectar(api, token);
  const antes = ghe.chamadas.length;
  const status = async corpo => (await api.chamar(token, 'POST', 'chat', corpo)).status;

  assert.equal(await status({ messages: [] }), 400);
  assert.equal(await status({}), 400);
  assert.equal(await status({ messages: [msg('system', 'x'), msg('assistant', 'oi')] }), 400);
  assert.equal(await status({ messages: [msg('tool', 'x')] }), 400);
  assert.equal(await status({ messages: [msg('user', '')] }), 400);
  assert.equal(await status({ messages: Array.from({ length: LIMITES.mensagens + 1 }, () => msg('user', 'x')) }), 400);
  assert.equal(await status({ messages: [msg('user', 'x'.repeat(LIMITES.caracteres + 1))] }), 413);
  const texto = await api.chamar(token, 'POST', 'chat', pergunta, { headers: { 'Content-Type': 'text/plain' } });
  assert.equal(texto.status, 415);
  assert.equal(ghe.chamadas.length, antes, 'pedido inválido nunca chega ao GHE');

  const grande = await api.chamar(token, 'POST', 'chat', { messages: [msg('user', 'é'.repeat(LIMITES.corpoBytes))] });
  assert.equal(grande.status, 413);

  const modeloEstranho = await api.chamar(token, 'POST', 'chat', { ...pergunta, model: 'x"; drop' });
  await modeloEstranho.text();
  assert.equal(ghe.chamadas.at(-1).corpo.model, 'claude-sonnet-4.5');
});

test('erros do GHE: recusa vira JSON com status certo e segredos ocultos; 401 renova a sessão uma vez', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  const ghe = criarGhe({
    chat: (estado, _init, { respostaJson, stream }) => {
      estado.chatsRecusados++;
      if (estado.modo === 'renovar') {
        return estado.chatsRecusados === 1 ? respostaJson({ message: 'Unauthorized' }, 401)
          : stream([`data: ${JSON.stringify({ choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }] })}\n\n`]);
      }
      if (estado.modo === 'limite') return respostaJson({ error: { message: `Too many requests for Bearer ${TOKEN_COPILOT} ${TOKEN_GITHUB}` } }, 429);
      if (estado.modo === 'grande') return respostaJson({ error: { message: 'prompt too long' } }, 413);
      return respostaJson({ message: `falha interna ${TOKEN_GITHUB}` }, 500);
    },
  });
  const api = await subir(t, ghe);
  const token = await api.entrar('ana');
  await conectar(api, token);
  const falhar = async modo => { ghe.estado.modo = modo; ghe.estado.chatsRecusados = 0; const r = await api.chamar(token, 'POST', 'chat', pergunta); return { status: r.status, texto: await r.text() }; };

  const limite = await falhar('limite');
  assert.equal(limite.status, 429);
  assert.match(JSON.parse(limite.texto).error, /^Copilot da Eicon: Too many requests/);
  assert.doesNotMatch(limite.texto, /ghu_|copilot-sessao-secreta/);
  assert.equal((await falhar('grande')).status, 413);
  const interno = await falhar('interno');
  assert.equal(interno.status, 502);
  assert.doesNotMatch(interno.texto, /ghu_/);

  const trocasAntes = ghe.estado.trocas;
  const renovada = await falhar('renovar');
  assert.equal(renovada.status, 200, 'o 401 do chat refaz a troca de token e tenta de novo uma vez');
  assert.equal(ghe.estado.trocas, trocasAntes + 1);
  assert.equal(ghe.estado.chatsRecusados, 2);
});

test('conta revogada ou sem chat habilitado: mensagem clara e a conexão cai (409, não 401)', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  let modo = 'revogada';
  const ghe = criarGhe({
    troca: (_estado, _cab) => (modo === 'revogada'
      ? new Response('{}', { status: 401 })
      : new Response(JSON.stringify({ token: TOKEN_COPILOT, chat_enabled: false }), { status: 200 })),
  });
  const api = await subir(t, ghe);
  const token = await api.entrar('ana');
  await conectar(api, token);

  modo = 'sem-chat';
  const semChat = await api.chamar(token, 'GET', 'modelos');
  assert.equal(semChat.status, 403);
  assert.match((await semChat.json()).error, /não tem o chat do Copilot habilitado/);
  assert.equal((await (await api.chamar(token, 'GET', 'status')).json()).conectado, true);

  modo = 'revogada';
  const revogada = await api.chamar(token, 'POST', 'chat', pergunta);
  assert.equal(revogada.status, 409);
  assert.match((await revogada.json()).error, /expirou ou foi revogada/);
  assert.equal((await (await api.chamar(token, 'GET', 'status')).json()).conectado, false);
});

test('stream: caractere multibyte partido, corte por tamanho, queda no meio e falta do marcador de fim viram eventos corretos', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  const linha = (conteudo, extra = {}) => `data: ${JSON.stringify({ choices: [{ delta: { content: conteudo }, ...extra }] })}\n\n`;
  const bytes = codificador.encode(linha('AVANÇAR'));
  const corte = bytes.indexOf(0xc3) + 1;
  const cenarios = {
    multibyte: [bytes.slice(0, corte), bytes.slice(corte), linha('', { finish_reason: 'stop' }), 'data: [DONE]\n\n'],
    cortado: [linha('parte'), linha('', { finish_reason: 'length' })],
    caiu: { blocos: [linha('começo')], aoFim: 'cair' },
    semFim: [linha('só isso')],
  };
  const ghe = criarGhe({ chat: (estado, _init, { stream }) => { const c = cenarios[estado.cenario]; return Array.isArray(c) ? stream(c) : stream(c.blocos, c); } });
  const api = await subir(t, ghe);
  const token = await api.entrar('ana');
  await conectar(api, token);
  const ler = async cenario => { ghe.estado.cenario = cenario; return lerLinhasSse(await (await api.chamar(token, 'POST', 'chat', pergunta)).text()).eventos; };

  assert.deepEqual(await ler('multibyte'), [{ t: 'AVANÇAR' }, { fim: true, cortado: false, usage: { entrada: 0, saida: 0 } }]);
  assert.deepEqual((await ler('cortado')).at(-1), { fim: true, cortado: true, usage: { entrada: 0, saida: 0 } });
  const caiu = await ler('caiu');
  assert.deepEqual(caiu[0], { t: 'começo' });
  assert.match(caiu[1].erro, /caiu/);
  assert.equal(caiu.some(e => e.fim), false);
  const semFim = await ler('semFim');
  assert.equal(semFim.some(e => e.fim), false);
  assert.match(semFim.at(-1).erro, /encerrou a resposta antes de terminar/);
});

test('cancelar no navegador aborta a chamada ao GHE', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  let sinalGhe;
  const ghe = criarGhe({
    chat: (_estado, init, { stream }) => {
      sinalGhe = init.signal;
      return stream([`data: ${JSON.stringify({ choices: [{ delta: { content: 'abc' } }] })}\n\n`], { aoFim: 'pendurar', sinal: init.signal });
    },
  });
  const api = await subir(t, ghe);
  const token = await api.entrar('ana');
  await conectar(api, token);
  const ctrl = new AbortController();
  const resposta = await api.chamar(token, 'POST', 'chat', pergunta, { signal: ctrl.signal });
  const leitor = resposta.body.getReader();
  const primeiro = await leitor.read();
  assert.match(new TextDecoder().decode(primeiro.value), /abc/);
  ctrl.abort();
  await assert.rejects(leitor.read());
  for (let i = 0; i < 50 && !sinalGhe.aborted; i++) await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(sinalGhe.aborted, true);
});

test('conexão: limite de tentativas por sessão, endereços fora da instância descartados e falhas do GitHub explicadas', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  let device = () => undefined;
  let poll = () => undefined;
  const ghe = criarGhe({ device: corpo => device(corpo), poll: (corpo, estado) => poll(corpo, estado) });
  const api = await subir(t, ghe);
  const token = await api.entrar('ana');
  const outra = await api.entrar('bia');
  const iniciar = (quem = token) => api.chamar(quem, 'POST', 'conexao/iniciar', {});

  device = () => new Response(JSON.stringify({ device_code: 'd'.repeat(20), user_code: 'ZZZZ-0000', verification_uri: 'https://evil.example.com/login/device', interval: 1, expires_in: 99999 }), { status: 200 });
  const estranho = await (await iniciar()).json();
  assert.equal(estranho.verification_uri, 'https://eicon.ghe.com/login/device');
  assert.equal(estranho.interval, 5, 'intervalo mínimo de 5 s');
  assert.equal(estranho.expires_in, 900);

  device = () => new Response(JSON.stringify({ error: 'unauthorized_client', error_description: `recusou ${TOKEN_GITHUB}` }), { status: 400 });
  const recusado = await iniciar();
  assert.equal(recusado.status, 502);
  assert.doesNotMatch(await recusado.text(), /ghu_/);

  for (let i = 0; i < LIMITES.tentativasStart - 2; i++) await iniciar();
  const limite = await iniciar();
  assert.equal(limite.status, 429);
  assert.match((await limite.json()).error, /Muitas tentativas/);
  assert.equal((await iniciar(outra)).status, 502, 'o limite é por sessão: a outra pessoa segue livre (e recebe a recusa simulada)');
  mock.timers.tick(LIMITES.janelaStartMs + 1000);
  assert.equal((await iniciar()).status, 502, 'passada a janela, o limite zera');

  device = () => undefined;
  assert.equal((await iniciar()).status, 200);
  mock.timers.tick(6000);
  poll = () => new Response(JSON.stringify({ error: 'access_denied' }), { status: 200 });
  const negada = await (await api.chamar(token, 'POST', 'conexao/consultar', {})).json();
  assert.deepEqual(negada, { pending: false, error: 'A autorização foi negada no GitHub da Eicon.' });
  assert.equal((await api.chamar(token, 'POST', 'conexao/consultar', {})).status, 400, 'a tentativa encerrada não pode ser consultada de novo');

  assert.equal((await iniciar()).status, 200);
  mock.timers.tick(6000);
  poll = () => new Response(JSON.stringify({ error: 'slow_down', interval: 10 }), { status: 200 });
  assert.deepEqual(await (await api.chamar(token, 'POST', 'conexao/consultar', {})).json(), { pending: true, slowDown: true, error: null });
  mock.timers.tick(6000);
  poll = () => { throw new Error('não deveria consultar antes do novo intervalo'); };
  assert.equal((await (await api.chamar(token, 'POST', 'conexao/consultar', {})).json()).pending, true);

  mock.timers.tick(1000 * 1000);
  assert.match((await (await api.chamar(token, 'POST', 'conexao/consultar', {})).json()).error, /código expirou/);
});

test('troca de sessão durante a conexão: o código antigo não conecta a conta nova', async t => {
  mock.timers.enable({ apis: ['Date'], now: Date.now() });
  t.after(() => mock.timers.reset());
  let liberar;
  const ghe = criarGhe({ poll: () => new Promise(resolve => { liberar = () => resolve(new Response(JSON.stringify({ access_token: TOKEN_GITHUB }), { status: 200 })); }) });
  const api = await subir(t, ghe);
  const token = await api.entrar('ana');
  await api.chamar(token, 'POST', 'conexao/iniciar', {});
  mock.timers.tick(6000);
  const consulta = api.chamar(token, 'POST', 'conexao/consultar', {});
  for (let i = 0; i < 50 && !liberar; i++) await new Promise(resolve => setTimeout(resolve, 10));
  await api.chamar(token, 'POST', 'desconectar', {});
  liberar();
  const corpo = await (await consulta).json();
  assert.equal(corpo.pending, false);
  assert.match(corpo.error, /reiniciada/);
  assert.equal((await (await api.chamar(token, 'GET', 'status')).json()).conectado, false);
});

test('configuração por ambiente é validada e endereços do GHE só valem dentro da instância', () => {
  const padrao = lerConfig({});
  assert.deepEqual([padrao.host, padrao.api, padrao.chat], ['https://eicon.ghe.com', 'https://api.eicon.ghe.com', 'https://copilot-api.eicon.ghe.com']);
  const outra = lerConfig({ GHE_HOST: 'https://ghe.exemplo.com/', GHE_API: 'https://api.ghe.exemplo.com', GHE_CHAT: 'https://copilot.ghe.exemplo.com', GHE_CLIENT_ID: 'meu-id', GHE_SILENCIO_MS: '1500' });
  assert.equal(outra.host, 'https://ghe.exemplo.com');
  assert.equal(outra.clientId, 'meu-id');
  assert.equal(outra.silencioMs, 1500);
  for (const env of [{ GHE_HOST: 'http://eicon.ghe.com' }, { GHE_API: 'ftp://x' }, { GHE_CHAT: 'nao e url' }, { GHE_HOST: 'https://u:p@eicon.ghe.com' }]) {
    assert.throws(() => lerConfig(env), erro => erro instanceof ErroActo && erro.status === 503);
  }
  assert.equal(lerConfig({ GHE_HOST: 'http://localhost:9', GHE_PERMITIR_HTTP: '1' }).host, 'http://localhost:9');

  assert.equal(urlSegura('https://copilot-api.eicon.ghe.com/', padrao), 'https://copilot-api.eicon.ghe.com');
  assert.equal(urlSegura('https://api.eicon.ghe.com/v1', padrao), 'https://api.eicon.ghe.com/v1');
  for (const ruim of ['http://copilot-api.eicon.ghe.com', 'https://evil.example.com', 'https://eicon.ghe.com.evil.com', 'javascript:alert(1)', 'https://u:p@eicon.ghe.com/x', '', null, 42]) {
    assert.equal(urlSegura(ruim, padrao), null, String(ruim));
  }
  assert.equal(urlSegura('https://extra.exemplo.com/x', lerConfig({ GHE_HOSTS_PERMITIDOS: 'extra.exemplo.com' })), 'https://extra.exemplo.com/x');
});

test('funções puras: ocultação de segredos, pedido de chat, modelos e leitura do SSE', async () => {
  assert.equal(ocultar(`Authorization: Bearer abc.def ${TOKEN_GITHUB} github_pat_${'x'.repeat(30)} tid=1;exp=2 ok`), 'Authorization: [oculto] [oculto] [oculto] [oculto] ok');
  assert.equal(ocultar('segredo-sem-formato-123 aqui', ['segredo-sem-formato-123']), '[oculto] aqui');
  assert.equal(ocultar('curto', ['curto']), 'curto', 'valores muito curtos não são usados como máscara');

  const pedido = validarPedidoChat({ messages: [msg('system', 'a'), msg('user', 'CPF 123.456.789-09')], maxTokens: 999999, model: 'gpt-x' });
  assert.deepEqual(pedido.messages[1], msg('user', 'CPF «removido»'));
  assert.equal(pedido.maxTokens, LIMITES.maxTokens);
  assert.equal(validarPedidoChat({ messages: [msg('user', 'oi')] }).model, 'claude-sonnet-4.5');
  assert.equal(validarPedidoChat({ messages: [msg('user', 'oi')] }).maxTokens, null);
  assert.deepEqual(filtrarModelos({}), []);

  async function* pedacos() { yield codificador.encode('data: {"a":1}\n\nlixo\ndata: {"b'); yield codificador.encode('":2}\n\ndata: [DONE]\n\ndata: {"c":3}\n\n'); }
  const lidos = [];
  for await (const ev of lerSse(pedacos())) lidos.push(typeof ev === 'symbol' ? 'FIM' : ev);
  assert.deepEqual(lidos, [{ a: 1 }, { b: 2 }, 'FIM']);
});
