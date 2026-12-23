'use strict';
// Proxy das chamadas ACTO da tela (/api/acto/forward), com a cerca que impede a IA de excluir formulários e fluxos.
// Trecho portado do servidor do IACTO (Monitoração de API). As dependências chegam por parâmetro.
module.exports = function montar(deps) {
  const { app, auth, ACTO_ENVS, ALLOWED_FORWARD_HOSTS, actoSessions, actoSelectClient, renewBearer, addLog, diag, diagnostico } = deps;

// Cerca da IA (IIAA-0002): a Ísis e o plano do Implantação IA nunca excluem
// formulário nem fluxo. O front marca toda chamada feita por um caminho da IA
// com `X-SIGA-Origem: ia`; aqui a exclusão marcada é recusada mesmo que a
// trava do navegador seja contornada. Exclusão manual (sem a marca) passa.
// Lista explícita: as rotas de exclusão de formulário/fluxo do bundle do ACTO
// (apiFormulario.anular → Formulario/Excluir, apiFluxo.anular → Fluxo/Excluir)
// e as variantes de nome, caso o ACTO as introduza.
const IA_EXCLUSOES_BLOQUEADAS = new Set([
  'formulario/excluir', 'formulario/remover', 'formulario/deletar',
  'fluxo/excluir', 'fluxo/remover', 'fluxo/deletar',
]);
function iaExclusaoBloqueada(url) {
  let p;
  try { p = new URL(String(url || '')).pathname; } catch { return false; }
  try { p = decodeURIComponent(p); } catch { /* fica o caminho cru */ }
  p = p.toLowerCase().replace(/\/+/g, '/').replace(/\/$/, '').replace(/^\/api\//, '/').replace(/^\//, '');
  return IA_EXCLUSOES_BLOQUEADAS.has(p);
}
function origemIa(req, headersDoCorpo) {
  const ehIa = v => String(v || '').trim().toLowerCase() === 'ia';
  if (ehIa(req.headers['x-siga-origem'])) return true;
  return Object.keys(headersDoCorpo || {}).some(k => k.toLowerCase() === 'x-siga-origem' && ehIa(headersDoCorpo[k]));
}

app.post('/api/acto/forward', auth, async (req, res) => {
  const { url, method = 'GET', headers = {}, body = null } = req.body || {};
  // Só aceita URLs dos ambientes ACTO configurados: este proxy anexa o bearer
  // da sessão — sem esta trava, um usuário poderia apontar para qualquer host
  // e exfiltrar o token (SSRF).
  let alvo = null;
  try { alvo = new URL(url); } catch { /* inválida */ }
  if (!alvo || alvo.protocol !== 'https:' || !ALLOWED_FORWARD_HOSTS.has(alvo.hostname)) {
    return res.status(400).json({ error: 'URL inválida — este proxy só aceita chamadas para ambientes ACTO configurados.' });
  }
  if (origemIa(req, headers) && iaExclusaoBloqueada(url)) {
    addLog('warn', `Proxy ACTO: exclusão vinda da IA recusada (${String(method).toUpperCase()} ${alvo.pathname}) — usuário ${req.user && req.user.username || '?'}.`);
    const msg = 'A Ísis não exclui formulários nem fluxos no ACTO. Se a exclusão for mesmo necessária, faça manualmente no ACTO.';
    return res.status(403).json({ result: false, message: msg, error: msg });
  }

  const inicio = Date.now();
  let tentativa = 1;
  let urlDestino = url;
  try {
    const session = actoSessions[req.user.id];
    const env = ACTO_ENVS[(session && session.envKey) || 'acto'] || ACTO_ENVS.acto;

    // Ambientes com stripApiPrefix: o frontend envia /api/Fluxo/... mas o backend
    // real espera /Fluxo/... — reescreve o path antes de fazer a chamada.
    let finalUrl = url;
    if (env.stripApiPrefix && alvo.pathname.startsWith('/api/')) {
      alvo.pathname = alvo.pathname.slice(4); // remove "/api"
      finalUrl = alvo.toString();
    }
    urlDestino = finalUrl;

    // Remover Authorization vindo do browser (não confiamos no bearer do cliente)
    const { Authorization: _a, authorization: _b, ...safeHeaders } = headers;
    Object.keys(safeHeaders).forEach(k => { if (k.toLowerCase() === 'x-siga-origem') delete safeHeaders[k]; });

    const reqHeaders = {
      ...safeHeaders,
      'Referer': env.origin + '/',
      'Origin':  env.origin,
      ...diagnostico.cabecalhosCorrelacao(req)
    };

    if (session && session.bearerToken) {
      reqHeaders['Authorization'] = 'Bearer ' + session.bearerToken;
    }

    const opts = { method, headers: reqHeaders };
    // DELETE incluído: o ACTO usa customDELETE com body (ex.: Fluxo/ExcluirCopiaCampo)
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && body !== null) {
      opts.body = typeof body === 'string' ? body : JSON.stringify(body);
      if (!reqHeaders['Content-Type']) reqHeaders['Content-Type'] = 'application/json';
    }

    let response = await fetch(finalUrl, opts);
    // Bytes crus: funciona para JSON e para binário (imagens/PDF de anexos).
    // response.text() corromperia binário ao decodificar como UTF-8.
    let buf = Buffer.from(await response.arrayBuffer());

    // Bearer pode expirar no meio de uma sessão de edição longa: o ACTO
    // responde 401 (ou 400 com "Authorization has been denied"). Renova o
    // token e repete a chamada uma única vez.
    const authDenied = response.status === 401 ||
      (response.status === 400 && buf.toString('utf8', 0, 300).includes('Authorization has been denied'));
    if (authDenied) {
      addLog('info', `Proxy ACTO: bearer recusado em ${method} ${diagnostico.redigirUrl(url).url.slice(0, 90)} — renovando token... corr=${req.correlacaoId}`);
      let newBearer = null;
      // 1º: refresh token da própria sessão (mantém o usuário logado no editor)
      if (session && session.refreshToken && session.clientId) {
        newBearer = await actoSelectClient(session, session.clientId).catch(() => null);
      }
      // 2º: credenciais salvas no servidor
      if (!newBearer) newBearer = await renewBearer(req.user.id).catch(() => null);
      if (newBearer) {
        if (session) session.bearerToken = newBearer;
        reqHeaders['Authorization'] = 'Bearer ' + newBearer;
        tentativa = 2;
        response = await fetch(finalUrl, opts);
        buf = Buffer.from(await response.arrayBuffer());
        addLog('info', `Proxy ACTO: repetição após renovação → HTTP ${response.status} corr=${req.correlacaoId}`);
      } else {
        diag.registrar({ tipo: 'error', req, modulo: 'Proxy ACTO', funcionalidade: 'forward', etapa: 'autenticacao',
          status: response.status, url: finalUrl, metodo: method, duracaoMs: Date.now() - inicio, corpo: buf,
          contentType: response.headers.get('content-type'),
          mensagem: 'Falha ao renovar o bearer — o erro original do ACTO foi repassado ao cliente (causa da renovação no evento anterior, mesma correlação)' });
      }
    }

    // Resposta do ACTO que o cliente vai receber como falha: o corpo recebido
    // é o que explica a causa, então vai para o log (com segredos ocultados).
    if (response.status >= 500 || ((response.status === 401 || response.status === 403) && tentativa === 2)) {
      diag.registrar({ tipo: response.status >= 500 ? 'error' : 'warn', req, modulo: 'Proxy ACTO', funcionalidade: 'forward',
        etapa: response.status >= 500 ? 'resposta_http' : 'autenticacao', status: response.status, url: finalUrl,
        metodo: method, duracaoMs: Date.now() - inicio, corpo: buf, contentType: response.headers.get('content-type'),
        tentativa, usuario: req.user && req.user.username,
        mensagem: `O ACTO respondeu HTTP ${response.status}` });
      res.locals.falhaRegistrada = true;
    }

    res.status(response.status);
    const ct = response.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);
    res.send(buf);
  } catch (e) {
    diag.responderFalha(req, res, e, {
      status: 502, prefixo: 'Erro ao contactar o servidor ACTO', modulo: 'Proxy ACTO', funcionalidade: 'forward',
      url: urlDestino, metodo: String(method).toUpperCase(), duracaoMs: Date.now() - inicio, tentativa,
      usuario: req.user && req.user.username,
    });
  }
});


  return { iaExclusaoBloqueada };
};
