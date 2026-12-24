// Implantação IA · restaurar-sessao
// Restaura a sessão ao recarregar a página.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── restaura sessão (mesmo esquema do Acompanhamento) ───────────────────
    // Sessão entregue pela Ísis do IACTO (32-isis-rota.js): quem já entrou lá não entra de novo.
    (function receberSessaoDaRota() {
      try {
        const rota = JSON.parse(sessionStorage.getItem('iacto.isis.rota') || 'null');
        const sessao = rota?.sessao;
        if (!sessao?.token) return;
        localStorage.setItem(SIGA_TOKEN_KEY, sessao.token);
        sessionStorage.setItem('acto_tok', sessao.token);
        sessionStorage.setItem('acto_user', sessao.username || '');
        sessionStorage.setItem('acto_envKey', sessao.envKey || 'acto');
        sessionStorage.setItem('acto_clientes', JSON.stringify(sessao.clientes || []));
        sessionStorage.removeItem('acto_clientIdx');
        delete rota.sessao;   // o token não fica no pedido
        sessionStorage.setItem('iacto.isis.rota', JSON.stringify(rota));
      } catch (_) { /* pedido inválido: segue o login normal */ }
    })();

    (async function restoreSession() {
      const tok = localStorage.getItem(SIGA_TOKEN_KEY) || sessionStorage.getItem('acto_tok');
      if (!tok) return;
      try {
        const r = await fetch(SIGA_API + '/api/auth/status', {
          headers: { 'Authorization': 'Bearer ' + tok }
        });
        if (!r.ok) throw new Error('status ' + r.status);
        const s = await r.json();
        if (!s.hasSession) {
          // Servidor reiniciou ou sessão expirou — tenta auto-login
          if (s.hasSavedCredentials) {
            const r2 = await fetch(SIGA_API + '/api/auth/auto-login', { method: 'POST' });
            if (r2.ok) { const d2 = await r2.json(); localStorage.setItem(SIGA_TOKEN_KEY, d2.token); location.reload(); return; }
          }
          throw new Error('sem sessão');
        }
        // Sessão válida — restaura estado
        localStorage.setItem(SIGA_TOKEN_KEY, tok);
        loggedUser = s.username || sessionStorage.getItem('acto_user') || '';
        paramClientes = s.clientes && s.clientes.length ? s.clientes
          : JSON.parse(sessionStorage.getItem('acto_clientes') || '[]');
        if (s.envKey) { activeEnvKey = s.envKey; sessionStorage.setItem('acto_envKey', activeEnvKey); }
        else { activeEnvKey = sessionStorage.getItem('acto_envKey') || 'acto'; }
        ACTO = getBackend(); FLUXOS_URL = getFluxosUrl();
        sessionStorage.setItem('acto_tok', tok);
        sessionStorage.setItem('acto_user', loggedUser);
        sessionStorage.setItem('acto_clientes', JSON.stringify(paramClientes));
        $('userLabel').textContent = loggedUser + (activeEnvKey !== 'acto' ? ' — ' + (ACTO_ENVS[activeEnvKey] || {}).label : '');
        $('userPill').classList.add('on');
        $('logoutBtn').style.display = ''; $('clientBtn').style.display = '';
        $('copBtn').style.display = '';
        showScreen('service');
        const idx = parseInt(sessionStorage.getItem('acto_clientIdx') || '-1', 10);
        if (idx >= 0 && getAllClients()[idx] && !getAllClients()[idx]._envKey) selectClient(idx);
        else { pedirCliente(); openClientModal(); }
        // Carrega config da IA do backend (centralizada pelo admin)
        loadAiConfig();
      } catch (_) {
        // Sessão inválida — volta ao login
        localStorage.removeItem(SIGA_TOKEN_KEY);
        limparSessaoModulo();
      }
    })();
