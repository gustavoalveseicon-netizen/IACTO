// Implantação IA · editor-canvas
// Editor visual de formulários: carga, arrastar e soltar, copiar/colar e legendas.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── carrega e abre formulário ─────────────────────────────────────────────
    function limparErroAbertura() {
      ['svcAberturaErr', 'pickerErr', 'canvasErr', 'iaAberturaErr'].forEach(hideErr);
    }

    // Mostra falha ao abrir com opção de tentar de novo.
    function mostrarErroAbertura(mensagem, tentarNovamente) {
      // A pesquisa direta não passa pelo picker; o editor também pode estar
      // dentro do modal da IA. O erro precisa ficar na superfície ainda aberta.
      const id = $('iaFluxoModal').classList.contains('on') ? 'iaAberturaErr'
        : $('screenEditor').getClientRects().length ? 'canvasErr'
        : $('screenFormPicker').getClientRects().length ? 'pickerErr' : 'svcAberturaErr';
      showErr(id, mensagem + ' Tente novamente. Se persistir, peça ao administrador para verificar a fonte de opções no ACTO.');
      const el = $(id);
      el.setAttribute('role', 'alert');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'btn-s';
      btn.textContent = 'Tentar novamente';
      btn.style.marginLeft = '8px';
      btn.onclick = tentarNovamente;
      el.appendChild(btn);
      el.scrollIntoView({ block: 'nearest' });
    }

    // ── carrega e abre formulário ─────────────────────────────────────────────
    async function openForm(etapa) {
      const codForm = etapa.codFormulario || (etapa.formulario?.codFormulario);
      if (!codForm) { showErr('pickerErr', 'Formulário sem código identificável.'); return; }
      limparErroAbertura();
      const svcName = selFluxo?.nome || '';
      const formName = etapa.nomeFormulario || etapa.formulario?.nome || etapa.nomeEtapa || ('Form ' + codForm);
      const etapaName = etapa.nomeEtapa || etapa.nome || '';

      try {
        showOv('Carregando formulário...');
        console.log('[openForm] codForm=', codForm);

        // Metadados
        const r1 = await fetch(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + codForm);
        console.log('[openForm] PesquisarFormularioCodigo status=', r1.status);
        if (!r1.ok) { const t1 = await r1.text().catch(() => ''); throw new Error('Metadados HTTP ' + r1.status + ': ' + t1.slice(0, 200)); }
        const d1 = await r1.json();
        console.log('[openForm] d1 keys=', Object.keys(d1), 'result=', d1.result);
        const novoFormRaw = d1.data || d1 || {};

        // Campos
        showOv('Carregando campos...');
        const r2 = await fetch(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + codForm + '&configMode=true');
        console.log('[openForm] PesquisarCampos status=', r2.status);
        if (!r2.ok) { const t2 = await r2.text().catch(() => ''); throw new Error('Campos HTTP ' + r2.status + ': ' + t2.slice(0, 200)); }
        const d2 = await r2.json();
        const raw = d2.data || d2 || [];
        console.log('[openForm] d2.result=', d2.result, 'raw type=', typeof raw, 'isArray=', Array.isArray(raw), 'length=', Array.isArray(raw) ? raw.length : 'N/A');

        // Extrai array de campos (formRaw fica só com os metadados do formulário,
        // exatamente como o vm.formulario do editor nativo do ACTO)
        let novosCampos;
        if (Array.isArray(raw)) novosCampos = raw;
        else if (raw.camposformulario) novosCampos = raw.camposformulario;
        else {
          const k = Object.keys(raw).find(k => Array.isArray(raw[k]) && raw[k][0]?.codFormularioCampo !== undefined);
          if (k) novosCampos = raw[k];
          else throw new Error('Estrutura de campos não reconhecida. Keys: ' + JSON.stringify(Object.keys(raw)).slice(0, 200));
        }
        if (!novosCampos.length) throw new Error('API retornou 0 campos para codFormulario=' + codForm);
        const hidr = await embutirOpcoesInternas(novosCampos, { preservarIds: true, somenteInternas: true });
        if (hidr.falhas.length) throw new Error('Não foi possível carregar as opções: ' + hidr.falhas.join('; '));
        normalizarCamposEditor(novosCampos);
        // Só troca o formulário aberto depois de toda a leitura necessária.
        formRaw = novoFormRaw;
        campos = novosCampos;

        buildTree();
        selCampo = null;
        selCampos = [];

        // UI
        const displayName = formName + (etapaName && etapaName !== formName ? ' — ' + etapaName : '');
        $('edTopTitle').textContent = (svcName ? svcName + ' › ' : '') + displayName;
        $('canvasTitle').textContent = displayName;
        setBc(svcName || 'Fluxo', displayName);
        $('btnSave').disabled = false;
        renderCtrlBar();
        renderCanvas();
        clearProps();
        hideOv();
        showScreen('editor');
      } catch (e) {
        console.error('[openForm] ERRO:', e);
        hideOv();
        mostrarErroAbertura('Erro ao carregar formulário: ' + e.message, () => openForm(etapa));
      }
    }

    // ── árvore de campos ─────────────────────────────────────────────────────
    function buildTree() {
      // Agrupa campos por codFormularioCampoPai
      const childMap = {};
      campos.forEach(c => {
        const p = c.codFormularioCampoPai || 0;
        if (!childMap[p]) childMap[p] = [];
        childMap[p].push(c);
      });

      // Se há campos com pai=0, eles são as linhas raiz (modelo clássico)
      if (childMap[0] && childMap[0].length) {
        rows = childMap[0].sort((a, b) => (a.ordenacao || 0) - (b.ordenacao || 0));
        rows.forEach(r => { r._children = (childMap[r.codFormularioCampo] || []).sort((a, b) => (a.ordenacao || 0) - (b.ordenacao || 0)); });
      } else {
        // Pais virtuais (1,2,3…) que não correspondem a codFormularioCampo reais
        const allIds = new Set(campos.map(c => c.codFormularioCampo));
        const virtualPais = [...new Set(campos.map(c => c.codFormularioCampoPai || 0))]
          .filter(p => p > 0 && !allIds.has(p))
          .sort((a, b) => a - b);

        if (virtualPais.length) {
          // Cada pai virtual vira uma linha sintética cujos filhos são os campos daquela seção
          rows = virtualPais.map(p => {
            const kids = (childMap[p] || []).sort((a, b) => (a.ordenacao || 0) - (b.ordenacao || 0));
            // Usa o primeiro campo da seção como label representativo
            const first = kids[0] || {};
            return { codFormularioCampo: 'vrow_' + p, legenda: first.legenda || first.nome || 'Seção ' + p, codCampo: 0, _virtual: true, _children: kids, ordenacao: p };
          });
        } else {
          // Fallback: todos os campos como filhos de uma única linha
          rows = [{ codFormularioCampo: 'vrow_all', legenda: 'Campos', codCampo: 0, _virtual: true, _children: campos.sort((a, b) => (a.ordenacao || 0) - (b.ordenacao || 0)), ordenacao: 0 }];
        }
      }
    }

    // ── barra de controles ───────────────────────────────────────────────────
    function renderCtrlBar() {
      $('ctrlTypes').innerHTML = CTRL_TYPES.map(t => `
      <div class="ctrl-type" draggable="true" title="Arraste para o formulário"
        ondragstart="ctrlDragStart(event, ${t.cod})" ondragend="ctrlDragEnd()">
        <div class="ctrl-type-icon">${ctrlIcon(t.cod)}</div>
        <div class="ctrl-type-label">${t.label}</div>
      </div>`).join('');
    }

    // ── drag-and-drop de controles (réplica do dragula origDrag → dest_drag) ──
    let dragCtrlCod = null;

    // Início do arraste de um controle novo.
    function ctrlDragStart(ev, cod) {
      dragCtrlCod = cod;
      ev.dataTransfer.setData('text/plain', String(cod));
      ev.dataTransfer.effectAllowed = 'copy';
    }

    // Fim do arraste de controle novo.
    function ctrlDragEnd() {
      dragCtrlCod = null;
      document.querySelectorAll('.row-fields.drag-over, .new-row-zone.drag-over')
        .forEach(el => el.classList.remove('drag-over'));
    }

    // Destaca a linha sob o item arrastado.
    function rowDragOver(ev) {
      if (dragCtrlCod === null && dragFieldCod === null) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = dragFieldCod !== null ? 'move' : 'copy';
      ev.currentTarget.classList.add('drag-over');
    }

    // Remove o destaque da linha.
    function rowDragLeave(ev) { ev.currentTarget.classList.remove('drag-over'); }

    // Cria o objeto de campo novo — réplica do formGenFields do ACTO
    function novoCampoActo(cod) {
      const prefixo = TIPO_PREFIXO[cod] || ('CAMPO_' + cod + '_');
      // nome único (mesma lógica do drop do ACTO: incrementa até não colidir)
      let n = campos.filter(c => c.codCampo === cod).length + 1;
      while (campos.some(c => String(c.nome || '').toUpperCase() === (prefixo + n).toUpperCase())) n++;
      const campo = {
        codFormulario: 0,
        codFormularioCampo: 'newCtrl' + cod + '' + n + '_' + Date.now(),
        codFormularioCampoPai: 0,
        codCampo: cod,
        coloflg: 0, colofmd: 0, colofsm: 0, colofxs: 0, colofxl: 0,
        colbsxs: 12, colbssm: 12, colbsmd: 12, colbslg: 12, colbsxl: 12,
        inativo: 0,
        legenda: prefixo + n,
        opcoes: [],
        nome: prefixo + n,
        descricao: '',
        ocultarPdf: '0',
        ordenacao: 1,
        tabIndex: 0,
        title: prefixo + n,
        mandatory: '0',
        actualSpan: 'col-md-12',
        actualOffset: 'col-md-offset-0',
        valor: '',
        style: null,
        estiloConteudo: null,
        placeholder: '',
        habilitado: 3,
        quebraPagPdf: 0,
        valorPadrao: '',
        invisivelActo: false,
        invisivelPortal: false,
        sobrescrever: 0,
        anonimizar: 0,
        campoAlterado: true,
        // Estilo padrão da legenda para todo campo novo (manual ou via IA):
        // fonte 14px, negrito — mesmo formato gravado pelo modal Estilo Legenda
        // (salvarEstiloModal). Tipos sem legenda (16/17) removem abaixo.
        estilo: { 'font-size': '14px', 'font-family': 'Arial', 'font-weight': 'bold', 'font-style': 'normal', 'color': '#000000', 'background': '#ffffff', 'padding': 0 }
      };
      // extras por tipo (switch do formGenFields)
      switch (cod) {
        case 1: delete campo.descricao; break;
        case 2: campo.mask = '0'; campo.maxlength = 100; campo.minlength = 0; campo.tipoConteudo = 0; campo.formato = 0; break;
        case 3: campo.minlength = 0; campo.maxlength = 200; break;
        case 4: campo.valor = '0'; campo.tipoObterValor = 0; break;
        case 5:
        case 7: campo.externo = 0; campo.localUsuario = 0; campo.concatenarFonteDados = 0; break;
        case 8: campo.imagem = '../../../images/placeholder/imagem.svg'; campo.valor = campo.imagem; break;
        case 9: {
          campo.modelExtenso = 0; campo.maxlength = 10; campo.extenso = 0;
          const d = new Date();
          campo.lblExtenso = 'Numérico: ' + String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear();
          break;
        }
        case 10: campo.valor = 'HiperLink' + n; campo.propriedade = '{"html": 0, "incorporar": 0}'; break;
        case 11: campo.propriedade = '{"carimbarPdf": 0, "carimbarTodas": 0, "recuoHorizontal": 0, "recuoVertical": 0, "rotacaoCarimbo": 0, "exibirUrl": 0, "qtdMinimaAnexo": 0, "qtdMaximaAnexo": 50, "ocultarProtocolo": 0, "infoCarimbo": 0, "txtInfoCarimbo": "" }'; break;
        case 16:
        case 17: delete campo.legenda; delete campo.descricao; delete campo.estilo; break;
        case 21: campo.legenda = 'Entidade de negócio ' + n; campo.opcaoExibirPdf = 1; break;
        case 22: campo.imagem = '../../../images/placeholder/foto.png'; break;
        case 23: campo.imagem = '../../../images/placeholder/120.png'; break;
        case 25: campo.propriedade = '{"barraFerramentas":0,"barraRolagem":0, "coresEditor":7}'; campo.preto = 1; campo.azul = 2; campo.vermelho = 4; break;
        case 26: campo.legenda = 'Múltiplo ' + n; break;
        case 29: campo.legenda = 'Classificação ' + n; break;
        case 30: campo.maxlength = 200; campo.legenda = 'Consumos ' + n; break;
        case 32:
          campo.legenda = 'Botão Integração ' + n;
          campo.propriedade = { bordaPdf: null, espessura: 1, seletorFuncaoBotao: 1, mostrarGridSempre: '0', limpaCampo: [] };
          break;
      }
      return campo;
    }

    // ── drag de campos EXISTENTES (reposicionar dentro do formulário) ──
    let dragFieldCod = null;

    // Início do arraste de um campo existente.
    function fieldDragStart(ev, cod) {
      dragFieldCod = String(cod);
      ev.dataTransfer.setData('text/plain', 'field:' + cod);
      ev.dataTransfer.effectAllowed = 'move';
      ev.currentTarget.classList.add('dragging');
      // arrastando um dos selecionados, o grupo todo vai junto
      if (selCampos.length > 1 && selCampos.some(c => String(c.codFormularioCampo) === dragFieldCod)) {
        document.querySelectorAll('.field-col.sel').forEach(el => el.classList.add('dragging'));
      }
      ev.stopPropagation();
    }

    // Fim do arraste de campo existente.
    function fieldDragEnd() {
      dragFieldCod = null;
      document.querySelectorAll('.field-col.dragging').forEach(el => el.classList.remove('dragging'));
      document.querySelectorAll('.insert-before, .drag-over')
        .forEach(el => el.classList.remove('insert-before', 'drag-over'));
    }

    // Destaca a posição de inserção.
    function fieldDragOver(ev) {
      if (dragCtrlCod === null && dragFieldCod === null) return;
      ev.preventDefault();
      ev.stopPropagation();
      ev.dataTransfer.dropEffect = dragFieldCod ? 'move' : 'copy';
      ev.currentTarget.classList.add('insert-before');
      // mostra a grade na linha que contém o campo
      ev.currentTarget.closest('.row-fields')?.classList.add('drag-over');
    }

    // Remove o destaque de inserção.
    function fieldDragLeave(ev) { ev.currentTarget.classList.remove('insert-before'); }

    // Reposiciona ou insere um campo antes de outro.
    function fieldDrop(ev, rowIdx, beforeCod) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.currentTarget.classList.remove('insert-before');
      // soltar um campo sobre ele mesmo: nada a fazer
      if (dragFieldCod !== null && String(beforeCod) === dragFieldCod) { dragFieldCod = null; return; }
      handleCanvasDrop(rowIdx, beforeCod, false);
    }

    // Posiciona um campo (novo ou existente) numa linha, antes de beforeCod
    // (ou no fim). Renumera a ordenacao dos irmãos — todos marcados como
    // alterados para o ACTO persistir a nova ordem.
    function placeCampo(campo, rowIdx, beforeCod, newRow) { placeCampos([campo], rowIdx, beforeCod, newRow); }

    // Mesma coisa para um grupo, mantendo a ordem da lista.
    function placeCampos(lista, rowIdx, beforeCod, newRow) {
      const movidos = new Set(lista);
      let pai;
      if (newRow) {
        const pais = campos.filter(c => !movidos.has(c)).map(c => parseInt(c.codFormularioCampoPai, 10) || 0);
        pai = (pais.length ? Math.max(...pais) : 0) + 1;
      } else {
        const row = rows[rowIdx];
        if (!row) return;
        pai = row._virtual
          ? parseInt(String(row.codFormularioCampo).replace('vrow_', ''), 10) || 0
          : row.codFormularioCampo;
        // um campo não pode virar filho de si mesmo
        if (lista.some(c => String(pai) === String(c.codFormularioCampo))) return;
      }
      lista.forEach(c => { c.codFormularioCampoPai = pai; c.campoAlterado = true; });
      const irmaos = campos
        .filter(c => !movidos.has(c) && String(c.codFormularioCampoPai) === String(pai))
        .sort((a, b) => (a.ordenacao || 0) - (b.ordenacao || 0));
      let idx = irmaos.length;
      if (beforeCod != null) {
        const i = irmaos.findIndex(c => String(c.codFormularioCampo) === String(beforeCod));
        if (i >= 0) idx = i;
      }
      irmaos.splice(idx, 0, ...lista);
      irmaos.forEach((c, i) => {
        if ((c.ordenacao || 0) !== i + 1) { c.ordenacao = i + 1; c.campoAlterado = true; }
      });
      buildTree();
      renderCanvas();
    }

    // Campos na ordem em que aparecem na tela.
    function camposNaOrdem() {
      return rows.flatMap(r => ((r._children || []).length ? r._children : r._virtual ? [] : [r]));
    }

    // Drop unificado: controle novo (barra) ou campo existente (canvas)
    function handleCanvasDrop(rowIdx, beforeCod, newRow) {
      if (dragFieldCod !== null) {
        const campo = campos.find(c => String(c.codFormularioCampo) === dragFieldCod);
        dragFieldCod = null;
        if (!campo) return;
        if (selCampos.length > 1 && selCampos.includes(campo)) {
          // soltar sobre um dos próprios selecionados não muda nada
          if (selCampos.some(c => String(c.codFormularioCampo) === String(beforeCod))) return;
          const grupo = camposNaOrdem().filter(c => selCampos.includes(c));
          placeCampos(grupo, rowIdx, beforeCod, newRow);
          renderMultiBar();
          showToast('applyToast', grupo.length + ' campos movidos. Salve o formulário para persistir.');
          return;
        }
        placeCampo(campo, rowIdx, beforeCod, newRow);
        selectField(campo.codFormularioCampo);
      } else if (dragCtrlCod !== null) {
        const cod = dragCtrlCod;
        dragCtrlCod = null;
        const campo = novoCampoActo(cod);
        campos.push(campo);
        placeCampo(campo, rowIdx, beforeCod, newRow);
        selectField(campo.codFormularioCampo);
        showToast('applyToast', 'Campo "' + (campo.nome || '') + '" adicionado. Salve o formulário para persistir.');
      }
    }

    // Solta um campo no fim de uma linha.
    function dropNewField(ev, rowIdx) {
      ev.preventDefault();
      ev.currentTarget.classList.remove('drag-over');
      handleCanvasDrop(rowIdx, null, false);
    }

    // Solta um campo criando uma nova linha.
    function dropNewRow(ev) {
      ev.preventDefault();
      ev.currentTarget.classList.remove('drag-over');
      handleCanvasDrop(-1, null, true);
    }

    // ── copiar/colar campos (colar cria campos NOVOS, como no drop) ──
    let campoClipboard = null;   // sempre um ARRAY de campos clonados
    // A cópia também vai para a área de transferência do sistema, como JSON
    // marcado: assim cola em outro fluxo, outro formulário ou outra aba. O
    // token distingue a cópia desta aba (colagem local) de uma vinda de fora.
    const CLIP_TIPO = 'iacto-campos', CLIP_MAX = 2 * 1024 * 1024;
    let campoClipboardToken = '', campoClipboardDoToken = null, clipSistemaPendente = null;

    // Copia os campos selecionados.
    function copiarCampo(ev) {
      const alvo = selCampos.length ? selCampos : (selCampo ? [selCampo] : []);
      if (!alvo.length) return;
      campoClipboard = alvo.map(c => {
        const clone = { ...c };
        delete clone._children;
        return JSON.parse(JSON.stringify(clone));
      });
      // No rascunho da IA o clipboard é do FLUXO: vale para colar em qualquer
      // formulário dele. Guarda a origem para remapear referências ao colar.
      if (iaEditor.ativo) iaEditor.clipboard = {
        campos: campoClipboard, form: iaEditor.ativo,
        ids: new Set(campos.map(c => String(c.codFormularioCampo))),
        nomes: new Map(campos.map(c => [String(c.codFormularioCampo), iaUP(c.nome)]))
      };
      campoClipboardToken = Date.now().toString(36) + Math.random().toString(36).slice(2);
      campoClipboardDoToken = campoClipboard;
      const cli = paramClientes[activeClientIdx] || {};
      const texto = JSON.stringify({
        tipo: CLIP_TIPO, v: 1, token: campoClipboardToken,
        origem: {
          formulario: (iaEditor.ativo?.nome || formRaw?.nome || '').slice(0, 200),
          fluxo: String(selFluxo?.nome || selFluxo?.descricao || '').slice(0, 200),
          ambiente: String(activeEnvKey || ''), cliente: String(cli.id ?? cli.valor ?? '')
        },
        ids: campos.map(c => String(c.codFormularioCampo)),
        nomes: Object.fromEntries(campos.map(c => [String(c.codFormularioCampo), iaUP(c.nome)])),
        campos: campoClipboard
      });
      let sistema = texto.length <= CLIP_MAX;
      if (sistema && ev?.clipboardData) { ev.clipboardData.setData('text/plain', texto); ev.preventDefault(); }
      else if (sistema) escreverClipboardSistema(texto);
      showToast('applyToast', (alvo.length === 1
        ? 'Campo "' + (alvo[0].nome || '') + '" copiado.'
        : alvo.length + ' campos copiados.') +
        (sistema ? ' Ctrl+V para colar aqui, em outro formulário ou em outro fluxo.' : ' Ctrl+V para colar nesta aba (grande demais para a área de transferência).'));
    }

    // Botão "Copiar" (fora do evento copy): API assíncrona em contexto seguro;
    // senão execCommand, que dispara o evento copy tratado abaixo.
    function escreverClipboardSistema(texto) {
      const viaEvento = () => {
        clipSistemaPendente = texto;
        try { document.execCommand('copy'); } catch (_) { /* fica só o clipboard interno */ }
        clipSistemaPendente = null;
      };
      if (window.isSecureContext && navigator.clipboard?.writeText) navigator.clipboard.writeText(texto).catch(viaEvento);
      else viaEvento();
    }

    // Payload vindo da área de transferência é dado externo: só aceita o
    // formato marcado, com tamanho e tipos conferidos.
    function lerClipboardCampos(texto) {
      if (!texto || texto.length > CLIP_MAX || !texto.trimStart().startsWith('{')) return null;
      let p;
      try { p = JSON.parse(texto); } catch (_) { return null; }
      const obj = o => o && typeof o === 'object' && !Array.isArray(o);
      if (!obj(p) || p.tipo !== CLIP_TIPO || p.v !== 1 || !Array.isArray(p.campos)) return null;
      if (!p.campos.length || p.campos.length > 500) return null;
      const texto0 = v => v == null || typeof v === 'string';
      if (!p.campos.every(c => obj(c) && Number.isInteger(Number(c.codCampo)) && Number(c.codCampo) > 0 &&
        texto0(c.nome) && texto0(c.legenda) && texto0(c.title))) return null;
      const ids = Array.isArray(p.ids) ? p.ids.map(String) : [];
      p.campos.forEach(c => ids.push(String(c.codFormularioCampo)));
      const nomes = new Map(obj(p.nomes) ? Object.entries(p.nomes).map(([k, v]) => [String(k), iaUP(v)]) : []);
      p.campos.forEach(c => { if (!nomes.has(String(c.codFormularioCampo))) nomes.set(String(c.codFormularioCampo), iaUP(c.nome)); });
      const o = obj(p.origem) ? p.origem : {};
      return {
        token: String(p.token || ''), campos: p.campos, ids: new Set(ids), nomes,
        form: { nome: String(o.formulario || 'outro formulário').slice(0, 200) },
        ambiente: String(o.ambiente || ''), cliente: String(o.cliente || '')
      };
    }

    // Cola os campos copiados como campos novos.
    function colarCampo() {
      if (!campoClipboard) return;
      // compat: versões antigas guardavam um objeto único
      const lote = Array.isArray(campoClipboard) ? campoClipboard : [campoClipboard];
      if (!lote.length) return;
      const clipIa = iaEditor.ativo && iaEditor.clipboard?.campos === campoClipboard ? iaEditor.clipboard : null;
      if (clipIa && clipIa.form !== iaEditor.ativo) return colarCampoOutroForm(lote, clipIa);
      // cola na mesma linha do campo selecionado (ou na última linha)
      let rowIdx = rows.length - 1;
      if (selCampo) {
        const i = rows.findIndex(r => r === selCampo || (r._children || []).includes(selCampo));
        if (i >= 0) rowIdx = i;
      }
      let ultimo = null;
      for (const modelo of lote) {
        const novo = JSON.parse(JSON.stringify(modelo));
        // vira um campo NOVO: id temporário newCtrl e nome único
        novo.codFormularioCampo = 'newCtrl' + (novo.codCampo || 0) + '_' + Date.now() + '_' + Math.floor(Math.random() * 1e4);
        novo.codFormulario = 0;
        novo.campoAlterado = true;
        let base = String(novo.nome || 'CAMPO').replace(/_\d+$/, '');
        let n = 2, nome = base + '_' + n;
        while (campos.some(c => String(c.nome || '').toUpperCase() === nome.toUpperCase())) nome = base + '_' + (++n);
        novo.nome = novo.title = nome;
        campos.push(novo);
        placeCampo(novo, rowIdx, null, rowIdx < 0);
        ultimo = novo;
      }
      if (ultimo) selectField(ultimo.codFormularioCampo);
      showToast('applyToast', lote.length === 1
        ? 'Campo colado como "' + (ultimo.nome || '') + '". Salve o formulário para persistir.'
        : lote.length + ' campos colados. Salve o formulário para persistir.');
    }

    // Colar vindo de OUTRO formulário: do mesmo fluxo no rascunho da IA, ou da
    // área de transferência (outro fluxo/aba). O campo nasce novo (identidade
    // própria na linhagem); referências de fórmula e de configuração são
    // remapeadas: para o campo colado junto, ou para o campo de mesmo nome
    // deste formulário. Referência sem destino bloqueia a colagem.
    function colarCampoOutroForm(lote, clip) {
      const fi = iaPlano?.formularios.indexOf(iaEditor.ativo) ?? -1;
      const ocupados = new Set(campos.map(c => iaUP(c.nome)));
      // a propagação leva o campo às etapas seguintes: o nome tem de ser livre lá também
      for (const p of fi >= 0 ? iaPlano.formularios.slice(fi + 1) : []) {
        for (const c of iaEditor.formularios.get(p)?.campos || p.campos || []) ocupados.add(iaUP(c.nome));
      }
      let rowIdx = rows.length - 1;
      if (selCampo) {
        const i = rows.findIndex(r => r === selCampo || (r._children || []).includes(selCampo));
        if (i >= 0) rowIdx = i;
      }
      const porNome = new Map(campos.map(c => [iaUP(c.nome), String(c.codFormularioCampo)]));
      const mapa = new Map();
      const novos = lote.map(modelo => {
        const novo = JSON.parse(JSON.stringify(modelo));
        const id = 'newCtrl' + (novo.codCampo || 0) + '_' + Date.now() + '_' + Math.floor(Math.random() * 1e4);
        mapa.set(String(modelo.codFormularioCampo), id);
        let nome = String(novo.nome || 'CAMPO');
        if (ocupados.has(iaUP(nome))) {
          // "X_2" volta a "X" só se X existir: senão "TXT_ETAPA_0" viraria "TXT_ETAPA_4".
          const raiz = nome.replace(/_\d+$/, '');
          const base = raiz !== nome && ocupados.has(iaUP(raiz)) ? raiz : nome;
          let n = 2;
          do nome = base + '_' + (n++); while (ocupados.has(iaUP(nome)));
        }
        ocupados.add(iaUP(nome));
        return { novo, id, nome };
      });
      clip.ids.forEach(id => {
        if (mapa.has(id)) return;
        const destino = porNome.get(clip.nomes.get(id));
        if (destino) mapa.set(id, destino);
      });
      const prontos = [];
      for (const { novo, id, nome } of novos) {
        const origemNome = novo.nome;
        delete novo.codFormularioCampo; delete novo.codFormularioCampoPai;
        let r;
        try { r = iaRemapearConfig(novo, mapa, '', clip.ids); } catch (_) {
          showErr('canvasErr', 'O campo "' + origemNome + '" referencia (em fórmula ou configuração) um campo de "' +
            (clip.form.nome || 'outro formulário') + '" que não existe aqui. Copie os dois campos juntos ou crie o campo referenciado neste formulário antes de colar.');
          return;
        }
        r.codFormularioCampo = id;
        r.codFormulario = 0;
        r.campoAlterado = true;
        r.nome = r.title = nome;
        // IDs de itens/fonte pertencem ao formulário de origem; o campo novo recria os seus.
        r.codFonte = 0;
        if (Array.isArray(r.opcoes) && !campoTemFonteExterna(r)) { r.opcoes = []; iaCopiarItensEditor(r, novo); }
        prontos.push(r);
      }
      if (!iaEditor.erroPropagacao) hideErr('canvasErr');
      let ultimo = null;
      for (const r of prontos) {
        campos.push(r);
        placeCampo(r, rowIdx, null, rowIdx < 0);
        ultimo = r;
      }
      if (!ultimo) return;
      selectField(ultimo.codFormularioCampo);
      const cli = paramClientes[activeClientIdx] || {};
      const outroAmbiente = (clip.ambiente && clip.ambiente !== String(activeEnvKey || '')) ||
        (clip.cliente && clip.cliente !== String(cli.id ?? cli.valor ?? ''));
      const aviso = outroAmbiente && prontos.some(campoTemFonteExterna)
        ? ' Atenção: veio de outro cliente/ambiente; confira domínios e fontes externas.' : '';
      showToast('applyToast', (prontos.length === 1 ? 'Campo "' + ultimo.nome + '" colado' : prontos.length + ' campos colados') +
        ' de "' + (clip.form.nome || 'outro formulário') + '". ' +
        (iaEditor.ativo ? 'Guarde no rascunho' : 'Salve o formulário') + ' para persistir.' + aviso);
    }

    // Ctrl/Cmd+C e Ctrl/Cmd+V no canvas, pelos eventos nativos copy/paste
    // (ignora quando digitando em inputs ou copiando texto selecionado).
    function clipboardDoCanvas(ev) {
      const tag = (ev.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || ev.target?.isContentEditable) return false;
      return $('screenEditor').style.display !== 'none';
    }
    document.addEventListener('copy', ev => {
      if (clipSistemaPendente != null) {
        ev.clipboardData?.setData('text/plain', clipSistemaPendente);
        ev.preventDefault();
        return;
      }
      if (!clipboardDoCanvas(ev) || !(selCampo || selCampos.length)) return;
      if (String(window.getSelection?.() || '').trim()) return;
      copiarCampo(ev);
    });
    document.addEventListener('paste', ev => {
      if (!clipboardDoCanvas(ev)) return;
      const texto = ev.clipboardData?.getData('text/plain') || '';
      const clip = lerClipboardCampos(texto);
      if (clip && campoClipboard && clip.token === campoClipboardToken && campoClipboard === campoClipboardDoToken) {
        ev.preventDefault();
        return colarCampo();
      }
      if (clip) { ev.preventDefault(); return colarCampoOutroForm(clip.campos, clip); }
      if (!texto && campoClipboard) { ev.preventDefault(); colarCampo(); }
    });

    // Move uma seção/linha inteira para cima ou para baixo.
    // Modelo clássico (linha é um campo com pai=0): renumera a ordenacao das
    // raízes pela nova ordem. Modelo virtual (pais 1,2,3… sem campo real): a
    // ordem É o número do pai, então os filhos das duas seções trocam de pai.
    function moverSecao(rowIdx, dir) {
      const j = rowIdx + dir;
      if (j < 0 || j >= rows.length) return;
      const a = rows[rowIdx], b = rows[j];

      if (a._virtual && b._virtual) {
        const paiA = parseInt(String(a.codFormularioCampo).replace('vrow_', ''), 10) || 0;
        const paiB = parseInt(String(b.codFormularioCampo).replace('vrow_', ''), 10) || 0;
        if (!paiA || !paiB) return;   // fallback 'vrow_all' não tem para onde ir
        (a._children || []).forEach(c => { c.codFormularioCampoPai = paiB; c.campoAlterado = true; });
        (b._children || []).forEach(c => { c.codFormularioCampoPai = paiA; c.campoAlterado = true; });
      } else if (!a._virtual && !b._virtual) {
        const novaOrdem = rows.slice();
        novaOrdem[rowIdx] = b; novaOrdem[j] = a;
        novaOrdem.forEach((r, i) => {
          if ((r.ordenacao || 0) !== i + 1) { r.ordenacao = i + 1; r.campoAlterado = true; }
        });
      } else {
        return;   // modelo misto não existe por construção
      }

      buildTree();
      renderCanvas();
      showToast('applyToast', 'Seção movida. Salve o formulário para persistir.');
    }

    // Remove uma seção inteira (todos os campos daquela linha)
    function removerSecao(rowIdx) {
      const row = rows[rowIdx];
      if (!row) return;
      const alvo = new Set(row._children && row._children.length ? row._children : []);
      if (!row._virtual) alvo.add(row); // modelo clássico: a linha é um campo
      if (!alvo.size) { buildTree(); renderCanvas(); return; }
      if (!confirm('Excluir a seção inteira com ' + alvo.size + ' campo(s)?')) return;
      campos = campos.filter(c => !alvo.has(c));
      if (selCampo && alvo.has(selCampo)) { selCampo = null; clearProps(); }
      selCampos = selCampos.filter(c => !alvo.has(c));
      buildTree();
      renderCanvas();
      renderMultiBar();
      showToast('applyToast', 'Seção excluída. Salve o formulário para persistir.');
    }

    // Remove o campo selecionado (no save, campos ausentes são excluídos pelo ACTO)
    async function removerCampo() {
      if (!selCampo) return;
      const alvo = selCampo, formulario = formRaw;
      if (!await confirmarAsync('Remover o campo "' + (alvo.nome || alvo.codFormularioCampo) + '" do formulário?', 'Remover campo')) return;
      if (formRaw !== formulario || !campos.includes(alvo)) return;
      campos = campos.filter(c => c !== alvo);
      selCampos = selCampos.filter(c => c !== alvo);
      selCampo = null;
      buildTree();
      renderCanvas();
      renderMultiBar();
      clearProps();
    }

    // Ícone SVG do tipo de campo.
    function ctrlIcon(cod) {
      const icons = {
        1: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
        2: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"/></svg>',
        3: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="18" rx="2"/><line x1="6" y1="8" x2="18" y2="8"/><line x1="6" y1="12" x2="18" y2="12"/><line x1="6" y1="16" x2="14" y2="16"/></svg>',
        4: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
        5: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/></svg>',
        7: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
        8: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
        9: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
        10: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
        11: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
        16: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="8" width="20" height="8" rx="1"/></svg>',
        17: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="12" x2="22" y2="12"/></svg>',
        18: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
        21: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>',
        22: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
        24: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/></svg>',
        25: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
        28: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/></svg>',
      };
      return icons[cod] || icons[2];
    }

    // ── renderiza canvas visual ──────────────────────────────────────────────
    function renderCanvas() {
      const canvas = $('formCanvas');
      if (!rows.length) {
        canvas.innerHTML = `<div style="padding:24px;text-align:center;color:var(--t3);font-size:13px">Formulário vazio — arraste controles da barra acima.</div>
          <div class="new-row-zone" ondragover="rowDragOver(event)" ondragleave="rowDragLeave(event)"
            ondrop="dropNewRow(event)">Solte um controle aqui para criar a primeira linha</div>`;
        return;
      }
      canvas.innerHTML = rows.map((row, ri) => {
        const children = row._children || [];
        let fieldsHtml = '';
        if (children.length) {
          fieldsHtml = children.map(f => fieldColHtml(f, false, ri)).join('');
        } else {
          // A própria row é um campo (sem filhos)
          fieldsHtml = fieldColHtml(row, true, ri);
        }
        const isActive = row === selCampo || (row._children || []).includes(selCampo);
        const setaCima = ri > 0
          ? `<span title="Mover seção para cima" style="cursor:pointer;color:var(--t2);font-size:12px;padding:0 4px" onclick="moverSecao(${ri},-1)">↑</span>` : '';
        const setaBaixo = ri < rows.length - 1
          ? `<span title="Mover seção para baixo" style="cursor:pointer;color:var(--t2);font-size:12px;padding:0 4px" onclick="moverSecao(${ri},1)">↓</span>` : '';
        return `<div class="form-row-container${isActive ? ' active-row' : ''}" id="frow-${row.codFormularioCampo}">
        <div class="row-hd">
          <span class="row-hd-label">${row._virtual ? 'Seção ' + (ri + 1) : 'Linha ' + ri}</span>
          <span class="row-hd-controls">
            ${setaCima}${setaBaixo}
            <span title="Excluir a seção inteira (todos os campos dela)"
              style="cursor:pointer;color:var(--danger);font-size:11px" onclick="removerSecao(${ri})">✕ excluir seção</span>
          </span>
        </div>
        <div class="row-fields" ondragover="rowDragOver(event)" ondragleave="rowDragLeave(event)"
          ondrop="dropNewField(event, ${ri})">${fieldsHtml}</div>
      </div>`;
      }).join('')
        + `<div class="new-row-zone" ondragover="rowDragOver(event)" ondragleave="rowDragLeave(event)"
             ondrop="dropNewRow(event)">Solte um controle aqui para criar uma nova linha</div>`;
    }

    // Largura/deslocamento efetivos no desktop: como no Bootstrap, o breakpoint
    // maior definido prevalece (xl → lg → md → sm → xs)
    function campoLargura(f) {
      const w = f.colbsxl ?? f.colbslg ?? f.colbsmd ?? f.colbssm ?? f.colbsxs ?? f.largura;
      return (Number.isFinite(w) && w >= 1 && w <= 12) ? w : 12;
    }

    // Deslocamento (offset) do campo na grade.
    function campoDeslocamento(f) {
      const d = f.colofxl ?? f.coloflg ?? f.colofmd ?? f.colofsm ?? f.colofxs ?? f.deslocamento;
      return (Number.isFinite(d) && d >= 0 && d <= 11) ? d : 0;
    }

    // HTML da coluna de um campo no canvas.
    function fieldColHtml(f, fullWidth = false, rowIdx = -1) {
      const w = fullWidth ? 12 : campoLargura(f);
      const d = fullWidth ? 0 : campoDeslocamento(f);
      const wPct = ((w / 12) * 100).toFixed(4) + '%';
      const dPct = d > 0 ? (((d / 12) * 100).toFixed(4) + '%') : '0';
      const isSel = f === selCampo || selCampos.includes(f);
      const novoIA = !!f.campoNovoIA;
      // ids de campos novos são strings ('newCtrl...') — sempre entre aspas
      const cod = String(f.codFormularioCampo).replace(/'/g, '');
      const removeBtn = isSel && selCampos.length <= 1
        ? `<button type="button" class="field-remove" title="Remover campo (réplica do apagarControle)" onclick="event.stopPropagation();removerCampo()">✕</button>
           <button type="button" class="field-remove" style="right:16px;background:var(--blue)" title="Copiar campo (Ctrl+C)" onclick="event.stopPropagation();copiarCampo()">⧉</button>`
        : '';
      return `<div class="field-col${isSel ? ' sel' : ''}${novoIA ? ' novo-ia' : ''}" style="width:${wPct};margin-left:${dPct}"
      draggable="true" title="${novoIA ? 'Campo novo, criado pela IA neste pedido · ' : ''}Arraste para reposicionar · Ctrl ou Shift+clique para selecionar vários"
      onclick="selectField('${cod}', event)"
      ondragstart="fieldDragStart(event, '${cod}')" ondragend="fieldDragEnd(event)"
      ondragover="fieldDragOver(event)" ondragleave="fieldDragLeave(event)"
      ondrop="fieldDrop(event, ${rowIdx}, '${cod}')">
      ${removeBtn}<div class="field-inner">${renderFieldWidget(f)}</div>
    </div>`;
    }

    // Desenha o controle visual do campo conforme o tipo.
    function renderFieldWidget(f) {
      const cod = f.codCampo || 0;
      const legenda = f.legenda || f.nome || '';
      const obrig = ehObrigatorio(f);
      const starHtml = obrig ? '<span class="star">*</span> ' : '';
      // estilo da legenda definido no modal (objeto CSS, formato do ACTO)
      let estiloAttr = '';
      if (f.estilo && typeof f.estilo === 'object') {
        const css = Object.entries(f.estilo)
          .filter(([k, v]) => v !== undefined && v !== null && v !== '')
          .map(([k, v]) => k + ':' + (k === 'padding' && !String(v).includes('px') ? v + 'px' : v))
          .join(';');
        if (css) estiloAttr = ` style="${esc(css)}"`;
      }
      // evita ':' duplicado quando a legenda já termina com dois-pontos
      const legendaLimpa = legenda.replace(/\s*:+\s*$/, '');
      const labelHtml = legenda ? `<div class="f-label${cod === 6 ? ' sub' : ''}"${estiloAttr}>${starHtml}${esc(legendaLimpa)}:</div>` : '';
      const blueLbl = `<div class="f-label blue"${estiloAttr}>${starHtml}${esc(legendaLimpa)}:</div>`;

      switch (cod) {
        case 1: return `<div class="f-label rotulo"${estiloAttr}>${esc(legenda)}</div>`;
        case 2: return `${labelHtml}<input class="f-input" type="text" placeholder="${esc(legenda)}" readonly>`;
        case 3: return `${labelHtml}<textarea class="f-textarea" readonly>${esc(legenda ? '' : ' ')}</textarea>`;
        case 4: return `<div class="f-check-wrap"><input type="checkbox" disabled><label style="font-size:12px">${esc(legenda)}</label></div>`;
        case 5: return `<div class="f-check-wrap"><input type="radio" disabled><label style="font-size:12px">${esc(legenda)}</label></div>`;
        case 6: return `<div class="f-label sub"${estiloAttr}>${esc(legenda)}</div>`;
        case 7: return `${blueLbl}<select class="f-select" disabled><option>Selecione uma opção ...</option></select>`;
        case 8: return `${labelHtml}<div class="f-imagem-ph">🖼 Imagem</div>`;
        case 9: return `${labelHtml}<div class="f-date-wrap"><input class="f-input" type="text" placeholder="00/00/0000" readonly><span class="f-date-ico">📅</span></div>`;
        case 10: return `${labelHtml}<a href="#" onclick="return false" style="font-size:12px;color:var(--blue);text-decoration:underline">${esc(legenda || 'Hiperlink')}</a>`;
        case 11: return `${labelHtml}<div class="f-arquivo"><span class="f-arquivo-btn">Escolher arquivo</span><span style="font-size:11px;color:var(--t3)"> Nenhum arquivo</span></div>`;
        case 16: return `<input class="f-input f-espaco-txt" type="text" value="Espaço" readonly${estiloAttr}>`;
        case 17: return `<div class="f-linha"></div>`;
        case 18: return `${labelHtml}<div class="f-imagem-ph">📍 Mapa</div>`;
        // Entidade de Negócio não é lista fixa: é consulta/autocomplete (busca
        // por nome/CPF/CNPJ na base de entidades). Um <select disabled> aqui
        // sugeria "opções pré-definidas", que é o comportamento do Combobox
        // (tipo 7), não deste campo — daí o preview enganoso relatado.
        case 21: return `${blueLbl}<div class="f-entidade-wrap"><input class="f-input" type="text" placeholder="Pesquisar entidade..." readonly><span class="f-date-ico">🔎</span></div>`;
        case 22: return `${labelHtml}<div class="f-imagem-ph">📷 Foto</div>`;
        case 23: return `${labelHtml}<div class="f-imagem-ph">🗺 Planta</div>`;
        case 24: {
          const sub = parseInt(f.codFormularioSub, 10) || 0;
          return sub
            ? `${labelHtml}<div class="f-imagem-ph" style="cursor:pointer" title="Ver os campos do subformulário ${sub}" onclick="event.stopPropagation();abrirSubCamposModal(${sub})">🧾 Subformulário ${sub} — ver campos</div>`
            : `${labelHtml}<div class="f-imagem-ph">🧾 Subformulário (não vinculado)</div>`;
        }
        case 25: return `${labelHtml}<textarea class="f-textarea" readonly placeholder="Editor de texto"></textarea>`;
        case 28: return `${labelHtml}<div class="f-imagem-ph">▦ Grid</div>`;
        case 30: return `<div class="f-label"${estiloAttr}>${starHtml}${esc(legendaLimpa || 'Consumos')}</div><textarea class="f-textarea" rows="5" style="height:76px" readonly placeholder="${esc(f.placeholder || '')}"></textarea>`;
        case 32: return `<span class="f-btn-integ"${estiloAttr}>${esc(legenda || 'Botão Integração')}</span>`;
        default: return `${labelHtml}<input class="f-input" type="text" placeholder="${esc(legenda || tipoLabel(cod))}" readonly>`;
      }
    }

    // ── seleciona campo ──────────────────────────────────────────────────────
    function selectField(codFormularioCampo, ev) {
      // comparação por string: ids existentes são números, novos são 'newCtrl...'
      const alvo = campos.find(c => String(c.codFormularioCampo) === String(codFormularioCampo)) || null;
      if (ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey) && alvo) {
        // Ctrl/Shift alterna o campo no conjunto; a seleção simples anterior entra junto
        if (!selCampos.length && selCampo && selCampo !== alvo) selCampos = [selCampo];
        const i = selCampos.indexOf(alvo);
        if (i >= 0) selCampos.splice(i, 1); else selCampos.push(alvo);
        selCampo = selCampos.length ? selCampos[selCampos.length - 1] : null;
      } else {
        selCampo = alvo;
        selCampos = alvo ? [alvo] : [];
      }
      renderCanvas();
      renderMultiBar();
      if (selCampo) fillProps(selCampo);
      else clearProps();
    }

    // Barra de ações em massa — só aparece com 2+ campos selecionados
    function renderMultiBar() {
      const bar = $('multiBar');
      if (!bar) return;
      if (selCampos.length > 1) {
        $('multiBarCount').textContent = selCampos.length + ' campos selecionados';
        bar.style.display = 'flex';
      } else {
        bar.style.display = 'none';
      }
    }

    // Seleciona todos os campos do formulário.
    function selecionarTodosCampos() {
      selCampos = camposNaOrdem();
      selCampo = selCampos[selCampos.length - 1] || null;
      renderCanvas();
      renderMultiBar();
      if (selCampo) fillProps(selCampo);
    }

    // Teclado no canvas: Delete exclui, Ctrl+A marca tudo, Esc desmarca.
    document.addEventListener('keydown', ev => {
      if (ev.defaultPrevented || !clipboardDoCanvas(ev)) return;
      // uma janela por cima do editor cuida do próprio teclado
      if ([...document.querySelectorAll('.modal-bg.on')].some(m => !m.contains($('formCanvas')))) return;
      if (ev.key === 'Delete' && selCampos.length) { ev.preventDefault(); removerCamposSelecionados(); }
      else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') { ev.preventDefault(); selecionarTodosCampos(); }
      else if (ev.key === 'Escape' && selCampos.length) selectField(null);
    });

    // Remove todos os campos selecionados.
    async function removerCamposSelecionados() {
      if (selCampos.length < 2) return removerCampo();
      const alvo = new Set(selCampos);
      const formulario = formRaw;
      if (!await confirmarAsync('Remover os ' + alvo.size + ' campos selecionados do formulário?', 'Remover campos')) return;
      if (formRaw !== formulario) return;
      campos = campos.filter(c => !alvo.has(c));
      selCampo = null;
      selCampos = [];
      buildTree();
      renderCanvas();
      renderMultiBar();
      clearProps();
      showToast('applyToast', alvo.size + ' campos removidos. Salve o formulário para persistir.');
    }

    // ── EDIÇÃO DE LEGENDAS EM MASSA ──────────────────────────────
    let legendasAlvo = [];

    // Abre a edição de legendas em massa.
    function abrirLegendasModal() {
      legendasAlvo = selCampos.length ? [...selCampos] : (selCampo ? [selCampo] : []);
      if (!legendasAlvo.length) return;
      $('lgLista').innerHTML = legendasAlvo.map((c, i) => `
        <div style="display:grid;grid-template-columns:minmax(120px,1fr) 2fr;gap:8px;align-items:center;padding:6px 10px;border-bottom:1px solid var(--bd)">
          <span style="font-size:11px;color:var(--t3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(c.nome || '')}">${esc(c.nome || c.codFormularioCampo)}</span>
          <input class="prop-input lg-inp" data-i="${i}" type="text" value="${esc(c.legenda || '')}" placeholder="(sem legenda)">
        </div>`).join('');
      $('legendasModal').classList.add('on');
    }

    // Fecha a edição de legendas.
    function fecharLegendasModal() { $('legendasModal').classList.remove('on'); }

    // Aplica as legendas editadas.
    function salvarLegendasModal() {
      let mudou = 0;
      document.querySelectorAll('#lgLista .lg-inp').forEach(inp => {
        const c = legendasAlvo[parseInt(inp.dataset.i, 10)];
        if (!c) return;
        const v = inp.value;
        if ((c.legenda || '') !== v) { c.legenda = v; c.campoAlterado = true; mudou++; }
      });
      fecharLegendasModal();
      renderCanvas();
      if (selCampo) fillProps(selCampo);
      showToast('applyToast', mudou
        ? mudou + ' legenda(s) alterada(s). Salve o formulário para persistir.'
        : 'Nenhuma legenda foi alterada.');
    }

    // ACTO usa 0/1 (às vezes "0"/"1" string) nos flags — nunca true/false
    const flag = v => v === 1 || v === '1' || v === true;
    // O ACTO grava a obrigatoriedade real em "mandatory"; "mandatoryActo/Portal"
    // voltam sempre 0 da API (mesma observação do fillProps/salvarAlteracoes).
    // Ler só um dos três dá o estado errado logo após carregar o formulário.
    const ehObrigatorio = c => flag(c.mandatoryActo) || flag(c.mandatoryPortal) || flag(c.mandatory);

    // Regras de exibição por tipo de campo (extraídas do form-prop-id do ACTO)
    const SEM_DESC_LEGENDA = [16, 17];                       // arquivo/imagem não têm descrição/legenda/dica
    const SEM_OBRIGATORIO = [32, 24];
    const COM_OCULTO = [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 16, 17, 18, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
    const COM_ATUALIZA_VOLTAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

    // Mostra a legenda alternativa do portal.
    function toggleLegendaPortal() {
      $('pRowLegendaPortal').style.display = $('pAltLegPortal').checked ? '' : 'none';
      if (!$('pAltLegPortal').checked) $('pLegendaPortal').value = '';
      markDirty();
    }

    // Mostra a dica alternativa do portal.
    function toggleDicaPortal() {
      $('pRowDicaPortal').style.display = $('pAltDicaPortal').checked ? '' : 'none';
      if (!$('pAltDicaPortal').checked) $('pDicaPortal').value = '';
      markDirty();
    }

    // Preenche o painel de propriedades do campo selecionado.
    function fillProps(c) {
      const cod = c.codCampo || 0;
      $('pId').textContent = c.codFormularioCampo || '—';
      $('pTipo').textContent = tipoLabel(cod);
      $('pNome').value = c.nome || c.nomeCampo || '';

      // visibilidade condicional (mesmos ng-if do ACTO)
      const showDescLeg = !SEM_DESC_LEGENDA.includes(cod);
      ['pRowDescricao', 'pRowLegenda', 'pRowAltLegPortal', 'pRowDica', 'pRowAltDicaPortal']
        .forEach(id => $(id).style.display = showDescLeg ? '' : 'none');
      $('pRowObrig').style.display = SEM_OBRIGATORIO.includes(cod) ? 'none' : '';
      $('pRowOculto').style.display = COM_OCULTO.includes(cod) ? '' : 'none';
      $('pRowAtualizaVoltar').style.display = COM_ATUALIZA_VOLTAR.includes(cod) ? '' : 'none';
      // campo calculado por fórmula é a Caixa de Texto (cod 2) com
      // propriedade.formula preenchida — nasce readonly, então esconde
      // "Habilitado para Edição" (ver lição "campo-formula")
      const isFormula = cod === 2 && !!propObjOf(c)?.formula;
      $('pRowHabilitado').style.display = isFormula ? 'none' : '';
      $('pRowMascara').style.display = cod === 2 ? '' : 'none';

      $('pDescricao').value = c.descricao || '';
      $('pLegenda').value = c.legenda || '';
      $('pAltLegPortal').checked = flag(c.alteraLegendaPortal);
      $('pRowLegendaPortal').style.display = (showDescLeg && flag(c.alteraLegendaPortal)) ? '' : 'none';
      $('pLegendaPortal').value = c.legendaPortal || '';
      $('pLargura').value = String(campoLargura(c));
      $('pDeslocamento').value = String(campoDeslocamento(c));
      // O ACTO só grava a obrigatoriedade/habilitado real em "mandatory" e
      // "habilitado" — "mandatoryActo/Portal" e "habilitadoActo/Portal" vêm
      // sempre 0 (confirmado no export real form-padrao.json, 93 campos).
      // Lê o combinado como fallback pra nunca mostrar em branco o que está
      // preenchido no ACTO.
      $('pObrigActo').checked = flag(c.mandatoryActo) || flag(c.mandatory);
      $('pObrigPortal').checked = flag(c.mandatoryPortal) || flag(c.mandatory);
      $('pSobrescrever').checked = flag(c.sobrescrever);
      $('pAtualizaVoltar').checked = flag(c.atualizaVoltar);
      // condEdicao/invisivel não existem soltos no campo — moram dentro de
      // "propriedade", bitwise (bit 1 = Acto, bit 2 = Portal), mesmo padrão
      // dos dois. condicaoEdicao só foi visto null em produção — aplica o
      // mesmo bitwise por consistência, sem perder o valor ao salvar.
      const propLido = propObjOf(c) || {};
      const condEd = parseInt(propLido.condicaoEdicao ?? c.condEdicao, 10) || 0;
      $('pCondEdActo').checked = !!(condEd & 1);
      $('pCondEdPortal').checked = !!(condEd & 2);
      const invisEd = parseInt(propLido.invisivel, 10) || 0;
      $('pInvisActo').checked = !!(invisEd & 1) || flag(c.invisivelActo);
      $('pInvisPortal').checked = !!(invisEd & 2) || flag(c.invisivelPortal);
      $('pHabActo').checked = flag(c.habilitadoActo) || Number(c.habilitado) > 0;
      $('pHabPortal').checked = flag(c.habilitadoPortal) || Number(c.habilitado) > 0;
      $('pDica').value = c.dicaContexto || '';
      $('pAltDicaPortal').checked = flag(c.alteraDicaContextoPortal);
      $('pRowDicaPortal').style.display = (showDescLeg && flag(c.alteraDicaContextoPortal)) ? '' : 'none';
      $('pDicaPortal').value = c.dicaContextoPortal || '';
      $('pMascara').value = (c.mask && c.mask !== '0') ? c.mask : '';
      // PDF
      (flag(c.ocultarPdf) ? $('pOcultarPdfSim') : $('pOcultarPdfNao')).checked = true;
      $('pBordaPdf').value = flag(c.bordaPdf) || flag(c.propriedade?.bordaPdf) ? '1' : '0';
      $('pEspessura').value = String(c.espessura || c.propriedade?.espessura || 1);
      $('pQuebraPdf').value = flag(c.quebraPagPdf) ? '1' : '0';
      $('pTxtVazio').value = c.propriedade?.txtCampoVazio || '';

      renderTypeProps(c);
      fotografarProps();
      const aviso = $('pMultiAviso');
      if (aviso) {
        const varios = selCampos.length > 1;
        aviso.style.display = varios ? '' : 'none';
        aviso.textContent = varios ? selCampos.length + ' campos selecionados: largura, obrigatório, oculto, habilitado e PDF valem para todos. '
          + 'Nome, legenda e dica mudam só "' + (c.nome || '') + '".' : '';
      }
      $('propsEmpty').style.display = 'none';
      $('propsBody').classList.add('on');
      $('propsFooter').style.display = '';
      hideErr('applyToast');
    }

