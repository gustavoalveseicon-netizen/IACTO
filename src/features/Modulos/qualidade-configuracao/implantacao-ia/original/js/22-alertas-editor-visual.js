// Implantação IA · alertas-editor-visual
// Alertas por e-mail das etapas e editor visual em tela inteira.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── ALERTAS DA ETAPA (canal E-MAIL) ──────────────────────────────────────
    // Payload conferido no HAR "alerta email": InserirAlerta recebe o alerta com
    // detalhesEnvio[] — um objeto por canal. Aqui só o canal e-mail (tipoEnvio 1).
    //   listar   → ConfiguracaoAlerta/ObterAlertaEventoPorFluxo (qtdAlertaEtapa>0)
    //   detalhe  → ConfiguracaoAlerta/Pesquisar?codConfigAlerta=
    //   criar    → POST ConfiguracaoAlerta/InserirAlerta
    //   alterar  → PUT  ConfiguracaoAlerta/AtualizarAlerta
    //   excluir  → DELETE ConfiguracaoAlerta/Excluir?codConfigAlerta=&comentario=
    // "destinatario" é um BITMASK — os valores são os ng-true-value do ACTO.
    // "destinatario" é um BITMASK (valores = ng-true-value do ACTO). Os bits 16
    // (outros e-mails) e 64 (campo do formulário) só existem no canal e-mail —
    // o canal aplicação notifica usuários dentro do sistema, não endereços.
    const AL_DESTINOS = [
      { bit: 1, label: 'Administrador' },
      { bit: 2, label: 'Executor' },
      { bit: 4, label: 'Último executor' },
      { bit: 128, label: 'Executor da atualização' },
      { bit: 8, label: 'Solicitante' },
      { bit: 32, label: 'Beneficiário' },
      { bit: 256, label: 'Interessado' },
      { bit: 512, label: 'Representante 1' },
      { bit: 1024, label: 'Representante 2' },
      { bit: 2048, label: 'Representante 3' },
      { bit: 4096, label: 'Representante 4' },
      { bit: 16, label: 'Outros e-mails', soEmail: true },
      { bit: 64, label: 'Campo do formulário', soEmail: true }
    ];
    const AL_BIT_OUTROS = 16, AL_BIT_CAMPO = 64;
    // canal → tipoEnvio do ACTO (E = e-mail, A = aplicação, P = app/push)
    const AL_TIPO_ENVIO = { E: 1, A: 3, P: 2 };
    const AL_CANAIS = ['E', 'A', 'P'];

    let alCtx = null;          // {codEtapa, nomeEtapa, codFluxo}
    let alLista = [];          // alertas da etapa
    let alEditCod = null;      // codConfigAlerta em edição (null = novo)
    let alTagsTodas = [];      // tags do fluxo (ObterTagCamposPorFluxo)
    let alCamposEmail = [];    // campos de formulário com máscara de e-mail
    let alEmails = [];         // outros e-mails (só canal e-mail)
    let alCorpoAlvo = 'E';  // canal cujo corpo o editor visual vai preencher
    let alSlas = [];           // SLAs da etapa (SLA/PesquisarPorEtapa) — tipo "SLA"
    let alCamposAnexo = [];    // campos de anexo do fluxo (ObterCamposAnexoAlerta)
    let alAnexos = [];         // arquivos do alerta [{extensao, base64, nome, imagem}]
    let alImagem = null;       // logo do e-mail {base64, nome} | null
    let alOrigCanal = {};      // detalhe original por canal (edição) — preserva o que a tela não edita
    let alOrigAlerta = null;   // alerta original (Pesquisar) em edição
    // arquivos: teto do payload — o ACTO recebe base64 no corpo do POST
    const AL_ANEXO_MAX_BYTES = 5 * 1024 * 1024;
    const AL_IMAGEM_MAX_BYTES = 2 * 1024 * 1024;

    // Abre os alertas da etapa.
    async function abrirAlertasModal(codEtapa, nomeEtapa) {
      const codFluxo = selFluxo?.codFluxo || selFluxo?.codigo;
      if (!codFluxo) { alert('Fluxo não identificado.'); return; }
      alCtx = { codEtapa, nomeEtapa, codFluxo };
      $('alertaModal').classList.add('on');
      $('alTitle').textContent = 'Alertas — ' + nomeEtapa;
      alVoltarLista();
      $('alListStatus').textContent = '';
      $('alLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Carregando...</div>';
      try {
        await alCarregarLista();
        // sempre: o fluxo pode ter mudado desde a última vez
        await Promise.all([alCarregarTags(), alCarregarSlas(), alCarregarCamposAnexo()]);
      } catch (e) {
        $('alLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--danger)">Erro: ' + esc(e.message) + '</div>';
      }
    }

    // Carrega os SLAs.
    async function alCarregarSlas() {
      alSlas = [];
      try {
        alSlas = await jsonArr(ACTO + '/api/SLA/PesquisarPorEtapa?codEtapa=' + alCtx.codEtapa + '&codFluxo=' + alCtx.codFluxo);
      } catch (_) { alSlas = []; }
      const opts = '<option value="">Selecione o SLA...</option>' +
        alSlas.map(s => `<option value="${+s.codSLA}">${esc(s.nome || ('SLA ' + s.codSLA))}</option>`).join('');
      AL_CANAIS.forEach(P => { $('al' + P + 'Sla').innerHTML = opts; });
    }

    // Carrega campos de anexo.
    async function alCarregarCamposAnexo() {
      alCamposAnexo = [];
      try {
        alCamposAnexo = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterCamposAnexoAlerta?codFluxo=' + alCtx.codFluxo);
      } catch (_) { alCamposAnexo = []; }
      alCamposAnexo.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')));
    }

    // Fecha os alertas.
    function fecharAlertasModal() { $('alertaModal').classList.remove('on'); }
    // Volta à lista de alertas.
    function alVoltarLista() {
      $('alListPane').style.display = '';
      $('alEditPane').style.display = 'none';
    }

    // Carrega os alertas da etapa.
    async function alCarregarLista() {
      const todos = await jsonArr(ACTO + '/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?ativo=1&codFluxo=' + alCtx.codFluxo);
      alLista = todos.filter(a => a.codEtapa === alCtx.codEtapa && a.qtdAlertaEtapa > 0);
      alRenderLista();
    }

    // Lista os alertas.
    function alRenderLista() {
      if (!alLista.length) {
        $('alLista').innerHTML = '<div style="padding:10px;font-size:12px;color:var(--t3)">Nenhum alerta nesta etapa.</div>';
        return;
      }
      $('alLista').innerHTML = alLista.map((a, i) => `
        <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--bd);font-size:12px">
          <div style="flex:1;min-width:0">
            <div style="font-weight:600">${esc(a.nome || '')}</div>
            <div style="color:var(--t3);font-size:11px">destino: ${esc(a.destino || '—')}</div>
          </div>
          <button class="btn-s" onclick="alEditar(${i})">Editar</button>
          <button class="btn-s" onclick="alExcluir(${i})" style="color:var(--danger);border-color:var(--danger)">Excluir</button>
        </div>`).join('');
    }

    // Tipos de campo pedidos ao ObterTagCamposPorFluxo (corpo do POST). A tela
    // do ACTO manda só [2] (textbox) — o que deixava de fora combobox, data,
    // checkbox, textarea etc., e sumia com etapas inteiras cujos campos não
    // fossem textbox. Aqui vão todos os tipos que carregam valor; os puramente
    // visuais (label, fieldset, espaço, linha, botão) ficam de fora.
    const AL_TIPOS_TAG = [2, 3, 4, 5, 7, 9, 10, 11, 18, 21, 22, 23, 25, 26, 27, 28, 29, 30, 31];

    // Tags de campos por tipo.
    async function alTagsPorTipos(tipos) {
      const r = await fetchRetry(ACTO + '/api/Formulario/ObterTagCamposPorFluxo?codFluxo=' + alCtx.codFluxo, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(tipos)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
      return extrairArray(d);
    }

    // Carrega as tags do fluxo.
    async function alCarregarTags() {
      alTagsTodas = [];
      try {
        alTagsTodas = await alTagsPorTipos(AL_TIPOS_TAG);
      } catch (_) { /* cai no fallback abaixo */ }
      // se o ACTO recusar a lista completa de tipos, volta ao que a tela nativa
      // pede ([2]) — melhor ter só os textbox do que ficar sem campo nenhum
      if (!alTagsTodas.length) {
        try { alTagsTodas = await alTagsPorTipos([2]); } catch (_) { alTagsTodas = []; }
      }
      alCamposEmail = alTagsTodas.filter(t => String(t.mask || '').toLowerCase() === 'email');
      $('alECampoForm').innerHTML = '<option value="">Selecione o campo...</option>' +
        alCamposEmail.map((c, i) => `<option value="${i}">${esc((c.origem || '') + ' — ' + (c.formularioCampo || ''))}</option>`).join('');
      AL_CANAIS.forEach(P => alRenderTags(P));
    }

    // Lista as tags.
    function alRenderTags(P) {
      const q = norm($('al' + P + 'TagBusca').value || '');
      const lista = (q ? alTagsTodas.filter(t => norm(t.descricao).includes(q) || norm(t.formularioCampo).includes(q)) : alTagsTodas).slice(0, 50);
      $('al' + P + 'Tags').innerHTML = lista.length
        ? lista.map(t => `
          <div style="padding:5px 9px;border-bottom:1px solid var(--bd);font-size:11px;cursor:pointer"
            onclick="alInserirTag('${P}', ${alTagsTodas.indexOf(t)})"
            onmouseover="this.style.background='var(--bg)'" onmouseout="this.style.background=''">
            <span style="font-family:monospace">${esc(t.descricao)}</span>
            <span style="color:var(--t3)"> — ${esc(t.origem || '')}</span>
          </div>`).join('')
        : '<div style="padding:8px;font-size:11px;color:var(--t3)">Nenhuma tag.</div>';
    }

    // Insere tag no texto do canal.
    function alInserirTag(P, i) {
      const t = alTagsTodas[i];
      if (!t) return;
      const ta = $('al' + P + 'Corpo');
      const pos = ta.selectionStart ?? ta.value.length;
      ta.value = ta.value.slice(0, pos) + t.descricao + ta.value.slice(pos);
      ta.focus();
    }

    // Mostra os canais marcados.
    function alCanalChange() {
      AL_CANAIS.forEach(P => {
        $('alPane' + P).style.display = $('alChk' + P).checked ? '' : 'none';
      });
    }

    // Inicia um alerta novo.
    function alNovo() {
      alEditCod = null;
      alEmails = [];
      alAnexos = [];
      alImagem = null;
      alOrigCanal = {};
      alOrigAlerta = null;
      $('alListPane').style.display = 'none';
      $('alEditPane').style.display = '';
      $('alNome').value = '';
      $('alChkE').checked = true;
      $('alChkA').checked = false;
      $('alChkP').checked = false;
      AL_CANAIS.forEach(P => alResetCanal(P));
      alCanalChange();
      alRenderEmails();
      alRenderAnexos();
      alRenderImagem();
      alRenderEtapaAnexo(new Set());
      alRenderPdf(new Set());
      alConteudoEmailChange();
      $('alStatus').textContent = '';
    }

    // Limpa um canal.
    function alResetCanal(P) {
      $('al' + P + 'Corpo').value = '';
      $('al' + P + 'Tipo').value = '1';
      $('al' + P + 'Sla').value = '';
      $('al' + P + 'Percentual').value = '0';
      $('al' + P + 'Instantaneo').checked = true;
      ['PendDias', 'PendHoras', 'PendMin', 'PerDias', 'PerHoras', 'PerMin'].forEach(k => { const el = $('al' + P + k); if (el) el.value = 0; });
      if (P === 'E') {
        $('alEAssunto').value = '';
        $('alERemetente').value = '';
        $('alEHistorico').checked = true;
        $('alEConteudoDesc').checked = true;
        $('alEConteudoInfoEtapa').checked = false;
        $('alEAlertaAnexo').checked = false;
        $('alEEtapaAnexo').checked = false;
        $('alEAlertaPdf').checked = false;
        $('alECampoForm').value = '';
      } else {
        $('al' + P + 'Conteudo').value = '1';
        alConteudoChange(P);
      }
      alRenderNotificar(P, 0);
      alTipoChange(P);
    }

    // ── conteúdo do e-mail (Descrição / Info da etapa / Anexos / PDF) ─────
    function alEtapasComPdf() {
      return (fluxoEtapasTodas || []).filter(e => Number(e.tipoPDF) === 1);
    }

    // Mostra as partes do conteúdo do e-mail.
    function alConteudoEmailChange() {
      $('alECorpoWrap').style.display = $('alEConteudoDesc').checked ? '' : 'none';
      $('alEAnexosWrap').style.display = $('alEAlertaAnexo').checked ? '' : 'none';
      const temCampos = alCamposAnexo.length > 0;
      $('alEEtapaAnexo').disabled = !temCampos;
      $('alEEtapaAnexoLbl').title = temCampos ? '' : 'Nenhum campo de anexo nos formulários deste fluxo';
      $('alEEtapaAnexoLbl').style.opacity = temCampos ? '' : '.55';
      $('alEEtapaAnexoWrap').style.display = (temCampos && $('alEEtapaAnexo').checked) ? '' : 'none';
      const temPdf = alEtapasComPdf().length > 0;
      $('alEAlertaPdf').disabled = !temPdf;
      $('alEAlertaPdfLbl').title = temPdf ? '' : 'Nenhuma etapa deste fluxo tem PDF ativo (veja 📄 PDF)';
      $('alEAlertaPdfLbl').style.opacity = temPdf ? '' : '.55';
      $('alEPdfWrap').style.display = (temPdf && $('alEAlertaPdf').checked) ? '' : 'none';
    }

    // conteudo do canal e-mail como o ACTO grava (validarForm do fluxoEtapaAlertasController)
    function alConteudoEmail(desc, info) {
      if (desc && !info) return 1;
      if (desc && info) return 2;
      if (!desc && info) return 3;
      return 0;
    }

    // Lista anexos da etapa.
    function alRenderEtapaAnexo(selecionados) {
      $('alEEtapaAnexoLista').innerHTML = alCamposAnexo.length
        ? alCamposAnexo.map((c, i) => `
          <label class="prop-check" style="display:flex;gap:6px;padding:3px 0;cursor:pointer">
            <input type="checkbox" class="al-anexo-etapa" data-i="${i}" ${selecionados.has(i) ? 'checked' : ''}
              style="accent-color:var(--blue)"> ${esc(c.nome || c.legenda || '')}
          </label>`).join('')
        : '<div style="color:var(--t3);padding:4px 0">Nenhum campo de anexo neste fluxo — inclua um campo do tipo Anexo em algum formulário do fluxo.</div>';
    }

    // Lista PDFs de etapas.
    function alRenderPdf(selecionados) {
      const ets = alEtapasComPdf();
      $('alEPdfLista').innerHTML = ets.length
        ? ets.map(e => `
          <label class="prop-check" style="display:flex;gap:6px;padding:3px 0;cursor:pointer">
            <input type="checkbox" class="al-pdf-etapa" data-cod="${+e.codEtapa}" ${selecionados.has(+e.codEtapa) ? 'checked' : ''}
              style="accent-color:var(--blue)"> ${esc(e.nome || ('Etapa ' + e.codEtapa))}
          </label>`).join('')
        : '<div style="color:var(--t3);padding:4px 0">Nenhuma etapa com PDF ativo.</div>';
    }

    const alMarcados = (sel, attr) => [...document.querySelectorAll(sel)].filter(c => c.checked).map(c => c.dataset[attr]);

    // ── arquivos (anexos do alerta e imagem do e-mail) ───────────────────────
    function alLerArquivo(file) {
      return new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(String(fr.result || '').split(',')[1] || '');
        fr.onerror = () => rej(new Error('Falha ao ler ' + file.name));
        fr.readAsDataURL(file);
      });
    }
    const AL_EXT_IMG = /^(gif|jpg|jpeg|tiff|png|bmp)$/i;

    // Lê anexos escolhidos.
    async function alAnexoEscolhido(input) {
      const files = [...(input.files || [])];
      input.value = '';
      let total = alAnexos.reduce((s, a) => s + Math.ceil(a.base64.length * 3 / 4), 0);
      for (const f of files) {
        if (total + f.size > AL_ANEXO_MAX_BYTES) {
          $('alStatus').textContent = 'Anexos do alerta limitados a ' + Math.round(AL_ANEXO_MAX_BYTES / 1048576) + ' MB no total — "' + f.name + '" não foi incluído.';
          continue;
        }
        const ext = (f.name.split('.').pop() || '').toLowerCase();
        alAnexos.push({ extensao: ext, base64: await alLerArquivo(f), nome: f.name, imagem: AL_EXT_IMG.test(ext) });
        total += f.size;
      }
      alRenderAnexos();
    }
    // Remove anexo.
    function alRemAnexo(i) { alAnexos.splice(i, 1); alRenderAnexos(); }
    // Desenha os anexos.
    function alRenderAnexos() {
      $('alEAnexosLista').innerHTML = alAnexos.map((a, i) =>
        `<span style="display:inline-flex;align-items:center;gap:6px;background:var(--bg);border:1px solid var(--bd);border-radius:999px;padding:3px 10px;font-size:11px;margin:2px 4px 2px 0">
          ${esc(a.nome)}<span style="cursor:pointer;color:var(--danger)" title="Remover" onclick="alRemAnexo(${i})">✕</span></span>`).join('')
        || '<span style="font-size:11px;color:var(--t3)">Nenhum arquivo.</span>';
    }

    // Lê a imagem do e-mail.
    async function alImagemEscolhida(input) {
      const f = (input.files || [])[0];
      input.value = '';
      if (!f) return;
      if (!/^image\//.test(f.type)) { $('alStatus').textContent = 'Formato inválido: escolha uma imagem.'; return; }
      if (f.size > AL_IMAGEM_MAX_BYTES) { $('alStatus').textContent = 'A imagem do e-mail deve ter até ' + Math.round(AL_IMAGEM_MAX_BYTES / 1048576) + ' MB — "' + f.name + '" não foi incluída.'; return; }
      alImagem = { base64: await alLerArquivo(f), nome: f.name };
      alRenderImagem();
    }
    // Remove a imagem.
    function alImagemRemover() { alImagem = null; alRenderImagem(); }
    // Mostra o nome da imagem.
    function alRenderImagem() {
      $('alEImagemNome').textContent = alImagem ? alImagem.nome : 'Nenhuma imagem.';
      $('alEImagemRem').style.display = alImagem ? '' : 'none';
    }

    // Desenha os destinatários do canal.
    function alRenderNotificar(P, mask) {
      const dests = AL_DESTINOS.filter(d => P === 'E' || !d.soEmail);
      $('al' + P + 'Notificar').innerHTML = dests.map(d => `
        <label class="prop-check" style="font-size:12px;gap:6px;cursor:pointer">
          <input type="checkbox" class="al-dest-${P}" data-bit="${d.bit}" ${(mask & d.bit) ? 'checked' : ''}
            onchange="alDestChange('${P}')" style="accent-color:var(--blue)"> ${esc(d.label)}
        </label>`).join('');
      alDestChange(P);
    }

    // Bits dos destinatários marcados.
    function alMaskAtual(P) {
      return [...document.querySelectorAll('#al' + P + 'Notificar .al-dest-' + P)]
        .filter(c => c.checked)
        .reduce((acc, c) => acc + parseInt(c.dataset.bit, 10), 0);
    }

    // Ajusta os campos conforme o destinatário.
    function alDestChange(P) {
      if (P !== 'E') return;                 // só o e-mail tem esses destinos
      const m = alMaskAtual('E');
      $('alEOutrosWrap').style.display = (m & AL_BIT_OUTROS) ? '' : 'none';
      $('alECampoFormWrap').style.display = (m & AL_BIT_CAMPO) ? '' : 'none';
    }

    // Adiciona um e-mail.
    function alAddEmail() {
      const v = $('alENovoEmail').value.trim();
      if (!v || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { $('alStatus').textContent = 'E-mail inválido.'; return; }
      alEmails.push({ email: v });
      $('alENovoEmail').value = '';
      alRenderEmails();
    }
    // Remove um e-mail.
    function alRemEmail(i) { alEmails.splice(i, 1); alRenderEmails(); }
    // Lista os e-mails.
    function alRenderEmails() {
      $('alEEmails').innerHTML = alEmails.map((e, i) =>
        `<span style="display:inline-flex;align-items:center;gap:6px;background:var(--bg);border:1px solid var(--bd);border-radius:999px;padding:3px 10px;font-size:11px;margin:2px 4px 2px 0">
          ${esc(e.email)}<span style="cursor:pointer;color:var(--danger)" onclick="alRemEmail(${i})">✕</span></span>`).join('');
    }

    // conteudo 3 (só Informação de Etapa) faz o ACTO gravar o corpo vazio —
    // esconde o editor para não sugerir que o texto seria aproveitado
    function alConteudoChange(P) {
      const w = $('al' + P + 'CorpoWrap');
      if (w) w.style.display = $('al' + P + 'Conteudo').value === '3' ? 'none' : '';
    }

    // Regras de tempo do ACTO (validarForm): tipo 0 (SLA) → só periodicidade;
    // tipo 1 (Pendente) → pendência (salvo instantâneo) + periodicidade;
    // Atender/Finalizar → nenhum tempo. O canal aplicação só tem pendência.
    function alTipoChange(P) {
      const tipo = parseInt($('al' + P + 'Tipo').value, 10);
      $('al' + P + 'SlaWrap').style.display = tipo === 0 ? '' : 'none';
      alSlaChange(P);
      alTemposVis(P);
    }
    // Ajusta o tempo conforme o tipo de SLA.
    function alSlaChange(P) {
      const tipo = parseInt($('al' + P + 'Tipo').value, 10);
      $('al' + P + 'PercWrap').style.display = (tipo === 0 && $('al' + P + 'Sla').value !== '') ? '' : 'none';
    }
    // Ajusta ao marcar instantâneo.
    function alInstantChange(P) { alTemposVis(P); }
    // Mostra ou esconde os tempos.
    function alTemposVis(P) {
      const tipo = parseInt($('al' + P + 'Tipo').value, 10);
      const inst = $('al' + P + 'Instantaneo').checked;
      $('al' + P + 'PendWrap').style.display = (tipo === 1 && !inst) ? '' : 'none';
      const freq = $('al' + P + 'FreqWrap');
      if (freq) freq.style.display = (tipo === 0 || tipo === 1) ? '' : 'none';
      if (P === 'E') {
        const dias = parseInt($('alEPerDias').value, 10);
        $('alEFreqAviso').style.display = ($('alEHistorico').checked && !isNaN(dias) && dias < 7) ? '' : 'none';
      }
    }
    // quais tempos o canal envia/valida com a configuração atual
    function alTemposAtivos(P) {
      const tipo = parseInt($('al' + P + 'Tipo').value, 10);
      const inst = $('al' + P + 'Instantaneo').checked;
      return { pend: tipo === 1 && !inst, freq: P !== 'A' && (tipo === 0 || tipo === 1) };
    }

    const alParaMinutos = (d, h, m) => (+d || 0) * 1440 + (+h || 0) * 60 + (+m || 0);
    // Converte minutos em dias, horas e minutos.
    function alDeMinutos(min, pd, ph, pm) {
      const t = +min || 0;
      $(pd).value = Math.floor(t / 1440);
      $(ph).value = Math.floor((t % 1440) / 60);
      $(pm).value = t % 60;
    }

    // ── EDITOR VISUAL EM TELA INTEIRA ───────────────────────────────────────
    // O mesmo editor serve ao corpo dos alertas, às caixas de texto do PDF da
    // etapa e ao conteúdo do campo Consumos: alimentado com as tags do fluxo e
    // carregado com o HTML atual. Ao concluir, `aplicar` recebe o HTML gerado.
    let edAplicar = null;

    // barra de campos = tags do fluxo, como na tela do ACTO. Campo de
    // subformulário vem com `campo:'FORMULARIO'` e `codFormularioCampoFilho`
    // preenchido; nele `formularioCampo` é o NOME DO SUBFORMULÁRIO hospedeiro,
    // e o nome do campo em si só existe dentro da própria tag.
    function edCamposDasTags(tags) {
      return (tags || []).map(t => {
        const tag = String(t.descricao || '');
        const m = tag.match(/^\{[^/]*\/([^(]*?):?\(/);
        const nomeNaTag = m ? m[1].trim() : '';
        const sub = (String(t.campo || '').toUpperCase() === 'FORMULARIO' && t.codFormularioCampoFilho)
          ? String(t.formularioCampo || 'Subformulário') : '';
        return {
          tag,
          rotulo: sub ? (nomeNaTag || tag) : String(t.formularioCampo || nomeNaTag || tag),
          origem: String(t.origem || ''),
          sub
        };
      });
    }

    // devolve false quando o editor não está disponível ou o usuário desistiu.
    // `secaoInicial`: título de uma seção vazia já posta na tela quando o
    // conteúdo não traz nenhuma (o usuário arrasta direto, sem "+ Seção").
    async function abrirEditorVisual({ titulo, tags, html, oQue, aplicar, secaoInicial }) {
      const ed = window.__corpoEditor;
      if (!ed) return false;
      ed.setCampos(edCamposDasTags(tags));
      if (!ed.carregar(html || '', { secaoInicial })) {
        // conteúdo sem nada aproveitável (HTML só de marcação, sem texto nem
        // tag): não descarta sem o usuário mandar
        const segue = await confirmarAsync('O conteúdo atual ' + oQue + ' não tem texto nem campos que possam ser ' +
          'editados visualmente.\n\nContinuar abre o editor em branco e, ' +
          'ao concluir, o conteúdo atual será substituído.\n\nDeseja continuar?', 'Editor visual');
        if (!segue) return false;
      }
      edAplicar = aplicar;
      $('edCorpoTitle').textContent = titulo;
      $('designerModal').classList.add('on');
      return true;
    }

    // Abre o editor visual do corpo do e-mail.
    async function alAbrirEditorCorpo(P) {
      alCorpoAlvo = P || 'E';
      const canal = alCorpoAlvo;
      const ok = await abrirEditorVisual({
        titulo: 'Corpo da mensagem — canal ' + AL_NOME_CANAL[canal],
        tags: alTagsTodas, html: $('al' + canal + 'Corpo').value, oQue: 'deste alerta',
        aplicar: html => {
          $('al' + canal + 'Corpo').value = html;
          $('alStatus').textContent = 'Corpo do canal ' + AL_NOME_CANAL[canal] + ' atualizado.';
        }
      });
      if (!ok && !window.__corpoEditor) $('alStatus').textContent = 'Editor de corpo indisponível.';
    }

    // Fecha o editor visual, aplicando ou não.
    function fecharEditorCorpo(aplicar) {
      if (aplicar && window.__corpoEditor && edAplicar) edAplicar(window.__corpoEditor.obterHtml());
      edAplicar = null;
      $('designerModal').classList.remove('on');
    }

    // Carrega um alerta para edição.
    async function alEditar(i) {
      const a = alLista[i];
      try {
        showOv('Carregando alerta...');
        const r = await fetchRetry(ACTO + '/api/ConfiguracaoAlerta/Pesquisar?codConfigAlerta=' + a.codConfigAlerta);
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        const al = d.data || {};
        const det = al.detalhesEnvio || [];
        const porCanal = {
          E: det.find(x => x.tipoEnvio === 1 || x.envioEmail === 1),
          A: det.find(x => x.tipoEnvio === 3 || x.envioAplicacao === 1),
          P: det.find(x => x.tipoEnvio === 2 || x.envioApp === 1)
        };
        hideOv();
        if (!AL_CANAIS.some(P => porCanal[P])) {
          $('alListStatus').textContent = 'Este alerta não tem nenhum canal reconhecido — edite-o no ACTO.';
          return;
        }

        alNovo();
        alEditCod = a.codConfigAlerta;
        alOrigAlerta = al;
        alOrigCanal = porCanal;
        $('alNome').value = al.nome || '';
        AL_CANAIS.forEach(P => { $('alChk' + P).checked = !!porCanal[P]; });
        alCanalChange();
        AL_CANAIS.forEach(P => { if (porCanal[P]) alCarregarCanal(P, porCanal[P]); });
        alEmails = al.emailDestinatarios || [];
        alRenderEmails();
        const cf = (al.camposFormulario || [])[0];
        if (cf) {
          const idx = alCamposEmail.findIndex(c => c.codFormularioCampo === cf.codFormularioCampo);
          if (idx >= 0) $('alECampoForm').value = String(idx);
        }
        if (porCanal.E) alCarregarAnexosEmail(al, porCanal.E);
        $('alStatus').textContent = 'Editando "' + (al.nome || '') + '".';
      } catch (e) {
        hideOv();
        $('alListStatus').textContent = 'Erro ao carregar: ' + e.message;
      }
    }

    // Preenche um canal com o alerta.
    function alCarregarCanal(P, ch) {
      $('al' + P + 'Corpo').value = ch.corpo || '';
      $('al' + P + 'Tipo').value = String(ch.tipo ?? 1);
      $('al' + P + 'Sla').value = ch.codSla ? String(ch.codSla) : '';
      // o ACTO grava percentual * 100 e lê dividindo por 100
      $('al' + P + 'Percentual').value = (+ch.percentual || 0) / 100;
      $('al' + P + 'Instantaneo').checked = ch.instantaneo === 1;
      alDeMinutos(ch.tempoPendente, 'al' + P + 'PendDias', 'al' + P + 'PendHoras', 'al' + P + 'PendMin');
      if ($('al' + P + 'PerDias')) alDeMinutos(ch.tempoFrequencia, 'al' + P + 'PerDias', 'al' + P + 'PerHoras', 'al' + P + 'PerMin');
      if (P === 'E') {
        $('alEAssunto').value = ch.assunto || '';
        $('alERemetente').value = ch.remetente || '';
        $('alEHistorico').checked = ch.historico === 1;
        // conteudo 1 = descrição; 2 = descrição + info etapa; 3 = só info etapa; 0 = nenhum
        const c = Number(ch.conteudo);
        $('alEConteudoDesc').checked = c === 1 || c === 2;
        $('alEConteudoInfoEtapa').checked = c === 2 || c === 3;
      } else {
        $('al' + P + 'Conteudo').value = String(ch.conteudo ?? 1);
        alConteudoChange(P);
      }
      alRenderNotificar(P, ch.destinatario || 0);
      alTipoChange(P);
    }

    // anexos/PDF/imagem do canal e-mail (carregarAlertaEtapa do ACTO)
    function alCarregarAnexosEmail(al, ch) {
      const anexo = al.anexo || {};
      // imagem vem como string JSON {base64, nome}
      alImagem = null;
      if (ch.imagem) {
        try { const im = JSON.parse(ch.imagem); if (im && im.base64) alImagem = { base64: im.base64, nome: im.nome || 'imagem' }; } catch (_) { /* sem imagem */ }
      }
      alRenderImagem();
      // anexos do alerta: anexo.valor é string JSON [{tipo, base64, nome, dataInclusao}]
      alAnexos = [];
      if (al.alertaAnexo && anexo.valor) {
        try {
          alAnexos = (JSON.parse(anexo.valor) || []).map(v => ({
            extensao: String(v.tipo || '').replace(/^\./, '').toLowerCase(), base64: v.base64 || '', nome: v.nome || 'arquivo',
            imagem: AL_EXT_IMG.test(String(v.tipo || '').replace(/^\./, ''))
          }));
        } catch (_) { alAnexos = []; }
      }
      $('alEAlertaAnexo').checked = alAnexos.length > 0;
      alRenderAnexos();
      // anexos da etapa: campo marcado quando algum alertasVinculados aponta para este detalhe
      const selAnexo = new Set();
      alCamposAnexo.forEach((c, i) => {
        if ((c.alertasVinculados || []).some(v => v.codConfigAlertaDetalhe === ch.codConfigAlertaDetalhe)) selAnexo.add(i);
      });
      $('alEEtapaAnexo').checked = selAnexo.size > 0;
      alRenderEtapaAnexo(selAnexo);
      // PDF: anexo.etapas lista as etapas escolhidas
      const selPdf = new Set(al.alertaPdf && !anexo.todasEtapas ? (anexo.etapas || []).map(Number) : []);
      $('alEAlertaPdf').checked = !!al.alertaPdf;
      alRenderPdf(selPdf);
      alConteudoEmailChange();
    }

    // monta o objeto de um canal para o detalhesEnvio
    const AL_SEQ_TAG = { E: 'alertaEmail', A: 'alertaAplicacao', P: 'alertaApp' };

    // Monta o canal para gravar.
    function alMontarCanal(P) {
      let conteudo;
      if (P === 'E') conteudo = alConteudoEmail($('alEConteudoDesc').checked, $('alEConteudoInfoEtapa').checked);
      else conteudo = parseInt($('al' + P + 'Conteudo').value, 10) || 1;
      // conteudo 3 (só Informação de Etapa) e 0 (nenhum): o ACTO grava o corpo vazio
      const corpo = (conteudo === 3 || conteudo === 0) ? '' : $('al' + P + 'Corpo').value;
      const tagsUsadas = alTagsTodas
        .filter(t => t.descricao && corpo.includes(t.descricao))
        .map(t => ({ ...t, seq: AL_SEQ_TAG[P], selected: 0, checked: true }));
      const inst = $('al' + P + 'Instantaneo').checked;
      const tipo = parseInt($('al' + P + 'Tipo').value, 10);
      const ativos = alTemposAtivos(P);
      const perEl = $('al' + P + 'PerDias');
      // começa do detalhe original (edição) para não apagar o que a tela não edita
      // (propriedade, codConfigAlertaDetalhe, …); o ACTO só aceita propriedade como string
      const orig = alOrigCanal[P] || {};
      const ch = {
        ...orig,
        corpo,
        destinatario: alMaskAtual(P),
        envioEmail: P === 'E' ? 1 : 0,
        envioAplicacao: P === 'A' ? 1 : 0,
        envioApp: P === 'P' ? 1 : 0,
        instantaneo: inst ? 1 : 0,
        // o ACTO multiplica o % por 100 na gravação
        percentual: tipo === 0 ? (parseFloat($('al' + P + 'Percentual').value) || 0) * 100 : 0,
        codSla: tipo === 0 ? (parseInt($('al' + P + 'Sla').value, 10) || 0) : 0,
        tempoFrequencia: (ativos.freq && perEl) ? alParaMinutos(perEl.value, $('al' + P + 'PerHoras').value, $('al' + P + 'PerMin').value) : 0,
        tempoPendente: ativos.pend ? alParaMinutos($('al' + P + 'PendDias').value, $('al' + P + 'PendHoras').value, $('al' + P + 'PendMin').value) : 0,
        tipo,
        conteudo,
        alertaPdf: false,
        alertasTag: [],
        valorTagForm: corpo,
        tagsFormCampo: tagsUsadas,
        tipoEnvio: AL_TIPO_ENVIO[P]
      };
      if (orig.propriedade && typeof orig.propriedade !== 'string') ch.propriedade = JSON.stringify(orig.propriedade);
      delete ch.anexosEtapa;
      delete ch.imagemEmail;
      if (P === 'E') {
        ch.conteudoInfoEtapa = $('alEConteudoInfoEtapa').checked;
        ch.historico = $('alEHistorico').checked ? 1 : 0;
        ch.assunto = $('alEAssunto').value || '';
        ch.remetente = $('alERemetente').value || '';
        ch.imagem = '';
        if (alImagem) ch.imagemEmail = { base64: alImagem.base64, nome: alImagem.nome };
        if ($('alEEtapaAnexo').checked && alCamposAnexo.length) {
          let sel = alMarcados('#alEEtapaAnexoLista .al-anexo-etapa', 'i').map(i => alCamposAnexo[+i]).filter(Boolean);
          if (!sel.length) sel = alCamposAnexo;      // nenhum marcado = todos (como o ACTO)
          ch.anexosEtapa = [];
          sel.forEach(item => {
            const vinc = (item.camposVinculados && item.camposVinculados.length) ? item.camposVinculados : [item];
            vinc.forEach(v => ch.anexosEtapa.push({ codEtapa: v.codEtapa, codFormularioCampo: v.codFormularioCampo, codFormularioCampoPai: v.codFormularioCampoPai }));
          });
        }
      }
      return ch;
    }

    // anexo do alerta (PDF das etapas e arquivos) — só canal e-mail
    function alMontarAnexo() {
      const anexo = {};
      if ($('alEAlertaPdf').checked && alEtapasComPdf().length) {
        const sel = alMarcados('#alEPdfLista .al-pdf-etapa', 'cod').map(Number);
        if (sel.length) anexo.etapas = sel;
        else { anexo.todasEtapas = true; anexo.etapas = alEtapasComPdf().map(e => +e.codEtapa); }
      }
      if ($('alEAlertaAnexo').checked && alAnexos.length) {
        anexo.valoresAnexo = alAnexos.map(a => ({ extensao: a.extensao, base64: a.base64, nome: a.nome, imagem: !!a.imagem }));
      }
      return anexo;
    }

    const AL_NOME_CANAL = { E: 'e-mail', A: 'aplicação', P: 'app' };

    // Valida o alerta.
    function alValidar() {
      const nome = $('alNome').value.trim();
      const ativos = AL_CANAIS.filter(P => $('alChk' + P).checked);
      if (!nome) return 'Informe o nome do alerta.';
      if (!ativos.length) return 'Escolha ao menos um destino (e-mail, aplicação ou app).';
      for (const P of ativos) {
        const canal = AL_NOME_CANAL[P];
        if (!alMaskAtual(P)) return 'Marque ao menos um destinatário no canal ' + canal + '.';
        const tipo = parseInt($('al' + P + 'Tipo').value, 10);
        if (tipo === 0 && $('al' + P + 'Sla').value === '') return 'Selecione o SLA no canal ' + canal + '.';
        const t = alTemposAtivos(P);
        if (t.pend && alParaMinutos($('al' + P + 'PendDias').value, $('al' + P + 'PendHoras').value, $('al' + P + 'PendMin').value) <= 0)
          return 'O tempo de pendência do canal ' + canal + ' deve ser maior que zero.';
        if (t.freq && alParaMinutos($('al' + P + 'PerDias').value, $('al' + P + 'PerHoras').value, $('al' + P + 'PerMin').value) <= 0)
          return 'O tempo de periodicidade do disparo do canal ' + canal + ' deve ser maior que zero.';
        if (P !== 'E' && parseInt($('al' + P + 'Conteudo').value, 10) !== 3 && !$('al' + P + 'Corpo').value.trim())
          return 'Informe o corpo da mensagem do canal ' + canal + ' (ou escolha "Informação de Etapa").';
      }
      if (ativos.includes('E')) {
        const maskE = alMaskAtual('E');
        if ((maskE & AL_BIT_OUTROS) && !alEmails.length) return 'Outros e-mails: inclua pelo menos um e-mail.';
        if ((maskE & AL_BIT_CAMPO) && $('alECampoForm').value === '') return 'Selecione o campo do formulário com o e-mail.';
        if ($('alEConteudoDesc').checked && !$('alECorpo').value.trim()) return 'Informe o corpo do e-mail ou desmarque "Descrição do Alerta".';
        if ($('alEAlertaAnexo').checked && !alAnexos.length) return 'Anexos do Alerta está marcado, mas nenhum arquivo foi incluído.';
      }
      return '';
    }

    // Grava o alerta no ACTO.
    async function alSalvar() {
      const erro = alValidar();
      if (erro) { $('alStatus').textContent = erro; return; }
      const nome = $('alNome').value.trim();
      const ativos = AL_CANAIS.filter(P => $('alChk' + P).checked);
      const usaE = ativos.includes('E');
      const maskE = usaE ? alMaskAtual('E') : 0;

      const detalhes = ativos.map(P => alMontarCanal(P));

      const campoSel = (usaE && (maskE & AL_BIT_CAMPO)) ? alCamposEmail[parseInt($('alECampoForm').value, 10)] : null;
      const payload = {
        codEtapa: String(alCtx.codEtapa),
        codFluxo: String(alCtx.codFluxo),
        nome,
        detalhesEnvio: detalhes,
        detalhesForm: [],
        emailDestinatarios: (usaE && (maskE & AL_BIT_OUTROS)) ? alEmails : [],
        camposFormulario: campoSel ? [campoSel] : [],
        anexo: usaE ? alMontarAnexo() : {}
      };
      if (alEditCod) { payload.codConfigAlerta = alEditCod; payload.ativo = 1; }

      try {
        showOv('Salvando alerta...');
        const r = await fetchRetry(ACTO + '/api/ConfiguracaoAlerta/' + (alEditCod ? 'AtualizarAlerta' : 'InserirAlerta'), {
          method: alEditCod ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        hideOv();
        await alCarregarLista();
        alVoltarLista();
        $('alListStatus').textContent = 'Alerta ' + (alEditCod ? 'alterado' : 'criado') + ' com sucesso.';
        linhasDaEtapa({ codEtapa: alCtx.codEtapa, nome: alCtx.nomeEtapa })
          .forEach(k => acenderIco('alertas', k, alLista.length > 0));
      } catch (e) {
        hideOv();
        $('alStatus').textContent = 'Erro ao salvar: ' + e.message;
      }
    }

    // Exclui um alerta.
    async function alExcluir(i) {
      const a = alLista[i];
      if (!await confirmarAsync('Excluir o alerta "' + a.nome + '"?', 'Excluir alerta')) return;
      try {
        showOv('Excluindo alerta...');
        const r = await fetchRetry(ACTO + '/api/ConfiguracaoAlerta/Excluir?codConfigAlerta=' + a.codConfigAlerta + '&comentario=',
          { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || d?.result === false) throw new Error(d?.message || 'HTTP ' + r.status);
        hideOv();
        await alCarregarLista();
        $('alListStatus').textContent = 'Alerta excluído.';
        linhasDaEtapa({ codEtapa: alCtx.codEtapa, nome: alCtx.nomeEtapa })
          .forEach(k => acenderIco('alertas', k, alLista.length > 0));
      } catch (e) {
        hideOv();
        $('alListStatus').textContent = 'Erro ao excluir: ' + e.message;
      }
    }

