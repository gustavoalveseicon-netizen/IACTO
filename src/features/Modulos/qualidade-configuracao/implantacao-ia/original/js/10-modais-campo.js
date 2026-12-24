// Implantação IA · modais-campo
// Itens e fontes de dados, critérios de data, subformulário, faixas de CEP, estilo e gravação.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── MODAL ITENS / FONTE DE DADOS (Combo/Radio — réplica do edicaoItensFonte) ──
    let itensFonte = [];
    let dominiosCache = null;

    // Abre itens e fonte de dados do campo de lista.
    function abrirItensModal() {
      if (!selCampo) return;
      const c = selCampo;
      const origem = campoTemFonteExterna(c) ? 2 : 0;
      (origem === 2 ? $('itOrigemDominio') : $('itOrigemInterno')).checked = true;
      itensFonte = (origem !== 2 && Array.isArray(c.opcoes)) ? JSON.parse(JSON.stringify(c.opcoes)) : [];
      $('itDescricao').value = ''; $('itValor').value = ''; $('itSelecionado').checked = false;
      $('itDominioBusca').value = '';
      renderItensLista();
      itensOrigemChange();
      if (origem === 2) carregarDominios(c.codDomProcesso);
      $('itensModal').classList.add('on');
    }
    // Fecha a janela de itens.
    function fecharItensModal() { $('itensModal').classList.remove('on'); }

    // Alterna entre itens internos e domínio.
    function itensOrigemChange() {
      const dominio = $('itOrigemDominio').checked;
      $('itBlocoInterno').style.display = dominio ? 'none' : '';
      $('itBlocoDominio').style.display = dominio ? '' : 'none';
      if (dominio) carregarDominios(selCampo?.codDomProcesso);
    }

    // Extrai um array de qualquer formato de resposta ({data:[...]},
    // {data:{dominios:[...]}}, [...]) — procura em até 2 níveis
    function extrairArray(d) {
      if (Array.isArray(d)) return d;
      if (!d || typeof d !== 'object') return [];
      if (Array.isArray(d.data)) return d.data;
      for (const v of Object.values(d)) {
        if (Array.isArray(v)) return v;
        if (v && typeof v === 'object') {
          const inner = Object.values(v).find(x => Array.isArray(x));
          if (inner) return inner;
        }
      }
      return [];
    }

    // Carrega os domínios de dados do ACTO.
    async function carregarDominios(selecionado) {
      const sel = $('itDominio');
      sel.innerHTML = '<option value="">Carregando domínios...</option>';
      try {
        // não cacheia lista vazia — permite nova tentativa
        if (!dominiosCache || !dominiosCache.length) {
          let r = await fetch(ACTO + '/api/DominioProcesso/ListarDominios');
          if (!r.ok) throw new Error('ListarDominios HTTP ' + r.status);
          let d = await r.json();
          if (d?.result === false) throw new Error(d.message || 'ListarDominios result:false');
          let arr = extrairArray(d);
          // fallback: alguns ambientes usam ObterDominioAtivo
          if (!arr.length) {
            r = await fetch(ACTO + '/api/DominioProcesso/ObterDominioAtivo');
            if (r.ok) { d = await r.json(); arr = extrairArray(d); }
          }
          console.log('[dominios] carregados:', arr.length, arr[0] ? 'chaves: ' + Object.keys(arr[0]).join(',') : '');
          dominiosCache = arr;
        }
        renderDominioOptions('', selecionado);
        // domínio já vinculado ao campo: carrega as colunas de imediato
        if (selecionado) dominioSelecionadoChange();
      } catch (e) {
        console.error('[dominios] erro:', e);
        sel.innerHTML = '<option value="">Erro ao carregar domínios: ' + esc(e.message) + '</option>';
        $('itColunasStatus').textContent = 'Erro ao carregar domínios: ' + e.message;
      }
    }

    // Preenche o seletor de domínios.
    function renderDominioOptions(filtro, selecionado) {
      const sel = $('itDominio');
      const q = norm(filtro || '');
      const lista = (dominiosCache || []).filter(d => !q || norm(d.nome || d.descricao || '').includes(q));
      sel.innerHTML = lista.map(d =>
        `<option value="${esc(String(d.codDomProcesso ?? d.codigo ?? ''))}">${esc(d.nome || d.descricao || '?')}</option>`).join('')
        || '<option value="">Nenhum domínio encontrado</option>';
      if (selecionado) sel.value = String(selecionado);
    }

    // Filtra os domínios.
    function filtrarDominios() {
      renderDominioOptions($('itDominioBusca').value, $('itDominio').value);
    }

    // Ao escolher o domínio, carrega os valores e extrai as colunas para o
    // usuário escolher qual é a lista exibida e qual é o valor (fluxo do
    // selecionarDominio/carregarDominio do ACTO)
    let dominioValoresCache = {};

    // Carrega as colunas do domínio escolhido.
    async function dominioSelecionadoChange() {
      const cod = parseInt($('itDominio').value, 10);
      $('itColunasWrap').style.display = 'none';
      $('itColunasStatus').textContent = '';
      if (!cod) return;
      $('itColunasStatus').textContent = 'Carregando colunas do domínio...';
      try {
        if (!dominioValoresCache[cod]) {
          const r = await fetch(ACTO + '/api/DominioProcesso/ListarValoresDominioProcesso?codDomProcesso=' + cod + '&status=1');
          if (!r.ok) throw new Error('ListarValores HTTP ' + r.status);
          const d = await r.json();
          dominioValoresCache[cod] = extrairArray(d);
        }
        const valores = dominioValoresCache[cod];
        if (!valores.length) { $('itColunasStatus').textContent = 'O domínio não tem valores cadastrados.'; return; }
        // mesmas exclusões de colunas do carregarDominio do ACTO
        const colunas = Object.keys(valores[0]).filter(f =>
          f !== 'ativo' && f !== 'ordenacao' && f !== '_id' && f !== 'nomeCatalogo' && f !== 'codCatalogo' && !f.endsWith('_ordem'));
        const opts = colunas.map(cn => `<option value="${esc(cn)}">${esc(cn)}</option>`).join('');
        $('itColDescricao').innerHTML = opts;
        $('itColValor').innerHTML = opts;
        // pré-seleciona a configuração existente do campo
        const p = propObjOf(selCampo) || {};
        const descAtual = selCampo?.dominioDescricao || p.descricao;
        const valAtual = selCampo?.dominioId || p.id;
        if (descAtual && colunas.includes(descAtual)) $('itColDescricao').value = descAtual;
        if (valAtual && colunas.includes(valAtual)) $('itColValor').value = valAtual;
        $('itColunasPreview').textContent = valores.length + ' valor(es) no domínio. Ex.: ' +
          colunas.slice(0, 3).map(cn => cn + '=' + String(valores[0][cn]).slice(0, 20)).join(' · ');
        $('itColunasStatus').textContent = '';
        $('itColunasWrap').style.display = '';
      } catch (e) {
        $('itColunasStatus').textContent = 'Erro ao carregar valores do domínio: ' + e.message;
      }
    }

    // Lista os itens da fonte interna.
    function renderItensLista() {
      const el = $('itLista');
      if (!itensFonte.length) { el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum item.</div>'; return; }
      el.innerHTML = itensFonte.map((it, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <span style="color:var(--t3)">${i + 1}.</span>
          <span style="flex:1">${esc(it.descricao)}</span>
          <span style="color:var(--t2);font-family:monospace">${esc(String(it.valor))}</span>
          ${flag(it.selecionado) ? '<span style="color:var(--blue)">✓ padrão</span>' : ''}
          <button type="button" class="cols-move-btn" title="Subir" ${i === 0 ? 'disabled' : ''} onclick="moverItemFonte(${i}, -1)">▲</button>
          <button type="button" class="cols-move-btn" title="Descer" ${i === itensFonte.length - 1 ? 'disabled' : ''} onclick="moverItemFonte(${i}, 1)">▼</button>
          <button type="button" class="cols-move-btn" title="Remover" onclick="removerItemFonte(${i})">✕</button>
        </div>`).join('');
    }

    // Adiciona um item à fonte.
    function incluirItemFonte() {
      const descricao = $('itDescricao').value.trim();
      const valor = $('itValor').value.trim();
      if (!descricao || !valor) { alert('Preencha texto e valor do item.'); return; }
      const selecionado = $('itSelecionado').checked ? 1 : 0;
      if (selecionado) itensFonte.forEach(x => x.selecionado = 0);
      itensFonte.push({ descricao, valor, selecionado, selecionadoDesc: selecionado ? 'Sim' : 'Não', externo: 0 });
      $('itDescricao').value = ''; $('itValor').value = ''; $('itSelecionado').checked = false;
      renderItensLista();
    }

    // Muda a ordem de um item.
    function moverItemFonte(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= itensFonte.length) return;
      [itensFonte[i], itensFonte[j]] = [itensFonte[j], itensFonte[i]];
      renderItensLista();
    }

    // Remove um item.
    function removerItemFonte(i) { itensFonte.splice(i, 1); renderItensLista(); }

    // Diz se o campo usa fonte externa.
    function campoTemFonteExterna(c) {
      return Number(c.codDomProcesso) > 0 || Number(c.origemFonte) > 0 || Number(c.externo) > 0;
    }

    // Mesmo modelo do modal nativo: descricao é o TEXTO do item, não a
    // descricao do campo. ID persistido não é posição; só ordenacao muda.
    function aplicarItensInternos(c, itens) {
      const fonte = campoTemFonteExterna(c) ? 0 : (Number(c.codFonte) || 0);
      const ids = new Set([...(c.opcoes || []), ...itens].map(it => String(it.id)));
      let seq = 0;
      c.opcoes = itens.map((it, i) => {
        let id = it.id;
        if (id == null) {
          do { id = ++seq; } while (ids.has(String(id)));
          ids.add(String(id));
        }
        return { ...it, id, ordenacao: i + 1 };
      });
      c.origemFonte = 0;
      c.externo = 0;
      c.dominio = 0;
      c.codDomProcesso = 0;
      c.dominioLocalUsu = 0;
      c.opcoesMeta = null;
      for (const k of ['dominioDescricao', 'dominioId', 'opcoesCompleto']) delete c[k];
      // limpaPropDom do ACTO: remover só metadados do vínculo, não estilo,
      // visibilidade, pesquisavel ou outras propriedades avançadas.
      const prop = propObjOf(c);
      if (prop && !Array.isArray(prop)) {
        c.propriedade = { ...prop };
        for (const k of ['descricao', 'id', 'labelDominio', 'default', 'fonteDadosFiltraUsu', 'fonteDadosSemVinculo']) delete c.propriedade[k];
      }
      c.valor = c.opcoes.find(it => flag(it.selecionado))?.valor ?? '';
      c.codFonte = c.opcoes.length ? (fonte || Number(c.opcoes.find(it => Number(it.codFonte) > 0)?.codFonte) || 0) : 0;
      c.campoAlterado = true;
    }

    // Aplica itens e fonte ao campo.
    function salvarItensModal() {
      if (!selCampo) return;
      const c = selCampo;
      if ($('itOrigemDominio').checked) {
        const cod = parseInt($('itDominio').value, 10);
        if (!cod) { alert('Selecione um domínio.'); return; }
        const colDesc = $('itColDescricao').value;
        const colVal = $('itColValor').value;
        if (!colDesc || !colVal) { alert('Selecione a coluna das opções e a coluna do valor.'); return; }
        const dom = (dominiosCache || []).find(d => String(d.codDomProcesso ?? d.codigo) === String(cod));
        c.origemFonte = 2;
        c.externo = 0;
        c.codDomProcesso = cod;
        c.dominio = dom || cod;
        c.opcoes = [{ codDomProcesso: cod, nome: dom?.nome || '' }];
        // colunas escolhidas: descricao = lista exibida, id = valor do campo
        // (formato do vm.propriedades no salvarAlteracoes do ACTO)
        c.dominioDescricao = colDesc;
        c.dominioId = colVal;
        const pAntiga = propObjOf(c) || {};
        c.propriedade = {
          id: colVal,
          descricao: colDesc,
          labelDominio: dom?.nome || '',
          fonteDadosFiltraUsu: pAntiga.fonteDadosFiltraUsu || 0,
          fonteDadosSemVinculo: pAntiga.fonteDadosSemVinculo || 0,
          ...(pAntiga.pesquisavel !== undefined ? { pesquisavel: pAntiga.pesquisavel } : {})
        };
      } else {
        aplicarItensInternos(c, itensFonte);
      }
      c.campoAlterado = true;
      fecharItensModal();
      renderCanvas();
      showToast('applyToast', 'Itens salvos no campo. Use "Salvar Formulário" para persistir no ACTO.');
    }

    // ── MODAL CRITÉRIOS DE DATA (réplica do criteriosModal / setarPropArray) ──
    let criteriosData = [];

    const CR_VALIDACAO = { 0: 'Diferente de', 1: 'Maior igual a', 2: 'Maior que', 3: 'Menor igual a', 4: 'Menor que', 5: 'Igual a', 6: 'A partir de' };
    const CR_REFERENCIA = { 0: 'Campo', 1: 'Data fixa', 2: 'Hoje', 3: 'Data de Solicitação', 4: 'Último dia do mês' };
    const CR_PERIODO = { 0: ['Dia', 'Dias'], 1: ['Mês', 'Meses'], 2: ['Ano', 'Anos'] };

    // Descrição legível de um critério de data.
    function textoCriterioData(cr) {
      let txt = CR_VALIDACAO[cr.codTipoValidacao] || '';
      if (cr.periodo === 1 && cr.qtdPeriodo) {
        const par = CR_PERIODO[cr.codTipoPeriodo] || CR_PERIODO[0];
        const abs = Math.abs(cr.qtdPeriodo);
        txt += ' ' + abs + ' ' + (abs === 1 ? par[0] : par[1]) + (cr.qtdPeriodo < 0 ? (abs === 1 ? ' anterior' : ' anteriores') : '') + ' de';
      }
      let ref = CR_REFERENCIA[cr.codTipoCriterio] || '';
      if (cr.codTipoCriterio === 0) ref = 'Campo ' + (campos.find(x => String(x.codFormularioCampo) === String(cr.campoData))?.nome || cr.campoData);
      if (cr.codTipoCriterio === 1) ref = 'Data ' + (cr.campoData || '');
      return txt + ' ' + ref + (flag(cr.diasUteis) ? ' (dias úteis)' : '');
    }

    // Abre os critérios de data do campo.
    function abrirCriteriosModal() {
      if (!selCampo) return;
      criteriosData = Array.isArray(selCampo.propriedade)
        ? JSON.parse(JSON.stringify(selCampo.propriedade.filter(f => f.idx)))
        : [];
      // campos Data do formulário para referência "Campo"
      $('crCampo').innerHTML = campos
        .filter(x => x.codCampo === 9 && x !== selCampo)
        .map(x => `<option value="${esc(String(x.codFormularioCampo))}">${esc(x.nome || x.legenda || '?')}</option>`).join('')
        || '<option value="">(não há outros campos Data)</option>';
      $('crValidacao').value = '1';
      $('crReferencia').value = '2';
      $('crPeriodo').checked = false;
      $('crDiasUteis').checked = false;
      $('crQtd').value = '0';
      $('crTipoPeriodo').value = '0';
      $('crData').value = '';
      criterioRefChange();
      criterioPeriodoChange();
      renderCriteriosLista();
      $('criteriosModal').classList.add('on');
    }
    // Fecha os critérios de data.
    function fecharCriteriosModal() { $('criteriosModal').classList.remove('on'); }

    // Mostra a data fixa quando é a referência.
    function criterioRefChange() {
      const ref = $('crReferencia').value;
      $('crRowData').style.display = ref === '1' ? '' : 'none';
      $('crRowCampo').style.display = ref === '0' ? '' : 'none';
    }
    // Mostra o período quando marcado.
    function criterioPeriodoChange() {
      $('crRowPeriodo').style.display = $('crPeriodo').checked ? '' : 'none';
    }

    // Lista os critérios de data.
    function renderCriteriosLista() {
      const el = $('crLista');
      if (!criteriosData.length) { el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum critério.</div>'; return; }
      el.innerHTML = criteriosData.map((cr, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <span style="flex:1">${esc(cr.textoCriterio || textoCriterioData(cr))}</span>
          <button type="button" class="cols-move-btn" title="Remover" onclick="removerCriterioData(${i})">✕</button>
        </div>`).join('');
    }

    // Adiciona um critério de data.
    function incluirCriterioData() {
      const ref = parseInt($('crReferencia').value, 10);
      let campoData = '';
      if (ref === 0) {
        campoData = $('crCampo').value;
        if (!campoData) { alert('Selecione o campo Data de referência.'); return; }
      } else if (ref === 1) {
        campoData = $('crData').value;
        if (!campoData) { alert('Informe a data fixa.'); return; }
      }
      const periodo = $('crPeriodo').checked ? 1 : 0;
      const cr = {
        idx: (criteriosData.length ? Math.max(...criteriosData.map(c => c.idx || 0)) : 0) + 1,
        criterio: 0,
        periodo,
        origemQtdPeriodo: 0,
        qtdPeriodo: periodo ? (parseInt($('crQtd').value, 10) || 0) : 0,
        codTipoValidacao: parseInt($('crValidacao').value, 10),
        codTipoCriterio: ref,
        codTipoPeriodo: periodo ? parseInt($('crTipoPeriodo').value, 10) : '',
        campoQtdPeriodo: '',
        campoData,
        diasUteis: $('crDiasUteis').checked ? 1 : 0,
        textoDiasUteis: $('crDiasUteis').checked ? 'Sim' : 'Não'
      };
      cr.textoCriterio = textoCriterioData(cr);
      criteriosData.push(cr);
      renderCriteriosLista();
    }

    // Remove um critério.
    function removerCriterioData(i) { criteriosData.splice(i, 1); renderCriteriosLista(); }

    // Aplica os critérios ao campo.
    function salvarCriteriosModal() {
      if (!selCampo) return;
      const c = selCampo;
      // réplica do setarPropArray: propriedade vira array com os critérios,
      // preservando entradas especiais já existentes
      let preservar = [];
      if (Array.isArray(c.propriedade)) {
        preservar = c.propriedade.filter(f => !f.idx && (f.condicaoEdicao || f.incluirHora !== undefined));
      } else if (c.propriedade && typeof c.propriedade === 'object' && c.propriedade.condicaoEdicao) {
        preservar.push({ condicaoEdicao: c.propriedade.condicaoEdicao });
      }
      if (criteriosData.length) {
        c.propriedade = [...criteriosData, ...preservar];
      } else if (Array.isArray(c.propriedade)) {
        c.propriedade = preservar;
      }
      c.campoAlterado = true;
      fecharCriteriosModal();
      showToast('applyToast', 'Critérios salvos no campo. Use "Salvar Formulário" para persistir no ACTO.');
    }

    // ── MODAL SUBFORMULÁRIO (Formulario/carregarSubFormularios) ──
    let subformsCache = null;

    // Abre a escolha de subformulário.
    async function abrirSubformModal() {
      if (!selCampo) return;
      $('sfBusca').value = '';
      $('subformModal').classList.add('on');
      $('sfLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando formulários...</div>';
      try {
        if (!subformsCache) {
          const r = await fetch(ACTO + '/api/Formulario/carregarSubFormularios');
          if (!r.ok) throw new Error('carregarSubFormularios HTTP ' + r.status);
          const d = await r.json();
          let arr = extrairArray(d);
          // apenas formulários habilitados como subformulário (flag positiva)
          const flagKey = arr.length ? Object.keys(arr[0]).find(k => /permiteSub|subForm|flgSub/i.test(k)) : null;
          subformsCache = flagKey ? arr.filter(f => Number(f[flagKey]) > 0) : arr;
        }
        renderSubforms('');
      } catch (e) {
        $('sfLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }
    // Fecha a janela de subformulário.
    function fecharSubformModal() { $('subformModal').classList.remove('on'); }

    // Lista os subformulários.
    function renderSubforms(filtro) {
      const q = norm(filtro || '');
      const lista = (subformsCache || []).filter(f =>
        !q || norm(f.nome || f.descricao || '').includes(q) || String(f.codFormulario || '').includes(q));
      $('sfLista').innerHTML = lista.slice(0, 200).map(f => `
        <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px;cursor:pointer"
          onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''"
          onclick="selecionarSubform(${parseInt(f.codFormulario, 10) || 0})">
          <span style="flex:1">${esc(f.nome || f.descricao || '?')}</span>
          <span style="color:var(--t3);font-family:monospace">${esc(String(f.codFormulario || ''))}</span>
        </div>`).join('') || '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum formulário habilitado como subformulário encontrado.</div>';
    }

    // Filtra os subformulários.
    function filtrarSubforms() { renderSubforms($('sfBusca').value); }

    // Vincula o subformulário ao campo.
    function selecionarSubform(codFormulario) {
      if (!selCampo || !codFormulario) return;
      selCampo.codFormularioSub = codFormulario;
      selCampo.campoAlterado = true;
      fecharSubformModal();
      renderTypeProps(selCampo);
      showToast('applyToast', 'Subformulário ' + codFormulario + ' vinculado. Salve o formulário para persistir.');
    }

    // ── CAMPOS DO SUBFORMULÁRIO (leitura) ──
    // Carrega os campos do formulário vinculado a um campo tipo 24 sem trocar
    // o formulário aberto no editor. Reaproveitado pela Ísis (consulta
    // campos_do_subformulario) — por isso devolve a lista, além de renderizar.
    let subCamposAtual = 0;
    const subCamposCache = {};
    const SUB_CAMPOS_CACHE_MAX = 30;   // subformulários lembrados na sessão (cada um ~ lista resumida de campos)

    async function carregarCamposSubform(codFormulario) {
      const cod = parseInt(codFormulario, 10) || 0;
      if (!cod) throw new Error('Subformulário sem código.');
      if (subCamposCache[cod]) return subCamposCache[cod];
      const [r1, r2] = await Promise.all([
        fetch(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + cod),
        fetch(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + cod + '&configMode=true'),
      ]);
      if (!r2.ok) throw new Error('PesquisarCampos HTTP ' + r2.status);
      const meta = r1.ok ? ((await r1.json().catch(() => ({}))).data || {}) : {};
      const d2 = await r2.json();
      const raw = d2.data || d2 || [];
      let lista = [];
      if (Array.isArray(raw)) lista = raw;
      else if (Array.isArray(raw.camposformulario)) lista = raw.camposformulario;
      else {
        const k = Object.keys(raw).find(k => Array.isArray(raw[k]) && raw[k][0]?.codFormularioCampo !== undefined);
        if (k) lista = raw[k];
      }
      const campos = lista
        .filter(c => !c.excluido)
        .sort((a, b) => (a.codFormularioCampoPai || 0) - (b.codFormularioCampoPai || 0) || (a.ordenacao || 0) - (b.ordenacao || 0))
        .map(c => ({
          codFormularioCampo: c.codFormularioCampo,
          nome: c.nome || '',
          legenda: c.legenda || '',
          tipoCampo: c.codCampo,
          tipo: tipoLabel(c.codCampo),
          obrigatorio: flag(c.mandatoryActo),
          secao: c.codFormularioCampoPai || 0,
          ordem: c.ordenacao || 0,
          ...(c.codCampo === 24 && parseInt(c.codFormularioSub, 10) > 0 ? { subformulario: parseInt(c.codFormularioSub, 10) } : {}),
        }));
      const res = { codFormulario: cod, nome: meta.nome || meta.descricao || ('Formulário ' + cod), campos };
      const chaves = Object.keys(subCamposCache);
      if (chaves.length >= SUB_CAMPOS_CACHE_MAX) delete subCamposCache[chaves[0]];
      subCamposCache[cod] = res;
      return res;
    }

    // Mostra os campos dentro do subformulário.
    async function abrirSubCamposModal(codFormulario) {
      const cod = parseInt(codFormulario, 10) || parseInt(selCampo?.codFormularioSub, 10) || 0;
      if (!cod) { showToast('applyToast', 'Este campo ainda não tem subformulário vinculado.'); return; }
      subCamposAtual = cod;
      $('scTitle').textContent = 'Campos do subformulário ' + cod;
      $('scResumo').textContent = '';
      $('scAbrir').disabled = true;
      $('scLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando campos...</div>';
      $('subCamposModal').classList.add('on');
      try {
        const info = await carregarCamposSubform(cod);
        if (subCamposAtual !== cod) return;
        $('scTitle').textContent = info.nome + ' (' + cod + ')';
        $('scResumo').textContent = info.campos.length + ' campo(s). Somente leitura — para editar, abra o subformulário no editor.';
        $('scAbrir').disabled = false;
        $('scLista').innerHTML = info.campos.map(c => `
          <div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid var(--bd);font-size:12px">
            <span style="flex:1"><b>${esc(c.legenda || c.nome)}</b>${c.legenda && c.nome ? ' <span style="color:var(--t3)">' + esc(c.nome) + '</span>' : ''}</span>
            <span style="color:var(--t2)">${esc(c.tipo)}${c.subformulario ? ' → ' + c.subformulario : ''}</span>
            ${c.obrigatorio ? '<span title="Obrigatório" style="color:var(--danger)">*</span>' : ''}
            <span style="color:var(--t3);font-family:monospace">${esc(String(c.codFormularioCampo))}</span>
          </div>`).join('') || '<div style="padding:10px;font-size:12px;color:var(--t3)">Subformulário sem campos.</div>';
      } catch (e) {
        if (subCamposAtual !== cod) return;
        $('scLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }
    // Fecha a lista de campos do subformulário.
    function fecharSubCamposModal() { $('subCamposModal').classList.remove('on'); }

    // Troca o editor para o subformulário. Alterações não salvas no formulário
    // atual seriam perdidas — por isso pergunta antes.
    async function abrirSubformNoEditor() {
      const cod = subCamposAtual;
      if (!cod) return;
      const pendentes = campos.some(c => c.campoAlterado || c.campoNovoIA);
      if (pendentes) {
        const ok = await confirmarAsync(
          'Há alterações não salvas no formulário atual. Abrir o subformulário descarta essas alterações. Continuar?',
          'Abrir subformulário');
        if (!ok) return;
      }
      fecharSubCamposModal();
      const info = subCamposCache[cod];
      await abrirFormularioDireto(cod, info ? info.nome : 'Subformulário ' + cod);
    }

    // ── MODAL FAIXAS DE CEP (réplica do edicaoDeFaixas / setarPropCep) ──
    let faixasCep = [];

    // Abre as faixas de CEP.
    function abrirFaixasModal() {
      if (!selCampo) return;
      const p = propObjOf(selCampo);
      faixasCep = p && Array.isArray(p.faixasCEP) ? JSON.parse(JSON.stringify(p.faixasCEP)) : [];
      $('fxCritica').value = (p && p.cepCritica) || '';
      $('fxInicial').value = ''; $('fxFinal').value = '';
      renderFaixasLista();
      $('faixasModal').classList.add('on');
    }
    // Fecha as faixas de CEP.
    function fecharFaixasModal() { $('faixasModal').classList.remove('on'); }

    const fmtCep = n => { const s = String(n).padStart(8, '0'); return s.slice(0, 5) + '-' + s.slice(5); };

    // Lista as faixas de CEP.
    function renderFaixasLista() {
      const el = $('fxLista');
      if (!faixasCep.length) { el.innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhuma faixa.</div>'; return; }
      el.innerHTML = faixasCep.map((fx, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <span style="flex:1;font-family:monospace">${fmtCep(fx.cepInicial)} — ${fmtCep(fx.cepFinal)}</span>
          <button type="button" class="cols-move-btn" title="Remover" onclick="removerFaixaCep(${i})">✕</button>
        </div>`).join('');
    }

    // Adiciona uma faixa de CEP.
    function incluirFaixaCep() {
      const ini = $('fxInicial').value.replace(/\D/g, '');
      const fim = $('fxFinal').value.replace(/\D/g, '');
      if (ini.length !== 8 || fim.length !== 8) { alert('Informe CEPs completos (8 dígitos).'); return; }
      if (Number(fim) < Number(ini)) { alert('A faixa final deve ser maior que a inicial.'); return; }
      // mesmo formato do incluirFaixa do ACTO: números + id temporário negativo
      let a = Math.min(0, ...faixasCep.map(f => f.codFormularioCampoTextBox || 0));
      faixasCep.push({ cepInicial: Number(ini), cepFinal: Number(fim), cepCritica: null, codFormularioCampoTextBox: a - 1 });
      faixasCep.sort((x, y) => x.cepInicial - y.cepInicial);
      $('fxInicial').value = ''; $('fxFinal').value = '';
      renderFaixasLista();
    }

    // Remove uma faixa de CEP.
    function removerFaixaCep(i) { faixasCep.splice(i, 1); renderFaixasLista(); }

    // Aplica as faixas ao campo.
    function salvarFaixasModal() {
      if (!selCampo) return;
      const c = selCampo;
      if (!propObjOf(c)) c.propriedade = {};
      // réplica do salvarFaixas: propriedade.faixasCEP + cepCritica
      c.propriedade.faixasCEP = faixasCep;
      c.propriedade.cepCritica = faixasCep.length ? $('fxCritica').value : '';
      c.campoAlterado = true;
      fecharFaixasModal();
      showToast('applyToast', 'Faixas salvas no campo. Use "Salvar Formulário" para persistir no ACTO.');
    }

    // ── AÇÕES EM MASSA ──────────────────────────────────────────────
    // PDF: se algum campo ainda está visível → oculta todos; senão exibe todos
    function pdfTodos() {
      if (!campos.length) return;
      const ocultar = campos.some(c => !flag(c.ocultarPdf));
      if (!confirm(ocultar ? 'Ocultar TODOS os campos no PDF?' : 'Exibir TODOS os campos no PDF?')) return;
      campos.forEach(c => { c.ocultarPdf = ocultar ? '1' : '0'; c.campoAlterado = true; });
      if (selCampo) fillProps(selCampo);
      renderCanvas();
      showToast('applyToast', ocultar ? 'Todos os campos ocultos no PDF.' : 'Todos os campos exibidos no PDF.');
    }

    // Obrigatório: tipos sem a opção (Label, Espaço, Linha, Subform., Botão Integração) ficam de fora
    const SEM_OBRIG_MASSA = [1, 16, 17, 24, 32];
    // Marca ou desmarca obrigatório em todos os campos.
    function obrigatorioTodos() {
      const alvo = campos.filter(c => !SEM_OBRIG_MASSA.includes(c.codCampo));
      if (!alvo.length) return;
      const marcar = alvo.some(c => !ehObrigatorio(c));
      if (!confirm(marcar ? 'Marcar TODOS os campos como obrigatórios (Acto e Portal)?' : 'Desmarcar obrigatório de TODOS os campos?')) return;
      // "mandatory" é o campo que o ACTO realmente grava — sem ele o Atualizar
      // devolve a obrigatoriedade antiga e a ação em massa não surtia efeito
      alvo.forEach(c => {
        c.mandatoryActo = c.mandatoryPortal = marcar ? 1 : 0;
        c.mandatory = marcar ? '1' : '0';
        c.campoAlterado = true;
      });
      if (selCampo) fillProps(selCampo);
      renderCanvas();
      showToast('applyToast', marcar ? 'Todos os campos marcados como obrigatórios.' : 'Obrigatório desmarcado em todos os campos.');
    }

    // Editável: tipos sem edição própria e campos de fórmula (sempre readonly) ficam de fora
    const SEM_HABILITADO_MASSA = [1, 16, 17, 24, 32];
    // Marca ou desmarca editável em todos os campos.
    function editavelTodos() {
      const alvo = campos.filter(c => !SEM_HABILITADO_MASSA.includes(c.codCampo) && !(c.codCampo === 2 && !!propObjOf(c)?.formula));
      if (!alvo.length) return;
      const habilitar = alvo.some(c => !(flag(c.habilitadoActo) || flag(c.habilitadoPortal) || flag(c.habilitado)));
      if (!confirm(habilitar ? 'Tornar TODOS os campos editáveis (Acto e Portal)?' : 'Tornar TODOS os campos NÃO editáveis?')) return;
      alvo.forEach(c => {
        c.habilitadoActo = c.habilitadoPortal = habilitar ? 1 : 0;
        c.habilitado = habilitar ? 1 : 0;
        c.campoAlterado = true;
      });
      if (selCampo) fillProps(selCampo);
      renderCanvas();
      // applyToast mora no painel de propriedades, que fica oculto sem campo
      // selecionado — o alert garante o feedback em qualquer estado (mesmo
      // padrão de confirmação nativa que o Obrigatoriedade já usa).
      alert(habilitar
        ? alvo.length + ' campo(s) marcados como editáveis (Acto e Portal). Use "Salvar Formulário" para persistir no ACTO.'
        : alvo.length + ' campo(s) marcados como NÃO editáveis. Use "Salvar Formulário" para persistir no ACTO.');
    }


    // ── modal Estilo Legenda (grava c.estilo como CSS, igual ao concatenarEstilo do ACTO) ──
    // alvo do salvar: 'um' (selCampo) | 'todos' | 'selecao' (multi-seleção)
    let estiloAlvo = 'um';

    // Abre o estilo da legenda (um ou todos).
    function abrirEstiloModal(todos = false) {
      estiloAlvo = todos ? 'todos' : 'um';
      if (estiloAlvo === 'um' && !selCampo) return;
      document.querySelector('#estiloModal .modal-title').textContent =
        estiloAlvo === 'todos' ? 'Estilo das Legendas — TODOS os campos' : 'Estilo da Legenda';
      const base = (estiloAlvo === 'um' && selCampo.estilo && typeof selCampo.estilo === 'object') ? selCampo.estilo : {};
      preencherEstiloModal(base);
      $('estiloModal').classList.add('on');
    }

    // Mesmo modal, mas o salvar aplica só aos campos da seleção múltipla.
    // Pré-preenche com o estilo do último campo selecionado — é o que o olho
    // está vendo destacado no canvas.
    function abrirEstiloSelecao() {
      if (selCampos.length < 2) { abrirEstiloModal(false); return; }
      estiloAlvo = 'selecao';
      document.querySelector('#estiloModal .modal-title').textContent =
        'Estilo das Legendas — ' + selCampos.length + ' campos selecionados';
      const base = (selCampo && selCampo.estilo && typeof selCampo.estilo === 'object') ? selCampo.estilo : {};
      preencherEstiloModal(base);
      $('estiloModal').classList.add('on');
    }

    // Preenche o formulário de estilo.
    function preencherEstiloModal(e) {
      $('eFonte').value = e['font-family'] || 'Arial';
      $('eTamanho').value = parseInt(String(e['font-size'] || '12').replace('px', ''), 10) || 12;
      $('eLargura').value = e['font-weight'] === 'bold' ? 'bold' : 'normal';
      $('eEstiloFonte').value = e['font-style'] === 'italic' ? 'italic' : 'normal';
      $('eCor').value = /^#[0-9a-f]{6}$/i.test(e.color || '') ? e.color : '#000000';
      $('eFundo').value = /^#[0-9a-f]{6}$/i.test(e.background || '') ? e.background : '#ffffff';
      $('ePadding').value = parseInt(e.padding, 10) || 0;
    }

    // Fecha o estilo da legenda.
    function fecharEstiloModal() { $('estiloModal').classList.remove('on'); }

    // Aplica o estilo como CSS na legenda.
    function salvarEstiloModal() {
      const estilo = {
        'font-size': ($('eTamanho').value || 12) + 'px',
        'font-family': $('eFonte').value,
        'font-weight': $('eLargura').value,
        'font-style': $('eEstiloFonte').value,
        'color': $('eCor').value,
        'background': $('eFundo').value,
        'padding': parseInt($('ePadding').value, 10) || 0
      };
      if (estiloAlvo === 'todos') {
        // aplica a todos os campos que têm legenda (Espaço/Linha ficam de fora)
        campos.forEach(c => {
          if ([16, 17].includes(c.codCampo)) return;
          c.estilo = { ...estilo };
          c.campoAlterado = true;
        });
        showToast('applyToast', 'Estilo aplicado a todas as legendas.');
      } else if (estiloAlvo === 'selecao') {
        let n = 0;
        selCampos.forEach(c => {
          if ([16, 17].includes(c.codCampo)) return;
          c.estilo = { ...estilo };
          c.campoAlterado = true;
          n++;
        });
        showToast('applyToast', 'Estilo aplicado a ' + n + ' legenda(s) da seleção. Salve o formulário para persistir.');
      } else {
        if (!selCampo) return;
        selCampo.estilo = estilo;
        selCampo.campoAlterado = true;
        showToast('applyToast', 'Estilo aplicado. Clique em "Salvar Formulário" para persistir.');
      }
      estiloAlvo = 'um';
      fecharEstiloModal();
      renderCanvas();
    }

    // Limpa o painel de propriedades.
    function clearProps() {
      $('propsEmpty').style.display = '';
      $('propsBody').classList.remove('on');
      $('propsFooter').style.display = 'none';
    }

    // Sem botão "Aplicar": toda mudança no painel reflete direto no campo
    function markDirty() { applyField(); }

    // ── vários campos selecionados ──────────────────────────────────────────
    // Só o que foi mudado no painel vai para os outros; nome, legenda e dica são de cada campo.
    const PROPS_EM_LOTE = [
      { ids: ['pLargura'], chaves: ['colbsmd', 'colbslg', 'colbssm', 'colbsxs', 'colbsxl'] },
      { ids: ['pDeslocamento'], chaves: ['colofmd', 'coloflg', 'colofsm', 'colofxs', 'colofxl'] },
      { ids: ['pObrigActo', 'pObrigPortal'], chaves: ['mandatoryActo', 'mandatoryPortal', 'mandatory'], vale: c => !SEM_OBRIGATORIO.includes(c.codCampo) },
      { ids: ['pSobrescrever'], chaves: ['sobrescrever'] },
      { ids: ['pAtualizaVoltar'], chaves: ['atualizaVoltar'], vale: c => COM_ATUALIZA_VOLTAR.includes(c.codCampo) },
      { ids: ['pHabActo', 'pHabPortal'], chaves: ['habilitadoActo', 'habilitadoPortal', 'habilitado'], vale: c => !(c.codCampo === 2 && propObjOf(c)?.formula) },
      { ids: ['pInvisActo', 'pInvisPortal'], chaves: ['invisivelActo', 'invisivelPortal'], prop: ['invisivel'], vale: c => COM_OCULTO.includes(c.codCampo) },
      { ids: ['pCondEdActo', 'pCondEdPortal'], chaves: ['condEdicao'], prop: ['condicaoEdicao'] },
      { ids: ['pOcultarPdfSim', 'pOcultarPdfNao'], chaves: ['ocultarPdf'] },
      { ids: ['pBordaPdf', 'pEspessura'], chaves: ['bordaPdf', 'espessura'], prop: ['bordaPdf', 'espessura'] },
      { ids: ['pQuebraPdf'], chaves: ['quebraPagPdf'] },
      { ids: ['pTxtVazio'], chaves: [], prop: ['txtCampoVazio'] },
      { ids: ['pMascara'], chaves: ['mask'], vale: c => c.codCampo === 2 }
    ];
    let propsAntes = {};
    const lerControle = id => { const el = $(id); return !el ? '' : el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value; };
    function fotografarProps() {
      propsAntes = Object.fromEntries(PROPS_EM_LOTE.flatMap(g => g.ids).map(id => [id, lerControle(id)]));
    }
    // Copia para os demais selecionados o que mudou no painel.
    function aplicarEmLote(origem) {
      const mudou = PROPS_EM_LOTE.filter(g => g.ids.some(id => lerControle(id) !== propsAntes[id]));
      fotografarProps();
      for (const o of selCampos) {
        if (o === origem) continue;
        for (const g of mudou) {
          if (g.vale && !g.vale(o)) continue;
          g.chaves.forEach(k => { o[k] = origem[k]; });
          if (g.prop) {
            const texto = typeof o.propriedade === 'string';
            let p = o.propriedade || {};
            if (texto) { try { p = JSON.parse(o.propriedade || '{}'); } catch (_) { continue; } }
            if (Array.isArray(p)) continue;
            g.prop.forEach(k => { p[k] = propObjOf(origem)?.[k]; });
            o.propriedade = texto ? JSON.stringify(p) : p;
          }
          o.campoAlterado = true;
        }
      }
    }

    // ── aplica propriedades ao campo em memória ──────────────────────────────
    function applyField() {
      if (!selCampo) return;
      const c = selCampo;
      // flags no formato do ACTO: inteiros 0/1 (ng-true-value="1"/ng-false-value="0")
      const b = ck => ($(ck).checked ? 1 : 0);
      // nome: só grava se válido (não vazio e único — o ACTO rejeita duplicados);
      // inválido mantém o nome anterior e sinaliza no input
      const nome = $('pNome').value.trim();
      const dup = nome && campos.find(o => o !== c && String(o.nome || '').toUpperCase() === nome.toUpperCase());
      if (nome && !dup) {
        c.nome = nome;
        $('pNome').style.borderColor = '';
        $('pNome').title = '';
      } else {
        $('pNome').style.borderColor = 'var(--danger)';
        $('pNome').title = dup ? 'Já existe um campo com este nome (ID ' + dup.codFormularioCampo + ')' : 'Nome do Campo é obrigatório';
      }
      c.descricao = $('pDescricao').value;
      c.legenda = $('pLegenda').value;
      c.alteraLegendaPortal = b('pAltLegPortal');
      c.legendaPortal = c.alteraLegendaPortal ? $('pLegendaPortal').value : '';
      const newW = parseInt($('pLargura').value, 10) || 12;
      const newD = parseInt($('pDeslocamento').value, 10) || 0;
      c.colbsmd = c.colbslg = c.colbssm = c.colbsxs = c.colbsxl = newW;
      c.colofmd = c.coloflg = c.colofsm = c.colofxs = c.colofxl = newD;
      c.mandatoryActo = b('pObrigActo');
      c.mandatoryPortal = b('pObrigPortal');
      // o ACTO lê a obrigatoriedade/habilitado real em "mandatory"/"habilitado"
      // (mandatoryActo/Portal e habilitadoActo/Portal vêm sempre 0 da API) —
      // grava os dois pra cobrir qualquer ambiente que use o par separado
      c.mandatory = ($('pObrigActo').checked || $('pObrigPortal').checked) ? '1' : '0';
      c.sobrescrever = b('pSobrescrever');
      c.atualizaVoltar = b('pAtualizaVoltar');
      c.invisivelActo = b('pInvisActo');
      c.invisivelPortal = b('pInvisPortal');
      c.habilitadoActo = b('pHabActo');
      c.habilitadoPortal = b('pHabPortal');
      c.habilitado = ($('pHabActo').checked || $('pHabPortal').checked) ? 1 : 0;
      c.dicaContexto = $('pDica').value;
      c.alteraDicaContextoPortal = b('pAltDicaPortal');
      c.dicaContextoPortal = c.alteraDicaContextoPortal ? $('pDicaPortal').value : '';
      if (c.codCampo === 2) c.mask = $('pMascara').value || '0';
      // propriedade pode ser array em alguns tipos de campo — só grava em objeto simples
      if (!c.propriedade) c.propriedade = {};
      const propObj = (typeof c.propriedade === 'object' && !Array.isArray(c.propriedade)) ? c.propriedade : null;
      if (propObj) propObj.txtCampoVazio = $('pTxtVazio').value;
      // condição de edição e oculto reais moram em propriedade, bitwise
      // (bit 1 = Acto, bit 2 = Portal) — condEdicao solto no campo não existe
      // na API (form-padrao.json real: 0 de 93 campos têm essa chave)
      if (propObj) {
        propObj.condicaoEdicao = ($('pCondEdActo').checked ? 1 : 0) | ($('pCondEdPortal').checked ? 2 : 0);
        propObj.invisivel = ($('pInvisActo').checked ? 1 : 0) | ($('pInvisPortal').checked ? 2 : 0);
      }
      c.condEdicao = ($('pCondEdActo').checked ? 1 : 0) | ($('pCondEdPortal').checked ? 2 : 0);
      // ocultarPdf é radio com valores string '1'/'0' no ACTO
      c.ocultarPdf = $('pOcultarPdfSim').checked ? '1' : '0';
      // borda/espessura espelhadas em propriedade (comportamento do editor ACTO)
      c.bordaPdf = parseInt($('pBordaPdf').value, 10) || 0;
      let esp = parseInt($('pEspessura').value, 10) || 1;
      if (esp > 10) esp = 10;
      c.espessura = esp;
      if (c.codCampo !== 9 && propObj) { propObj.bordaPdf = c.bordaPdf; propObj.espessura = esp; }
      c.campoAlterado = true;
      if (selCampos.length > 1 && selCampos.includes(c)) aplicarEmLote(c);
      else fotografarProps();
      // mostra/esconde propriedades condicionais do tipo (ex.: máscara customizada)
      updateTypePropsVisibility();
      renderCanvas();
    }

    // ── salva formulário ─────────────────────────────────────────────────────
    // Abre o modal de salvamento (nome do formulário, como no ACTO)
    function saveForm() {
      if (iaEditor.ativo) {
        try { iaGuardarEditor(); } catch (_) { return; } // erro acionável já está no canvas
        showToast('applyToast', 'Alterações guardadas no rascunho e levadas às etapas seguintes. Use “'
          + (iaModoEdicao ? 'Alterar este fluxo' : 'Criar fluxo novo') + '” para gravar no ACTO.');
        return;
      }
      if (!formRaw) return;
      const alterados = campos.filter(c => c.campoAlterado).length;
      $('svNome').value = formRaw.nome || '';
      $('svInfo').textContent = alterados
        ? alterados + ' campo(s) alterado(s) serão enviados ao ACTO.'
        : 'Atenção: nenhum campo foi marcado como alterado.';
      $('salvarFormModal').classList.add('on');
      $('svNome').focus();
    }

    // Fecha a janela de salvar formulário.
    function fecharSalvarModal() { $('salvarFormModal').classList.remove('on'); }

    // Payload do Formulario/Atualizar no formato do editor nativo do ACTO (formatarCampos do app.js):
    //   { formulario: <PesquisarFormularioCodigo.data>, campos: [<campos>] }
    // com codFormulario em cada campo e propriedade como string JSON (ou null).
    function montarPayloadFormulario(formulario, lista) {
      const codFormulario = formulario.codFormulario;
      return {
        formulario,
        campos: lista.map(c => {
          const copy = { ...c };
          delete copy._children;
          delete copy.campoNovoIA;   // marca de UI (destaque verde), não é campo do ACTO
          if (codFormulario) copy.codFormulario = codFormulario;
          let prop = copy.propriedade;
          if (prop && typeof prop === 'object') prop = JSON.stringify(prop);
          if (prop === '{}' || prop === '[]' || !prop) prop = null;
          copy.propriedade = prop;
          // o ACTO grava o estilo da legenda em "style" (string JSON) —
          // mesmo comportamento do formatarCampos
          if (copy.estilo && typeof copy.estilo === 'object') copy.style = JSON.stringify(copy.estilo);
          if (copy.estiloConteudo && typeof copy.estiloConteudo === 'object') copy.estiloConteudo = JSON.stringify(copy.estiloConteudo);
          return copy;
        })
      };
    }

    // Salva o formulário atual ou como novo.
    async function confirmarSalvarForm(comoNovo = false) {
      if (!formRaw) return;
      const nome = $('svNome').value.trim();
      if (!nome) { alert('Informe o nome do formulário.'); return; }
      // formulário em branco (sem codFormulario) só pode ser criado via Inserir
      if (!formRaw.codFormulario) {
        fecharSalvarModal();
        return salvarComoNovo(nome);
      }
      if (comoNovo) {
        if (nome === formRaw.nome && !confirm('O nome é igual ao do formulário atual. Criar mesmo assim um NOVO formulário com este nome?')) return;
        fecharSalvarModal();
        return salvarComoNovo(nome);
      }
      formRaw.nome = nome;
      fecharSalvarModal();

      const codFormulario = formRaw.codFormulario;
      const payload = montarPayloadFormulario(formRaw, campos);

      showOv('Salvando formulário...');
      try {
        const r = await fetch(ACTO + '/api/Formulario/Atualizar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const txt = await r.text();
        let resp; try { resp = JSON.parse(txt); } catch { resp = { message: txt }; }
        if (!r.ok || resp?.result === false) {
          hideOv();
          const msg = resp?.message || resp?.error || 'HTTP ' + r.status;
          const extra = /authorization has been denied/i.test(msg)
            ? ' — a sessão ACTO expirou e não pôde ser renovada. Recarregue a página e faça login novamente.'
            : '';
          showErr('canvasErr', 'Erro ao salvar: ' + msg + extra);
          return;
        }
        hideErr('canvasErr');
        // Confirmação em tela + recarga do formulário direto do ACTO
        // (troca os ids temporários newCtrl… pelos definitivos do servidor)
        showOv('✓ Formulário salvo com sucesso! Recarregando...');
        await new Promise(res => setTimeout(res, 1200));
        hideOv();
        await openForm(selEtapa || { codFormulario, nome: '', nomeEtapa: '' });
        showToast('applyToast', '✓ Formulário salvo e recarregado do ACTO.');
      } catch (e) { hideOv(); showErr('canvasErr', 'Erro ao salvar: ' + e.message); }
    }

