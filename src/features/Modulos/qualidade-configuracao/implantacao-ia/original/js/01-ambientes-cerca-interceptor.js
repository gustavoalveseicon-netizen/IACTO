// Implantação IA · ambientes-cerca-interceptor
// Ambientes ACTO, cerca de segurança da IA e desvio das chamadas ACTO para o servidor.
// A cerca impede que a Ísis ou o plano excluam formulários e fluxos (o servidor repete a trava).
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── Ambientes ACTO ───────────────────────────────────────────────────────────
    const ACTO_ENVS = {
      acto:              { backend: 'https://os.acto.net.br',                                     label: 'ACTO (Padrão)' },
      homolog:           { backend: 'https://app-actoshared-hom-backsitev1.azurewebsites.net',      label: 'ACTO Homologação' },
      manaus:            { backend: 'https://app-manaus-prd-backsitev1.azurewebsites.net',        label: 'Prefeitura Municipal de Manaus' },
      ribeiraodasneves:  { backend: 'https://app-ribeiraodasneves-prd-backsitev1.azurewebsites.net', label: 'Prefeitura Municipal de Ribeirão das Neves' },
      creasp:            { backend: 'https://app-crea-prd-backsitev1.azurewebsites.net',            label: 'CREA-SP' },
      acto_eicon:        { backend: 'https://app-eicon-prd-backsitev1.azurewebsites.net',           label: 'ACTO (Interno V2)' }
    };
    let activeEnvKey = sessionStorage.getItem('acto_envKey') || 'acto';
    // Ambiente gravado que não existe mais cai no padrão. Sem isto, quem tinha
    // 'osasco' no sessionStorage (era ambiente até 21/08/2026, hoje é cliente
    // do ACTO Padrão) seguiria mandando `destino: 'osasco'` no login e tomaria
    // um erro do servidor que não parece ter nada a ver com aba velha.
    if (!ACTO_ENVS[activeEnvKey]) { activeEnvKey = 'acto'; sessionStorage.setItem('acto_envKey', activeEnvKey); }
    // Endereço do backend ACTO do ambiente ativo.
    function getBackend() { return (ACTO_ENVS[activeEnvKey] || ACTO_ENVS.acto).backend; }

    // Cache de sessões autenticadas por ambiente (envKey → { token, clientes })
    const envSessions = JSON.parse(sessionStorage.getItem('envSessions') || '{}');
    // Guarda na aba o cache de sessões por ambiente.
    function saveEnvSessions() { sessionStorage.setItem('envSessions', JSON.stringify(envSessions)); }
    // Descarta cache de ambiente que não existe mais (o 'osasco' de abas
    // abertas antes de 21/08/2026). Sem isto ele apareceria na lista de
    // destinos de cópia com rótulo `undefined`.
    Object.keys(envSessions).forEach(k => { if (!ACTO_ENVS[k]) delete envSessions[k]; });
    saveEnvSessions();

    // ===IA-CERCA-INICIO===
    // ── Cerca da IA: a Ísis e o plano nunca excluem formulário nem fluxo ──────
    // Toda chamada ao ACTO feita enquanto um caminho da IA está rodando (ação da
    // Ísis, execução do plano, "Alterar este fluxo") sai marcada com o header
    // `X-SIGA-Origem: ia`. As rotas abaixo — as únicas de exclusão de formulário
    // e fluxo no bundle do ACTO (apiFormulario.anular e apiFluxo.anular, ambas
    // customDELETE) — são recusadas aqui E no `/api/acto/forward` do servidor.
    // Remover etapa ou formulário do RASCUNHO segue livre: é estado local.
    const IA_CERCA_ROTAS = [
      'formulario/excluir', 'formulario/remover', 'formulario/deletar',
      'fluxo/excluir', 'fluxo/remover', 'fluxo/deletar'
    ];
    const IA_CERCA_MSG = 'A Ísis não exclui formulários nem fluxos no ACTO. Se a exclusão for mesmo necessária, faça manualmente no ACTO.';
    // Uma ação da Ísis pode clicar num botão cujo handler continua assíncrono
    // depois que a ação retornou; a janela cobre esse rabo.
    const IA_ORIGEM_JANELA_MS = 8000;
    let iaOrigemNivel = 0, iaOrigemAte = 0;
    // Diz se a chamada atual partiu de um caminho da IA (Ísis ou plano).
    function iaOrigemAtiva() { return iaOrigemNivel > 0 || Date.now() < iaOrigemAte; }
    // Executa uma função marcando as chamadas ao ACTO como vindas da IA.
    async function iaComOrigem(fn) {
      iaOrigemNivel++;
      try { return await fn(); }
      finally {
        iaOrigemNivel = Math.max(0, iaOrigemNivel - 1);
        iaOrigemAte = Date.now() + IA_ORIGEM_JANELA_MS;
      }
    }
    // Informa se a URL é uma exclusão de formulário ou fluxo, proibida para a IA.
    function iaCercaRotaBloqueada(url) {
      let p = '';
      try { p = new URL(String(url || ''), 'https://cerca.invalid').pathname; } catch (_) { return false; }
      try { p = decodeURIComponent(p); } catch (_) { /* fica o caminho cru */ }
      p = p.toLowerCase().replace(/\/+/g, '/').replace(/\/$/, '').replace(/^\/api\//, '/').replace(/^\//, '');
      return IA_CERCA_ROTAS.includes(p);
    }
    // Gravar a lista de etapas (Fluxo/Atualizar) com uma etapa existente a
    // menos a exclui no ACTO, e trocar o formulário por "(sem formulário)"
    // desvincula. Devolve o que a gravação faria disso; vazio = liberado.
    function iaCercaEtapas(originais, editadas) {
      const chave = e => {
        if (!e) return '';
        if (Number(e.codEtapa) > 0) return 'e' + e.codEtapa;
        if (Number(e.id) > 0) return 'i' + e.id;
        return '';
      };
      const atuais = new Map();
      (editadas || []).forEach(e => { const k = chave(e); if (k) atuais.set(k, e); });
      const violacoes = [];
      (originais || []).forEach(o => {
        const k = chave(o);
        if (!k) return;
        const e = atuais.get(k);
        if (!e) violacoes.push('excluir a etapa "' + (o.nome || k) + '"');
        else if (o.codFormulario && !e.codFormulario) violacoes.push('desvincular o formulário da etapa "' + (e.nome || o.nome || k) + '"');
      });
      return violacoes;
    }
    // Ações da Ísis que clicam na tela: botão de excluir formulário, fluxo ou
    // etapa é recusado mesmo com `confirmado` — quem decide isso é a pessoa.
    function iaCercaRotuloBloqueado(rotulo) {
      const t = String(rotulo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      return /(excluir|deletar|apagar|remover)\s+(o\s+|a\s+|este\s+|esta\s+)?(formulario|fluxo|etapa)\b/.test(t);
    }
    // ===IA-CERCA-FIM===

    // ── SIGA fetch interceptor ─────────────────────────────────────────────────
    // No IACTO-REACT as rotas do módulo ficam sob /api/implantacao-ia (respeitando o prefixo da implantação).
    const SIGA_API = String(location.pathname || '').split('/implantacao-ia/')[0] + '/api/implantacao-ia';
    // Identidade do módulo. O mesmo arquivo serve /implantacao (Implantação IA)
    // e /ia (Editor de Formulários): o módulo sai do segmento do caminho, em
    // qualquer posição, para valer também atrás de prefixo (/iacto/ia/).
    // `const` de propósito: não vira window.SIGA_MODULO, que o siga-report.js
    // leria como rótulo do módulo.
    function sigaModuloDoCaminho(p) {
      return /(^|\/)ia(\/|$)/.test(String(p || '')) ? 'ia' : 'implantacao';
    }
    const SIGA_MODULO = sigaModuloDoCaminho(location.pathname);
    // Caminho do formulário padrão do módulo.
    function sigaFormPadraoUrl(modulo) {
      return '/' + (modulo === 'ia' ? 'ia' : 'implantacao') + '/form-padrao.json';
    }
    // Textos de marca do /ia (os mesmos do antigo Editor de Formulários). O HTML
    // já nasce com os de Implantação IA; aqui só troca quando o módulo é 'ia'.
    (function sigaAplicarIdentidade() {
      if (SIGA_MODULO !== 'ia') return;
      const q = (s) => document.querySelector(s);
      const brand = q('.topbar .brand') || q('.brand');
      if (brand) brand.innerHTML = 'Editor <span class="brand-tag">&mdash; Formulários ACTO</span>';
      const sl = q('.sl-title'); if (sl) sl.textContent = 'Editor de Formulários';
      const sub = q('.sl-sub'); if (sub) sub.textContent = 'Acesse com sua conta ACTO para criar e ajustar formulários com IA.';
      const eb = q('.dash-hero-eyebrow'); if (eb) eb.textContent = 'EDITOR DE FORMULÁRIOS';
      const h1 = q('.dash-hero h1'); if (h1) h1.innerHTML = 'Monte e <span>edite</span> formulários do ACTO com IA';
      const p = q('.dash-hero p'); if (p) p.textContent = 'Encontre o serviço ou fluxo, escolha o formulário e edite campos, cópias e integrações visualmente.';
      const optAuto = q('#copModo option[value="auto"]'); if (optAuto) optAuto.textContent = 'Automático (IA do Painel Administrativo)';
    })();
    const SIGA_TOKEN_KEY = 'siga_token';
    ; (function () {
      const _orig = window.fetch.bind(window);
      window.fetch = async function (resource, opts = {}) {
        const url = resource instanceof Request ? resource.url : resource instanceof URL ? resource.href : String(resource);
        const isActoUrl = Object.values(ACTO_ENVS).some(e => url.startsWith(e.backend));
        if (isActoUrl) {
          const daIa = iaOrigemAtiva();
          if (daIa && iaCercaRotaBloqueada(url)) {
            return new Response(JSON.stringify({ result: false, message: IA_CERCA_MSG }),
              { status: 403, headers: { 'Content-Type': 'application/json' } });
          }
          const tok = localStorage.getItem(SIGA_TOKEN_KEY);
          let hdrs = opts.headers || {};
          if (hdrs instanceof Headers) { const p = {}; hdrs.forEach((v, k) => p[k] = v); hdrs = p; }
          return _orig(SIGA_API + '/api/acto/forward', {
            method: 'POST',
            signal: opts.signal,
            headers: {
              'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}),
              ...(daIa ? { 'X-SIGA-Origem': 'ia' } : {})
            },
            body: JSON.stringify({ url, method: opts.method || 'GET', headers: hdrs, body: opts.body || null })
          });
        }
        return _orig(resource, opts);
      };
    })();

    // URL da lista inicial de fluxos no ambiente ativo.
    function getFluxosUrl() { return getBackend() + '/api/Fluxo/PesquisarFluxoPrimeiros'; }
    let ACTO = getBackend();
    let FLUXOS_URL = getFluxosUrl();

