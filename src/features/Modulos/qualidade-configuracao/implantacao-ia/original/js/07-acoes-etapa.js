// Implantação IA · acoes-etapa
// Ações e condições das etapas e vínculo rápido de formulário.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── AÇÕES DA ETAPA: criar/editar ações e condições (payloads do acoes.har) ──
    let aeCtx = null;          // {codEtapa, sequencia, nomeEtapa, codFluxo}
    let aeTipos = [];          // tipos de ação do fluxo (Fluxo/ObterAcoes)
    let aeGrupos = [];         // ações agrupadas por codGrupoRegra
    let aeEditGrupo = null;    // grupo em edição (null = nova ação)
    let aeCondCampos = [];

    // Abre as ações e condições de uma etapa.
    async function abrirAcoesEtapaModal(codEtapa, sequencia, nomeEtapa) {
      const codFluxo = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!codFluxo) return;
      aeCtx = { codEtapa, sequencia, nomeEtapa, codFluxo };
      $('aeTitle').textContent = 'Ações da etapa "' + nomeEtapa + '"';
      $('aeStatus').textContent = '';
      $('acoesEtapaModal').classList.add('on');
      aeResetForm();
      try {
        if (!aeTipos.length) {
          const r = await fetchRetry(ACTO + '/api/Fluxo/ObterAcoes?codFluxo=' + codFluxo);
          aeTipos = r.ok ? extrairArray(await r.json()) : [];
        }
        $('aeAcao').innerHTML = '<option value="">Selecione...</option>' + aeTipos.map(t =>
          `<option value="${t.codAcao}">${esc(t.nome || '?')}</option>`).join('');
        // destinos: todas as etapas do fluxo (menos a própria)
        $('aeDestinos').innerHTML = (fluxoEtapasTodas || [])
          .filter(e => e.codEtapa > 0 && e.codEtapa !== codEtapa)
          .map(e => `<label style="display:flex;align-items:center;gap:6px;padding:3px 6px;font-size:12px;cursor:pointer">
            <input type="checkbox" data-ae-dest="${e.codEtapa}" style="accent-color:var(--blue)"> ${esc(e.nome)}</label>`).join('')
          || '<div style="padding:6px;font-size:12px;color:var(--t3)">Sem outras etapas.</div>';
        // etapas com formulário para as condições
        $('aeCondEtapa').innerHTML = '<option value="">Selecione...</option>' + (fluxoEtapasTodas || [])
          .filter(e => e.codEtapa > 0 && e.codFormulario > 0)
          .map(e => `<option value="${e.codEtapa}" data-form="${e.codFormulario}">${esc(e.nome)}</option>`).join('');
        $('aeCondCampo').innerHTML = '';
        $('aeCondValor').innerHTML = '';
        await aeCarregarLista();
      } catch (e) {
        $('aeStatus').textContent = 'Erro: ' + e.message;
      }
    }
    // Fecha a janela de ações e atualiza o painel.
    function fecharAcoesEtapaModal() {
      $('acoesEtapaModal').classList.remove('on');
      renderEtapas();   // atualiza os chips de ações no painel
    }

    // Esconde o destino quando a ação encerra o processo.
    function aeFimChange() { $('aeDestinoWrap').style.display = $('aeFim').checked ? 'none' : ''; }
    // Mostra o texto quando a ação pede confirmação.
    function aeConfirmChange() { $('aeTxtConfWrap').style.display = $('aeConfirmacao').checked ? '' : 'none'; }

    // Carrega as ações existentes da etapa.
    async function aeCarregarLista() {
      $('aeLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      const r = await fetchRetry(ACTO + '/api/Etapa/ObterEtapaAcoes?codEtapa=' + aeCtx.codEtapa + '&codFluxo=' + aeCtx.codFluxo);
      const linhas = r.ok ? extrairArray(await r.json()) : [];
      // agrupa multi-destino pelo codGrupoRegra
      const grupos = {};
      linhas.forEach(ln => {
        const g = String(ln.codGrupoRegra || ('sg-' + ln.codAcao + '-' + ln.ordem));
        if (!grupos[g]) grupos[g] = { acao: ln, destinos: [], regras: [], vistas: new Set() };
        if (ln.codEtapaDestino) grupos[g].destinos.push(ln.codEtapaDestino);
        (Array.isArray(ln.regras) ? ln.regras : []).forEach(rg => {
          const k = String(rg.codRegra || (rg.codFormularioCampo + '|' + rg.valor));
          if (grupos[g].vistas.has(k)) return;
          grupos[g].vistas.add(k);
          grupos[g].regras.push(rg);
        });
      });
      aeGrupos = Object.values(grupos);
      const nomeEtapaPor = {};
      (fluxoEtapasTodas || []).forEach(e => { nomeEtapaPor[String(e.codEtapa)] = e.nome; });
      $('aeLista').innerHTML = aeGrupos.map((g, i) => {
        const destinos = [...new Set(g.destinos)].map(c => nomeEtapaPor[String(c)] || ('etapa ' + c));
        const regrasHtml = g.regras.map(rg => `
          <div style="display:flex;align-items:center;gap:6px;padding:2px 0 2px 26px;font-size:11.5px;color:var(--t2)">
            <span style="flex:1">⚖ ${esc(rg.formularioCampo?.nome || rg.campo || '?')} = ${esc(rg.formularioCampo?.descValor || rg.descValor || rg.valor)}
              <span style="color:var(--t3)">(seção ${esc(String(rg.condicao ?? 1))})</span></span>
            <button type="button" class="cols-move-btn" title="Excluir condição" onclick="aeExcluirCondicao(${rg.codRegra || 0}, ${i})">✕</button>
          </div>`).join('');
        return `<div style="border-bottom:1px solid var(--bd);padding:7px 10px">
          <div style="display:flex;align-items:center;gap:8px;font-size:12.5px">
            <b>${esc(g.acao.nome || '?')}</b>
            <span style="color:var(--t2)">${g.acao.etapaSeguinteFim ? '→ fim' : (destinos.length ? '→ ' + esc(destinos.join(' / ')) : '')}</span>
            <span style="margin-left:auto;display:flex;gap:4px">
              <button type="button" class="cols-move-btn" title="Editar ação" onclick="aeEditar(${i})">✎</button>
              <button type="button" class="cols-move-btn" title="Excluir ação" style="color:var(--danger)" onclick="aeExcluirAcao(${i})">✕</button>
            </span>
          </div>
          ${regrasHtml}
        </div>`;
      }).join('') || '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhuma ação configurada.</div>';
      aeAtualizarSecoes();
    }

    // Atualiza as seções OU da ação em edição.
    function aeAtualizarSecoes() {
      // seções OR existentes da ação em edição + opção de nova seção
      const regras = aeEditGrupo ? aeEditGrupo.regras : [];
      const secoes = [...new Set(regras.map(rg => parseInt(rg.condicao, 10) || 1))].sort((a, b) => a - b);
      $('aeCondSecao').innerHTML =
        secoes.map(sc => `<option value="${sc}">Seção ${sc} (E — mesma seção)</option>`).join('') +
        `<option value="nova">Nova seção (OU)</option>`;
      if (!secoes.length) $('aeCondSecao').value = 'nova';
    }

    // Limpa o formulário de ação.
    function aeResetForm() {
      aeEditGrupo = null;
      $('aeFormTitle').textContent = 'Nova ação';
      $('aeSalvar').textContent = 'Salvar ação';
      $('aeCancelEdit').style.display = 'none';
      $('aeAcao').value = '';
      $('aeOrdem').value = '0';
      $('aeFim').checked = false;
      $('aeConfirmacao').checked = false;
      $('aeTxtConfirmacao').value = '';
      aeFimChange(); aeConfirmChange();
      document.querySelectorAll('#aeDestinos input[data-ae-dest]').forEach(cb => cb.checked = false);
      aeAtualizarSecoes();
    }

    // Carrega uma ação para edição.
    function aeEditar(i) {
      const g = aeGrupos[i];
      if (!g) return;
      aeEditGrupo = g;
      $('aeFormTitle').textContent = 'Editando: ' + (g.acao.nome || '?');
      $('aeSalvar').textContent = 'Salvar alterações';
      $('aeCancelEdit').style.display = '';
      $('aeAcao').value = String(g.acao.codAcao);
      $('aeOrdem').value = String(g.acao.ordem || 0);
      $('aeFim').checked = !!g.acao.etapaSeguinteFim;
      $('aeConfirmacao').checked = !!g.acao.confirmacao;
      $('aeTxtConfirmacao').value = g.acao.textoConfirmacao || '';
      aeFimChange(); aeConfirmChange();
      const dests = new Set(g.destinos.map(String));
      document.querySelectorAll('#aeDestinos input[data-ae-dest]').forEach(cb => {
        cb.checked = dests.has(cb.getAttribute('data-ae-dest'));
      });
      aeAtualizarSecoes();
    }

    // Cria ou atualiza uma ação da etapa no ACTO.
    async function aeSalvarAcao() {
      const codAcao = parseInt($('aeAcao').value, 10);
      if (!codAcao) { alert('Selecione o tipo de ação.'); return; }
      const fim = $('aeFim').checked ? 1 : 0;
      const destinos = [...document.querySelectorAll('#aeDestinos input[data-ae-dest]:checked')]
        .map(cb => parseInt(cb.getAttribute('data-ae-dest'), 10));
      if (!fim && !destinos.length && codAcao !== 5) { alert('Selecione ao menos uma etapa de destino (ou marque "encerra o fluxo").'); return; }
      const tipo = aeTipos.find(t => String(t.codAcao) === String(codAcao));
      $('aeSalvar').disabled = true;
      try {
        const payload = {
          codFluxo: String(aeCtx.codFluxo),
          codEtapa: String(aeCtx.codEtapa),
          seqReprovacao: aeEditGrupo?.acao.seqReprovacao || 0,
          codCliente: 0,
          codAcao,
          codEtapaSeguinte: 0,
          codGrupoRegra: aeEditGrupo ? (aeEditGrupo.acao.codGrupoRegra || 0) : 0,
          nome: tipo?.nome || (aeEditGrupo?.acao.nome || ''),
          etapaSeguinteFim: fim,
          regras: [],
          ordem: parseInt($('aeOrdem').value, 10) || 0,
          criterio: 0,
          nomeEtapaSeguinte: '',
          etapasDestino: fim ? [] : destinos,
          confirmacao: $('aeConfirmacao').checked ? 1 : 0,
          textoConfirmacao: $('aeConfirmacao').checked ? $('aeTxtConfirmacao').value : '',
          textoEtapaNaoEncontrada: aeEditGrupo?.acao.textoEtapaNaoEncontrada || '',
          etapaAcoesIntegracao: []
        };
        const r = await fetchRetry(ACTO + '/api/Etapa/AtualizarEtapaAcao', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        $('aeStatus').textContent = '✓ Ação salva.';
        aeResetForm();
        await aeCarregarLista();
      } catch (e) {
        $('aeStatus').textContent = 'Erro ao salvar ação: ' + e.message;
      } finally { $('aeSalvar').disabled = false; }
    }

    // Exclui uma ação da etapa após confirmação.
    async function aeExcluirAcao(i) {
      const g = aeGrupos[i];
      if (!g || !confirm('Excluir a ação "' + (g.acao.nome || '?') + '" (e suas condições)?')) return;
      try {
        // exclusão é por linha (grupo + destino), como no removerAcao do ACTO
        const destinos = g.destinos.length ? [...new Set(g.destinos)] : [g.acao.codEtapaDestino || 0];
        for (const dest of destinos) {
          const r = await fetchRetry(ACTO + '/api/Etapa/ExcluirEtapaAcao?codGrupoRegra=' + (g.acao.codGrupoRegra || 0) + '&codEtapaDestino=' + (dest || 0), { method: 'DELETE' });
          const d = await r.json().catch(() => ({}));
          if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
          await pausa(150);
        }
        $('aeStatus').textContent = '✓ Ação excluída.';
        if (aeEditGrupo === g) aeResetForm();
        await aeCarregarLista();
      } catch (e) { $('aeStatus').textContent = 'Erro ao excluir: ' + e.message; }
    }

    // ── condições ──
    async function aeCondEtapaChange() {
      aeCondCampos = [];
      $('aeCondCampo').innerHTML = '<option value="">Carregando...</option>';
      $('aeCondValor').innerHTML = '';
      const opt = $('aeCondEtapa').selectedOptions[0];
      const codForm = opt ? parseInt(opt.getAttribute('data-form'), 10) : 0;
      if (!codForm) { $('aeCondCampo').innerHTML = ''; return; }
      const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codForm);
      // mesmos tipos aceitos pelo modal de condições do ACTO
      aeCondCampos = (r.ok ? extrairArray(await r.json()) : []).filter(c => [2, 3, 4, 5, 7, 28, 29].includes(c.codCampo));
      $('aeCondCampo').innerHTML = '<option value="">Selecione...</option>' + aeCondCampos.map((c, i) =>
        `<option value="${i}">${esc(c.nome || c.legenda || '?')} (${esc(tipoLabel(c.codCampo))})</option>`).join('');
    }

    // Carrega os valores do campo escolhido na condição.
    async function aeCondCampoChange() {
      $('aeCondValor').innerHTML = '<option value="">Carregando...</option>';
      const c = aeCondCampos[parseInt($('aeCondCampo').value, 10)];
      if (!c) { $('aeCondValor').innerHTML = ''; return; }
      if (c.codCampo === 4) {   // checkbox: valores fixos, como no ACTO
        $('aeCondValor').innerHTML = '<option value="0">Não Selecionado</option><option value="1">Selecionado</option>';
        return;
      }
      const r = await fetchRetry(ACTO + '/api/Formulario/ObterValorComponete?codFormularioCampo=' + c.codFormularioCampo);
      const d = await r.json().catch(() => ({}));
      const dominios = (d?.data && Array.isArray(d.data.dominios)) ? d.data.dominios : extrairArray(d);
      $('aeCondValor').innerHTML = dominios.length
        ? dominios.map(v => `<option value="${esc(String(v.id ?? v.valor ?? ''))}">${esc(v.descricao || String(v.valor ?? '?'))}</option>`).join('')
        : '<option value="__livre__">(campo sem lista — digitar valor)</option>';
    }

    // Adiciona uma condição à ação.
    async function aeAddCondicao() {
      if (!aeEditGrupo || !aeEditGrupo.acao.codGrupoRegra) {
        alert('Salve a ação primeiro (ou clique em ✎ numa ação existente) para adicionar condições.');
        return;
      }
      const opt = $('aeCondEtapa').selectedOptions[0];
      const codEtapaCampo = opt ? parseInt(opt.value, 10) : 0;
      const codForm = opt ? parseInt(opt.getAttribute('data-form'), 10) : 0;
      const c = aeCondCampos[parseInt($('aeCondCampo').value, 10)];
      let valor = $('aeCondValor').value;
      if (valor === '__livre__') valor = prompt('Valor da condição:') || '';
      if (!codEtapaCampo || !c || valor === '' || valor === null) { alert('Selecione etapa, campo e valor da condição.'); return; }
      let secao = $('aeCondSecao').value;
      if (secao === 'nova') {
        const secoes = aeEditGrupo.regras.map(rg => parseInt(rg.condicao, 10) || 1);
        secao = (secoes.length ? Math.max(...secoes) : 0) + 1;
      }
      try {
        const payload = {
          codRegra: 0,
          codGrupoRegra: aeEditGrupo.acao.codGrupoRegra,
          codFluxo: 0,
          codEtapa: codEtapaCampo,
          codCliente: 0,
          codAcao: 0,
          codFormularioCampo: c.codFormularioCampo,
          codFormulario: codForm,
          valor: String(valor),
          codEtapaSeguinte: 0,
          condicao: parseInt(secao, 10) || 1
        };
        const r = await fetchRetry(ACTO + '/api/Etapa/InserirEtapaAcoesRegra', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        $('aeStatus').textContent = '✓ Condição adicionada.';
        const grupoAtual = aeEditGrupo.acao.codGrupoRegra;
        await aeCarregarLista();
        // mantém a mesma ação em edição
        const idx = aeGrupos.findIndex(g => g.acao.codGrupoRegra === grupoAtual);
        if (idx >= 0) aeEditar(idx);
      } catch (e) { $('aeStatus').textContent = 'Erro ao adicionar condição: ' + e.message; }
    }

    // Exclui uma condição.
    async function aeExcluirCondicao(codRegra, grupoIdx) {
      if (!codRegra || !confirm('Excluir esta condição?')) return;
      try {
        const r = await fetchRetry(ACTO + '/api/Etapa/ExcluirEtapaAcoesRegra?codRegra=' + codRegra, { method: 'DELETE' });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        $('aeStatus').textContent = '✓ Condição excluída.';
        const grupoAtual = aeEditGrupo?.acao.codGrupoRegra;
        await aeCarregarLista();
        if (grupoAtual) {
          const idx = aeGrupos.findIndex(g => g.acao.codGrupoRegra === grupoAtual);
          if (idx >= 0) aeEditar(idx);
        }
      } catch (e) { $('aeStatus').textContent = 'Erro ao excluir condição: ' + e.message; }
    }

    // ── vínculo rápido de formulário pela etapa do picker ──
    let vfEtapa = null;
    let vfForms = null;

    // Abre a troca do formulário vinculado à etapa.
    async function abrirVincFormModal(codEtapa, sequencia, nomeEtapa) {
      vfEtapa = { codEtapa, sequencia, nomeEtapa };
      $('vfTitle').textContent = 'Formulário da etapa "' + nomeEtapa + '"';
      $('vfBusca').value = '';
      $('vfStatus').textContent = '';
      $('vincFormModal').classList.add('on');
      $('vfLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando formulários...</div>';
      try {
        if (!vfForms) {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarFormulario?dataCriacaoFim=&dataCriacaoIni=&nome=');
          vfForms = extrairArray(await r.json())
            .sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR', { sensitivity: 'base' }));
        }
        renderVincForms('');
      } catch (e) {
        $('vfLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }
    // Fecha a janela de vínculo.
    function fecharVincFormModal() { $('vincFormModal').classList.remove('on'); }

    // Lista os formulários para vincular.
    function renderVincForms(filtro) {
      const q = norm(filtro || '');
      const lista = (vfForms || []).filter(f =>
        !q || norm(f.nome || '').includes(q) || String(f.codFormulario || '').includes(q));
      $('vfLista').innerHTML = lista.slice(0, 300).map(f => `
        <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer"
          onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''"
          onclick="selecionarVincForm(${parseInt(f.codFormulario, 10) || 0})">
          <span style="flex:1">${esc(f.nome || '?')}</span>
          <span style="color:var(--t3);font-family:monospace">${esc(String(f.codFormulario || ''))}</span>
        </div>`).join('') || '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum formulário encontrado.</div>';
    }

    // Filtra a lista de vínculo.
    function filtrarVincForms() { renderVincForms($('vfBusca').value); }

    // Vincula o formulário escolhido à etapa.
    async function selecionarVincForm(codFormulario) {
      if (!vfEtapa) return;
      const fluxoId = selFluxo?.codFluxo || selFluxo?.codigo;
      $('vfStatus').textContent = codFormulario ? 'Vinculando...' : 'Desvinculando...';
      try {
        await vincularFormularioEtapa(fluxoId, vfEtapa.codEtapa, vfEtapa.sequencia, codFormulario || '');
        $('vfStatus').textContent = '✓ Salvo.';
        fecharVincFormModal();
        // recarrega o picker para refletir o vínculo
        const idxFluxo = allFluxos.indexOf(selFluxo);
        if (idxFluxo >= 0) selectFluxo(idxFluxo);
      } catch (e) {
        $('vfStatus').textContent = 'Erro: ' + e.message;
      }
    }

    // Volta para a busca de fluxos.
    function goToFluxos() { showScreen('service'); }
    // Volta para a seleção de formulário.
    function goToFormPicker() { if (selFluxo) { showScreen('formpicker'); renderEtapas(); } else { showScreen('service'); } }

    // Abre um fluxo pelo código informado.
    async function loadManual() {
      const cod = ($('manualCod')?.value || '').trim();
      if (!cod) return;
      await openForm({ codFormulario: parseInt(cod, 10), nome: '', nomeEtapa: 'Manual' });
    }

    // Abre o formulário da etapa escolhida.
    async function selectEtapa(idx) {
      selEtapa = etapas[idx];
      await openForm(selEtapa);
    }

