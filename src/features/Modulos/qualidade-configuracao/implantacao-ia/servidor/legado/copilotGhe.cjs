'use strict';
// Conexão da Ísis com o Copilot corporativo: logon por código, modelos e chat em streaming (/api/siga/ghe/*).
// Trecho portado do servidor do IACTO (Monitoração de API). As dependências chegam por parâmetro.
module.exports = function montar(deps) {
  const { app, authGhe, usuarioSiga, lerTokenGhe, salvarTokenGhe, removerTokenGhe, addLog, diag, COPILOT_CLIENT_ID } = deps;

  const crypto = require('crypto');
  const { StringDecoder } = require('string_decoder');

// ── Copilot da Eicon (GitHub Enterprise) ──────────────────────────
// Transporte de IA em que o cérebro é o Copilot do GHE da empresa e a licença
// é a do PRÓPRIO usuário — não uma chave da organização no Painel
// Administrativo. Nasceu para o "Criar Fluxo com IA Externa" do Editor, que
// antes fazia o usuário copiar o pedido, colar no chat em outra aba e trazer a
// resposta na mão: embutir a tela do chat é impossível (`x-frame-options:
// deny`), mas a API por trás dela aceita chamada de servidor.
//
// Medido contra o GHE da Eicon em 08/2026, não deduzido de documentação:
//   POST eicon.ghe.com/login/device/code ................. 200 (device flow OK)
//   GET  api.eicon.ghe.com/copilot_internal/v2/token ..... 200, chat_enabled
//   POST copilot-api.eicon.ghe.com/chat/completions ...... 200
// O endpoint do chat NÃO é fixo: vem em `endpoints.api` da troca de token, e é
// de lá que ele é lido — cravar o host faria a integração quebrar calada no dia
// em que a instância mudar de nome.
const GHE_HOST = process.env.GHE_HOST || 'https://eicon.ghe.com';
const GHE_API  = process.env.GHE_API  || 'https://api.eicon.ghe.com';
// Só é usado quando o `endpoints.api` da troca de token falta ou é recusado.
// Configurável junto com GHE_HOST/GHE_API: cravado, ele apontaria para a
// instância antiga depois de uma troca de instância pelo .env — e faria o
// teste, que não deveria depender de rede, sair para o host real da Eicon.
const GHE_CHAT_PADRAO = process.env.GHE_CHAT || 'https://copilot-api.eicon.ghe.com';

// Cabeçalhos que identificam o cliente. A API do Copilot recusa quem não se
// apresenta como um editor conhecido.
const GHE_UA = {
  'User-Agent': 'GitHubCopilotChat/0.26.7',
  'Editor-Version': 'vscode/1.99.0',
  'Editor-Plugin-Version': 'copilot-chat/0.26.7',
};

// Sessão do Copilot por usuário: o token de troca dura ~30 min, e refazer a
// troca a cada mensagem somaria uma ida ao GHE em toda tecla enviada.
const gheSessoes = new Map();   // usuario -> { token, api, expiraEm, ghHash }
const gheTrocas = new Map();    // usuario -> Promise da troca em curso
const GHE_MAX_SESSOES = Math.max(2, Number(process.env.GHE_MAX_SESSOES) || 100);

// Todo texto vindo do GHE que chega à tela ou ao log passa por aqui. O corpo de
// erro de um proxy é o lugar clássico onde um cabeçalho de autorização
// reaparece por acidente — e daí iria direto para o navegador do usuário.
function gheOcultar(texto) {
  return String(texto).replace(
    /\b(?:Bearer\s+\S+|gh[uposr]_[A-Za-z0-9]+|github_pat_[A-Za-z0-9_]+|tid=\S+)/g, '[oculto]');
}

// Identidade estável de quem está chamando. Sem ela o token de um usuário
// poderia ser lido em nome de outro: a chave do cofre É o usuário.

// A tela do Editor manda no header Authorization o token do ACTO: a chave
// `siga_token` do localStorage guarda ISSO, não a sessão do hub (ver o aviso em
// public/siga-report.js, que documenta a mesma armadilha). Esse token verifica
// com o MESMO JWT_SECRET, então não é rejeitado por assinatura — só não tem
// `type:'siga'`, e preferir o header derrubava a conexão com "Token inválido".
//
// O cofre é endereçado pelo usuário do SIGA, então a sessão do hub é a fonte de
// verdade da identidade. O header continua valendo quando de fato carrega uma
// sessão SIGA (é assim que outras telas chamam), e o cookie cobre o resto.

// Só para log: identifica o token sem revelá-lo (ver skill siga-segredos).
const digestCurto = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 12);

// O endereço do chat vem do PRÓPRIO GHE (`endpoints.api`) e recebe o Bearer da
// sessão. Se um dia vier um esquema exótico (`file:`, `javascript:`), mandar
// credencial para lá seria obedecer sem conferir. Só http(s) passa — e `http:`
// apenas quando a própria instância configurada é `http:`, senão um
// `endpoints.api` em texto claro rebaixaria o Bearer de uma instância https.
const GHE_ACEITA_HTTP = /^http:/i.test(GHE_API);
function gheUrlSegura(u) {
  if (typeof u !== 'string' || !u) return null;
  try {
    const p = new URL(u);
    if (p.protocol === 'https:') return u;
    return (p.protocol === 'http:' && GHE_ACEITA_HTTP) ? u : null;
  } catch { return null; }
}

async function gheJson(url, opcoes, timeoutMs) {
  const r = await fetch(url, { ...(opcoes || {}), signal: AbortSignal.timeout(timeoutMs || 20000) });
  const bruto = await r.text();
  let d; try { d = JSON.parse(bruto); } catch { d = {}; }
  return { r, d, bruto };
}

// Medido contra o GHE de produção (08/2026, claude-sonnet-4.5): uma resposta de
// 7.428 tokens de saída levou 83,7 s com `stream:false` — 83,7 s de silêncio
// absoluto na conexão. O `proxy_read_timeout` de 120 s do nginx conta o intervalo
// ENTRE leituras, não o total, então qualquer resposta um pouco maior morria.
// Com `stream:true` o primeiro byte chegou em 2,7 s e o maior silêncio entre
// pedaços foi de 2,7 s: o teto deixa de ser o tamanho da resposta e passa a ser
// o tempo que o modelo fica MUDO, que é o que de fato indica travamento.
const GHE_SILENCIO_MS = Number(process.env.GHE_SILENCIO_MS) || 60000;
const GHE_TETO_MS = Number(process.env.GHE_TETO_MS) || 600000;
// Até quando ainda vale repetir a chamada depois de um 401, contando do início.
// Enquanto nada foi escrito, o relógio do nginx (`proxy_read_timeout` do
// `location /`) não zera, então o que sobra — troca de token (20s de teto) mais
// uma segunda tentativa até o silêncio estourar — tem de caber nele.
const GHE_NGINX_MS = Number(process.env.GHE_NGINX_MS) || 120000;
// Derivado dos dois acima; o override por env existe só para o harness de teste,
// onde a derivação cairia no piso e não daria para isolar este caminho.
const GHE_RETRY_ATE_MS = Number(process.env.GHE_RETRY_ATE_MS)
  || Math.max(2000, GHE_NGINX_MS - GHE_SILENCIO_MS - 25000);

// Traduz o motivo do aborto para uma frase que o usuário possa agir. Sem isto o
// que chega à tela é a marca interna ('ghe:silencio'), que não explica nada.
function gheFraseMotivo(e) {
  if (!e || !e.gheMotivo) return null;
  if (e.gheMotivo === 'silencio') {
    return `O Copilot da Eicon ficou ${Math.round(GHE_SILENCIO_MS / 1000)}s sem enviar nada e a `
      + 'resposta foi interrompida. Tente de novo; se repetir, escolha outro modelo.';
  }
  if (e.gheMotivo === 'teto') {
    return `A resposta passou de ${Math.round(GHE_TETO_MS / 60000)} minutos e foi interrompida. `
      + 'Peça o fluxo em partes menores.';
  }
  return null;   // 'cliente': ninguém para receber
}

/**
 * Abre a chamada de chat em modo streaming e devolve a resposta ainda aberta,
 * com um relógio de inatividade que o chamador reinicia a cada pedaço.
 */
async function gheAbrirStream(url, opcoes, tetoMs) {
  const ctrl = new AbortController();
  // `ctrl.abort(motivo)` faz o consumidor receber O MOTIVO, e não um
  // `AbortError`: checar `e.name` aqui não funcionaria. A marca própria
  // sobrevive ao caminho e ainda distingue silêncio de teto de aba fechada.
  const parar1 = (qual) => Object.assign(new Error('ghe:' + qual), { gheMotivo: qual });
  let ocioso = null;
  const armar = () => { ocioso = setTimeout(() => ctrl.abort(parar1('silencio')), GHE_SILENCIO_MS); };
  const total = setTimeout(() => ctrl.abort(parar1('teto')), tetoMs || GHE_TETO_MS);
  armar();
  const parar = () => { clearTimeout(ocioso); clearTimeout(total); };
  const respirar = () => { clearTimeout(ocioso); armar(); };
  const desistir = () => ctrl.abort(parar1('cliente'));
  try {
    const r = await fetch(url, { ...(opcoes || {}), signal: ctrl.signal });
    return { r, respirar, parar, desistir };
  } catch (e) { parar(); throw e; }
}

/**
 * Lê um corpo `text/event-stream` e entrega um objeto por linha `data:`.
 * Um pedaço da rede pode partir no meio de uma linha, então o resto fica no
 * buffer até o `\n` chegar — sem isso o JSON.parse falharia em resposta longa,
 * justamente o caso que este código existe para atender.
 */
async function* gheLerSSE(corpo, respirar) {
  // `StringDecoder` segura os bytes de um caractere multibyte partido entre dois
  // pedaços da rede. Com `Buffer.toString('utf8')` por pedaço, "AVANÇAR" chegava
  // "AVAN\uFFFD\uFFFDAR" — cada metade do Ç virava um caractere de substituição.
  const decodificador = new StringDecoder('utf8');
  let buf = '';
  for await (const pedaco of corpo) {
    if (respirar) respirar();
    buf += decodificador.write(Buffer.from(pedaco));
    let corte;
    while ((corte = buf.indexOf('\n')) >= 0) {
      const linha = buf.slice(0, corte).trim();
      buf = buf.slice(corte + 1);
      if (!linha.startsWith('data:')) continue;
      const carga = linha.slice(5).trim();
      if (carga === '[DONE]') return;
      try { yield JSON.parse(carga); } catch { /* linha de controle */ }
    }
  }
}

// Troca o token da conta (ghu_) pelo token de sessão do Copilot e descobre o
// endereço do chat. Cacheado por usuário; `ghHash` invalida o cache quando a
// pessoa reconecta com outra conta.
// `timeoutMs` faz a troca de token entrar no MESMO orçamento da chamada que a
// pediu. Sem isso ela cai no default de 20s por fora da conta, e o caminho do
// retry (troca fria + chat + troca nova) passa dos 120s do nginx.
async function gheSessao(usuario, tokenConta, timeoutMs) {
  const agora = Date.now();
  const cache = gheSessoes.get(usuario);
  const hash = digestCurto(tokenConta);
  if (cache && cache.ghHash === hash && agora < cache.expiraEm - 60000) return cache;

  // Guarda de reentrada: duas abas do mesmo usuário com o cache frio fariam duas
  // trocas de token ao mesmo tempo, e no caminho do 401 uma apagaria a sessão
  // que a outra acabou de gravar. Quem chegar durante a troca em curso espera a
  // MESMA promessa.
  const emVoo = gheTrocas.get(usuario);
  if (emVoo) return emVoo;
  const p = gheTrocarToken(usuario, tokenConta, hash, agora, timeoutMs)
    // Guarda de identidade: uma troca antiga que termine depois de um logout ou
    // de uma reconexão apagaria a promessa NOVA se deletasse a chave às cegas.
    .finally(() => { if (gheTrocas.get(usuario) === p) gheTrocas.delete(usuario); });
  gheTrocas.set(usuario, p);
  return p;
}

async function gheTrocarToken(usuario, tokenConta, hash, agora, timeoutMs) {
  const { r, d } = await gheJson(GHE_API + '/copilot_internal/v2/token', {
    headers: { Authorization: 'token ' + tokenConta, Accept: 'application/json', ...GHE_UA },
  }, timeoutMs);
  if (r.status === 401 || r.status === 403) {
    const e = new Error('Sua conexão com o Copilot da Eicon expirou ou foi revogada. Conecte novamente.');
    e.status = 401; throw e;
  }
  if (!r.ok || !d.token) {
    const e = new Error(gheOcultar(d.message || `A Eicon recusou a troca de token (HTTP ${r.status}).`));
    e.status = 502; throw e;
  }
  if (d.chat_enabled === false) {
    const e = new Error('Sua conta do GitHub da Eicon não tem o chat do Copilot habilitado. '
      + 'Peça a liberação a quem administra as licenças.');
    e.status = 403; throw e;
  }
  const sessao = {
    token: d.token,
    api: gheUrlSegura(d.endpoints && d.endpoints.api) || GHE_CHAT_PADRAO,
    expiraEm: d.expires_at ? d.expires_at * 1000 : agora + 20 * 60000,
    ghHash: hash,
  };
  gheSessoes.set(usuario, sessao);
  ghePodarSessoes();
  return sessao;
}

// Poda igual à do `_gheStarts`: o mapa só perde entrada no logout, então a
// sessão de quem conectou uma vez e nunca mais voltou ficaria para sempre.
function ghePodarSessoes() {
  if (gheSessoes.size <= GHE_MAX_SESSOES) return;
  const agora = Date.now();
  for (const [u, s] of gheSessoes) if (!s || s.expiraEm <= agora) gheSessoes.delete(u);
  // Se ainda estourar (todas válidas), sai a mais próxima de vencer: é a que
  // custa menos para refazer.
  while (gheSessoes.size > GHE_MAX_SESSOES) {
    let alvo = null, menor = Infinity;
    for (const [u, s] of gheSessoes) if (s.expiraEm < menor) { menor = s.expiraEm; alvo = u; }
    if (alvo === null) break;
    gheSessoes.delete(alvo);
  }
}

// Freio do logon, por USUÁRIO. Reusar `loginRateLimit` seria mais curto e
// estaria errado: o balde dele é por IP e compartilhado com o login do SIGA —
// quem insistisse no logon do Copilot ficaria sem conseguir entrar no próprio
// sistema, e num escritório atrás de um NAT derrubaria o login dos colegas
// junto.
const _gheStarts = new Map();
function gheStartLimite(req, res, next) {
  const u = usuarioSiga(req);
  const agora = Date.now();
  const tent = (_gheStarts.get(u) || []).filter(t => agora - t < 15 * 60 * 1000);
  if (tent.length >= 10) {
    return res.status(429).json({ error: 'Muitas tentativas de conexão. Aguarde alguns minutos.' });
  }
  tent.push(agora);
  _gheStarts.set(u, tent);
  // O mapa é alimentado por usuário autenticado, então não cresce sozinho —
  // mas some com quem já saiu da janela para não guardar o SIGA inteiro.
  if (_gheStarts.size > 500) {
    for (const [k, v] of _gheStarts) if (!v.some(t => agora - t < 15 * 60 * 1000)) _gheStarts.delete(k);
  }
  next();
}

// Passo 1 do logon: o código que o usuário digita no GHE.
app.post('/api/siga/ghe/device/start', authGhe, gheStartLimite, async (req, res) => {
  try {
    const { r, d } = await gheJson(GHE_HOST + '/login/device/code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client_id: COPILOT_CLIENT_ID, scope: 'read:user' }),
    });
    if (!r.ok || !d.device_code) {
      diag.registrar({ req, res, modulo: 'IA', funcionalidade: 'GHE device flow (start)', etapa: 'resposta_http', status: r.status,
        url: GHE_HOST + '/login/device/code', metodo: 'POST', corpo: JSON.stringify(d), contentType: 'application/json',
        mensagem: `GHE recusou o início do device flow (HTTP ${r.status})` });
      return res.status(502).json({ error: gheOcultar(d.error_description || d.error || ('GHE HTTP ' + r.status)), status_http: r.status, correlacao_id: req.correlacaoId });
    }
    res.json({
      device_code: d.device_code,
      user_code: d.user_code,
      verification_uri: d.verification_uri || (GHE_HOST + '/login/device'),
      interval: d.interval || 5,
      expires_in: d.expires_in || 900,
    });
  } catch (e) {
    diag.responderFalha(req, res, e, { prefixo: 'Não consegui falar com o GitHub da Eicon', modulo: 'IA',
      funcionalidade: 'GHE device flow (start)', url: GHE_HOST + '/login/device/code', metodo: 'POST' });
  }
});

// Passo 2: a tela pergunta até o usuário autorizar. O token vai para o cofre
// cifrado e NUNCA volta ao navegador — quem chama recebe só o login.
app.post('/api/siga/ghe/device/poll', authGhe, async (req, res) => {
  const deviceCode = (req.body && typeof req.body.device_code === 'string') ? req.body.device_code : '';
  if (!deviceCode) return res.status(400).json({ error: 'Campo "device_code" é obrigatório.' });
  const usuario = usuarioSiga(req);
  try {
    const { d } = await gheJson(GHE_HOST + '/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: COPILOT_CLIENT_ID,
        device_code: deviceCode,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      }),
    });
    if (d.access_token) {
      let login = '';
      try {
        const u = await gheJson(GHE_API + '/user', {
          headers: { Authorization: 'token ' + d.access_token, Accept: 'application/json', ...GHE_UA },
        });
        login = (u.d && u.d.login) || '';
      } catch (_) { /* o login é enfeite: a conexão vale sem ele */ }
      salvarTokenGhe(usuario, d.access_token, login);
      gheSessoes.delete(usuario);
      // Uma troca em voo com o token ANTIGO devolveria a sessão da conta que
      // acabou de ser trocada — descartar a promessa evita esse fantasma.
      gheTrocas.delete(usuario);
      addLog('info', `Copilot da Eicon conectado por "${usuario}" (conta GHE ${login || 'desconhecida'})`,
        { evento: 'ghe-conectar' });
      return res.json({ ok: true, login });
    }
    res.json({
      pending: d.error === 'authorization_pending' || d.error === 'slow_down',
      slowDown: d.error === 'slow_down',
      error: d.error_description ? gheOcultar(d.error_description) : (d.error || null),
    });
  } catch (e) {
    diag.responderFalha(req, res, e, { prefixo: 'Não consegui falar com o GitHub da Eicon', modulo: 'IA',
      funcionalidade: 'GHE device flow (poll)', url: GHE_HOST + '/login/oauth/access_token', metodo: 'POST', usuario });
  }
});

app.get('/api/siga/ghe/status', authGhe, (req, res) => {
  const r = lerTokenGhe(usuarioSiga(req));
  res.json({ conectado: !!r, login: (r && r.login) || '', host: GHE_HOST });
});

app.post('/api/siga/ghe/logout', authGhe, (req, res) => {
  const usuario = usuarioSiga(req);
  removerTokenGhe(usuario);
  gheSessoes.delete(usuario);
  gheTrocas.delete(usuario);
  addLog('info', `Copilot da Eicon desconectado por "${usuario}"`, { evento: 'ghe-desconectar' });
  res.json({ ok: true });
});

// Modelos que a conta do usuário pode usar, com os tetos de cada um — é deles
// que o Editor tira o orçamento de entrada e saída para decidir se o pedido
// cabe numa tacada. Sem isso a tela chutaria e o JSON voltaria cortado.
app.get('/api/siga/ghe/modelos', authGhe, async (req, res) => {
  const usuario = usuarioSiga(req);
  const cred = lerTokenGhe(usuario);
  if (!cred) return res.status(401).json({ error: 'Conecte sua conta do GitHub da Eicon primeiro.' });
  try {
    const s = await gheSessao(usuario, cred.tokenGhe);
    const { r, d } = await gheJson(s.api + '/models', {
      headers: { Authorization: 'Bearer ' + s.token, ...GHE_UA, 'Copilot-Integration-Id': 'vscode-chat' },
    });
    if (!r.ok) {
      diag.registrar({ req, res, modulo: 'IA', funcionalidade: 'GHE lista de modelos', etapa: 'resposta_http', status: r.status,
        url: s.api + '/models', metodo: 'GET', corpo: JSON.stringify(d), contentType: 'application/json', usuario,
        mensagem: `A Eicon recusou a lista de modelos (HTTP ${r.status})` });
      return res.status(502).json({ error: 'A Eicon recusou a lista de modelos (HTTP ' + r.status + ').', status_http: r.status, correlacao_id: req.correlacaoId });
    }
    const modelos = (d.data || [])
      // embedding não conversa: listar entre os modelos de chat só daria ao
      // usuário uma opção que falha depois de escolhida
      .filter(m => m && m.id && (m.capabilities || {}).type === 'chat')
      // `type: 'chat'` NÃO basta, e a produção provou: `gpt-5.6-luna` é
      // `type: chat` e mesmo assim voltou 'model "gpt-5.6-luna" is not
      // accessible via the /chat/completions endpoint'. Quem decide é
      // `supported_endpoints` — 10 dos 46 modelos da Eicon só atendem
      // `/responses`. Ausente significa modelo antigo, anterior ao campo, que
      // atende `/chat/completions`.
      .filter(m => !Array.isArray(m.supported_endpoints)
        || m.supported_endpoints.includes('/chat/completions'))
      // `model_picker_enabled: false` é o próprio GHE dizendo que o modelo não
      // é para escolha humana (gpt-3.5-turbo, trajectory-compaction e outros
      // internos). Oferecê-los seria empurrar para o usuário a decisão que o
      // fornecedor já tomou.
      .filter(m => m.model_picker_enabled !== false)
      .map(m => {
        const lim = ((m.capabilities || {}).limits) || {};
        return {
          id: m.id,
          nome: m.name || m.id,
          entrada: lim.max_prompt_tokens || 0,
          saida: lim.max_output_tokens || 0,
        };
      });
    res.json({ modelos });
  } catch (e) {
    diag.responderFalha(req, res, e, { status: e.status || 502, modulo: 'IA', funcionalidade: 'GHE lista de modelos', metodo: 'GET', usuario });
  }
});

// Teto de mensagens e de tamanho por conversa. O `express.json` já corta em
// 10 MB, mas 10 MB de conversa custaria caro na licença do usuário e seria
// recusado pelo modelo do outro lado com um erro bem menos claro que este.
const GHE_MAX_MSGS = 40;
const GHE_MAX_CHARS = 600000;

app.post('/api/siga/ghe/chat', authGhe, async (req, res) => {
  const usuario = usuarioSiga(req);
  const corpo = req.body || {};
  const msgs = Array.isArray(corpo.messages) ? corpo.messages : null;
  if (!msgs || !msgs.length) {
    return res.status(400).json({ error: 'Campo "messages" é obrigatório.' });
  }
  if (msgs.length > GHE_MAX_MSGS) {
    return res.status(400).json({ error: `A conversa passou de ${GHE_MAX_MSGS} mensagens. Comece uma nova.` });
  }
  const limpas = [];
  let chars = 0;
  for (const m of msgs) {
    const papel = (m && ['system', 'user', 'assistant'].includes(m.role)) ? m.role : null;
    const texto = (m && typeof m.content === 'string') ? m.content : '';
    if (!papel || !texto) {
      return res.status(400).json({ error: 'Cada mensagem precisa de "role" (system/user/assistant) e "content" em texto.' });
    }
    chars += texto.length;
    limpas.push({ role: papel, content: texto });
  }
  if (chars > GHE_MAX_CHARS) {
    return res.status(413).json({
      error: `O pedido tem ${Math.round(chars / 1000)} mil caracteres e passa do limite de `
        + `${Math.round(GHE_MAX_CHARS / 1000)} mil. Peça menos etapas ou menos campos de uma vez.`,
    });
  }
  // A última mensagem tem de ser do usuário: modelo nenhum responde a si
  // mesmo, e a Groq já nos ensinou isso com "last message role must be 'user'".
  if (limpas[limpas.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'A última mensagem da conversa precisa ser sua.' });
  }

  const cred = lerTokenGhe(usuario);
  if (!cred) return res.status(401).json({ error: 'Conecte sua conta do GitHub da Eicon primeiro.' });

  const pedidoMs = Number(corpo.timeoutMs);
  const timeoutMs = Number.isFinite(pedidoMs) && pedidoMs > 0
    ? Math.min(Math.max(pedidoMs, 5000), 110000) : 110000;

  // Cabeçalhos e corpo são os mesmos nos dois modos: só muda quem lê a resposta.
  const cabecalhos = (sessao) => ({
    Authorization: 'Bearer ' + sessao.token,
    'Content-Type': 'application/json',
    ...GHE_UA,
    'Copilot-Integration-Id': 'vscode-chat',
    'Openai-Intent': 'conversation-panel',
  });
  const corpoJson = (comStream) => JSON.stringify({
    model: (typeof corpo.model === 'string' && corpo.model) || 'claude-sonnet-4.5',
    messages: limpas,
    temperature: 0,
    stream: comStream,
    ...(Number.isFinite(Number(corpo.maxTokens)) && Number(corpo.maxTokens) > 0
      ? { max_tokens: Math.min(Number(corpo.maxTokens), 128000) } : {}),
  });
  const erroDoGhe = (r, d, bruto) => gheOcultar(
    (d.error && (d.error.message || d.error)) || d.message
    || String(bruto || '').trim().slice(0, 200) || ('HTTP ' + r.status));
  const anotarUso = (uso) => addLog('info', `Copilot da Eicon chamado por "${usuario}"`
    + ` — ${uso.prompt_tokens || 0} tokens de entrada, ${uso.completion_tokens || 0} de saída`,
    { evento: 'ia', provider: 'ghe-copilot',
      entrada: uso.prompt_tokens || 0, saida: uso.completion_tokens || 0 });

  // ── Modo streaming ──────────────────────────────────────────────
  // É o caminho do Editor. Não existe "pedido menor" que salve um plano de
  // fluxo inteiro: a saída é grande por natureza, e sem streaming ela estoura o
  // nginx antes de terminar. Aqui o teto deixa de ser o tamanho da resposta e
  // passa a ser o tempo que o modelo fica MUDO.
  if (corpo.stream === true) {
    // A janela ANTES do primeiro byte ainda é a do nginx: enquanto nada foi
    // escrito, o `proxy_read_timeout` de 120s continua valendo. Depois do
    // primeiro byte o relógio do nginx é reiniciado a cada pedaço e o teto passa
    // a ser o silêncio.
    const abertoEm = Date.now();
    let urlChat = GHE_HOST;
    try {
      let s = await gheSessao(usuario, cred.tokenGhe);
      urlChat = s.api + '/chat/completions';
      const abrir = (sessao) => gheAbrirStream(sessao.api + '/chat/completions',
        { method: 'POST', headers: cabecalhos(sessao), body: corpoJson(true) }, GHE_TETO_MS);

      let { r, respirar, parar, desistir } = await abrir(s);
      if (r.status === 401 || r.status === 403) {
        parar();
        try { await r.body.cancel(); } catch { /* já fechado */ }
        gheSessoes.delete(usuario);
        // Sem esta guarda, um GHE lento (60s até o silêncio estourar) mais a
        // troca de token mais outra tentativa lenta passariam dos 120s, e o
        // usuário levaria um 504 mudo do nginx no lugar do erro explicado.
        if (Date.now() - abertoEm > GHE_RETRY_ATE_MS) {
          diag.registrar({ req, res, modulo: 'IA', funcionalidade: 'GHE chat (stream)', etapa: 'autenticacao', status: r.status,
            url: urlChat, metodo: 'POST', usuario, duracaoMs: Date.now() - abertoEm,
            mensagem: `Sessão recusada (HTTP ${r.status}) e sem tempo para renovar e repetir` });
          return res.status(504).json({ error: 'O Copilot da Eicon demorou a aceitar o pedido e a '
            + 'sessão precisou ser renovada, mas já não havia tempo para tentar de novo. '
            + 'Envie outra vez.', etapa: 'autenticacao', status_http: r.status, correlacao_id: req.correlacaoId });
        }
        s = await gheSessao(usuario, cred.tokenGhe);
        ({ r, respirar, parar, desistir } = await abrir(s));
      }
      if (!r.ok) {
        parar();
        const bruto = await r.text().catch(() => '');
        let d; try { d = JSON.parse(bruto); } catch { d = {}; }
        const msg = erroDoGhe(r, d, bruto);
        const falha = diag.registrar({ req, res, modulo: 'IA', funcionalidade: 'GHE chat (stream)',
          etapa: (r.status === 401 || r.status === 403) ? 'autenticacao' : 'resposta_http', status: r.status, url: urlChat,
          metodo: 'POST', usuario, duracaoMs: Date.now() - abertoEm, corpo: bruto, contentType: r.headers.get('content-type'),
          mensagem: `Copilot da Eicon: ${msg.slice(0, 300)}` });
        // Nada foi escrito ainda, então o erro ainda pode ir como JSON com o
        // status certo. É por isso que o stream só começa depois do `r.ok`.
        return res.status([413, 429].includes(r.status) ? r.status : 502)
          .json({ error: 'Copilot da Eicon: ' + msg, status_http: r.status, etapa: falha && falha.etapa, correlacao_id: req.correlacaoId });
      }

      res.status(200).set({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        // Sem isto o nginx acumularia a resposta inteira antes de repassar e o
        // streaming não serviria de nada: o navegador voltaria a ver silêncio.
        'X-Accel-Buffering': 'no',
      });
      res.flushHeaders();

      // Fechar a aba tem de abortar a chamada ao GHE. Sem isso a geração segue
      // até o fim consumindo a licença da pessoa para ninguém.
      const abandonou = () => { try { desistir(); } catch {} };
      res.on('close', abandonou);

      let chars = 0, cortado = false, uso = {};
      try {
        for await (const ev of gheLerSSE(r.body, respirar)) {
          const escolha = (ev.choices || [])[0] || {};
          const parte = (escolha.delta || {}).content || '';
          if (parte) {
            // Só o TAMANHO importa aqui — quem remonta o texto é a tela. Guardar
            // a resposta inteira no servidor seria meio megabyte por conexão
            // aberta, sem nenhum uso.
            chars += parte.length;
            res.write('data: ' + JSON.stringify({ t: parte }) + '\n\n');
          }
          if (escolha.finish_reason) cortado = escolha.finish_reason === 'length';
          if (ev.usage) uso = ev.usage;
        }
        res.write('data: ' + JSON.stringify({
          fim: true, cortado,
          usage: { entrada: uso.prompt_tokens || 0, saida: uso.completion_tokens || 0 },
        }) + '\n\n');
        res.write('data: [DONE]\n\n');
        anotarUso(uso);
      } catch (e) {
        // Quem fechou a aba não tem para onde receber erro: escrever aqui só
        // encheria um socket morto.
        if (e && e.gheMotivo === 'cliente') { parar(); return; }
        // O 200 já foi enviado: daqui em diante o erro só chega como evento.
        const msg = gheFraseMotivo(e) || gheOcultar(e.message);
        diag.registrar({ erro: e, req, modulo: 'IA', funcionalidade: 'GHE chat (stream interrompido)', etapaPadrao: 'resposta_http',
          url: urlChat, metodo: 'POST', usuario, duracaoMs: Date.now() - abertoEm,
          extra: { motivo: e && e.gheMotivo, caracteres_ja_enviados: chars } });
        res.write('data: ' + JSON.stringify({ erro: msg, parcial: chars, correlacao_id: req.correlacaoId }) + '\n\n');
      } finally {
        parar();
        res.off('close', abandonou);
        res.end();
      }
    } catch (e) {
      // Estouro de silêncio ANTES do primeiro byte cai aqui, e sem a tradução o
      // usuário leria a marca interna 'ghe:silencio'.
      const msg = gheFraseMotivo(e) || gheOcultar(e.message);
      const falha = diag.registrar({ erro: e, req, res, modulo: 'IA', funcionalidade: 'GHE chat (stream)', etapaPadrao: 'resposta_http',
        url: urlChat, metodo: 'POST', usuario, duracaoMs: Date.now() - abertoEm, extra: { motivo: e && e.gheMotivo } });
      if (!res.headersSent) {
        res.status(e && e.gheMotivo ? 504 : (e.status || 502)).json({ error: msg, etapa: falha && falha.etapa,
          codigo: falha && falha.erro.codigo, causa_codigo: falha && falha.erro.causa_codigo, correlacao_id: req.correlacaoId });
      } else res.end();
    }
    return;
  }

  // ── Modo resposta única ─────────────────────────────────────────
  // Orçamento TOTAL, não por tentativa: o retry do 401 somaria dois timeouts e
  // estouraria o `proxy_read_timeout` de 120s do nginx, trocando um erro
  // explicado por um 504 mudo.
  const comecouEm = Date.now();
  const sobra = () => timeoutMs - (Date.now() - comecouEm);
  const restante = () => Math.max(5000, sobra());
  let urlChat = GHE_HOST;
  try {
    let s = await gheSessao(usuario, cred.tokenGhe, restante());
    urlChat = s.api + '/chat/completions';
    const chamar = (sessao) => gheJson(sessao.api + '/chat/completions', {
      method: 'POST',
      headers: cabecalhos(sessao),
      body: corpoJson(false),
    }, restante());

    let { r, d, bruto } = await chamar(s);
    // Token de sessão vencido antes da hora prevista: uma segunda tentativa com
    // sessão nova evita jogar na cara do usuário um 401 que se resolve sozinho.
    if (r.status === 401 || r.status === 403) {
      gheSessoes.delete(usuario);
      // Sem folga para a troca de token MAIS a segunda chamada, a tentativa já
      // nasce condenada: gastaria uma chamada da licença da pessoa depois que o
      // nginx (120s) desistiu. Melhor devolver o erro explicado agora.
      if (sobra() <= 10000) {
        diag.registrar({ req, res, modulo: 'IA', funcionalidade: 'GHE chat', etapa: 'autenticacao', status: r.status, url: urlChat,
          metodo: 'POST', usuario, duracaoMs: Date.now() - comecouEm, corpo: bruto, contentType: r.headers.get('content-type'),
          mensagem: `Sessão recusada (HTTP ${r.status}) e sem tempo para renovar e repetir` });
        return res.status(504).json({ error: 'O Copilot da Eicon não respondeu a tempo. Tente um pedido menor.',
          etapa: 'autenticacao', status_http: r.status, correlacao_id: req.correlacaoId });
      }
      s = await gheSessao(usuario, cred.tokenGhe, restante());
      ({ r, d, bruto } = await chamar(s));
    }
    if (!r.ok) {
      const msg = erroDoGhe(r, d, bruto);
      const falha = diag.registrar({ req, res, modulo: 'IA', funcionalidade: 'GHE chat',
        etapa: (r.status === 401 || r.status === 403) ? 'autenticacao' : 'resposta_http', status: r.status, url: urlChat,
        metodo: 'POST', usuario, duracaoMs: Date.now() - comecouEm, corpo: bruto, contentType: r.headers.get('content-type'),
        mensagem: `Copilot da Eicon: ${msg.slice(0, 300)}` });
      return res.status([413, 429].includes(r.status) ? r.status : 502)
        .json({ error: 'Copilot da Eicon: ' + msg, status_http: r.status, etapa: falha && falha.etapa, correlacao_id: req.correlacaoId });
    }
    const texto = ((d.choices && d.choices[0] && d.choices[0].message
      && d.choices[0].message.content) || '');
    const uso = d.usage || {};
    anotarUso(uso);
    res.json({
      text: texto,
      // `finish_reason: length` é a diferença entre "o modelo terminou" e "o
      // modelo foi cortado". Sem devolver isso, a tela veria um JSON quebrado e
      // culparia o parser em vez de dizer que faltou espaço de saída.
      cortado: (d.choices && d.choices[0] && d.choices[0].finish_reason) === 'length',
      usage: { entrada: uso.prompt_tokens || 0, saida: uso.completion_tokens || 0 },
    });
  } catch (e) {
    const expirou = e.name === 'TimeoutError' || e.name === 'AbortError';
    const falha = diag.registrar({ erro: e, req, res, modulo: 'IA', funcionalidade: 'GHE chat', url: urlChat, metodo: 'POST',
      usuario, duracaoMs: Date.now() - comecouEm });
    const detalhe = { etapa: falha && falha.etapa, codigo: falha && falha.erro.codigo,
      causa_codigo: falha && falha.erro.causa_codigo, correlacao_id: req.correlacaoId };
    if (expirou) {
      return res.status(504).json({ error: 'O Copilot da Eicon não respondeu a tempo. Tente um pedido menor.', ...detalhe });
    }
    res.status(e.status || 502).json({ error: gheOcultar(falha ? falha.erro.mensagem : e.message), ...detalhe });
  }
});


  return { gheSessao, gheJson, GHE_UA, gheOcultar };
};
