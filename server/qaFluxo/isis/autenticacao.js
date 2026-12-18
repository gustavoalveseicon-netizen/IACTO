import { randomBytes } from 'node:crypto';
import { ErroActo } from '../../acto.js';
import { criarCofreIsis } from './cofre.js';
import { CABECALHOS_CLIENTE, filtrarModelos, lerConfig, ocultar, urlSegura } from '../../inteligencia/isis.js';

const CABECALHOS = { ...CABECALHOS_CLIENTE, 'Copilot-Integration-Id': 'vscode-chat' };
export const donoIsis = sessao => JSON.stringify([sessao.ambiente, sessao.username]);
export function ocultarSegredos(texto) {
  return ocultar(texto);
}

export function criarAutenticacaoIsis({ fetchImpl = fetch, cofre = criarCofreIsis(),
  host = process.env.GHE_HOST || 'https://eicon.ghe.com',
  api = process.env.GHE_API || 'https://api.eicon.ghe.com',
  chat = process.env.GHE_CHAT || 'https://copilot-api.eicon.ghe.com',
  clientId = process.env.GHE_CLIENT_ID || 'Iv1.b507a08c87ecfe98' } = {}) {
  const cfg = lerConfig({ GHE_HOST: host, GHE_API: api, GHE_CHAT: chat, GHE_CLIENT_ID: clientId });
  const origem = new URL(cfg.host);
  const dispositivos = new Map(), caches = new Map(), trocas = new Map(), versoes = new Map(), inicios = new Map();
  const versao = dono => versoes.get(dono) || 0;
  const registro = dono => cofre.ler().find(r => r.id === dono);
  function mudar(dono, dados) {
    const lista = cofre.ler().filter(r => r.id !== dono);
    if (dados) lista.push({ id: dono, ...dados });
    cofre.gravar(lista);
    versoes.set(dono, versao(dono) + 1);
    caches.delete(dono);
    trocas.delete(dono);
    for (const [id, d] of dispositivos) if (d.dono === dono) dispositivos.delete(id);
  }
  async function json(url, opcoes = {}, signal) {
    let r;
    try { r = await fetchImpl(url, { ...opcoes, redirect: 'error', signal: AbortSignal.any([AbortSignal.timeout(120000), ...(signal ? [signal] : [])]) }); }
    catch (e) {
      if (signal?.aborted) throw e;
      throw new ErroActo('Falha de conexão ou tempo esgotado no Copilot corporativo.', 502);
    }
    const texto = await r.text();
    if (Buffer.byteLength(texto) > 4 * 1024 * 1024) throw new ErroActo('Resposta do Copilot muito grande.', 502);
    if (r.status === 401 || r.status === 403) return { r, dados: {} };
    let dados;
    try { dados = JSON.parse(texto); }
    catch { throw new ErroActo(`O Copilot retornou uma resposta não JSON (HTTP ${r.status}).`, 502); }
    return { r, dados };
  }
  function endpoint(valor) {
    const u = new URL(valor || chat);
    const permitido = urlSegura(u.href, cfg);
    if (!permitido || u.protocol !== 'https:' || u.username || u.password || u.search || u.hash) {
      throw new ErroActo('O Copilot retornou um endpoint de chat não permitido.', 502);
    }
    return u.href.replace(/\/$/, '');
  }
  async function trocarToken(token, signal) {
    const { r, dados } = await json(`${api}/copilot_internal/v2/token`,
      { headers: { ...CABECALHOS, Authorization: `token ${token}`, Accept: 'application/json' } }, signal);
    if (r.status === 401 || r.status === 403) throw new ErroActo('Conexão da Ísis expirada ou revogada. Conecte novamente.', 428);
    if (!r.ok || typeof dados.token !== 'string') throw new ErroActo('O Copilot recusou a troca de token.', 502);
    if (dados.chat_enabled === false) throw new ErroActo('Sua conta não tem licença de chat do Copilot habilitada.', 403);
    return { token: dados.token, api: endpoint(dados.endpoints?.api),
      expira: Number.isFinite(dados.expires_at) ? dados.expires_at * 1000 : Date.now() + 20 * 60000 };
  }
  async function sessaoCopilot(dono, signal, forcar = false) {
    const cred = registro(dono);
    if (!cred) throw new ErroActo('Conecte sua conta corporativa da Ísis.', 428);
    const v = versao(dono);
    const anterior = caches.get(dono);
    if (!forcar && anterior?.versao === v && anterior.expira > Date.now() + 60000) return anterior;
    if (trocas.has(dono)) return trocas.get(dono);
    const promessa = (async () => {
      const dados = await trocarToken(cred.token, signal);
      if (versao(dono) !== v || registro(dono)?.token !== cred.token) throw new ErroActo('A conexão da Ísis mudou durante a renovação.', 409);
      const nova = { ...dados, versao: v };
      caches.set(dono, nova);
      return nova;
    })().finally(() => { if (trocas.get(dono) === promessa) trocas.delete(dono); });
    trocas.set(dono, promessa);
    return promessa;
  }
  async function chamada(dono, rota, opcoes, signal) {
    const v = versao(dono);
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const s = await sessaoCopilot(dono, signal, tentativa > 0);
      const resposta = await json(`${s.api}${rota}`, { ...opcoes,
        headers: { ...CABECALHOS, 'Content-Type': 'application/json', Authorization: `Bearer ${s.token}` } }, signal);
      if (versao(dono) !== v) throw new ErroActo('A conexão da Ísis mudou durante a leitura.', 409);
      if (resposta.r.status === 401 && tentativa === 0) continue;
      if (!resposta.r.ok) throw new ErroActo(`O Copilot recusou a operação (HTTP ${resposta.r.status}).`, resposta.r.status === 401 ? 428 : 502);
      return resposta.dados;
    }
  }
  return {
    status(dono) { const r = registro(dono); return { conectado: !!r, login: r?.login || '', host: origem.host }; },
    exigir(dono) { if (!registro(dono)) throw new ErroActo('O login da Ísis é obrigatório para usar o QA.', 428); },
    sair(dono) { mudar(dono, null); return { ok: true }; },
    async iniciar(dono, signal) {
      const agora = Date.now();
      for (const [id, d] of dispositivos) if (d.expira <= agora) dispositivos.delete(id);
      for (const [id, lista] of inicios) if (!lista.some(t => t > agora - 900000)) inicios.delete(id);
      const recentes = (inicios.get(dono) || []).filter(t => t > agora - 900000);
      if (recentes.length >= 6 || dispositivos.size >= 1000) throw new ErroActo('Muitas solicitações de login da Ísis. Aguarde.', 429);
      inicios.set(dono, [...recentes, agora]);
      const { r, dados } = await json(`${host}/login/device/code`, { method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client_id: clientId, scope: 'read:user' }) }, signal);
      if (!r.ok || typeof dados.device_code !== 'string' || typeof dados.user_code !== 'string') throw new ErroActo('O GHE recusou o início do login.', 502);
      const uri = new URL(dados.verification_uri || `${host}/login/device`);
      if (uri.origin !== origem.origin || uri.username || uri.password) throw new ErroActo('Endereço de autorização GHE inválido.', 502);
      const id = randomBytes(24).toString('hex');
      const intervalo = Math.max(5, Number(dados.interval) || 5);
      const expira = agora + Math.min(900, Math.max(30, Number(dados.expires_in) || 900)) * 1000;
      for (const [anterior, d] of dispositivos) if (d.dono === dono) dispositivos.delete(anterior);
      dispositivos.set(id, { dono, codigo: dados.device_code, intervalo, expira, proximo: Date.now() + intervalo * 1000, versao: versao(dono), ocupado: false });
      return { id, user_code: dados.user_code, verification_uri: uri.href, interval: intervalo, expira };
    },
    async verificar(dono, id, signal) {
      const d = dispositivos.get(id);
      if (!d || d.dono !== dono || d.expira <= Date.now()) throw new ErroActo('Código de login expirado ou indisponível. Gere outro.', 410);
      if (d.ocupado || Date.now() < d.proximo) return { pending: true, interval: d.intervalo };
      d.ocupado = true;
      d.proximo = Date.now() + d.intervalo * 1000;
      try {
        const { r, dados } = await json(`${host}/login/oauth/access_token`, { method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ client_id: clientId, device_code: d.codigo, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }) }, signal);
        if (dados.access_token) {
          const usuario = await json(`${api}/user`, { headers: { ...CABECALHOS, Authorization: `token ${dados.access_token}`, Accept: 'application/json' } }, signal);
          if (!usuario.r.ok || typeof usuario.dados.login !== 'string') throw new ErroActo('Não foi possível identificar a conta corporativa.', 502);
          const copilot = await trocarToken(dados.access_token, signal);
          if (dispositivos.get(id) !== d || versao(dono) !== d.versao) throw new ErroActo('Este login foi cancelado ou substituído.', 409);
          mudar(dono, { token: dados.access_token, login: usuario.dados.login });
          caches.set(dono, { ...copilot, versao: versao(dono) });
          return { conectado: true, login: usuario.dados.login };
        }
        if (dados.error === 'slow_down') { d.intervalo += 5; d.proximo = Date.now() + d.intervalo * 1000; }
        if (dados.error === 'authorization_pending' || dados.error === 'slow_down') return { pending: true, interval: d.intervalo };
        throw new ErroActo(r.ok ? 'Autorização recusada ou expirada. Gere um novo código.' : 'O GHE recusou a autorização.', 410);
      } finally { d.ocupado = false; }
    },
    async modelos(dono, signal) {
      const dados = await chamada(dono, '/models', { method: 'GET' }, signal);
      if (!Array.isArray(dados.data)) throw new ErroActo('Lista de modelos do Copilot inválida.', 502);
      const lista = filtrarModelos(dados).map(m => {
        const bruto = dados.data.find(item => item.id === m.id);
        const limites = bruto.capabilities?.limits || {};
        const janela = Number.isSafeInteger(limites.max_context_window_tokens) && limites.max_context_window_tokens > 0
          ? limites.max_context_window_tokens : null;
        const saida = Number.isSafeInteger(m.saida) && m.saida > 0 ? m.saida : 4096;
        const entrada = Number.isSafeInteger(m.entrada) && m.entrada > 0 ? m.entrada : null;
        const multiplicador = bruto.billing?.multiplier;
        return { id: m.id, nome: m.nome, entrada, janela, saida,
          multiplicador: typeof multiplicador === 'number' && Number.isFinite(multiplicador) && multiplicador >= 0 ? multiplicador : null };
      });
      if (!lista.length) throw new ErroActo('Não há modelos de chat disponíveis para esta conta.', 403);
      return lista;
    },
    async conversar(dono, modelo, mensagens, maxTokens, signal) {
      const dados = await chamada(dono, '/chat/completions', { method: 'POST',
        body: JSON.stringify({ model: modelo, messages: mensagens, max_tokens: maxTokens, stream: false }) }, signal);
      if (dados.choices?.[0]?.finish_reason === 'length') throw new ErroActo('Diagnóstico truncado pelo Copilot. Escolha um modelo com maior saída.', 502);
      const texto = dados.choices?.[0]?.message?.content;
      if (typeof texto !== 'string' || !texto.trim()) throw new ErroActo('O Copilot não retornou um diagnóstico textual.', 502);
      const uso = dados.usage;
      const contagem = valor => Number.isSafeInteger(valor) && valor >= 0 ? valor : null;
      return { texto, uso: { entrada: contagem(uso?.prompt_tokens), saida: contagem(uso?.completion_tokens),
        total: contagem(uso?.total_tokens) } };
    },
  };
}
