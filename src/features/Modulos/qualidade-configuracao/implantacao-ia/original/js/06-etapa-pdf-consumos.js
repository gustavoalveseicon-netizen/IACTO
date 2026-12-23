// Implantação IA · etapa-pdf-consumos
// Layout e caixas de texto do PDF da etapa e conteúdo dos campos Consumos.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── ETAPA PDF: layout do relatório + caixas de texto ────────────────────
    // Espelha o fluxoEtapaPdfController do ACTO: o layout vive no próprio
    // objeto da etapa (GET Etapa/Carregar → edita → PUT Etapa/Atualizar) e os
    // recuos do QR Code personalizado + os perfis (bitmask habPdf) vão dentro
    // de `propriedade` (JSON em string). As caixas de texto têm CRUD próprio
    // (Etapa/ObterEtapaPdfCaixaTexto devolve as do fluxo inteiro; filtra-se
    // por codEtapa) e carregam em tagsFormCampo as tags {ORIGEM/CAMPO} usadas
    // no HTML, vindas de Formulario/listarFormularioTag.
    const EP_PADRAO = { largura: 21, altura: 29.7, margemSuperior: 2.5, margemInferior: 2.5, margemEsquerda: 2.5, margemDireita: 2.5, paginacao: 0, qrCodePosicao: 3 };
    const EP_QRCODE_LADO_CM = 3.18;   // 90 pontos, mesmo valor do validaRecuo do ACTO
    const EP_CAIXA_IMG_MAX = 1000000; // bytes — limite do upload(2) do ACTO
    const EP_MARCA_IMG_MAX = 4194304; // bytes — teto de upload de imagem do ACTO; vai em base64 dentro do PUT
    const EP_TAGS_CACHE_MAX = 10;     // fluxos guardados em epTagsCache (~400 KB cada)
    const EP_POSICAO_TEXTO = { 1: 'Cabeçalho', 2: 'Rodapé', 3: 'Esquerda', 4: 'Direita' };
    const EP_REPLICAR = { 1: 'Todas as páginas', 2: 'Primeira página', 3: 'Última página' };
    let epCtx = null;        // {codEtapa, sequencia, nomeEtapa, codFluxo}
    let epDetalhe = null;    // objeto da etapa (Etapa/Carregar) em edição
    let epMarcaDagua = null; // data URL da marca d'água escolhida (null = sem)
    let epCaixas = [];       // caixas de texto desta etapa
    let epTagsCache = {};    // codFluxo → tags do listarFormularioTag
    let pcAtual = null;      // caixa em edição (null = nova)
    let pcImagem = null;     // data URL da imagem da caixa
    let pcTagsFiltradas = [];
    // o modal #pdfCaixaModal também edita o conteúdo do campo Consumos
    // (bloco CONSUMO): 'caixa' = caixa de texto do PDF | 'consumo'
    let pcModo = 'caixa';
    let csCtx = null;        // {codFormularioCampo, codFluxo, fluxos} no modo consumo
    function pcCodFluxoAtivo() { return pcModo === 'consumo' ? (csCtx?.codFluxo || '') : epCtx?.codFluxo; }
    // no consumo o ACTO tira o próprio campo da lista de tags
    function pcTagsDoModo() {
      const k = String(pcCodFluxoAtivo() || '');
      const todas = (k && epTagsCache[k]) || [];
      if (pcModo !== 'consumo' || !csCtx) return todas;
      return todas.filter(t => String(t.codFormularioCampo) !== String(csCtx.codFormularioCampo));
    }

    // Converte a propriedade da etapa (texto JSON) em objeto.
    function epPropriedadeParse(str) {
      if (!str) return {};
      if (typeof str === 'object') return str;
      try { const p = JSON.parse(str); return (p && typeof p === 'object') ? p : {}; } catch (_) { return {}; }
    }
    // bitmask idêntico ao permissaoPdf do ACTO: Solic=1, Benef=2, UsuIdent=4, Executor=8
    function epHabPdfMontar(f) {
      return ((f.executor ? 1 : 0) << 3) | ((f.usuIdent ? 1 : 0) << 2) | ((f.benef ? 1 : 0) << 1) | (f.solic ? 1 : 0);
    }
    // Separa os bits de quem pode gerar o PDF.
    function epHabPdfDesmontar(hab) {
      const h = Number(hab) || 0;
      return { solic: (h & 1) > 0, benef: (h & 2) > 0, usuIdent: (h & 4) > 0, executor: (h & 8) > 0 };
    }
    // valores exibidos: se a etapa nunca foi configurada (pdfConfigurado 0),
    // o ACTO mostra o padrão A4 em vez dos zeros que vêm do Carregar
    function epValoresIniciais(det) {
      const d = det || {};
      const cfg = Number(d.pdfConfigurado) === 1;
      const v = { tipoPDF: Number(d.tipoPDF) === 1 ? 1 : 0, assDigital: Number(d.assDigital) === 1 ? 1 : 0 };
      Object.keys(EP_PADRAO).forEach(k => { v[k] = cfg && d[k] !== null && d[k] !== undefined ? Number(d[k]) : EP_PADRAO[k]; });
      const prop = epPropriedadeParse(d.propriedade);
      v.recuoHorizontal = Number(prop.recuoHorizontal) || 0;
      v.recuoVertical = Number(prop.recuoVertical) || 0;
      v.perfis = epHabPdfDesmontar(prop.habPdf);
      v.marcaDagua = d.marcaDagua || null;
      return v;
    }
    // Converte texto com vírgula em número, com padrão.
    function epNum(x, padrao) {
      const n = parseFloat(String(x ?? '').replace(',', '.'));
      return Number.isFinite(n) ? n : padrao;
    }
    // Valida os recuos do layout do PDF.
    function epValidaRecuo(largura, altura, rh, rv) {
      const lim = (r, total) => {
        const n = epNum(r, 0);
        if (n < 0) return 0;
        const max = total - EP_QRCODE_LADO_CM;
        return n > max ? parseFloat(max.toFixed(1)) : n;
      };
      return { recuoHorizontal: lim(rh, largura), recuoVertical: lim(rv, altura) };
    }
    // monta o corpo do PUT Etapa/Atualizar a partir do objeto do Carregar
    function epMontarPayload(det, form) {
      const et = Object.assign({}, det || {});
      et.tipoPDF = form.tipoPDF ? 1 : 0;
      et.assDigital = et.tipoPDF ? (form.assDigital ? 1 : 0) : 0;
      Object.keys(EP_PADRAO).forEach(k => { et[k] = epNum(form[k], EP_PADRAO[k]); });
      et.paginacao = parseInt(form.paginacao, 10) || 0;
      et.qrCodePosicao = parseInt(form.qrCodePosicao, 10) || 0;
      et.pdfConfigurado = 1;
      et.marcaDagua = form.marcaDagua || null;
      const prop = epPropriedadeParse(et.propriedade);
      delete prop.recuoHorizontal; delete prop.recuoVertical;
      if (et.qrCodePosicao === 7) {
        const r = epValidaRecuo(et.largura, et.altura, form.recuoHorizontal, form.recuoVertical);
        prop.recuoHorizontal = r.recuoHorizontal;
        prop.recuoVertical = r.recuoVertical;
      }
      prop.habPdf = epHabPdfMontar(form.perfis || {});
      et.propriedade = JSON.stringify(prop);
      if (!Array.isArray(et.caixasTexto)) et.caixasTexto = [];
      return et;
    }
    // Caixas de texto do PDF da etapa.
    function epFiltrarCaixas(lista, codEtapa) {
      return (Array.isArray(lista) ? lista : []).filter(c => Number(c.codEtapa) === Number(codEtapa));
    }
    // tags {ORIGEM/CAMPO} presentes no HTML → itens do listarFormularioTag no
    // formato que o InserirEtapaPdfCaixaTexto espera
    function pcExtrairTagsDoTexto(html) {
      const achadas = new Set();
      String(html || '').replace(/\{[^{}<>]+\}/g, m => { achadas.add(m); return m; });
      return [...achadas];
    }
    // Relaciona as tags usadas no texto com os campos do fluxo.
    function pcMontarTagsFormCampo(html, tagsDisponiveis, codFluxo) {
      const usadas = pcExtrairTagsDoTexto(html);
      const porDesc = new Map((tagsDisponiveis || []).map(t => [String(t.descricao || '').trim().toUpperCase(), t]));
      return usadas.map(d => porDesc.get(d.trim().toUpperCase())).filter(Boolean).map(t => Object.assign({}, t, {
        codFluxo: Number(t.codFluxo) || Number(codFluxo) || 0,
        seq: 'caixaTextoEtapapdf', selected: 0, checked: true
      }));
    }
    // Monta o corpo para gravar uma caixa de texto do PDF.
    function pcMontarPayload(ctx, atual, form, tagsDisponiveis) {
      const base = atual ? Object.assign({}, atual) : {};
      const valor = String(form.valor || '');
      const oculta = form.ocultarMoldura ? 1 : 0;
      return Object.assign(base, {
        codFluxo: String(ctx.codFluxo),
        codEtapa: String(ctx.codEtapa),
        nome: String(form.nome || '').trim(),
        imagem: form.imagem || null,
        posicaoTexto: parseInt(form.posicaoTexto, 10) || 0,
        posicaoImagem: form.imagem ? (parseInt(form.posicaoImagem, 10) || '') : '',
        replicarPaginas: parseInt(form.replicarPaginas, 10) || 2,
        valor,
        valorTagForm: valor,
        obrigatorioTagForm: true,
        ocultarMoldura: oculta,
        ocultarMolduraCaixaTexto: oculta,
        tagsFormCampo: pcMontarTagsFormCampo(valor, tagsDisponiveis, ctx.codFluxo)
      });
    }
    // Valida os dados da caixa de texto.
    function pcValidar(form) {
      const erros = [];
      if (!String(form.nome || '').trim()) erros.push('informe o nome');
      if (!parseInt(form.posicaoTexto, 10)) erros.push('escolha a posição');
      if (!String(form.valor || '').trim()) erros.push('informe o texto');
      if (form.imagem && !parseInt(form.posicaoImagem, 10)) erros.push('escolha a posição da imagem');
      return erros;
    }
    // Confere se o texto é uma imagem em data URL.
    function epDataUrlImagemValida(s) {
      return typeof s === 'string' && /^data:image\/(png|jpe?g|gif|svg\+xml|bmp|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
    }

    // ── DOM ──
    function epSetDependentes(ativo) {
      document.querySelectorAll('#etapaPdfModal .ep-dep').forEach(el => {
        el.classList.toggle('ep-off', !ativo);
        el.querySelectorAll('input,select,button').forEach(i => { i.disabled = !ativo; });
        if (el.tagName === 'BUTTON') el.disabled = !ativo;
      });
    }
    // Habilita os campos dependentes do tipo de PDF.
    function epAoAlternarTipo() { epSetDependentes($('epTipoPDF').checked); }
    // Mostra os recuos quando a posição do QR Code é personalizada.
    function epAtualizarRecuo() {
      const custom = $('epQrCodePosicao').value === '7';
      document.querySelectorAll('#etapaPdfModal .ep-recuo').forEach(el => { el.style.visibility = custom ? 'visible' : 'hidden'; });
    }
    // Atualiza a pré-visualização da marca d'água.
    function epMostrarMarca() {
      const img = $('epMarcaPreview'), btn = $('epMarcaRemover');
      if (epDataUrlImagemValida(epMarcaDagua)) { img.src = epMarcaDagua; img.style.display = ''; btn.style.display = ''; }
      else { img.removeAttribute('src'); img.style.display = 'none'; btn.style.display = 'none'; }
    }
    // Preenche o formulário do layout do PDF.
    function epPreencher(v) {
      $('epTipoPDF').checked = v.tipoPDF === 1;
      $('epAssDigital').checked = v.assDigital === 1;
      $('epHabSolic').checked = v.perfis.solic;
      $('epHabBenef').checked = v.perfis.benef;
      $('epHabUsuIdent').checked = v.perfis.usuIdent;
      $('epHabExecutor').checked = v.perfis.executor;
      Object.keys(EP_PADRAO).forEach(k => { $('ep' + k.charAt(0).toUpperCase() + k.slice(1)).value = String(v[k]); });
      $('epRecuoHorizontal').value = String(v.recuoHorizontal);
      $('epRecuoVertical').value = String(v.recuoVertical);
      epMarcaDagua = v.marcaDagua;
      $('epMarcaArquivo').value = '';
      epMostrarMarca();
      epAtualizarRecuo();
      epSetDependentes(v.tipoPDF === 1);
    }
    // Lê o layout do PDF informado na tela.
    function epLerForm() {
      const f = { tipoPDF: $('epTipoPDF').checked ? 1 : 0, assDigital: $('epAssDigital').checked ? 1 : 0, marcaDagua: epMarcaDagua,
        perfis: { solic: $('epHabSolic').checked, benef: $('epHabBenef').checked, usuIdent: $('epHabUsuIdent').checked, executor: $('epHabExecutor').checked },
        recuoHorizontal: $('epRecuoHorizontal').value, recuoVertical: $('epRecuoVertical').value };
      Object.keys(EP_PADRAO).forEach(k => { f[k] = $('ep' + k.charAt(0).toUpperCase() + k.slice(1)).value; });
      return f;
    }
    // Mostra o status do layout do PDF.
    function epStatus(msg, cor) {
      const el = $('epStatus');
      el.textContent = msg || '';
      el.style.color = cor ? 'var(--' + cor + ')' : 'var(--t2)';
    }

    // Abre o layout e as caixas de texto do PDF da etapa.
    async function abrirEtapaPdfModal(codEtapa, sequencia, nomeEtapa) {
      const codFluxo = selFluxo?.codFluxo || selFluxo?.codigo;
      epCtx = { codEtapa, sequencia, nomeEtapa, codFluxo };
      epDetalhe = null; epCaixas = [];
      $('epTitle').textContent = 'Etapa PDF — ' + nomeEtapa;
      epStatus('Carregando...');
      $('epSalvarBtn').disabled = true;
      $('epCaixasLista').textContent = '';
      $('etapaPdfModal').classList.add('on');
      try {
        epDetalhe = await esCarregarDetalhe(codEtapa, sequencia, true);
        epPreencher(epValoresIniciais(epDetalhe));
        epStatus('');
        $('epSalvarBtn').disabled = false;
        await epCarregarCaixas();
      } catch (e) {
        epStatus('Erro ao carregar: ' + e.message, 'danger');
      }
    }
    // Fecha a janela do PDF da etapa.
    function fecharEtapaPdfModal() { $('etapaPdfModal').classList.remove('on'); }

    // Volta o layout do PDF ao padrão.
    function epRestaurarPadrao() {
      const v = epLerForm();
      Object.assign(v, EP_PADRAO, { assDigital: 0, recuoHorizontal: 0, recuoVertical: 0 });
      v.tipoPDF = $('epTipoPDF').checked ? 1 : 0;
      epPreencher(v);
      epStatus('Layout padrão restaurado — clique em Salvar para gravar.');
    }
    // Lê uma imagem escolhida, validando tipo e tamanho.
    function epLerArquivoImagem(input, tiposOk, maxBytes) {
      return new Promise((resolve, reject) => {
        const f = input.files && input.files[0];
        if (!f) return resolve(null);
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        if (!tiposOk.includes(ext) && !tiposOk.some(t => (f.type || '').includes(t))) return reject(new Error('A imagem deve ser ' + tiposOk.join(', ') + '.'));
        if (maxBytes && f.size > maxBytes) return reject(new Error('A imagem deve ter no máximo ' + Math.round(maxBytes / 1000000) + ' MB.'));
        const rd = new FileReader();
        rd.onload = () => resolve(String(rd.result || ''));
        rd.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
        rd.readAsDataURL(f);
      });
    }
    // Carrega a imagem de marca d'água.
    async function epCarregarMarca(input) {
      try {
        const url = await epLerArquivoImagem(input, ['jpg', 'jpeg', 'gif', 'png', 'svg'], EP_MARCA_IMG_MAX);
        if (url) { epMarcaDagua = url; epMostrarMarca(); epStatus(''); }
      } catch (e) { input.value = ''; epStatus(e.message, 'danger'); }
    }
    // Remove a marca d'água.
    function epRemoverMarca() { epMarcaDagua = null; $('epMarcaArquivo').value = ''; epMostrarMarca(); }

    // Grava o layout do PDF da etapa no ACTO.
    async function epSalvarLayout() {
      if (!epCtx || !epDetalhe) return;
      const form = epLerForm();
      const corpo = epMontarPayload(epDetalhe, form);
      $('epSalvarBtn').disabled = true;
      epStatus('Salvando Etapa PDF...', 'blue');
      try {
        await esEnviar('/api/Etapa/Atualizar', corpo);
        delete esDetalheCache[epCtx.codEtapa];
        epDetalhe = await esCarregarDetalhe(epCtx.codEtapa, epCtx.sequencia, true);
        const el = document.getElementById('estEt-' + epCtx.codEtapa);
        if (el) el.innerHTML = esResumoHtml(epDetalhe, epCtx.codEtapa, epCtx.sequencia, epCtx.nomeEtapa);
        // confere no próprio ACTO: 200 com result true não garante gravação
        if (Number(epDetalhe.tipoPDF) !== corpo.tipoPDF) {
          epStatus('O ACTO não aplicou a alteração. Tente salvar de novo; se repetir, confira a aba PDF da etapa no ACTO.', 'danger');
        } else {
          epPreencher(epValoresIniciais(epDetalhe));
          epStatus('Etapa PDF ' + (corpo.tipoPDF ? 'salva' : 'desativada') + ' com sucesso.', 'blue');
        }
      } catch (e) {
        epStatus('Erro ao salvar: ' + e.message, 'danger');
      } finally { $('epSalvarBtn').disabled = false; }
    }

    // ── caixas de texto ──
    async function epCarregarCaixas() {
      const lista = $('epCaixasLista');
      lista.textContent = 'Carregando caixas de texto...';
      try {
        const r = await fetchRetry(ACTO + '/api/Etapa/ObterEtapaPdfCaixaTexto?codFluxo=' + epCtx.codFluxo);
        const d = await r.json();
        if (d?.result === false) throw new Error(d.message || 'falha ao obter');
        epCaixas = epFiltrarCaixas(d?.data || d, epCtx.codEtapa);
        epRenderCaixas();
      } catch (e) {
        lista.textContent = 'Erro ao carregar as caixas de texto: ' + e.message;
        lista.style.color = 'var(--danger)';
      }
    }
    // Lista as caixas de texto do PDF.
    function epRenderCaixas() {
      const lista = $('epCaixasLista');
      lista.textContent = ''; lista.style.color = '';
      if (!epCaixas.length) {
        const v = document.createElement('div'); v.className = 'es-vazio';
        v.textContent = 'Nenhuma caixa de texto nesta etapa.'; lista.appendChild(v); return;
      }
      epCaixas.forEach((c, i) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:6px 8px;font-size:12px;border-bottom:1px solid var(--bd)';
        const nome = document.createElement('b'); nome.textContent = c.nome || ('caixa ' + c.codEtapaPdf); nome.style.flex = '1';
        const pos = document.createElement('span'); pos.style.color = 'var(--t2)';
        pos.textContent = (c.posicaoTextoDesc || EP_POSICAO_TEXTO[c.posicaoTexto] || '—') + ' · ' + (EP_REPLICAR[c.replicarPaginas] || '');
        const dt = document.createElement('span'); dt.style.color = 'var(--t3)';
        dt.textContent = c.alteradoEmFmt || (c.alteradoEm ? String(c.alteradoEm).slice(0, 10).split('-').reverse().join('/') : '');
        const ed = document.createElement('button'); ed.className = 'btn-s'; ed.textContent = '✎ editar'; ed.onclick = () => epAbrirCaixa(i);
        const ex = document.createElement('button'); ex.className = 'btn-s'; ex.textContent = '🗑'; ex.title = 'Excluir caixa de texto';
        ex.style.color = 'var(--danger)'; ex.onclick = () => pcExcluir(i);
        row.append(nome, pos, dt, ed, ex);
        lista.appendChild(row);
      });
    }
    // Busca as tags de campos do fluxo.
    async function pcObterTags() {
      const k = String(pcCodFluxoAtivo() || '');
      if (!k) return [];
      if (!epTagsCache[k]) {
        const r = await fetchRetry(ACTO + '/api/Formulario/listarFormularioTag?codFluxo=' + k);
        const d = await r.json();
        // descarta o fluxo mais antigo para o cache não crescer sem teto na aba
        const chaves = Object.keys(epTagsCache);
        if (chaves.length >= EP_TAGS_CACHE_MAX) delete epTagsCache[chaves[0]];
        epTagsCache[k] = extrairArray(d).filter(t => t && t.descricao);
      }
      return pcTagsDoModo();
    }
    // Preenche o seletor de tags.
    function pcRenderTags(tags) {
      const sel = $('pcTagSel');
      sel.textContent = '';
      const grupos = new Map();
      tags.forEach(t => { const g = t.origem || 'Outras'; if (!grupos.has(g)) grupos.set(g, []); grupos.get(g).push(t); });
      grupos.forEach((arr, g) => {
        const og = document.createElement('optgroup'); og.label = g;
        arr.slice(0, 400).forEach(t => {
          const o = document.createElement('option'); o.value = t.descricao;
          o.textContent = t.descricao + (t.formularioCampo && t.formularioCampo !== t.descricao ? ' — ' + t.formularioCampo : '');
          og.appendChild(o);
        });
        sel.appendChild(og);
      });
      if (!tags.length) { const o = document.createElement('option'); o.value = ''; o.textContent = 'nenhuma tag encontrada'; sel.appendChild(o); }
    }
    // Filtra as tags pelo texto digitado.
    function pcFiltrarTags(termo) {
      const q = norm(termo || '').trim();
      const todas = pcTagsDoModo();
      pcTagsFiltradas = q ? todas.filter(t => norm(t.descricao + ' ' + (t.formularioCampo || '') + ' ' + (t.origem || '')).includes(q)) : todas;
      pcRenderTags(pcTagsFiltradas);
    }
    let pcUltimoFoco = 'codigo'; // onde o usuário estava: 'codigo' ou 'editor'
    function pcInserirTag() {
      const tag = $('pcTagSel').value;
      if (!tag) return;
      const doc = pcEditorDoc();
      if (pcUltimoFoco === 'editor' && doc) {
        doc.body.focus();
        doc.execCommand('insertHTML', false, pcTagBadgeHtml(tag) + '&nbsp;');
        pcEditorAlterado();
        return;
      }
      const ta = $('pcValor');
      const ini = ta.selectionStart ?? ta.value.length, fim = ta.selectionEnd ?? ini;
      ta.value = ta.value.slice(0, ini) + tag + ta.value.slice(fim);
      ta.focus(); ta.selectionStart = ta.selectionEnd = ini + tag.length;
      pcAtualizarPrevia();
    }
    // Editor visual. O HTML vai para um iframe com sandbox="allow-same-origin"
    // e SEM allow-scripts: nada do conteúdo executa (nem <script>, nem
    // on*=), a CSP do srcdoc bloqueia recurso externo, e a página do SIGA
    // consegue ler/escrever o documento para editar com execCommand e
    // sincronizar com a textarea de código. As tags {X/Y} viram badges não
    // editáveis (com × para remover) e voltam a texto puro ao serializar —
    // o valor gravado no ACTO continua sendo o HTML com {TAG} em texto.
    const PC_TAG_RE = /\{[^{}<>]+\}/g;
    // HTML da etiqueta de tag no editor.
    function pcTagBadgeHtml(tag) {
      const t = esc(tag);
      return '<span class="ep-tag" contenteditable="false" data-tag="' + t + '">' + t
        + '<button type="button" class="ep-tag-x" tabindex="-1" title="Remover tag">×</button></span>';
    }
    // Converte o HTML gravado para o editor com etiquetas.
    function pcHtmlParaEditor(html) {
      return String(html || '').replace(PC_TAG_RE, m => pcTagBadgeHtml(m));
    }
    // serializa o corpo do editor de volta para o HTML que o ACTO guarda
    function pcEditorParaHtml(body) {
      const clone = body.cloneNode(true);
      clone.querySelectorAll('.ep-tag').forEach(s => s.replaceWith(clone.ownerDocument.createTextNode(s.dataset.tag || s.textContent.replace(/×$/, ''))));
      clone.querySelectorAll('script,iframe,object,embed').forEach(n => n.remove());
      // <font> do execCommand vira span com estilo
      clone.querySelectorAll('font').forEach(f => {
        const sp = clone.ownerDocument.createElement('span');
        if (f.dataset.pt) sp.style.fontSize = f.dataset.pt + 'pt';
        else if (f.style.fontSize) sp.style.fontSize = f.style.fontSize;
        if (f.getAttribute('face')) sp.style.fontFamily = f.getAttribute('face');
        if (f.getAttribute('color')) sp.style.color = f.getAttribute('color');
        while (f.firstChild) sp.appendChild(f.firstChild);
        f.replaceWith(sp);
      });
      return clone.innerHTML.replace(/&nbsp;/g, ' ').replace(/ contenteditable="(true|false)"/g, '');
    }
    // Documento HTML de pré-visualização da caixa de texto.
    function pcMontarPreviaHtml(html) {
      return '<!doctype html><html><head><meta charset="utf-8">'
        + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">'
        + '<style>body{font:12px/1.4 Arial,Helvetica,sans-serif;margin:10px;color:#222;word-break:break-word;min-height:180px;outline:none}img{max-width:100%}'
        + '.ep-tag{display:inline-block;border:1px solid #999;border-radius:4px;padding:0 4px;margin:1px 2px;background:#f3f3f3;font-size:11px;white-space:nowrap;user-select:all}'
        + '.ep-tag-x{border:0;background:none;cursor:pointer;font-size:13px;line-height:1;padding:0 0 0 4px;color:#333}'
        + '</style></head><body>' + pcHtmlParaEditor(html) + '</body></html>';
    }
    // Documento do iframe do editor de texto.
    function pcEditorDoc() {
      const fr = $('pcPrevia');
      const doc = fr && fr.contentDocument;
      return (doc && doc.body && doc.body.dataset.pronto) ? doc : null;
    }
    // chamado no onload do iframe (ligado em pcAtualizarPrevia): liga a edição e os eventos de sincronia
    function pcPrepararEditor() {
      const fr = $('pcPrevia');
      const doc = fr && fr.contentDocument;
      if (!doc || !doc.body) return;
      doc.body.contentEditable = 'true';
      doc.body.dataset.pronto = '1';
      try { doc.execCommand('styleWithCSS', false, true); } catch (_) { /* navegador sem suporte */ }
      doc.body.addEventListener('input', pcEditorAlterado);
      doc.body.addEventListener('focus', () => { pcUltimoFoco = 'editor'; });
      doc.addEventListener('click', e => {
        const x = e.target.closest && e.target.closest('.ep-tag-x');
        if (x) { x.parentNode.remove(); pcEditorAlterado(); }
      });
    }
    // Sincroniza o texto digitado no editor com o campo.
    function pcEditorAlterado() {
      const doc = pcEditorDoc();
      if (doc) $('pcValor').value = pcEditorParaHtml(doc.body);
    }
    // textarea → editor (o caminho inverso é o pcEditorAlterado)
    function pcAtualizarPrevia() {
      const fr = $('pcPrevia');
      if (!fr) return;
      const doc = pcEditorDoc();
      if (doc) doc.body.innerHTML = pcHtmlParaEditor($('pcValor').value);
      else { fr.onload = pcPrepararEditor; fr.srcdoc = pcMontarPreviaHtml($('pcValor').value); }
    }
    // mesmo editor visual em tela inteira do corpo dos alertas; ao concluir,
    // o HTML volta para a textarea de código e para a pré-visualização
    async function pcAbrirEditorVisual() {
      let tags = pcTagsDoModo();
      if (!tags.length) { try { tags = await pcObterTags(); } catch (_) { tags = []; } }
      const consumo = pcModo === 'consumo';
      const nome = consumo ? '' : ($('pcNome').value.trim() || 'caixa de texto');
      const ok = await abrirEditorVisual({
        titulo: consumo ? 'Conteúdo do campo Consumos' : 'Caixa de texto do PDF — ' + nome,
        tags, html: $('pcValor').value, oQue: consumo ? 'deste campo' : 'desta caixa de texto',
        secaoInicial: consumo ? 'CONTEÚDO' : 'CONTEÚDO DO PDF',
        aplicar: html => {
          $('pcValor').value = html;
          pcAtualizarPrevia();
          pcStatus('Texto atualizado pelo editor visual.');
        }
      });
      if (!ok && !window.__corpoEditor) pcStatus('Editor visual indisponível.', 'danger');
    }    function pcMostrarImagem() {
      const img = $('pcImagemPreview'), btn = $('pcImagemRemover');
      if (epDataUrlImagemValida(pcImagem)) { img.src = pcImagem; img.style.display = ''; btn.style.display = ''; }
      else { img.removeAttribute('src'); img.style.display = 'none'; btn.style.display = 'none'; }
    }
    // Carrega a imagem da caixa de texto.
    async function pcCarregarImagem(input) {
      try {
        const url = await epLerArquivoImagem(input, ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'], EP_CAIXA_IMG_MAX);
        if (url) { pcImagem = url; pcMostrarImagem(); pcStatus(''); }
      } catch (e) { input.value = ''; pcStatus(e.message, 'danger'); }
    }
    // Remove a imagem da caixa de texto.
    function pcRemoverImagem() { pcImagem = null; $('pcImagemArquivo').value = ''; $('pcPosicaoImagem').value = ''; pcMostrarImagem(); }
    // Mostra o status da caixa de texto.
    function pcStatus(msg, cor) {
      const el = $('pcStatus'); el.textContent = msg || ''; el.style.color = cor ? 'var(--' + cor + ')' : 'var(--t2)';
    }
    // Abre a caixa de texto nova ou existente.
    async function epAbrirCaixa(idx) {
      pcAplicarModo('caixa');
      pcAtual = (idx === null || idx === undefined) ? null : epCaixas[idx];
      $('pcTitle').textContent = (pcAtual ? 'Editar' : 'Adicionar') + ' caixa de texto — ' + epCtx.nomeEtapa;
      $('pcNome').value = pcAtual?.nome || '';
      $('pcPosicaoTexto').value = pcAtual?.posicaoTexto ? String(pcAtual.posicaoTexto) : '';
      const rep = String(pcAtual?.replicarPaginas || 2);
      document.querySelectorAll('input[name="pcReplicar"]').forEach(r => { r.checked = r.value === rep; });
      $('pcOcultarMoldura').checked = Number(pcAtual?.ocultarMoldura) === 1;
      $('pcValor').value = pcAtual?.valor || '';
      pcUltimoFoco = 'codigo';
      pcAtualizarPrevia();
      pcImagem = pcAtual?.imagem || null;
      $('pcImagemArquivo').value = '';
      $('pcPosicaoImagem').value = pcAtual?.posicaoImagem ? String(pcAtual.posicaoImagem) : '';
      pcMostrarImagem();
      $('pcTagBusca').value = '';
      pcStatus('');
      $('pcSalvarBtn').disabled = false;
      $('pdfCaixaModal').classList.add('on');
      try { await pcObterTags(); pcFiltrarTags(''); }
      catch (e) { pcRenderTags([]); pcStatus('Tags indisponíveis: ' + e.message, 'danger'); }
    }
    // Fecha a janela da caixa de texto.
    function fecharPdfCaixaModal() { $('pdfCaixaModal').classList.remove('on'); }
    // Ajusta o editor para caixa de PDF ou conteúdo de Consumos.
    function pcAplicarModo(modo) {
      pcModo = modo === 'consumo' ? 'consumo' : 'caixa';
      if (pcModo === 'caixa') csCtx = null;
      const consumo = pcModo === 'consumo';
      document.querySelectorAll('#pdfCaixaModal .pc-so-caixa').forEach(el => { el.style.display = consumo ? 'none' : ''; });
      document.querySelectorAll('#pdfCaixaModal .pc-so-consumo').forEach(el => { el.style.display = consumo ? '' : 'none'; });
      $('pcValorLabel').textContent = consumo ? 'Texto de conteúdo de campo' : 'Texto (HTML) *';
      $('pcSalvarBtn').textContent = consumo ? 'Aplicar ao campo' : 'Salvar caixa de texto';
    }
    // Lê os campos da caixa de texto.
    function pcLerForm() {
      return {
        nome: $('pcNome').value, posicaoTexto: $('pcPosicaoTexto').value,
        replicarPaginas: (document.querySelector('input[name="pcReplicar"]:checked') || {}).value || '2',
        ocultarMoldura: $('pcOcultarMoldura').checked, imagem: pcImagem, posicaoImagem: $('pcPosicaoImagem').value,
        valor: $('pcValor').value
      };
    }
    // Grava a caixa de texto (ou o conteúdo de Consumos).
    async function pcSalvar() {
      if (pcModo === 'consumo') { csSalvarConsumo(); return; }
      if (!epCtx) return;
      const form = pcLerForm();
      const erros = pcValidar(form);
      if (erros.length) { pcStatus('Antes de salvar: ' + erros.join('; ') + '.', 'danger'); return; }
      $('pcSalvarBtn').disabled = true;
      pcStatus('Salvando caixa de texto...', 'blue');
      try {
        const tags = epTagsCache[String(epCtx.codFluxo)] || [];
        const corpo = pcMontarPayload(epCtx, pcAtual, form, tags);
        const rota = pcAtual?.codEtapaPdf ? '/api/Etapa/AtualizarEtapaPdfCaixaTexto' : '/api/Etapa/InserirEtapaPdfCaixaTexto';
        const r = await fetchRetry(ACTO + rota, {
          method: pcAtual?.codEtapaPdf ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        fecharPdfCaixaModal();
        await epCarregarCaixas();
      } catch (e) {
        pcStatus('Erro ao salvar: ' + e.message, 'danger');
        $('pcSalvarBtn').disabled = false;
      }
    }
    // Exclui uma caixa de texto do PDF.
    async function pcExcluir(idx) {
      const c = epCaixas[idx];
      if (!c?.codEtapaPdf) return;
      if (!(await confirmarAsync('Excluir a caixa de texto "' + (c.nome || c.codEtapaPdf) + '"?', 'Etapa PDF'))) return;
      epStatus('Excluindo caixa de texto...', 'blue');
      try {
        const r = await fetchRetry(ACTO + '/api/Etapa/ExcluirEtapaPdfCaixaTexto?codEtapaPdf=' + encodeURIComponent(c.codEtapaPdf), { method: 'DELETE' });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        epStatus('Caixa de texto removida.', 'blue');
        await epCarregarCaixas();
      } catch (e) { epStatus('Erro ao excluir: ' + e.message, 'danger'); }
    }

    // ── clone da Etapa PDF (layout + caixas) para um fluxo novo ──
    // Coleta na ORIGEM: layout de cada etapa com PDF configurado e as caixas
    // de texto do fluxo, mais os campos (etapa+nome→id) para remapear os IDs
    // embutidos nas tags do HTML ({ETAPA1/CAMPO:(TIPO)(ID785856)}).
    function epTemPdf(det) {
      return Number(det?.pdfConfigurado) === 1 || Number(det?.tipoPDF) === 1;
    }
    // Diz se o texto referencia campos por ID.
    function epTextoTemIdCampo(html) {
      return /\(ID\d+/.test(String(html || ''));
    }
    // Lê layouts e caixas de PDF de todas as etapas de um fluxo.
    async function coletarEtapaPdfFluxo(fluxoId) {
      const ets = (await etapasDoFluxo(fluxoId)).filter(e => e.codEtapa > 0);
      const nomePorCodEtapa = {};
      ets.forEach(e => { nomePorCodEtapa[String(e.codEtapa)] = e.nome; });
      const layouts = [], falhas = [];
      for (const e of ets) {
        try {
          const r = await fetchRetry(ACTO + '/api/Etapa/Carregar?codEtapa=' + e.codEtapa + '&codFluxo=' + fluxoId + '&sequencia=' + (e.sequencia || 1));
          const d = await r.json();
          const det = d?.data || d || {};
          if (epTemPdf(det)) layouts.push({ etapaNome: e.nome, layout: epValoresIniciais(det) });
        } catch (err) { falhas.push('layout de "' + e.nome + '": não foi possível ler na origem (' + err.message + ')'); }
        await pausa(100);
      }
      let caixas = [];
      try {
        const r = await fetchRetry(ACTO + '/api/Etapa/ObterEtapaPdfCaixaTexto?codFluxo=' + fluxoId);
        const d = await r.json();
        if (d?.result !== false) {
          caixas = extrairArray(d).filter(c => nomePorCodEtapa[String(c.codEtapa)])
            .map(c => ({ etapaNome: nomePorCodEtapa[String(c.codEtapa)], caixa: c }));
        } else falhas.push('caixas de texto: ' + (d.message || 'o ACTO não devolveu a lista'));
      } catch (err) { falhas.push('caixas de texto: não foi possível ler na origem (' + err.message + ')'); }
      const campos = caixas.some(c => epTextoTemIdCampo(c.caixa.valor)) ? await camposDoFluxo(fluxoId) : [];
      return { layouts, caixas, campos, falhas };
    }
    // Confere cada tag {X/Y} do HTML contra as tags que o fluxo DESTINO expõe.
    // Tag sem correspondente sairia impressa literalmente no PDF — vai ao relatório.
    function epValidarTagsDestino(html, tagsDestino) {
      const porDesc = new Set((tagsDestino || []).map(t => String(t.descricao || '').trim().toUpperCase()));
      const usadas = pcExtrairTagsDoTexto(html);
      return {
        ok: usadas.filter(t => porDesc.has(t.trim().toUpperCase())),
        faltantes: usadas.filter(t => !porDesc.has(t.trim().toUpperCase()))
      };
    }
    // monta o POST InserirEtapaPdfCaixaTexto de uma caixa da origem já no destino
    function epPrepararCaixaClone(caixa, ctx, idMap, tagsDestino) {
      const valor = iaRemapIdsTexto(String(caixa.valor || ''), idMap || {});
      const tags = epValidarTagsDestino(valor, tagsDestino);
      const payload = pcMontarPayload(ctx, null, {
        nome: caixa.nome, posicaoTexto: caixa.posicaoTexto, replicarPaginas: caixa.replicarPaginas,
        ocultarMoldura: Number(caixa.ocultarMoldura) === 1, imagem: caixa.imagem || null,
        posicaoImagem: caixa.posicaoImagem, valor
      }, tagsDestino);
      return { payload, faltantes: tags.faltantes };
    }
    // Recria layouts e caixas de PDF no fluxo de destino.
    async function clonarEtapaPdfNoDestino(coleta, novoCodFluxo) {
      const nk = s => String(s || '').trim().toUpperCase();
      const res = { layoutsOk: 0, layoutsTotal: (coleta.layouts || []).length, caixasOk: 0, caixasTotal: (coleta.caixas || []).length, tagsFaltantes: [], falhas: [] };
      if (!res.layoutsTotal && !res.caixasTotal) return res;
      const ets = (await pgItem('Etapa PDF — ler etapas', () => etapasDoFluxo(novoCodFluxo), { peso: 0 })).filter(e => e.codEtapa > 0);
      const etapaPorNome = {};
      ets.forEach(e => { etapaPorNome[nk(e.nome)] = e; });

      for (const [i, item] of (coleta.layouts || []).entries()) {
        const et = etapaPorNome[nk(item.etapaNome)];
        if (!et) { res.falhas.push('layout de "' + item.etapaNome + '" (etapa não encontrada)'); continue; }
        try {
          await pgItem('Layout PDF ' + (i + 1) + '/' + res.layoutsTotal + ' — ' + item.etapaNome, async () => {
            const r = await fetchRetry(ACTO + '/api/Etapa/Carregar?codEtapa=' + et.codEtapa + '&codFluxo=' + novoCodFluxo + '&sequencia=' + (et.sequencia || 1));
            const d = await r.json();
            const det = d?.data || d || {};
            if (det.codEtapa === undefined && det.nome === undefined) throw new Error('Etapa/Carregar sem dados');
            await esEnviar('/api/Etapa/Atualizar', epMontarPayload(det, item.layout));
          });
          res.layoutsOk++;
        } catch (e) {
          if (e.pgParada) throw e;
          res.falhas.push('layout de "' + item.etapaNome + '" (' + e.message + ')');
        }
        await pausa(150);
      }

      if (!res.caixasTotal) return res;
      // ID de campo velho → novo, cruzado por etapa+nome (mesma técnica dos alertas)
      const idMap = {};
      if ((coleta.campos || []).length) {
        const chave = (etapa, nome) => nk(etapa) + '|' + nk(nome);
        const novoPorChave = {};
        (await camposDoFluxo(novoCodFluxo)).forEach(c => { novoPorChave[chave(c.etapaNome, c.nome)] = c.id; });
        coleta.campos.forEach(c => {
          const novo = novoPorChave[chave(c.etapaNome, c.nome)];
          if (novo) idMap[String(c.id)] = novo;
        });
      }
      let tagsDestino = [];
      try {
        const r = await fetchRetry(ACTO + '/api/Formulario/listarFormularioTag?codFluxo=' + novoCodFluxo);
        tagsDestino = extrairArray(await r.json()).filter(t => t && t.descricao);
      } catch (e) { res.falhas.push('tags do destino indisponíveis (' + e.message + ')'); }

      for (const [i, item] of (coleta.caixas || []).entries()) {
        const et = etapaPorNome[nk(item.etapaNome)];
        const rotulo = (item.caixa.nome || 'caixa') + ' @ ' + item.etapaNome;
        if (!et) { res.falhas.push(rotulo + ' (etapa não encontrada)'); continue; }
        try {
          const prep = epPrepararCaixaClone(item.caixa, { codFluxo: novoCodFluxo, codEtapa: et.codEtapa }, idMap, tagsDestino);
          prep.faltantes.forEach(t => res.tagsFaltantes.push(rotulo + ': ' + t));
          await pgItem('Caixa PDF ' + (i + 1) + '/' + res.caixasTotal + ' — ' + rotulo, async tentativa => {
            if (tentativa) {
              const gravadas = await jsonArr(ACTO + '/api/Etapa/ObterEtapaPdfCaixaTexto?codFluxo=' + novoCodFluxo);
              if (gravadas.some(c => c.codEtapa === et.codEtapa && nk(c.nome) === nk(item.caixa.nome))) return;
            }
            const r = await fetchRetry(ACTO + '/api/Etapa/InserirEtapaPdfCaixaTexto', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prep.payload)
            });
            const d = await r.json().catch(() => ({}));
            if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
          });
          res.caixasOk++;
        } catch (e) {
          if (e.pgParada) throw e;
          res.falhas.push(rotulo + ' (' + e.message + ')');
        }
        await pausa(200);
      }
      return res;
    }
    // Resumo da cópia das configurações de PDF.
    function epMsgClone(res) {
      if (!res || (!res.layoutsTotal && !res.caixasTotal)) return '';
      let m = '\n\nEtapa PDF: ' + res.layoutsOk + '/' + res.layoutsTotal + ' layout(s), ' + res.caixasOk + '/' + res.caixasTotal + ' caixa(s) de texto';
      m += (res.falhas.length || res.tagsFaltantes.length) ? '' : ' ✓';
      if (res.tagsFaltantes.length) m += '\nTags sem correspondente no destino (revise as caixas no ACTO ou pelo botão PDF da etapa): ' +
        res.tagsFaltantes.slice(0, 6).join('; ') + (res.tagsFaltantes.length > 6 ? '…' : '');
      if (res.falhas.length) m += '\nFalhas: ' + res.falhas.slice(0, 5).join('; ') + (res.falhas.length > 5 ? '…' : '');
      return m;
    }
    // ===ETAPA-PDF-FIM===

    // ===CONSUMO-INICIO=== (marcador p/ extração em t_consumo_conteudo.js — não remover)
    // ── CONSUMOS (codCampo 30): conteúdo do campo ───────────────────────────
    // Réplica do botão "Dados" do form-prop do ACTO (modal "Consumo de Dados
    // do Fluxo"): escolhe um dos fluxos ativos do formulário
    // (Fluxo/ObterFluxosAtivoPorFormulario), edita o HTML com as tags
    // {ORIGEM/CAMPO} do Formulario/listarFormularioTag (sem o próprio campo) e
    // grava NO CAMPO, como o salvarTags/validarSelecaoFluxoTagForm do ACTO:
    //   valorTagForm = HTML editado; valor = HTML, ou '' se só sobrar marcação;
    //   tagsFormCampo = itens do listarFormularioTag cuja descricao aparece no
    //   texto; codFluxo = codFluxo da 1ª tag ('' sem tags).
    // Vai ao ACTO junto com o formulário no "Salvar Formulário" (Formulario/Atualizar).
    function csConteudoVazio(html) {
      return !String(html || '').replace(/<[^>]+>/g, '').replace(/&nbsp;|&gt;|&ZeroWidthSpace;|\u200B/g, '').trim();
    }
    // Relaciona as tags do conteúdo de Consumos.
    function csMontarTags(html, tags) {
      const v = String(html || '');
      return (Array.isArray(tags) ? tags : []).filter(t => t && t.descricao && v.indexOf(t.descricao) > -1).map(t => Object.assign({}, t));
    }
    // tags {X/Y} do texto que não existem na lista do fluxo escolhido
    function csTagsSemCorrespondente(html, tags) {
      const conhecidas = new Set((Array.isArray(tags) ? tags : []).map(t => String(t?.descricao || '')));
      return (String(html || '').match(/\{[^{}<>]+\}/g) || []).filter((t, i, a) => a.indexOf(t) === i && !conhecidas.has(t));
    }
    // Grava no campo o conteúdo de Consumos e suas tags.
    function csAplicarConteudo(campo, html, tags, codFluxoSel) {
      const valorTagForm = String(html || '');
      const tagsFormCampo = csMontarTags(valorTagForm, tags);
      campo.valorTagForm = valorTagForm;
      campo.valor = csConteudoVazio(valorTagForm) ? '' : valorTagForm;
      campo.tagsFormCampo = tagsFormCampo;
      campo.codFluxo = tagsFormCampo.length ? (tagsFormCampo[0].codFluxo ?? codFluxoSel ?? '') : '';
      campo.campoAlterado = true;
      return campo;
    }
    // codFluxo do campo só vale se o fluxo ainda estiver entre os ativos do formulário
    function csFluxoValido(fluxos, codFluxo) {
      return (Array.isArray(fluxos) ? fluxos : []).some(f => String(f.codFluxo) === String(codFluxo)) ? String(codFluxo) : '';
    }
    // Lista os fluxos para escolher as tags de Consumos.
    function csRenderFluxos(carregando) {
      const sel = $('pcFluxoConsumo');
      sel.textContent = '';
      const op0 = document.createElement('option');
      op0.value = '';
      op0.textContent = carregando ? 'Carregando fluxos…' : 'Selecione uma opção ...';
      sel.appendChild(op0);
      (csCtx?.fluxos || []).forEach(f => {
        const o = document.createElement('option');
        o.value = String(f.codFluxo);
        o.textContent = String(f.nome || ('Fluxo ' + f.codFluxo)).toUpperCase();
        sel.appendChild(o);
      });
      sel.value = csCtx?.codFluxo || '';
    }
    // Carrega as tags do fluxo escolhido em Consumos.
    async function csCarregarTags() {
      $('pcTagBusca').value = '';
      if (!csCtx?.codFluxo) { pcFiltrarTags(''); return; }
      try { await pcObterTags(); pcFiltrarTags(''); }
      catch (e) { pcRenderTags([]); pcStatus('Tags indisponíveis: ' + e.message, 'danger'); }
    }
    // Abre o editor do conteúdo de um campo Consumos.
    async function abrirConsumoConteudoModal() {
      const campo = selCampo;
      if (!campo || Number(campo.codCampo) !== 30) return;
      const codFormulario = formRaw?.codFormulario || 0;
      if (!codFormulario) {
        showToast('applyToast', 'Salve o formulário no ACTO antes de configurar o conteúdo do consumo — o ACTO lista os fluxos pelo código do formulário.');
        return;
      }
      pcAplicarModo('consumo');
      csCtx = { campo, codFormularioCampo: campo.codFormularioCampo, codFluxo: campo.codFluxo ? String(campo.codFluxo) : '', fluxos: [] };
      $('pcTitle').textContent = 'Consumo de Dados do Fluxo — ' + (campo.legenda || campo.nome || 'Consumos');
      $('pcValor').value = String(campo.valor ?? ''); // carregarDadosConsumos: valorTagForm = valor
      pcUltimoFoco = 'codigo';
      pcAtualizarPrevia();
      $('pcTagBusca').value = '';
      pcRenderTags([]);
      pcStatus('');
      $('pcSalvarBtn').disabled = false;
      csRenderFluxos(true);
      $('pdfCaixaModal').classList.add('on');
      const ctx = csCtx;
      try {
        const r = await fetchRetry(ACTO + '/api/Fluxo/ObterFluxosAtivoPorFormulario?codFormulario=' + encodeURIComponent(codFormulario));
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        if (csCtx !== ctx) return; // modal fechado/reaberto no meio
        ctx.fluxos = extrairArray(d).filter(f => f && f.codFluxo);
      } catch (e) {
        if (csCtx !== ctx) return;
        pcStatus('Fluxos indisponíveis: ' + e.message, 'danger');
      }
      ctx.codFluxo = csFluxoValido(ctx.fluxos, ctx.codFluxo);
      csRenderFluxos();
      await csCarregarTags();
    }
    // Troca o fluxo das tags de Consumos.
    async function csTrocarFluxo(v) {
      if (!csCtx) return;
      const anterior = csCtx.codFluxo;
      if (String(v) === String(anterior)) return;
      if (anterior && pcExtrairTagsDoTexto($('pcValor').value).length
        && !(await confirmarAsync('O texto já tem tags do fluxo anterior. Ao trocar de fluxo, só as tags que existirem no novo fluxo ficam vinculadas ao campo. Continuar?', 'Consumo de Dados do Fluxo'))) {
        $('pcFluxoConsumo').value = anterior;
        return;
      }
      csCtx.codFluxo = String(v || '');
      pcStatus('');
      await csCarregarTags();
    }
    // Salva o conteúdo de Consumos no campo.
    function csSalvarConsumo() {
      const campo = csCtx?.campo;
      if (!campo) return;
      if (campo !== selCampo && !campos.includes(campo)) { pcStatus('Este campo não está mais no formulário aberto.', 'danger'); return; }
      const html = $('pcValor').value;
      const tags = pcTagsDoModo();
      const soltas = csTagsSemCorrespondente(html, tags);
      csAplicarConteudo(campo, html, tags, csCtx.codFluxo);
      fecharPdfCaixaModal();
      renderCanvas();
      showToast('applyToast', 'Conteúdo do consumo aplicado ao campo'
        + (soltas.length ? ' (tags fora do fluxo, não vinculadas: ' + soltas.slice(0, 5).join(', ') + (soltas.length > 5 ? '…' : '') + ')' : '')
        + '. Use "Salvar Formulário" para persistir no ACTO.');
    }

    // ── CONSUMOS na criação de formulário (Formulario/Inserir) ───────────────
    // O Inserir do ACTO recusa o HTML longo do Consumos (ORA-01461: texto acima
    // de 4.000 bytes) e as tags {ETAPA/CAMPO(IDn)} apontam para campos do fluxo
    // de origem. O campo vai sem conteúdo; o HTML, com os IDs trocados pelos do
    // destino, é entregue para colar no botão "Dados" já no fluxo novo — lá o
    // ACTO refaz as tags e grava pelo Atualizar, caminho que aceita o texto.
    const CS_CHAVES_CONTEUDO = ['valor', 'editorTexto', 'valorTagForm', 'tagsFormCampo', 'codFluxo'];
    // Remove do campo Consumos o que o Inserir não grava.
    function csLimparConteudoInserir(campo) {
      if (campo && Number(campo.codCampo) === 30) CS_CHAVES_CONTEUDO.forEach(k => { delete campo[k]; });
      return campo;
    }
    // forms: [{ formulario, campos }] → [{ formulario, campo, html }] dos Consumos com conteúdo
    function csConsumosComConteudo(forms) {
      const out = [];
      (forms || []).forEach(f => (f.campos || []).forEach(c => {
        if (!c || Number(c.codCampo) !== 30) return;
        const html = String(c.valor || c.valorTagForm || '');
        if (!csConteudoVazio(html)) out.push({ formulario: f.formulario || '', campo: c.nome || c.legenda || 'Consumos', html });
      }));
      return out;
    }
    // pares: [{ campos: campos da origem, cod: formulário criado }] → { idOrigem: idDestino }.
    // Casa pelo nome do campo; nomes repetidos no mesmo formulário casam pela ordem.
    async function csMapaIdsClone(pares) {
      const mapa = {};
      const chave = s => String(s || '').trim().toUpperCase();
      const agrupar = lista => {
        const g = {};
        lista.forEach(c => { if (c && c.codFormularioCampo && c.nome) (g[chave(c.nome)] = g[chave(c.nome)] || []).push(c.codFormularioCampo); });
        return g;
      };
      for (const p of pares || []) {
        if (!(Number(p.cod) > 0) || !(p.campos || []).length) continue;
        let novos;
        try {
          const r = await fetchRetry(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + p.cod);
          novos = r.ok ? extrairArray(await r.json()) : [];
        } catch (_) { continue; }
        const destino = agrupar(novos);
        Object.entries(agrupar(p.campos)).forEach(([nome, ids]) => {
          const novosIds = destino[nome] || [];
          if (novosIds.length !== ids.length) return; // ambíguo: deixa sem par
          ids.forEach((id, i) => { mapa[String(id)] = novosIds[i]; });
        });
      }
      return mapa;
    }
    // Troca os IDs (remap = iaRemapIdsTexto) e lista os que ficaram sem par.
    // conhecidos (opcional): só cobra par dos IDs desse conjunto — no mesmo
    // cliente, campos de formulários que não foram recriados seguem válidos.
    function csRemapearConsumos(itens, mapa, remap, conhecidos) {
      return (itens || []).map(it => {
        const semPar = [];
        (it.html.match(/\(ID\d+(?:-\d+)?\)/g) || []).forEach(m => m.slice(3, -1).split('-').forEach(id => {
          if (!mapa[id] && (!conhecidos || conhecidos.has(id)) && !semPar.includes(id)) semPar.push(id);
        }));
        return { ...it, html: remap(it.html, mapa), semPar };
      });
    }
    // Separa os conteúdos de Consumos a copiar depois do clone.
    async function csPrepararConsumosClone(forms, pares, opcoes) {
      const itens = csConsumosComConteudo(forms);
      if (!itens.length) return [];
      const mapa = await csMapaIdsClone(pares);
      const conhecidos = opcoes?.mesmoCliente
        ? new Set((pares || []).flatMap(p => (p.campos || []).map(c => String(c.codFormularioCampo))))
        : null;
      return csRemapearConsumos(itens, mapa, iaRemapIdsTexto, conhecidos);
    }
    // Resumo dos conteúdos de Consumos pendentes.
    function csMsgClone(itens) {
      if (!(itens || []).length) return '';
      const semPar = itens.reduce((n, it) => n + (it.semPar || []).length, 0);
      return '\n\nConsumos criados sem conteúdo (' + itens.length + '): ' + itens.map(it => it.formulario + ' › ' + it.campo).join('; ')
        + '\nO conteúdo abre em seguida para copiar e colar no botão "Dados" de cada campo, já no fluxo novo.'
        + (semPar ? '\n' + semPar + ' ID(s) de campo sem correspondente no destino — confira essas tags.' : '');
    }
    let csPendentes = [];
    // Mostra os conteúdos de Consumos que precisam de cópia manual.
    function abrirConsumosPendentesModal(itens, aviso) {
      csPendentes = itens || [];
      if (!csPendentes.length) return;
      $('csPendAviso').textContent = aviso || '';
      $('csPendLista').innerHTML = csPendentes.map((it, i) => `
        <div class="prop-section">
          <span class="prop-label">${esc(it.formulario)} › ${esc(it.campo)}</span>
          ${(it.semPar || []).length ? `<div style="font-size:11px;color:var(--danger);margin-bottom:4px">IDs sem correspondente no destino: ${esc(it.semPar.join(', '))}</div>` : ''}
          <textarea class="prop-input" id="csPendTxt${i}" readonly rows="6" style="font-family:monospace;font-size:11px"></textarea>
          <button class="btn-s" type="button" onclick="csCopiarPendente(${i})" style="margin-top:6px">Copiar</button>
        </div>`).join('');
      csPendentes.forEach((it, i) => { $('csPendTxt' + i).value = it.html; });
      $('csPendModal').classList.add('on');
    }
    // Fecha a janela de Consumos pendentes.
    function fecharConsumosPendentesModal() { $('csPendModal').classList.remove('on'); }
    // Copia um conteúdo de Consumos pendente.
    function csCopiarPendente(i) {
      const it = csPendentes[i];
      if (!it) return;
      escreverClipboardSistema(it.html);
      showToast('applyToast', 'Conteúdo de "' + it.campo + '" copiado. Abra o campo no fluxo novo, clique em "Dados", cole e salve o formulário.');
    }
    // ===CONSUMO-FIM===

