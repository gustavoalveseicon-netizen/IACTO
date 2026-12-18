import { StringDecoder } from 'node:string_decoder';
import { ErroActo } from '../acto.js';
import { ocultarPii, ocultarSegredos } from '../../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/isis.js';

// Rotas /api/inteligencia/isis/*: conexão com a conta GitHub Enterprise (Copilot da Eicon) de cada pessoa e chat em streaming.
//
// O token do GitHub e o token de sessão do Copilot ficam SOMENTE em memória, em `sessao.ghe` (propriedade não enumerável do
// objeto da sessão ACTO). Nunca vão para disco, para o navegador ou para o log. Quando a sessão ACTO acaba (logout, expiração
// ou reinício do servidor) a conexão some junto: é preciso conectar de novo.

const PREFIXO = '/api/inteligencia/isis/';
// Identificador público do aplicativo OAuth do Copilot (não é segredo); pode ser trocado por GHE_CLIENT_ID.
const CLIENT_ID_PADRAO = 'Iv1.b507a08c87ecfe98';
const MODELO_PADRAO = 'claude-sonnet-4.5';
// A API do Copilot recusa quem não se apresenta como um editor conhecido.
export const CABECALHOS_CLIENTE = {
  'User-Agent': 'GitHubCopilotChat/0.26.7',
  'Editor-Version': 'vscode/1.99.0',
  'Editor-Plugin-Version': 'copilot-chat/0.26.7',
};
const JSON_POST = { 'Content-Type': 'application/json', Accept: 'application/json' };

export const LIMITES = {
  mensagens: 40,
  caracteres: 600000,
  corpoBytes: 2 * 1024 * 1024,
  tentativasStart: 10,
  janelaStartMs: 15 * 60 * 1000,
  chatsSimultaneos: 3,
  maxTokens: 128000,
};

const FIM = Symbol('fim');

class ConfigIsisInvalida extends ErroActo {
  constructor(nome) {
    super(`A Ísis não está configurada corretamente neste servidor (${nome}). Avise quem administra o IACTO.`, 503);
  }
}

function urlDeConfig(valor, nome, permitirHttp) {
  let url;
  try { url = new URL(valor); } catch { throw new ConfigIsisInvalida(nome); }
  const protocoloOk = url.protocol === 'https:' || (permitirHttp && url.protocol === 'http:');
  if (!protocoloOk || url.username || url.password || url.search || url.hash) throw new ConfigIsisInvalida(nome);
  return url.href.replace(/\/+$/, '');
}

const positivo = (valor, padrao) => (Number.isFinite(Number(valor)) && Number(valor) > 0 ? Number(valor) : padrao);

// Lê e valida a configuração a cada chamada: GHE_HOST, GHE_API e GHE_CHAT têm de ser https (http só com GHE_PERMITIR_HTTP=1).
export function lerConfig(env = process.env) {
  const permitirHttp = env.GHE_PERMITIR_HTTP === '1';
  const extras = String(env.GHE_HOSTS_PERMITIDOS || '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean);
  return {
    host: urlDeConfig(env.GHE_HOST || 'https://eicon.ghe.com', 'GHE_HOST', permitirHttp),
    api: urlDeConfig(env.GHE_API || 'https://api.eicon.ghe.com', 'GHE_API', permitirHttp),
    chat: urlDeConfig(env.GHE_CHAT || 'https://copilot-api.eicon.ghe.com', 'GHE_CHAT', permitirHttp),
    clientId: String(env.GHE_CLIENT_ID || CLIENT_ID_PADRAO),
    permitirHttp,
    extras,
    silencioMs: positivo(env.GHE_SILENCIO_MS, 60000),
    tetoMs: positivo(env.GHE_TETO_MS, 600000),
    timeoutMs: positivo(env.GHE_TIMEOUT_MS, 20000),
  };
}

// Endereço vindo do próprio GHE (verification_uri, endpoints.api) que recebe credencial ou vira link: só https (ou http
// quando a instância configurada é http) e só em hosts da própria instância — um valor exótico é descartado, não obedecido.
export function urlSegura(valor, cfg) {
  if (typeof valor !== 'string' || !valor) return null;
  let url;
  try { url = new URL(valor); } catch { return null; }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && cfg.permitirHttp)) return null;
  if (url.username || url.password) return null;
  const bases = [cfg.host, cfg.api, cfg.chat].map(u => new URL(u).hostname.toLowerCase()).concat(cfg.extras);
  const host = url.hostname.toLowerCase();
  return bases.some(base => host === base || host.endsWith(`.${base}`)) ? url.href.replace(/\/+$/, '') : null;
}

// Todo texto vindo do GHE que chega à tela passa por aqui: o corpo de erro de um proxy é o lugar clássico onde um
// cabeçalho de autorização reaparece. `segredos` são os tokens desta sessão, removidos mesmo sem formato reconhecível.
export function ocultar(texto, segredos = []) {
  let limpo = String(texto ?? '').replace(/\b(?:Bearer\s+\S+|gh[uposr]_[A-Za-z0-9]+|github_pat_[A-Za-z0-9_]+|tid=\S+)/g, '[oculto]');
  for (const segredo of segredos) if (segredo && String(segredo).length >= 8) limpo = limpo.split(String(segredo)).join('[oculto]');
  return limpo;
}

function novoEstado(anterior) {
  return {
    tokenConta: null, login: '', copilot: null, troca: null, pendente: null,
    geracao: (anterior?.geracao || 0) + 1,
    starts: anterior?.starts || [],
    ativos: anterior?.ativos || 0,
  };
}

export function estadoGhe(sessao) {
  if (!sessao.ghe) Object.defineProperty(sessao, 'ghe', { value: novoEstado(), writable: true, configurable: true, enumerable: false });
  return sessao.ghe;
}

const segredosDe = estado => [estado.tokenConta, estado.copilot?.token, estado.pendente?.deviceCode];

async function chamarGhe(fetchImpl, url, { signal, timeoutMs, ...opcoes } = {}, segredos = []) {
  const limite = AbortSignal.timeout(timeoutMs || 20000);
  const sinal = signal ? AbortSignal.any([signal, limite]) : limite;
  let r;
  try {
    r = await fetchImpl(url, { ...opcoes, redirect: 'error', signal: sinal });
  } catch (e) {
    if (signal?.aborted) throw e;
    if (limite.aborted) throw new ErroActo('O GitHub da Eicon não respondeu a tempo. Tente de novo.', 504);
    throw new ErroActo(`Não consegui falar com o GitHub da Eicon: ${ocultar(e?.cause?.code || e?.message || 'falha de rede', segredos)}`, 502);
  }
  let bruto = '';
  try { bruto = await r.text(); } catch { /* corpo ilegível: segue sem ele */ }
  let d;
  try { d = JSON.parse(bruto); } catch { d = {}; }
  return { r, d: d && typeof d === 'object' ? d : {}, bruto };
}

async function lerJsonGrande(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new ErroActo('A requisição deve conter JSON.', 415);
  if (Number(req.headers['content-length']) > LIMITES.corpoBytes) throw new ErroActo('Requisição muito grande.', 413);
  const partes = [];
  let total = 0;
  for await (const parte of req) {
    total += parte.length;
    if (total > LIMITES.corpoBytes) throw new ErroActo('Requisição muito grande.', 413);
    partes.push(parte);
  }
  try {
    const dados = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('objeto esperado');
    return dados;
  } catch {
    throw new ErroActo('JSON inválido.', 400);
  }
}

// Valida o pedido de chat e já remove CPF, e-mail e segredos do texto: a tela e a pergunta seguem para um provedor externo.
export function validarPedidoChat(corpo) {
  const msgs = Array.isArray(corpo?.messages) ? corpo.messages : null;
  if (!msgs || !msgs.length) throw new ErroActo('Campo "messages" é obrigatório.', 400);
  if (msgs.length > LIMITES.mensagens) throw new ErroActo(`A conversa passou de ${LIMITES.mensagens} mensagens. Comece uma nova.`, 400);
  const messages = [];
  let caracteres = 0;
  for (const m of msgs) {
    const role = ['system', 'user', 'assistant'].includes(m?.role) ? m.role : null;
    const texto = typeof m?.content === 'string' ? m.content : '';
    if (!role || !texto) throw new ErroActo('Cada mensagem precisa de "role" (system/user/assistant) e "content" em texto.', 400);
    caracteres += texto.length;
    messages.push({ role, content: ocultarSegredos(ocultarPii(texto)) });
  }
  if (caracteres > LIMITES.caracteres) {
    throw new ErroActo(`O pedido tem ${Math.round(caracteres / 1000)} mil caracteres e passa do limite de ${Math.round(LIMITES.caracteres / 1000)} mil. Pergunte algo mais específico.`, 413);
  }
  if (messages[messages.length - 1].role !== 'user') throw new ErroActo('A última mensagem da conversa precisa ser sua.', 400);
  const model = typeof corpo.model === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(corpo.model) ? corpo.model : MODELO_PADRAO;
  const maxTokens = Number(corpo.maxTokens) > 0 ? Math.min(Math.floor(Number(corpo.maxTokens)), LIMITES.maxTokens) : null;
  return { messages, model, maxTokens };
}

// Só modelos de conversa que o GHE realmente atende em /chat/completions e que ele mesmo oferece para escolha humana.
export function filtrarModelos(dados) {
  return (Array.isArray(dados?.data) ? dados.data : [])
    .filter(m => m && typeof m.id === 'string' && m.id && m.capabilities?.type === 'chat')
    .filter(m => !Array.isArray(m.supported_endpoints) || m.supported_endpoints.includes('/chat/completions'))
    .filter(m => m.model_picker_enabled !== false)
    .map(m => {
      const limites = m.capabilities?.limits || {};
      return { id: m.id, nome: String(m.name || m.id), entrada: limites.max_prompt_tokens || 0, saida: limites.max_output_tokens || 0 };
    });
}

// Entrega um objeto por linha `data:` do SSE do GHE (FIM no [DONE]). O resto de uma linha partida fica no buffer, e o
// StringDecoder segura os bytes de um caractere multibyte partido entre dois pedaços da rede.
export async function* lerSse(corpo, aoPedaco) {
  const decodificador = new StringDecoder('utf8');
  let buffer = '';
  for await (const pedaco of corpo) {
    if (aoPedaco) aoPedaco();
    buffer += decodificador.write(Buffer.from(pedaco));
    let corte;
    while ((corte = buffer.indexOf('\n')) >= 0) {
      const linha = buffer.slice(0, corte).trim();
      buffer = buffer.slice(corte + 1);
      if (!linha.startsWith('data:')) continue;
      const carga = linha.slice(5).trim();
      if (carga === '[DONE]') { yield FIM; return; }
      try { yield JSON.parse(carga); } catch { /* linha de controle */ }
    }
  }
}

const evento = objeto => `data: ${JSON.stringify(objeto)}\n\n`;

function exigirConexao(estado) {
  // 409 e não 401: o 401 é da sessão ACTO e faria o módulo inteiro pedir login de novo.
  if (!estado.tokenConta) throw new ErroActo('Conecte sua conta do GitHub da Eicon primeiro.', 409);
  return estado.tokenConta;
}

// Troca o token da conta pelo token de sessão do Copilot (e descobre o endereço do chat), com cache em memória e uma
// única troca em voo por sessão.
async function obterCopilot({ cfg, f, estado, agora }, signal) {
  const tokenConta = exigirConexao(estado);
  const cache = estado.copilot;
  if (cache && agora < cache.expiraEm - 60000) return cache;
  if (estado.troca) return estado.troca;
  const geracao = estado.geracao;
  const promessa = (async () => {
    const { r, d } = await chamarGhe(f, `${cfg.api}/copilot_internal/v2/token`, {
      headers: { Authorization: `token ${tokenConta}`, Accept: 'application/json', ...CABECALHOS_CLIENTE },
      timeoutMs: cfg.timeoutMs, signal,
    }, [tokenConta]);
    if (estado.geracao !== geracao) throw new ErroActo('A conexão com o GitHub da Eicon mudou. Tente de novo.', 409);
    if (r.status === 401 || r.status === 403) {
      estado.tokenConta = null; estado.login = ''; estado.copilot = null;
      throw new ErroActo('Sua conexão com o Copilot da Eicon expirou ou foi revogada. Conecte novamente.', 409);
    }
    if (!r.ok || typeof d.token !== 'string' || !d.token) {
      throw new ErroActo(ocultar(d.message || `A Eicon recusou a troca de token (HTTP ${r.status}).`, [tokenConta]), 502);
    }
    if (d.chat_enabled === false) {
      throw new ErroActo('Sua conta do GitHub da Eicon não tem o chat do Copilot habilitado. Peça a liberação a quem administra as licenças.', 403);
    }
    estado.copilot = {
      token: d.token,
      api: urlSegura(d.endpoints?.api, cfg) || cfg.chat,
      expiraEm: d.expires_at ? d.expires_at * 1000 : agora + 20 * 60000,
    };
    return estado.copilot;
  })().finally(() => { if (estado.troca === promessa) estado.troca = null; });
  estado.troca = promessa;
  return promessa;
}

const ACOES = {
  'GET status': ({ res, enviar, cfg, estado }) => {
    enviar(res, 200, { conectado: Boolean(estado.tokenConta), login: estado.login, host: cfg.host });
  },

  async 'POST conexao/iniciar'({ res, enviar, cfg, f, estado, agora }) {
    estado.starts = estado.starts.filter(t => agora - t < LIMITES.janelaStartMs);
    if (estado.starts.length >= LIMITES.tentativasStart) throw new ErroActo('Muitas tentativas de conexão. Aguarde alguns minutos.', 429);
    estado.starts.push(agora);
    const geracao = estado.geracao;
    const { r, d } = await chamarGhe(f, `${cfg.host}/login/device/code`, {
      method: 'POST', headers: JSON_POST, timeoutMs: cfg.timeoutMs,
      body: JSON.stringify({ client_id: cfg.clientId, scope: 'read:user' }),
    });
    if (!r.ok || typeof d.device_code !== 'string' || typeof d.user_code !== 'string' || !d.device_code || !d.user_code) {
      throw new ErroActo(ocultar(d.error_description || d.error || `GHE HTTP ${r.status}`), 502);
    }
    if (estado.geracao !== geracao) throw new ErroActo('A conexão foi reiniciada. Tente de novo.', 409);
    const intervalo = Math.min(Math.max(Number(d.interval) || 5, 5), 60);
    const expiraEm = Math.min(Math.max(Number(d.expires_in) || 900, 30), 900);
    // O device_code fica só aqui: quem chama recebe apenas o código para digitar no GitHub.
    estado.pendente = { deviceCode: d.device_code, expiraEm: agora + expiraEm * 1000, intervalo, proxima: agora + intervalo * 1000, emVoo: false };
    enviar(res, 200, {
      user_code: d.user_code.slice(0, 32),
      verification_uri: urlSegura(d.verification_uri, cfg) || `${cfg.host}/login/device`,
      interval: intervalo,
      expires_in: expiraEm,
    });
  },

  async 'POST conexao/consultar'({ res, enviar, cfg, f, estado, agora }) {
    const pendente = estado.pendente;
    if (!pendente) throw new ErroActo('Nenhuma conexão em andamento. Clique em “Conectar minha conta” para gerar um código.', 400);
    if (agora >= pendente.expiraEm) {
      estado.pendente = null;
      return enviar(res, 200, { pending: false, error: 'O código expirou. Clique em “Conectar minha conta” para gerar outro.' });
    }
    // Consultar mais rápido que o intervalo faz o GitHub responder slow_down: aqui o ritmo é garantido.
    if (pendente.emVoo || agora < pendente.proxima) return enviar(res, 200, { pending: true, slowDown: false, error: null });
    pendente.emVoo = true;
    const geracao = estado.geracao;
    const reiniciada = () => enviar(res, 200, { pending: false, error: 'A conexão foi reiniciada. Clique em “Conectar minha conta” de novo.' });
    let resposta;
    try {
      resposta = await chamarGhe(f, `${cfg.host}/login/oauth/access_token`, {
        method: 'POST', headers: JSON_POST, timeoutMs: cfg.timeoutMs,
        body: JSON.stringify({ client_id: cfg.clientId, device_code: pendente.deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }),
      }, [pendente.deviceCode]);
    } finally { pendente.emVoo = false; }
    const { d } = resposta;
    if (estado.pendente !== pendente || estado.geracao !== geracao) return reiniciada();

    if (typeof d.access_token === 'string' && d.access_token.length >= 8 && d.access_token.length <= 1000) {
      const token = d.access_token;
      let login = '';
      try {
        const usuario = await chamarGhe(f, `${cfg.api}/user`, {
          headers: { Authorization: `token ${token}`, Accept: 'application/json', ...CABECALHOS_CLIENTE }, timeoutMs: cfg.timeoutMs,
        }, [token]);
        if (typeof usuario.d.login === 'string') login = usuario.d.login.slice(0, 80);
      } catch { /* o login é enfeite: a conexão vale sem ele */ }
      if (estado.pendente !== pendente || estado.geracao !== geracao) return reiniciada();
      Object.assign(estado, novoEstado(estado), { tokenConta: token, login });
      return enviar(res, 200, { ok: true, login });
    }

    if (d.error === 'authorization_pending' || d.error === 'slow_down') {
      const lento = d.error === 'slow_down';
      pendente.intervalo = Math.min(Math.max(Number(d.interval) || (lento ? pendente.intervalo + 5 : pendente.intervalo), 5), 60);
      pendente.proxima = agora + pendente.intervalo * 1000;
      return enviar(res, 200, { pending: true, slowDown: lento, error: null });
    }
    estado.pendente = null;
    const motivos = {
      expired_token: 'O código expirou. Clique em “Conectar minha conta” para gerar outro.',
      access_denied: 'A autorização foi negada no GitHub da Eicon.',
    };
    enviar(res, 200, { pending: false, error: motivos[d.error] || ocultar(d.error_description || d.error || 'A autorização falhou. Tente de novo.', [pendente.deviceCode]) });
  },

  'POST desconectar'({ res, enviar, estado }) {
    // No mesmo objeto: respostas em andamento ainda o referenciam e a nova geração as invalida.
    Object.assign(estado, novoEstado(estado));
    enviar(res, 200, { ok: true });
  },

  async 'GET modelos'(ctx) {
    const { res, enviar, cfg, f, estado } = ctx;
    const copilot = await obterCopilot(ctx);
    const { r, d } = await chamarGhe(f, `${copilot.api}/models`, {
      headers: { Authorization: `Bearer ${copilot.token}`, ...CABECALHOS_CLIENTE, 'Copilot-Integration-Id': 'vscode-chat' },
      timeoutMs: cfg.timeoutMs,
    }, segredosDe(estado));
    if (!r.ok) throw new ErroActo(`A Eicon recusou a lista de modelos (HTTP ${r.status}).`, 502);
    enviar(res, 200, { modelos: filtrarModelos(d) });
  },

  async 'POST chat'(ctx) {
    const { req, estado } = ctx;
    const pedido = validarPedidoChat(await lerJsonGrande(req));
    exigirConexao(estado);
    if (estado.ativos >= LIMITES.chatsSimultaneos) throw new ErroActo('Há respostas demais em andamento nesta sessão. Espere uma terminar.', 429);
    estado.ativos++;
    try { await conversar(ctx, pedido); } finally { estado.ativos--; }
  },
};

// Abre a chamada de chat sem ler o corpo: quem lê é o laço do SSE.
async function abrirStream({ f, estado }, copilot, ctrl, corpo) {
  try {
    return await f(`${copilot.api}/chat/completions`, {
      method: 'POST', redirect: 'error', signal: ctrl.signal, body: corpo,
      headers: { Authorization: `Bearer ${copilot.token}`, 'Content-Type': 'application/json', ...CABECALHOS_CLIENTE, 'Copilot-Integration-Id': 'vscode-chat', 'Openai-Intent': 'conversation-panel' },
    });
  } catch (e) {
    if (ctrl.signal.aborted) throw e;
    throw new ErroActo(`Não consegui falar com o Copilot da Eicon: ${ocultar(e?.cause?.code || e?.message || 'falha de rede', segredosDe(estado))}`, 502);
  }
}

// O stream só começa depois de o GHE aceitar o pedido: erro de verdade (401, 413, 429) ainda vai como JSON com o status certo.
// Depois do 200 o erro só pode chegar como evento `{erro}`, e o fim limpo só existe com o marcador `{fim}`.
async function conversar(ctx, { messages, model, maxTokens }) {
  const { res, enviar, cfg, estado } = ctx;
  const ctrl = new AbortController();
  let motivo = null;
  let ocioso = null;
  const abortar = qual => { if (!motivo) { motivo = qual; ctrl.abort(); } };
  const armar = () => { clearTimeout(ocioso); ocioso = setTimeout(() => abortar('silencio'), cfg.silencioMs); };
  const total = setTimeout(() => abortar('teto'), cfg.tetoMs);
  const parar = () => { clearTimeout(ocioso); clearTimeout(total); };
  // Fechar a aba tem de abortar a chamada ao GHE: senão a geração segue consumindo a licença da pessoa para ninguém.
  const aoFechar = () => { if (!res.writableEnded) abortar('cliente'); };
  res.once('close', aoFechar);
  const frase = () => (motivo === 'silencio'
    ? `O Copilot da Eicon ficou ${Math.round(cfg.silencioMs / 1000)}s sem enviar nada e a resposta foi interrompida. Tente de novo; se repetir, escolha outro modelo.`
    : `A resposta passou de ${Math.round(cfg.tetoMs / 60000)} minutos e foi interrompida. Pergunte algo mais específico.`);
  const corpo = JSON.stringify({ model, messages, temperature: 0, stream: true, ...(maxTokens ? { max_tokens: maxTokens } : {}) });

  try {
    armar();
    let copilot = await obterCopilot(ctx, ctrl.signal);
    let resposta = await abrirStream(ctx, copilot, ctrl, corpo);
    if (resposta.status === 401 || resposta.status === 403) {
      try { await resposta.body?.cancel(); } catch { /* já fechado */ }
      estado.copilot = null;
      copilot = await obterCopilot(ctx, ctrl.signal);
      resposta = await abrirStream(ctx, copilot, ctrl, corpo);
    }
    if (!resposta.ok) {
      const bruto = await resposta.text().catch(() => '');
      let d; try { d = JSON.parse(bruto); } catch { d = {}; }
      const detalhe = d?.error?.message || (typeof d?.error === 'string' ? d.error : '') || d?.message || bruto.trim().slice(0, 200) || `HTTP ${resposta.status}`;
      throw new ErroActo(`Copilot da Eicon: ${ocultar(detalhe, segredosDe(estado))}`, [413, 429].includes(resposta.status) ? resposta.status : 502);
    }
    if (!resposta.body) throw new ErroActo('O Copilot da Eicon respondeu sem conteúdo.', 502);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Content-Type-Options': 'nosniff',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    armar();

    let cortado = false;
    let terminou = false;
    let uso = {};
    try {
      for await (const ev of lerSse(resposta.body, armar)) {
        if (ev === FIM) { terminou = true; break; }
        const escolha = ev?.choices?.[0] || {};
        const parte = escolha.delta?.content;
        if (typeof parte === 'string' && parte) res.write(evento({ t: ocultar(parte, segredosDe(estado)) }));
        if (escolha.finish_reason) { terminou = true; cortado = escolha.finish_reason === 'length'; }
        if (ev?.usage) uso = ev.usage;
      }
      if (terminou) {
        res.write(evento({ fim: true, cortado, usage: { entrada: uso.prompt_tokens || 0, saida: uso.completion_tokens || 0 } }));
        res.write('data: [DONE]\n\n');
      } else {
        res.write(evento({ erro: 'O Copilot da Eicon encerrou a resposta antes de terminar. Tente de novo.' }));
      }
    } catch (e) {
      if (motivo !== 'cliente') {
        res.write(evento({ erro: motivo ? frase() : `A conexão com o Copilot da Eicon caiu: ${ocultar(e?.message || 'falha de rede', segredosDe(estado))}` }));
      }
    } finally {
      res.end();
    }
  } catch (e) {
    if (motivo === 'cliente') return;
    if (res.headersSent) { res.end(); return; }
    if (motivo) return enviar(res, 504, { error: frase() });
    throw e;
  } finally {
    parar();
    res.off('close', aoFechar);
  }
}

// `fetchImpl`, `env` e `agora` existem para teste; em produção valem o fetch global, process.env e o relógio.
export function criarTratadorIsis({ fetchImpl, env, agora = () => Date.now() } = {}) {
  return async function tratarIsis(ctx) {
    const { req, url } = ctx;
    if (!url.pathname.startsWith(PREFIXO)) return false;
    const acao = ACOES[`${req.method} ${url.pathname.slice(PREFIXO.length)}`];
    if (!acao) return false;
    const cfg = lerConfig(env || process.env);
    await acao({ ...ctx, cfg, f: fetchImpl || globalThis.fetch, estado: estadoGhe(ctx.sessao), agora: agora() });
    return true;
  };
}

export const tratarIsis = criarTratadorIsis();
