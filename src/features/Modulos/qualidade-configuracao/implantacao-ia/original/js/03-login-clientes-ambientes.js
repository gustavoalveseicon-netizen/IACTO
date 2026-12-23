// Implantação IA · login-clientes-ambientes
// Login ACTO, escolha de cliente e troca/autenticação em outros ambientes.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── login ───────────────────────────────────────────────────────────────
    function loginReady() { $('loginBtn').disabled = !($('loginUser').value.trim() && $('loginPass').value); }

    // Autentica no ACTO pelo servidor e abre a busca de fluxos.
    async function doLogin() {
      const user = $('loginUser').value.trim(), pass = $('loginPass').value;
      const destino = $('loginEnv') ? $('loginEnv').value : 'acto';
      hideErr('loginErr');
      $('loginBtn').disabled = true; $('loginLbl').textContent = 'Autenticando...'; $('loginLoader').style.display = 'block';
      try {
        showOv('Autenticando em ' + ((ACTO_ENVS[destino] || {}).label || destino) + '...');
        const r = await fetch(SIGA_API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user, password: pass, destino }) });
        if (!r.ok) { const e = await r.json().catch(() => { }); throw new Error(e?.error || (r.status === 401 ? 'Usuário ou senha inválidos.' : 'Erro HTTP ' + r.status)); }
        const d = await r.json();
        if (!d.token) throw new Error('Token não recebido.');
        activeEnvKey = d.envKey || destino;
        ACTO = getBackend();
        FLUXOS_URL = getFluxosUrl();
        sessionStorage.setItem('acto_envKey', activeEnvKey);
        localStorage.setItem(SIGA_TOKEN_KEY, d.token);
        loggedUser = d.username || user;
        paramClientes = d.clientes || [];
        sessionStorage.setItem('acto_tok', d.token);
        sessionStorage.setItem('acto_user', loggedUser);
        sessionStorage.setItem('acto_clientes', JSON.stringify(paramClientes));
        envSessions[activeEnvKey] = { token: d.token, clientes: paramClientes, preScoped: !!d.preScoped };
        saveEnvSessions();
        $('userLabel').textContent = user + (activeEnvKey !== 'acto' ? ' — ' + (ACTO_ENVS[activeEnvKey] || {}).label : '');
        $('userPill').classList.add('on');
        $('logoutBtn').style.display = ''; $('clientBtn').style.display = '';
        $('copBtn').style.display = '';
        hideOv();
        showScreen('service');
        // preScoped (Manaus, Ribeirão das Neves): o bearer já sai
        // escopado no cliente único daquele ambiente, sem precisar escolher.
        if (d.preScoped && paramClientes.length) {
          activeClientIdx = 0; sessionStorage.setItem('acto_clientIdx', '0');
          await carregarFluxosDoCliente();
        } else {
          pedirCliente();
          openClientModal();
        }
        loadAiConfig();
      } catch (e) { hideOv(); showErr('loginErr', e.message); }
      finally { $('loginBtn').disabled = false; $('loginLbl').textContent = 'Entrar'; $('loginLoader').style.display = 'none'; loginReady(); }
    }

    // Sair de verdade: derruba a sessão ACTO no SERVIDOR antes de limpar o
    // navegador. Até 21/08/2026 este botão só fazia `location.href = '/'` — não
    // apagava nem o token daqui. Como o JWT vale 7 dias e a sessão ACTO vive em
    // memória no servidor, voltar ao módulo caía direto no `restoreSession` e
    // entrava sem pedir senha: o "Sair" não saía de nada.
    //
    // Esta é a única tela que mantém sessão de VÁRIOS ambientes ao mesmo tempo
    // (`envSessions`, que existe para copiar formulário entre prefeituras).
    // Cada ambiente tem token próprio e sessão própria no servidor, então o
    // logout percorre todos — derrubar só o ativo deixaria os outros de pé.
    async function doLogout() {
      const b = $('logoutBtn');
      if (b) { b.disabled = true; b.textContent = 'Saindo...'; }

      const tokens = new Set();
      const atual = localStorage.getItem(SIGA_TOKEN_KEY) || sessionStorage.getItem('acto_tok');
      if (atual) tokens.add(atual);
      Object.values(envSessions).forEach(s => { if (s && s.token) tokens.add(s.token); });

      // allSettled: um ambiente fora do ar não pode impedir o logout dos outros
      // nem a limpeza local. Offline, limpa o que dá e segue.
      //
      // O timeout não é zelo: a navegação abaixo espera este await, então sem
      // teto de tempo um backend pendurado deixaria o usuário preso em
      // "Saindo..." para sempre — justo em quem está tentando sair. 4s é
      // folgado para uma chamada que só apaga sessão; estourando, a limpeza
      // local acontece do mesmo jeito e o navegador perde o acesso à sessão.
      await Promise.allSettled([...tokens].map(t =>
        fetch(SIGA_API + '/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': 'Bearer ' + t },
          signal: AbortSignal.timeout(4000)
        })
      ));

      Object.keys(envSessions).forEach(k => delete envSessions[k]);
      localStorage.removeItem(SIGA_TOKEN_KEY);
      limparSessaoModulo();   // envSessions, ambiente e cliente escolhidos
      voltarAoIacto();
    }

    // ── modal clientes ──────────────────────────────────────────────────────
    // Entradas virtuais de outros ambientes ACTO (Padrão, Manaus, Ribeirão das
    // Neves) que aparecem junto aos clientes reais — sempre exclui o ambiente
    // ativo (não faz sentido oferecer "trocar" para onde já se está).
    const VIRTUAL_CLIENTS_INFO = {
      acto:             { chave: 'ACTO (Padrão)', valor: '—' },
      homolog:          { chave: 'ACTO Homologação', valor: '—' },
      manaus:           { chave: 'Prefeitura Municipal de Manaus', valor: '281' },
      ribeiraodasneves: { chave: 'Prefeitura Municipal de Ribeirão das Neves', valor: '271' },
      creasp:           { chave: 'CREA-SP', valor: '—' },
      acto_eicon:       { chave: 'Eicon', valor: '282' }
    };
    // Lista os outros ambientes como destinos selecionáveis de cliente.
    function getVirtualClients() {
      return Object.keys(ACTO_ENVS)
        .filter(k => k !== activeEnvKey)
        .map(k => ({ ...(VIRTUAL_CLIENTS_INFO[k] || { chave: ACTO_ENVS[k].label, valor: '—' }), _envKey: k }));
    }

    // Clientes da conta mais os ambientes disponíveis.
    function getAllClients() { return [...paramClientes, ...getVirtualClients()]; }

    // Abre o tutorial da tela.
    function abrirTutorial() { $('tutorialModal').classList.add('on'); }
    // Fecha o tutorial.
    function fecharTutorial() { $('tutorialModal').classList.remove('on'); }

    // Abre a janela de escolha do cliente.
    function openClientModal() {
      filtClients = getAllClients();
      $('clientSearch').value = '';
      renderClients();
      $('clientModal').classList.add('on');
      $('clientSearch').focus();
    }
    // Fecha a janela de clientes.
    function closeClientModal() { $('clientModal').classList.remove('on'); }
    // Filtra os clientes pelo texto digitado.
    function filterClients() {
      const q = norm($('clientSearch').value.trim());
      const all = getAllClients();
      filtClients = q ? all.filter(c => norm(c.chave).includes(q) || norm(c.valor).includes(q)) : [...all];
      renderClients();
    }
    // Desenha a lista de clientes filtrada.
    function renderClients() {
      const el = $('clientList');
      if (!filtClients.length) { el.innerHTML = '<div class="mempty">Nenhum cliente encontrado</div>'; return; }
      const all = getAllClients();
      el.innerHTML = filtClients.map(c => {
        const isVirtual = !!c._envKey;
        // os ambientes são objetos recriados a cada chamada: localizar pela chave, não pela referência
        const ri = isVirtual ? all.findIndex(x => x._envKey === c._envKey) : all.indexOf(c);
        const badge = isVirtual ? ' <span style="font-size:10px;background:var(--blue-l);color:var(--blue);padding:1px 5px;border-radius:3px">ambiente</span>' : '';
        return `<div class="mitem${ri === activeClientIdx ? ' active' : ''}" onclick="selectClient(${ri})">
        <div class="mav">${esc(initials(c.chave))}</div>
        <div><div class="mitem-name">${esc(c.chave)}${badge}</div><div class="mitem-sub">Cód. ${esc(String(c.valor))}</div></div>
      </div>`;
      }).join('');
    }

    // Seleciona o cliente no ACTO e carrega os fluxos dele.
    async function selectClient(idx) {
      const all = getAllClients();
      const client = all[idx];
      if (!client) { openClientModal(); return; }
      closeClientModal();

      // Ambiente alternativo: re-loga naquele ambiente. Nada muda na tela até o
      // login dar certo (cancelar a senha não pode deixar a lista presa).
      if (client._envKey) {
        return switchToEnv(client._envKey);
      }

      activeClientIdx = idx;
      sessionStorage.setItem('acto_clientIdx', String(idx));
      $('svcList').innerHTML = '<div class="svc-empty">Carregando...</div>';
      $('svcCount').textContent = '';

      try {
        showOv('Autenticando cliente...');
        const sigaToken = localStorage.getItem(SIGA_TOKEN_KEY);
        const r = await fetch(SIGA_API + '/api/acto/select-client', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + sigaToken },
          body: JSON.stringify({ clientId: client.id || client.valor })
        });
        if (!r.ok) {
          const errTxt = await r.text().catch(() => '');
          let errMsg = ''; try { errMsg = JSON.parse(errTxt).error || ''; } catch { errMsg = errTxt.slice(0, 120); }
          if (r.status === 401) {
            localStorage.removeItem(SIGA_TOKEN_KEY); limparSessaoModulo();
            hideOv(); showScreen('login');
            $('loginErr').textContent = 'Sessão expirada. Faça login novamente.'; $('loginErr').classList.add('on'); $('loginErr').style.display = '';
            return;
          }
          throw new Error('select-client HTTP ' + r.status + (errMsg ? ' — ' + errMsg : ''));
        }

        showOv('Carregando fluxos...');
        const resp = await fetch(FLUXOS_URL, {
          method: 'GET',
          headers: { 'Accept': 'application/json, text/plain, */*', 'Authorization': 'Bearer ' + sessionStorage.getItem('acto_tok') }
        });
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          let errMsg = ''; try { errMsg = JSON.parse(errTxt).error || JSON.parse(errTxt).message || ''; } catch { errMsg = errTxt.slice(0, 120); }
          throw new Error('Fluxos HTTP ' + resp.status + (errMsg ? ' — ' + errMsg : ''));
        }
        const json = await resp.json();
        if (json.result === false) throw new Error('ACTO: ' + (json.message || 'result:false'));

        allFluxos = (json.data || json || []).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        filtFluxos = [...allFluxos];
        hideOv();
        renderFluxos();
        copTentarAberturaAuto(); // cliente acabou de ser escolhido aqui
      } catch (e) {
        hideOv();
        $('svcList').innerHTML = `<div class="svc-empty" style="text-align:left;padding:16px 20px"><b style="color:var(--danger)">Erro ao carregar fluxos:</b><br><span style="font-size:12px;font-family:monospace;white-space:pre-wrap">${esc(e.message)}</span><br><br><button class="btn-s" onclick="openClientModal()" style="margin-top:6px">Tentar novamente</button></div>`;
      }
    }

    // ── carrega fluxos sem chamar select-client (envs preScoped) ────────────
    async function carregarFluxosDoCliente() {
      try {
        showOv('Carregando fluxos...');
        const resp = await fetch(FLUXOS_URL, {
          method: 'GET',
          headers: { 'Accept': 'application/json, text/plain, */*', 'Authorization': 'Bearer ' + sessionStorage.getItem('acto_tok') }
        });
        if (!resp.ok) throw new Error('Fluxos HTTP ' + resp.status);
        const json = await resp.json();
        if (json.result === false) throw new Error('ACTO: ' + (json.message || 'result:false'));
        allFluxos = (json.data || json || []).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        filtFluxos = [...allFluxos];
        hideOv();
        showScreen('service');
        renderFluxos();
      } catch (e) {
        hideOv();
        $('svcList').innerHTML = `<div class="svc-empty" style="text-align:left;padding:16px 20px"><b style="color:var(--danger)">Erro ao carregar fluxos:</b><br><span style="font-size:12px;font-family:monospace;white-space:pre-wrap">${esc(e.message)}</span><br><br><button class="btn-s" onclick="openClientModal()" style="margin-top:6px">Tentar novamente</button></div>`;
      }
    }

    // ── modal de senha para autenticação em outro ambiente (substitui prompt() nativo) ──
    let _envAuthResolve = null;
    // Pede a senha para autenticar em outro ambiente.
    function askEnvAuth(envKeyOuLista) {
      return new Promise(resolve => {
        _envAuthResolve = resolve;
        const lista = Array.isArray(envKeyOuLista) ? envKeyOuLista : [envKeyOuLista];
        const sel = $('envAuthEnvSel');
        const wrap = $('envAuthEnvWrap');
        if (lista.length > 1) {
          sel.innerHTML = lista.map(k => `<option value="${esc(k)}">${esc((ACTO_ENVS[k] || {}).label || k)}</option>`).join('');
          wrap.style.display = '';
          sel.dataset.only = '';
          $('envAuthTitle').textContent = 'Autenticar ambiente';
        } else {
          wrap.style.display = 'none';
          sel.dataset.only = lista[0] || '';
          $('envAuthTitle').textContent = 'Senha para ' + ((ACTO_ENVS[lista[0]] || {}).label || lista[0]);
        }
        $('envAuthPass').value = '';
        $('envAuthModal').classList.add('on');
        setTimeout(() => $('envAuthPass').focus(), 50);
      });
    }
    // Confirma a janela de senha de ambiente.
    function confirmarEnvAuthModal() {
      const sel = $('envAuthEnvSel');
      const envKey = sel.dataset.only || sel.value;
      const pass = $('envAuthPass').value;
      $('envAuthModal').classList.remove('on');
      if (_envAuthResolve) { _envAuthResolve(pass ? { envKey, pass } : null); _envAuthResolve = null; }
    }
    // Fecha a janela de senha e devolve o resultado.
    function fecharEnvAuthModal(val) {
      $('envAuthModal').classList.remove('on');
      if (_envAuthResolve) { _envAuthResolve(val); _envAuthResolve = null; }
    }

    // ── troca de ambiente (Manaus, Ribeirão das Neves) ──────────────────────
    async function switchToEnv(envKey) {
      const user = sessionStorage.getItem('acto_user') || loggedUser;
      const auth = await askEnvAuth(envKey);
      if (!auth) { openClientModal(); return; }
      const pass = auth.pass;
      try {
        showOv('Autenticando em ' + (ACTO_ENVS[envKey] || {}).label + '...');
        const r = await fetch(SIGA_API + '/api/auth/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: user, password: pass, destino: envKey })
        });
        if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e?.error || 'HTTP ' + r.status); }
        const d = await r.json();
        if (!d.token) throw new Error('Token não recebido.');
        activeEnvKey = d.envKey || envKey;
        ACTO = getBackend(); FLUXOS_URL = getFluxosUrl();
        sessionStorage.setItem('acto_envKey', activeEnvKey);
        localStorage.setItem(SIGA_TOKEN_KEY, d.token);
        paramClientes = d.clientes || [];
        sessionStorage.setItem('acto_tok', d.token);
        sessionStorage.setItem('acto_clientes', JSON.stringify(paramClientes));
        envSessions[activeEnvKey] = { token: d.token, clientes: paramClientes, preScoped: !!d.preScoped };
        saveEnvSessions();
        $('userLabel').textContent = user + ' — ' + (ACTO_ENVS[activeEnvKey] || {}).label;
        hideOv();
        // preScoped = bearer já está no cliente certo, carrega fluxos direto
        if (d.preScoped && paramClientes.length) {
          activeClientIdx = 0; sessionStorage.setItem('acto_clientIdx', '0');
          await carregarFluxosDoCliente();
        } else if (paramClientes.length === 1) {
          activeClientIdx = 0; sessionStorage.setItem('acto_clientIdx', '0');
          await selectClient(0);
        } else {
          // os fluxos na tela eram do ambiente anterior
          activeClientIdx = -1; sessionStorage.removeItem('acto_clientIdx');
          allFluxos = []; filtFluxos = [];
          pedirCliente((ACTO_ENVS[activeEnvKey] || {}).label);
          openClientModal();
        }
      } catch (e) { hideOv(); alert('Falha: ' + e.message); openClientModal(); }
    }

    // Lista vazia pedindo a escolha do cliente.
    function pedirCliente(ambiente) {
      $('svcCount').textContent = '';
      $('svcList').innerHTML = '<div class="svc-empty">Escolha o cliente' + (ambiente ? ' de ' + esc(ambiente) : '')
        + ' para ver os fluxos.<br><button class="btn-s" type="button" onclick="openClientModal()" style="margin-top:8px">Escolher cliente</button></div>';
    }

    // ── clonar entre ambientes (modal com login destino) ────────────────────
    // Valida a sessão de um ambiente no servidor; remove do cache se morta
    async function validarEnvSession(envKey) {
      const sess = envSessions[envKey];
      if (!sess || !sess.token) return false;
      try {
        const r = await fetch(SIGA_API + '/api/auth/status', { headers: { 'Authorization': 'Bearer ' + sess.token } });
        if (!r.ok) throw new Error();
        const d = await r.json();
        if (!d.hasSession) throw new Error();
        sess.preScoped = !!d.preScoped;
        saveEnvSessions();
        return true;
      } catch {
        delete envSessions[envKey];
        saveEnvSessions();
        return false;
      }
    }

    // Inicia a cópia de formulário ou fluxo para outro ambiente.
    async function abrirClonarEntreAmbientes(modo) {
      if (modo === 'form' && (!formRaw || !campos.length)) { alert('Carregue um formulário primeiro.'); return; }
      if (modo === 'fluxo' && !etapas.length) { alert('Abra um fluxo com formulários primeiro.'); return; }
      // Valida as sessões em cache contra o servidor (podem ter morrido num restart);
      // os ambientes sem login são escolhidos (e autenticados) na própria lista de destino
      showOv('Verificando ambientes autenticados...');
      const cacheados = Object.keys(envSessions).filter(k => k !== activeEnvKey);
      for (const k of cacheados) await validarEnvSession(k);
      hideOv();
      abrirCopiarModal(modo, true);
    }

    // Autentica em outro ambiente e guarda a sessão para a cópia.
    async function autenticarEnvParaCache(envKey, pass) {
      const user = sessionStorage.getItem('acto_user') || loggedUser;
      try {
        showOv('Autenticando em ' + (ACTO_ENVS[envKey] || {}).label + '...');
        const r = await fetch(SIGA_API + '/api/auth/login', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: user, password: pass, destino: envKey })
        });
        if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e?.error || 'HTTP ' + r.status); }
        const d = await r.json();
        if (!d.token) throw new Error('Token não recebido.');
        envSessions[d.envKey || envKey] = { token: d.token, clientes: d.clientes || [], preScoped: !!d.preScoped };
        saveEnvSessions();
        hideOv();
        return true;
      } catch (e) { hideOv(); alert('Falha: ' + e.message); return false; }
    }

    // ── fluxos (refresh manual) ─────────────────────────────────────────────
    async function loadFluxos() {
      if (activeClientIdx >= 0 && getAllClients()[activeClientIdx]) { selectClient(activeClientIdx); return; }
      openClientModal();
    }

    // Nome do serviço pode vir em chaves variadas conforme a versão da API
    const fluxoServico = f => f.nomeServico || f.servico || f.nomeCatalogo || f.catalogo || '';

    // Desenha a lista de fluxos encontrados.
    function renderFluxos() {
      $('svcCount').textContent = filtFluxos.length + ' fluxo(s) encontrado(s)';
      if (!filtFluxos.length) { $('svcList').innerHTML = '<div class="svc-empty">Nenhum fluxo encontrado</div>'; return; }
      $('svcList').innerHTML = filtFluxos.map((f, i) => {
        const svc = fluxoServico(f);
        return `
      <div class="svc-card" onclick="selectFluxo(${allFluxos.indexOf(f)})">
        <div class="svc-card-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        </div>
        <div class="svc-card-body">
          <div class="svc-card-name">${esc(f.nome || f.descricao || 'Fluxo ' + (i + 1))}</div>
          <div class="svc-card-code">${svc ? esc(svc) + ' &middot; ' : ''}cod: ${esc(String(f.codFluxo || f.codigo || '—'))}</div>
        </div>
        <div class="svc-card-arrow">›</div>
      </div>`;
      }).join('');
    }

    // Filtra fluxos (ou formulários) enquanto se digita.
    function filterFluxos() {
      if (searchMode === 'form') { filterForms(); return; }
      const q = norm($('svcSearchInput').value.trim());
      // pesquisa em nome do fluxo, descrição, nome do serviço e código
      filtFluxos = q ? allFluxos.filter(f =>
        norm(f.nome || '').includes(q) ||
        norm(f.descricao || '').includes(q) ||
        norm(fluxoServico(f)).includes(q) ||
        String(f.codFluxo || f.codigo || '').includes(q)
      ) : [...allFluxos];
      renderFluxos();
    }

