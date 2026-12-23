// Rotas da Implantação IA (sob /api/implantacao-ia). Ligam a tela portada do IACTO ao servidor
// do IACTO-REACT: sessão ACTO, proxy, Ísis (Copilot), skills, planejamento, leis, documentos,
// provedores de IA e BPMN. A lógica vem dos trechos em ./legado; aqui ficam só as ligações.
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ambientes, ErroActo, lerNoActo } from '../../../../../../server/acto.js';
import { criarCofreIsis } from '../../../../../../server/qaFluxo/isis/cofre.js';
import { donoIsis } from '../../../../../../server/qaFluxo/isis/autenticacao.js';
import { criarRoteador, prepararResposta } from './miniExpress.js';

const requerer = createRequire(import.meta.url);
const PASTA_MODULO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PREFIXO = '/api/implantacao-ia';
const LIMITE_CORPO = 15 * 1024 * 1024;

const normEnv = (chave) => (chave && ambientes[chave] ? chave : 'acto');
const escHtml = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const REFERENCIA = 'BIBLIOTECA DA ÍSIS sobre o ACTO (use para responder; é referência, não muda o formato de resposta pedido):';

// A biblioteca só acompanha pedidos ao Copilot corporativo, nunca a provedores de terceiros.
function comBiblioteca(biblioteca, mensagens) {
  const pergunta = mensagens.filter((m) => m?.role === 'user' && typeof m.content === 'string').slice(-2).map((m) => m.content.slice(-2000)).join('\n');
  let texto = '';
  try { texto = biblioteca?.paraResposta(pergunta, { areas: ['Qualidade & Configuração'] }) || ''; }
  catch (e) { registrarLog('warn', `Biblioteca da Ísis indisponível: ${e.message}`); }
  if (!texto) return mensagens;
  const bloco = `${REFERENCIA}\n${texto}`;
  const [primeira, ...resto] = mensagens;
  if (primeira?.role === 'system') return [{ ...primeira, content: `${primeira.content}\n\n${bloco}` }, ...resto];
  return mensagens.length < 40 ? [{ role: 'system', content: bloco }, ...mensagens] : mensagens;
}

function registrarLog(nivel, mensagem) {
  const escrever = nivel === 'error' ? console.error : nivel === 'warn' || nivel === 'warning' ? console.warn : console.log;
  escrever(`[implantacao-ia] ${mensagem}`);
}

// Substitui o diagnóstico central do hub: registra e devolve a falha à tela.
const diag = {
  registrar(info) {
    registrarLog(info.tipo || 'warn', `${info.funcionalidade || ''}: ${info.mensagem || info.erro?.message || ''}`);
    return { etapa: info.etapa, erro: { mensagem: info.erro?.message || info.mensagem || '', codigo: info.erro?.code, causa_codigo: info.erro?.cause?.code } };
  },
  responderFalha(req, res, erro, opcoes = {}) {
    registrarLog('error', `${opcoes.funcionalidade || ''}: ${erro.message}`);
    if (res.headersSent) return res.end();
    const status = opcoes.status || erro.status || 502;
    return res.status(status).json({ error: `${opcoes.prefixo ? `${opcoes.prefixo}: ` : ''}${erro.message}` });
  },
};

export function criarImplantacaoIa({ acto, cofre = criarCofreIsis(), env = process.env, biblioteca } = {}) {
  let roteador;
  // Sessão ACTO do pedido atual, isolada por requisição (pedidos simultâneos não se misturam).
  const contexto = new AsyncLocalStorage();

  const tokens = {
    ler: (dono) => {
      const registro = cofre.ler().find((r) => r.id === dono);
      return registro ? { tokenGhe: registro.token, login: registro.login } : null;
    },
    salvar: (dono, token, login) => cofre.gravar([...cofre.ler().filter((r) => r.id !== dono), { id: dono, token, login: login || '' }]),
    remover: (dono) => cofre.gravar(cofre.ler().filter((r) => r.id !== dono)),
  };

  // Monta as rotas na primeira chamada: os módulos legados leem arquivos de skills ao iniciar.
  function montar() {
    if (roteador) return;
    const rot = criarRoteador();
    const { app } = rot;
    const auth = (req, res, next) => next();
    const somenteAdmin = (req, res, next) => (req.sigaUser.role === 'admin'
      ? next()
      : res.status(403).json({ error: 'Só o administrador (variável ISIS_ADMINS) pode alterar as skills.' }));
    const usuarioSiga = (req) => req.sigaUser.username;

    // ── Cliente ACTO ──
    app.post('/api/acto/select-client', auth, async (req, res) => {
      const { clientId } = req.body || {};
      const sessao = req.sessaoActo;
      if (!sessao.clientes.some((c) => String(c.id || c.valor) === String(clientId))) {
        return res.status(403).json({ error: 'Cliente não disponível para esta conta.' });
      }
      if (!sessao.preScoped) await acto.selecionarCliente(sessao, clientId);
      return res.json({ ok: true });
    });

    // ── Proxy ACTO (com a cerca da IA) ──
    const actoSessions = new Proxy({}, {
      get: () => contexto.getStore(),
    });
    requerer('./legado/proxyActo.cjs')({
      app, auth, addLog: registrarLog, diag,
      diagnostico: { cabecalhosCorrelacao: () => ({}), redigirUrl: (url) => ({ url: String(url).split('?')[0] }) },
      ACTO_ENVS: ambientes,
      ALLOWED_FORWARD_HOSTS: new Set(Object.values(ambientes).map((a) => new URL(a.backend).hostname)),
      actoSessions,
      actoSelectClient: async (sessaoProxy, clientId) => {
        const copia = { ...sessaoProxy.original };
        await acto.selecionarCliente(copia, clientId);
        return copia.bearerToken;
      },
      renewBearer: async () => null,
    });

    // ── Documentos, Ísis, planejamento e IA ──
    const documentos = requerer('./legado/extrairDocumento.cjs')({ app, auth, addLog: registrarLog });
    const ghe = requerer('./legado/copilotGhe.cjs')({
      app, addLog: registrarLog, diag,
      authGhe: auth,
      usuarioSiga: (req) => req.sigaUser.dono,
      lerTokenGhe: tokens.ler, salvarTokenGhe: tokens.salvar, removerTokenGhe: tokens.remover,
      COPILOT_CLIENT_ID: env.GHE_CLIENT_ID || 'Iv1.b507a08c87ecfe98',
    });

    const dados = env.VERCEL ? os.tmpdir() : env.IACTO_DADOS_DIR || 'data';
    const isis = requerer('./legado/isisstore.cjs').criar({
      dataDir: path.join(dados, 'implantacao-ia'), seedDir: path.join(PASTA_MODULO, 'isis'), addLog: registrarLog,
    });
    isis.iniciar();
    isis.montarRotas(app, { authLeitura: auth, authEscrita: somenteAdmin, usuarioSiga });
    requerer('./legado/planejamentoRotas.cjs')({
      app, authIsisLeitura: auth, usuarioSiga, addLog: registrarLog,
      extrairPdf: documentos.extrairPdf, extrairDocx: documentos.extrairDocx,
    });

    const configuracaoIa = () => ({ ai: { provider: env.IACTO_IA_PROVEDOR || 'gemini', apiKey: env.IACTO_IA_CHAVE || '', model: env.IACTO_IA_MODELO || '' } });
    const provedores = requerer('./legado/provedoresIa.cjs')({ app, authSigaOuActo: auth, readSettings: configuracaoIa, addLog: registrarLog, diag });

    // Sem chave de IA no servidor, a IA do editor usa a conta da Ísis (Copilot) do próprio usuário.
    app.get('/api/siga/ai-config', auth, (req, res) => {
      const ai = provedores.readSettingsIA().ai || {};
      if (ai.apiKey) {
        return res.json({
          provider: ai.provider, configurada: true, model: provedores.normalizeAiModel(ai.model) || 'gemini-flash-latest',
          tetoSaida: provedores.tetoSaidaPublicado(ai), orcamentoEntrada: provedores.orcamentoEntradaIA(ai),
        });
      }
      const conectado = !!tokens.ler(req.sigaUser.dono);
      return res.json({ provider: conectado ? 'copilot' : 'gemini', configurada: conectado, model: conectado ? env.IACTO_IA_MODELO || 'claude-sonnet-4.5' : 'gemini-flash-latest', tetoSaida: 16000 });
    });
    app.post('/api/siga/ia-copilot', auth, async (req, res) => {
      const prompt = String(req.body?.prompt || '');
      if (!prompt) return res.status(400).json({ error: 'Campo "prompt" é obrigatório.' });
      const credencial = tokens.ler(req.sigaUser.dono);
      if (!credencial) return res.status(401).json({ error: 'Conecte a sua conta na Ísis antes de usar a IA.' });
      try {
        const sessaoChat = await ghe.gheSessao(req.sigaUser.dono, credencial.tokenGhe);
        const { r, d } = await ghe.gheJson(`${sessaoChat.api}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${sessaoChat.token}`, 'Content-Type': 'application/json', ...ghe.GHE_UA, 'Copilot-Integration-Id': 'vscode-chat' },
          body: JSON.stringify({ model: env.IACTO_IA_MODELO || 'claude-sonnet-4.5', messages: comBiblioteca(biblioteca, [{ role: 'user', content: prompt }]), temperature: 0, stream: false }),
        }, 110000);
        if (!r.ok) return res.status(502).json({ error: ghe.gheOcultar(`O Copilot recusou o pedido (HTTP ${r.status}).`) });
        if (d.choices?.[0]?.finish_reason === 'length') return res.status(502).json({ error: 'A resposta foi cortada por tamanho. Peça menos de uma vez.' });
        return res.json({ text: d.choices?.[0]?.message?.content || '', usage: { entrada: d.usage?.prompt_tokens || 0, saida: d.usage?.completion_tokens || 0 } });
      } catch (erro) {
        return res.status(erro.status || 502).json({ error: ghe.gheOcultar(erro.message) });
      }
    });

    // ── BPMN ──
    requerer('./legado/bpmn.cjs')({
      app, auth, addLog: registrarLog, escHtml, normEnv, ACTO_PARALELO_MAX: 3,
      abrirNavegador: requerer('./navegador.cjs').abrirNavegador,
      coletarFormulario: async () => ({ campos: {}, integracoes: {} }),
      coletarGrid: async () => ({ total: 0 }),
      auditBearer: async (clientId, envKey) => {
        const sessao = contexto.getStore().original;
        if (String(sessao.clientId) !== String(clientId) || sessao.ambiente !== envKey) {
          throw new Error('Selecione o mesmo cliente na tela antes de gerar o BPMN.');
        }
        return sessao;
      },
      actoFetch: (sessao, caminho, opcoes = {}) => lerNoActo(acto, sessao, caminho, opcoes.method || 'GET',
        opcoes.body ? JSON.parse(opcoes.body) : undefined),
    });

    // ── Identidade usada pela página de Skills ──
    app.get('/api/siga/auth-config', auth, (_req, res) => res.json({ provider: 'local' }));
    app.get('/api/siga/me', auth, (req, res) => res.json({ username: req.sigaUser.username, name: req.sigaUser.username, role: req.sigaUser.role }));

    roteador = rot;
  }

  // A sessão do pedido atual, na forma que o proxy legado espera.
  const sessaoProxyDe = (sessao) => ({
    original: sessao,
    get envKey() { return sessao.ambiente; },
    get bearerToken() { return sessao.bearerToken; },
    set bearerToken(valor) { sessao.bearerToken = valor; },
    get refreshToken() { return sessao.refreshToken; },
    get clientId() { return sessao.clientId; },
  });

  return async function tratar({ req, res, url, sessao, lerJson, enviar }) {
    montar();
    const caminho = url.pathname.slice(PREFIXO.length);
    const rota = roteador.encontrar(req.method, caminho);
    if (!rota) return enviar(res, 404, { error: 'Rota da Implantação IA não encontrada.' });

    const admins = String(env.ISIS_ADMINS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const username = sessao.username;
    req.body = ['POST', 'PUT'].includes(req.method) || (req.method === 'DELETE' && Number(req.headers['content-length']) > 0)
      ? await lerJson(req, LIMITE_CORPO) : {};
    req.query = Object.fromEntries(url.searchParams);
    req.sessaoActo = sessao;
    req.user = { id: username, username };
    req.sigaUser = { username, dono: donoIsis(sessao), role: admins.includes(username.toLowerCase()) ? 'admin' : 'user' };
    if (req.method === 'POST' && caminho === '/api/siga/ghe/chat' && Array.isArray(req.body?.messages)) {
      req.body = { ...req.body, messages: comBiblioteca(biblioteca, req.body.messages) };
    }
    prepararResposta(res);
    // Cada pedido usa a própria sessão; o proxy legado lê por `actoSessions[id]`.
    try {
      await contexto.run(sessaoProxyDe(sessao), () => roteador.executar(rota, req, res));
    } catch (erro) {
      if (!(erro instanceof ErroActo)) registrarLog('error', erro.stack || erro.message);
      if (!res.headersSent) enviar(res, erro.status || 500, { error: erro instanceof ErroActo ? erro.message : 'Erro interno na Implantação IA.' });
      else res.end();
    }
  };
}
