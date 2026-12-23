// Implantação IA · busca-fluxos-formularios
// Busca de fluxos e formulários, abertura direta e painel de etapas com indicadores.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── PESQUISA DIRETA POR FORMULÁRIO (Formulario/PesquisarFormulario) ──
    let searchMode = 'fluxo';
    let allForms = null;

    // Alterna a busca entre fluxos e formulários.
    function setSearchMode(mode) {
      searchMode = mode;
      const fluxo = mode === 'fluxo';
      $('modeFluxoBtn').style.color = fluxo ? 'var(--blue)' : '';
      $('modeFluxoBtn').style.borderColor = fluxo ? 'var(--blue)' : '';
      $('modeFormBtn').style.color = fluxo ? '' : 'var(--blue)';
      $('modeFormBtn').style.borderColor = fluxo ? '' : 'var(--blue)';
      $('svcTitle').textContent = fluxo ? 'Selecione o Serviço / Fluxo' : 'Selecione o Formulário';
      $('svcSub').textContent = fluxo
        ? 'Pesquise pelo nome do serviço, do fluxo ou pelo código'
        : 'Pesquise pelo nome ou código do formulário';
      $('svcSearchInput').placeholder = fluxo ? 'Serviço, fluxo ou código...' : 'Nome ou código do formulário...';
      $('svcSearchInput').value = '';
      if (fluxo) renderFluxos();
      else carregarFormularios();
    }

    // Carrega a lista de formulários para a busca direta.
    async function carregarFormularios() {
      if (allForms) { filterForms(); return; }
      $('svcList').innerHTML = '<div class="svc-empty">Carregando formulários...</div>';
      $('svcCount').textContent = '';
      try {
        const r = await fetch(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
        if (!r.ok) throw new Error('PesquisarFormulario HTTP ' + r.status);
        const d = await r.json();
        let arr = extrairArray(d);
        allForms = arr.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        filterForms();
      } catch (e) {
        $('svcList').innerHTML = `<div class="svc-empty">Erro ao carregar formulários: ${esc(e.message)}</div>`;
      }
    }

    // Filtra os formulários pelo texto digitado.
    function filterForms() {
      if (!allForms) { carregarFormularios(); return; }
      const q = norm($('svcSearchInput').value.trim());
      const lista = q ? allForms.filter(f =>
        norm(f.nome || '').includes(q) ||
        norm(f.descricao || '').includes(q) ||
        String(f.codFormulario || '').includes(q)
      ) : allForms;
      $('svcCount').textContent = lista.length + ' formulário(s) encontrado(s)';
      if (!lista.length) { $('svcList').innerHTML = '<div class="svc-empty">Nenhum formulário encontrado</div>'; return; }
      $('svcList').innerHTML = lista.slice(0, 300).map(f => `
      <div class="svc-card" onclick="abrirFormularioDireto(${parseInt(f.codFormulario, 10) || 0}, '${esc(String(f.nome || '').replace(/'/g, ''))}')">
        <div class="svc-card-icon">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        </div>
        <div class="svc-card-body">
          <div class="svc-card-name">${esc(f.nome || '?')}</div>
          <div class="svc-card-code">cod: ${esc(String(f.codFormulario || '—'))}${f.criadoEmFmt ? ' &middot; criado em ' + esc(f.criadoEmFmt) : ''}</div>
        </div>
        <div class="svc-card-arrow">›</div>
      </div>`).join('');
    }

    // Abre um formulário pesquisado, sem passar por um fluxo.
    async function abrirFormularioDireto(codFormulario, nome) {
      if (!codFormulario) return;
      selFluxo = null;
      selEtapa = { codFormulario, nome, nomeEtapa: '' };
      await openForm(selEtapa);
    }

    // ── FORMULÁRIO EM BRANCO (novo, sem carregar nada do ACTO) ──
    function novoFormularioEmBranco() {
      selFluxo = null;
      selEtapa = null;
      formRaw = { codFormulario: 0, nome: '', descricao: '' };
      campos = [];
      rows = [];
      selCampo = null;
      selCampos = [];
      $('edTopTitle').textContent = 'Novo formulário (em branco)';
      $('canvasTitle').textContent = 'Novo formulário';
      setBc('Novo', 'Formulário em branco');
      $('btnSave').disabled = false;
      renderCtrlBar();
      renderCanvas();
      clearProps();
      showScreen('editor');
      showToast('applyToast', 'Arraste controles da barra para montar o formulário, ou use o Assistente IA.');
    }

    // ── seleciona fluxo → busca formulários ─────────────────────────────────
    async function selectFluxo(idx) {
      selFluxo = allFluxos[idx];
      const fluxoName = selFluxo.nome || selFluxo.descricao || ('Fluxo ' + idx);
      setBc(fluxoName, '');
      $('pickerTitle').textContent = 'Formulários — ' + fluxoName;
      $('pickerSub').textContent = 'Selecione o formulário que deseja editar';
      $('etapaList').innerHTML = '<div style="padding:16px;color:var(--t3);font-size:13px">Carregando formulários...</div>';
      hideErr('pickerErr');
      showScreen('formpicker');

      try {
        showOv('Carregando formulários do fluxo...');
        etapas = [];

        const fluxoId = selFluxo.codFluxo || selFluxo.codigo;
        if (!fluxoId) throw new Error('Fluxo sem código identificável.');

        // TODAS as etapas do fluxo (mesmo sem formulário), com o vínculo
        // oficial de formulário por etapa (suporta o MESMO formulário em
        // várias etapas — um card por vínculo)
        fluxoEtapasTodas = await etapasDoFluxo(fluxoId);

        // nomes dos formulários (o vínculo da etapa pode vir sem nome)
        const nomesForms = {};
        try {
          (await listarFormulariosDoFluxo(fluxoId)).forEach(f => { nomesForms[String(f.codFormulario)] = f.nome; });
        } catch (_) { /* segue com nomeFormulario/fluxograma */ }
        if (!Object.keys(nomesForms).length) {
          try {
            (await listarFormulariosViaFluxograma(fluxoId)).forEach(f => { nomesForms[String(f.codFormulario)] = f.nome; });
          } catch (_) { /* sem nomes */ }
        }

        etapas = [];
        fluxoEtapasTodas.forEach(et => {
          if (et.codFormulario > 0) {
            etapas.push({
              codFormulario: et.codFormulario,
              nome: et.nomeFormulario || nomesForms[String(et.codFormulario)] || ('Formulário ' + et.codFormulario),
              nomeEtapa: et.nome,
              etapaSeq: et.sequencia || 0
            });
          }
        });
        // formulários do fluxo que não estão vinculados a nenhuma etapa
        const vinculados = new Set(etapas.map(e => String(e.codFormulario)));
        Object.keys(nomesForms).forEach(cod => {
          if (!vinculados.has(cod)) {
            etapas.push({ codFormulario: parseInt(cod, 10), nome: nomesForms[cod], nomeEtapa: '', etapaSeq: 999999 });
          }
        });

        hideOv();
        renderEtapas();
      } catch (e) {
        hideOv();
        showErr('pickerErr', e.message);
        $('etapaList').innerHTML = `
        <div style="background:var(--sf);border:1px solid var(--bd);border-radius:var(--rl);padding:18px">
          <p style="font-size:13px;color:var(--t2);margin-bottom:12px">Informe o código do formulário diretamente:</p>
          <div style="display:flex;gap:8px;align-items:center">
            <input class="ti" type="number" id="manualCod" placeholder="Código do formulário" style="max-width:200px">
            <button class="btn-a" onclick="loadManual()">Carregar</button>
          </div>
        </div>`;
      }
    }

    // Lista formulários do fluxo via Formulario/listarFormularioTag (endpoint do ACTO)
    async function listarFormulariosDoFluxo(fluxoId) {
      try {
        const r = await fetch(ACTO + '/api/Formulario/listarFormularioTag?codFluxo=' + fluxoId);
        if (!r.ok) return [];
        const d = await r.json();
        if (d?.result === false) return [];
        let arr = d?.data ?? d ?? [];
        if (!Array.isArray(arr)) {
          const k = Object.keys(arr).find(k => Array.isArray(arr[k]));
          arr = k ? arr[k] : [];
        }
        const seen = new Set();
        return arr
          .map((f, i) => ({
            codFormulario: parseInt(f.codFormulario ?? f.codigoFormulario ?? f.cod ?? f.codigo ?? 0, 10) || 0,
            nome: f.nome || f.nomeFormulario || f.descricao || f.tag || '',
            nomeEtapa: f.nomeEtapa || f.etapa || '',
            sequencia: f.sequencia ?? f.ordenacao ?? i
          }))
          .filter(e => e.codFormulario > 0 && !seen.has(e.codFormulario) && seen.add(e.codFormulario))
          .sort((a, b) => (a.sequencia || 0) - (b.sequencia || 0));
      } catch (_) { return []; }
    }

    // Fallback: extrai formulários dos nós do fluxograma
    async function listarFormulariosViaFluxograma(fluxoId) {
      const qs = 'codEtapa=0&codFluxo=' + fluxoId + '&qtdServico=1&selecao=fluxo';
      const r = await fetch(ACTO + '/api/Fluxo/PesquisarFluxograma?' + qs);
      if (!r.ok) {
        const t = await r.text().catch(() => ''); throw new Error('Fluxograma HTTP ' + r.status + ': ' + t.slice(0, 150));
      }
      const d = await r.json();
      const raw = d.data || d || {};
      let arr = raw.simbolos || raw;
      if (!Array.isArray(arr)) arr = [];
      const seen = new Set();
      return arr
        .filter(n => n.tipo === 'Formulario' && n.id)
        .map(n => {
          const codStr = String(n.id).replace(/Formulario$/i, '');
          return {
            codFormulario: parseInt(codStr, 10) || 0,
            nome: n.label || '',
            nomeEtapa: n.label || '',
            sequencia: n.sequencia || 0
          };
        })
        .filter(e => e.codFormulario > 0 && !seen.has(e.codFormulario) && seen.add(e.codFormulario))
        .sort((a, b) => (a.sequencia || 0) - (b.sequencia || 0));
    }

    // Mapeia formulário → etapa usando os nós do fluxograma: percorre os
    // símbolos em ordem de sequência; cada nó "Formulario" pertence à última
    // etapa vista antes dele
    async function mapearEtapasDoFluxo(fluxoId) {
      try {
        // fonte oficial: Fluxo/Pesquisar → etapas com codFormulario direto
        const rp = await fetch(ACTO + '/api/Fluxo/Pesquisar?codFluxo=' + fluxoId);
        const fx = (await rp.json())?.data || {};
        const mapa = {};
        if (Array.isArray(fx.etapas)) {
          fx.etapas.forEach(et => {
            const cod = parseInt(et.codFormulario, 10);
            if (cod > 0 && !mapa[cod]) mapa[cod] = { etapa: et.nome || '', etapaSeq: et.sequencia || 0 };
          });
        }
        // complemento: inferência pelo fluxograma (formulários usados em ações etc.)
        try {
          const qs = 'codEtapa=0&codFluxo=' + fluxoId + '&qtdServico=1&selecao=fluxo';
          const r = await fetch(ACTO + '/api/Fluxo/PesquisarFluxograma?' + qs);
          const d = await r.json();
          const arr = (d.data || d || {}).simbolos;
          if (Array.isArray(arr)) {
            const ordenados = [...arr].sort((a, b) => (a.sequencia || 0) - (b.sequencia || 0));
            let etapaAtual = '', etapaSeq = 0;
            ordenados.forEach(n => {
              if (n.tipo === 'Etapa') { etapaAtual = n.label || ''; etapaSeq = n.sequencia || 0; }
              else if (n.tipo === 'Formulario' && n.id) {
                const cod = parseInt(String(n.id).replace(/Formulario$/i, ''), 10);
                if (cod && !mapa[cod]) mapa[cod] = { etapa: etapaAtual, etapaSeq };
              }
            });
          }
        } catch (_) { /* segue só com a fonte oficial */ }
        etapas.forEach(e => {
          const info = mapa[e.codFormulario];
          if (info) { e.nomeEtapa = info.etapa; e.etapaSeq = info.etapaSeq; }
        });
      } catch (_) { /* sem etapas — lista simples */ }
    }

    // Desenha um painel por etapa do fluxo com seus formulários e indicadores.
    function renderEtapas() {
      // um painel por etapa (ordem oficial do fluxo); formulários sem etapa
      // entram num painel final
      const nk = s2 => String(s2 || '').trim().toUpperCase();
      const grupos = [];
      const idxGrupo = {};
      (fluxoEtapasTodas || []).forEach(et => {
        if (idxGrupo[nk(et.nome)] !== undefined) return;
        idxGrupo[nk(et.nome)] = grupos.length;
        grupos.push({ etapa: et.nome, etapaSeq: et.sequencia || 0, info: et, forms: [] });
      });
      const semEtapa = { etapa: '', etapaSeq: 999999, info: {}, forms: [] };
      etapas.forEach(e => {
        const g = grupos[idxGrupo[nk(e.nomeEtapa || '')]];
        (g || semEtapa).forms.push(e);
      });
      if (semEtapa.forms.length) grupos.push(semEtapa);
      grupos.sort((a, b) => (a.etapaSeq || 0) - (b.etapaSeq || 0));

      if (!grupos.length) {
        $('etapaList').innerHTML = '<div style="padding:16px;color:var(--t3);font-size:13px">Nenhuma etapa ou formulário encontrado</div>';
        return;
      }

      let html = '';
      grupos.forEach((g, gi) => {
        const info = g.info || {};
        const podeVincular = g.etapa && info.codEtapa;
        const btnForm = podeVincular
          ? `<span class="etapa-painel-btn" title="Selecionar ou trocar o formulário desta etapa"
               onclick="abrirVincFormModal(${info.codEtapa}, ${info.sequencia || 1}, '${esc(String(g.etapa).replace(/'/g, ''))}')">✎ formulário</span>
             <span class="etapa-painel-btn" style="margin-left:12px" title="Criar/editar ações e condições desta etapa"
               onclick="abrirAcoesEtapaModal(${info.codEtapa}, ${info.sequencia || 1}, '${esc(String(g.etapa).replace(/'/g, ''))}')">⚙ ações</span>
             <span class="etapa-painel-btn" style="margin-left:12px" title="Relatório PDF desta etapa: layout, QR Code, marca d'água e caixas de texto"
               onclick="abrirEtapaPdfModal(${info.codEtapa}, ${info.sequencia || 1}, '${esc(String(g.etapa).replace(/'/g, ''))}')">📄 PDF</span>
             <span class="etapa-painel-btn" style="margin-left:12px" title="Criar, editar e excluir alertas desta etapa (e-mail, aplicação e app)"
               onclick="abrirAlertasModal(${info.codEtapa}, '${esc(String(g.etapa).replace(/'/g, ''))}')">🔔 Alertas</span>`
          : '';
        const cardsForms = g.forms.map(e => {
          const i = etapas.indexOf(e);
          const nome = e.nome || e.nomeEtapa || ('Formulário ' + (i + 1));
          // indicadores na linha do formulário; ações/regras/alertas são da
          // ETAPA (repetem entre formulários da mesma etapa) e integrações são
          // deste formulário
          const ind = podeVincular
            ? indicadoresHtml(info.codEtapa, info.sequencia || 1, g.etapa, i)
            : '';
          return `<div class="etapa-card" onclick="selectEtapa(${i})">
            <div class="etapa-num">${i + 1}</div>
            <div class="etapa-info">
              <div class="etapa-name">${esc(nome)}</div>
              <div class="etapa-form">cod: ${esc(String(e.codFormulario || '—'))}</div>
            </div>
            ${ind}
            <div class="etapa-card-sp"></div>
            <div style="color:var(--t3)">›</div>
          </div>`;
        }).join('');

        html += `<div class="etapa-painel">
          <div class="etapa-painel-hd">
            <div class="etapa-painel-num">${g.etapa ? (gi + 1) : '∅'}</div>
            <div class="etapa-painel-nome">${g.etapa ? esc(g.etapa) : 'Sem etapa vinculada'}</div>
            ${btnForm}
          </div>
          ${podeVincular ? `<div class="etapa-painel-acoes" id="acoesEt-${info.codEtapa}">carregando ações…</div>` : ''}
          ${podeVincular ? `<div class="etapa-painel-acoes" id="estEt-${info.codEtapa}">carregando estruturas…</div>` : ''}
          ${g.forms.length
            ? `<div class="etapa-painel-forms">${cardsForms}</div>`
            : (podeVincular
              // sem formulário: os indicadores da ETAPA continuam acessíveis
              // (o de integrações fica desligado, pois depende do formulário)
              ? `<div class="etapa-painel-vazio" style="display:flex;align-items:center;gap:8px"
                  onclick="abrirVincFormModal(${info.codEtapa}, ${info.sequencia || 1}, '${esc(String(g.etapa).replace(/'/g, ''))}')">
                  ${indicadoresHtml(info.codEtapa, info.sequencia || 1, g.etapa, -1)}
                  <span>+ nenhum formulário nesta etapa — clique para selecionar</span></div>`
              : '<div class="etapa-painel-vazio" style="cursor:default">nenhum formulário</div>')}
        </div>`;
      });
      $('etapaList').innerHTML = html;
      carregarAcoesDoPicker();
      carregarEstruturasDoPicker();
      carregarIndicadoresPicker();
    }

    // ── INDICADORES DA ETAPA ────────────────────────────────────────────────
    // Três ícones ao lado do nome: ações (inclui as condições — mesma tela),
    // alertas e integrações. Nascem pretos (nada configurado) e ficam azuis
    // quando o carregamento assíncrono encontra configuração. Cada um leva
    // para a tela onde aquilo se edita.
    const ICO_SVG = {
      acoes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
      regras: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="12" cy="18" r="2"/><path d="M5 8v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M12 13v3"/>',
      alertas: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 6-10 7L2 6"/>',
      integracoes: '<path d="M10 3h4a1 1 0 0 1 1 1v1.5a1.5 1.5 0 0 0 3 0V4h2a1 1 0 0 1 1 1v4h-1.5a1.5 1.5 0 0 0 0 3H21v4a1 1 0 0 1-1 1h-4v-1.5a1.5 1.5 0 0 0-3 0V21h-4a1 1 0 0 1-1-1v-4H6.5a1.5 1.5 0 0 1 0-3H9V5a1 1 0 0 1 1-2z"/>'
    };

    // Os ícones ficam na LINHA DO FORMULÁRIO, então a chave é a linha (f<idx>),
    // não a etapa — uma etapa com dois formulários tem duas linhas de ícones.
    // Etapa sem formulário usa a chave e<codEtapa>.
    const icoKey = (codEtapa, idxForm) => idxForm >= 0 ? ('f' + idxForm) : ('e' + codEtapa);

    // HTML de um ícone de indicador clicável da etapa.
    function icoBtn(tipo, key, titulo, onclick) {
      return `<span class="et-ico" id="ico-${tipo}-${key}" title="${esc(titulo)}" onclick="event.stopPropagation();${onclick}">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
          stroke-linecap="round" stroke-linejoin="round">${ICO_SVG[tipo]}</svg></span>`;
    }

    // HTML dos indicadores (ações, PDF, alertas etc.) de uma etapa.
    function indicadoresHtml(codEtapa, sequencia, nomeEtapa, idxForm) {
      const nm = String(nomeEtapa || '').replace(/'/g, '');
      const k = icoKey(codEtapa, idxForm);
      const abrirAcoes = `abrirAcoesEtapaModal(${codEtapa}, ${sequencia}, '${esc(nm)}')`;
      return `<div class="etapa-ind">
        ${icoBtn('acoes', k, 'Ações e condições da etapa', abrirAcoes)}
        ${icoBtn('alertas', k, 'Alertas da etapa', `abrirAlertasModal(${codEtapa}, '${esc(nm)}')`)}
        ${icoBtn('integracoes', k, idxForm >= 0
        ? 'Integrações deste formulário'
        : 'Sem formulário nesta etapa', idxForm >= 0 ? `abrirIntegDoPicker(${idxForm})` : `avisoSemForm()`)}
      </div>`;
    }

    // Liga ou desliga o destaque de um indicador.
    function acenderIco(tipo, key, ligado) {
      const el = document.getElementById('ico-' + tipo + '-' + key);
      if (el) el.classList.toggle('on', !!ligado);
    }

    // índices (em `etapas`) dos formulários de uma etapa; vazio se não houver
    const nkEt = s => String(s || '').trim().toUpperCase();
    // Índices das linhas de formulário que pertencem à etapa.
    function linhasDaEtapa(et) {
      const idxs = etapas
        .map((e, i) => (nkEt(e.nomeEtapa) === nkEt(et.nome) ? i : -1))
        .filter(i => i >= 0);
      return idxs.length ? idxs.map(i => icoKey(et.codEtapa, i)) : [icoKey(et.codEtapa, -1)];
    }

    // Avisa que a etapa ainda não tem formulário.
    function avisoSemForm() { alert('Esta etapa ainda não tem formulário vinculado.'); }

    // integrações são do FORMULÁRIO: abre o form no editor e já sobe o modal
    async function abrirIntegDoPicker(idx) {
      await openForm(etapas[idx]);
      if (formRaw?.codFormulario) abrirIntegModal();
    }

    // alertas do fluxo (1 chamada) e integrações por formulário (1 por form)
    async function carregarIndicadoresPicker() {
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!fluxoId) return;

      // alertas: 1 chamada para o fluxo; acende todas as linhas da etapa
      try {
        const alertas = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?ativo=1&codFluxo=' + fluxoId);
        const comAlerta = new Set(alertas.filter(a => a.qtdAlertaEtapa > 0).map(a => a.codEtapa));
        (fluxoEtapasTodas || []).forEach(et =>
          linhasDaEtapa(et).forEach(k => acenderIco('alertas', k, comAlerta.has(et.codEtapa))));
      } catch (_) { /* mantém preto */ }

      // integrações: por FORMULÁRIO — cada linha consulta o seu
      for (let i = 0; i < etapas.length; i++) {
        const cod = etapas[i].codFormulario;
        if (!cod) continue;
        try {
          const maps = await jsonArr(ACTO + '/api/Integracao/pesquisarIntegracoesMapeamento?codFormulario=' + cod);
          acenderIco('integracoes', 'f' + i, maps.length > 0);
        } catch (_) { /* mantém preto */ }
        await pausa(120);
      }
    }

    // preenche, de forma assíncrona, as ações configuradas em cada etapa,
    // com destino e condições formatadas (seções OR: E dentro, OU entre)
    async function carregarAcoesDoPicker() {
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!fluxoId) return;
      const nomeEtapaPor = {};
      (fluxoEtapasTodas || []).forEach(e2 => { nomeEtapaPor[String(e2.codEtapa)] = e2.nome; });

      const formatarCondicoes = regras => {
        const secoes = {};
        regras.forEach(rg => {
          const sec = String(rg.condicao ?? 1);
          (secoes[sec] = secoes[sec] || []).push(
            (rg.formularioCampo?.nome || rg.campo || '?') + ' = ' + (rg.formularioCampo?.descValor || rg.descValor || rg.valor));
        });
        const partes = Object.keys(secoes).sort().map(k => secoes[k].join(' E '));
        return partes.length > 1 ? '(' + partes.join(') OU (') + ')' : partes[0] || '';
      };

      for (const et of (fluxoEtapasTodas || [])) {
        const el = document.getElementById('acoesEt-' + et.codEtapa);
        if (!el) continue;
        try {
          const r = await fetchRetry(ACTO + '/api/Etapa/ObterEtapaAcoes?codEtapa=' + et.codEtapa + '&codFluxo=' + fluxoId);
          const linhas = r.ok ? extrairArray(await r.json()) : [];
          // multi-destino: agrupa as linhas pelo codGrupoRegra
          const grupos = {};
          linhas.forEach(ln => {
            const g = String(ln.codGrupoRegra || (ln.codAcao + '-' + ln.ordem));
            if (!grupos[g]) grupos[g] = { acao: ln, destinos: [], regras: [], vistas: new Set() };
            if (ln.codEtapaDestino) grupos[g].destinos.push(nomeEtapaPor[String(ln.codEtapaDestino)] || ('etapa ' + ln.codEtapaDestino));
            (Array.isArray(ln.regras) ? ln.regras : []).forEach(rg => {
              const k = String(rg.codRegra || (rg.codFormularioCampo + '|' + rg.valor));
              if (grupos[g].vistas.has(k)) return;
              grupos[g].vistas.add(k);
              grupos[g].regras.push(rg);
            });
          });
          const textos = Object.values(grupos).map(g => {
            let t = '<span class="acao-chip"><b>' + esc(g.acao.nome || '?') + '</b>';
            if (g.acao.etapaSeguinteFim) t += ' → fim';
            else if (g.destinos.length) t += ' → ' + esc([...new Set(g.destinos)].join(' / '));
            t += '</span>';
            if (g.regras.length) t += ' <span style="color:var(--t3)">se ' + esc(formatarCondicoes(g.regras)) + '</span>';
            return t;
          });
          el.innerHTML = textos.length
            ? '<span style="font-weight:700;color:var(--t3);text-transform:uppercase;font-size:10px;letter-spacing:.05em">Ações:</span> ' + textos.join(' &nbsp;')
            : '<span style="color:var(--t3)">sem ações configuradas</span>';

          // ações são da ETAPA: acendem em todas as linhas dela
          const temAcoes = Object.values(grupos).length > 0;
          linhasDaEtapa(et).forEach(k => acenderIco('acoes', k, temAcoes));
        } catch (_) { el.textContent = ''; }
        await pausa(120);
      }
    }

