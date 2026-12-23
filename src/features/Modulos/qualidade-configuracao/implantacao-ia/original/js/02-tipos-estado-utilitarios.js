// Implantação IA · tipos-estado-utilitarios
// Tipos de campo do ACTO, estado do editor, mensagens, véu de carregamento e trilha de telas.
// Portado do módulo original do IACTO; os scripts compartilham o mesmo escopo global, na ordem do index.html.
    // ── mapa tipos campo (códigos reais do ACTO — campoTipoDesc do app.js) ──
    const TIPO = {
      1: 'Label', 2: 'Caixa de Texto', 3: 'Área de Texto', 4: 'Checkbox', 5: 'Radio',
      6: 'Fieldset', 7: 'Combobox', 8: 'Imagem', 9: 'Data', 10: 'Hiperlink', 11: 'Arquivo',
      16: 'Espaço', 17: 'Linha', 18: 'Mapa', 21: 'Entidade de Negócio', 22: 'Foto',
      23: 'Planta', 24: 'Subformulário', 25: 'Editor de Texto', 26: 'Múltiplo',
      27: 'Campos Integrados', 28: 'Grid', 29: 'Classificação', 30: 'Consumos',
      31: 'Agendamento', 32: 'Botão Integração'
    };
    // Prefixos de nome dos campos novos (campoTipoDesc do ACTO)
    const TIPO_PREFIXO = {
      1: 'LBL_', 2: 'TXT_', 3: 'TXA_', 4: 'CHK_', 5: 'RAD_', 6: 'Fieldset', 7: 'CBO_',
      8: 'IMG_', 9: 'DT_', 10: 'LNK_', 11: 'ARQ_', 16: 'ESP_', 17: 'LNH_', 18: 'MAP_',
      21: 'ENT_', 22: 'FT_', 23: 'PLT_', 24: 'SUB_', 25: 'EDT_', 26: 'MULT_', 27: 'CMI_',
      28: 'GRD_', 29: 'CLAS_', 30: 'CSM_', 31: 'AGD_', 32: 'BTI_'
    };
    // Controles arrastáveis da barra (mesmos da tela do ACTO)
    const CTRL_TYPES = [
      { cod: 1, label: 'Label' }, { cod: 2, label: 'Textbox' }, { cod: 3, label: 'Textarea' },
      { cod: 4, label: 'Checkbox' }, { cod: 5, label: 'Radio' }, { cod: 7, label: 'Combobox' },
      { cod: 8, label: 'Imagem' }, { cod: 9, label: 'Data' }, { cod: 10, label: 'Hiperlink' },
      { cod: 11, label: 'Arquivo' }, { cod: 16, label: 'Espaço' }, { cod: 17, label: 'Linha' },
      { cod: 18, label: 'Mapa' }, { cod: 21, label: 'Entidade' }, { cod: 22, label: 'Foto' },
      { cod: 24, label: 'SubForm.' }, { cod: 25, label: 'Editor' }, { cod: 28, label: 'Grid' },
      { cod: 30, label: 'Consumos' }, { cod: 32, label: 'Botão Integ.' }
    ];
    const tipoLabel = cod => TIPO[cod] || ('Tipo ' + (cod || '?'));

    // ── estado auth ─────────────────────────────────────────────────────────
    let paramClientes = [], filtClients = [], activeClientIdx = -1;
    let loggedUser = '';

    // ── estado editor ─────────────────────────────────────────────────────
    let allFluxos = [], filtFluxos = [];
    let selFluxo = null;
    let etapas = [];
    let fluxoEtapasTodas = [];   // TODAS as etapas do fluxo (com ou sem formulário)
    let selEtapa = null;
    let formRaw = null;
    let campos = [];
    let rows = [];
    let selCampo = null;
    let selCampos = [];   // seleção múltipla (Ctrl/Shift+clique); selCampo é sempre o último

    // ── helpers ─────────────────────────────────────────────────────────────
    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const initials = n => (n || '').split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();

    // Mostra uma mensagem de erro no elemento indicado.
    function showErr(id, msg) { const e = $(id); if (!e) return; e.textContent = msg; e.classList.add('on'); e.style.display = ''; }
    // Esconde a mensagem de erro do elemento.
    function hideErr(id) { const e = $(id); if (!e) return; e.classList.remove('on'); e.style.display = 'none'; }
    // Mostra um aviso temporário.
    function showToast(id, msg) { const e = $(id); if (!e) return; e.textContent = msg; e.classList.add('on'); setTimeout(() => e.classList.remove('on'), 3500); }
    // Abre o véu de carregamento com uma mensagem.
    function showOv(msg) { $('ovMsg').textContent = msg || 'Aguarde...'; $('overlay').classList.add('on'); }
    // Fecha o véu de carregamento.
    function hideOv() { $('overlay').classList.remove('on'); }

    // Checklist de passos no véu (#ovCk). Independe de showOv/hideOv: os
    // helpers internos do clone escondem/mostram o véu sem apagar a lista.
    // Estados: pendente · atual · ok · falha · aviso. Passar um passo para
    // "atual" conclui (ok) o que estava em andamento. A região #ovCkAnuncio só
    // fala no início e nas falhas — não a cada atualização.
    let ckPassos = [];
    const CK_ICONE = { pendente: '○', atual: '▸', ok: '✓', falha: '✕', aviso: '!' };
    const CK_TEXTO = { pendente: 'pendente', atual: 'em andamento', ok: 'concluído', falha: 'falhou', aviso: 'concluído com avisos' };
    // Redesenha a lista de passos (checklist) do véu.
    function ckRender() {
      const ol = $('ovCkLista');
      if (!ol) return;
      ol.innerHTML = ckPassos.map(p =>
        `<li class="ck-${p.estado}"${p.estado === 'atual' ? ' aria-current="step"' : ''}>` +
        `<span class="ck-ic" aria-hidden="true">${CK_ICONE[p.estado] || '○'}</span>` +
        `<span><span class="sr-only">${esc(CK_TEXTO[p.estado] || '')}: </span>${esc(p.rotulo)}` +
        (p.detalhe ? `<span class="ck-det">${esc(p.detalhe)}</span>` : '') + `</span></li>`).join('');
      const atual = ol.querySelector('li.ck-atual');
      if (atual && atual.scrollIntoView) atual.scrollIntoView({ block: 'nearest' });
      if (typeof pgRender === 'function') pgRender();
    }
    // Anuncia o passo atual para leitores de tela.
    function ckAnunciar(txt) { const a = $('ovCkAnuncio'); if (a) a.textContent = txt; }
    // Inicia um checklist de passos no véu.
    function ckInicio(passos, titulo) {
      ckPassos = [];
      ckAdd(passos);
      $('ovCk').hidden = false;
      ckAnunciar((titulo || 'Execução iniciada') + ': ' + ckPassos.length + ' passo(s).');
    }
    // Acrescenta passos ao checklist sem duplicar.
    function ckAdd(passos) {
      (passos || []).forEach(p => {
        if (!ckPassos.some(x => x.id === p.id)) ckPassos.push({ id: p.id, rotulo: p.rotulo, estado: 'pendente', detalhe: '' });
      });
      ckRender();
    }
    // Atualiza o estado de um passo do checklist.
    function ckPasso(id, estado, detalhe) {
      const p = ckPassos.find(x => x.id === id);
      if (!p) return;
      if (estado === 'atual') ckPassos.forEach(x => { if (x !== p && x.estado === 'atual') x.estado = 'ok'; });
      p.estado = estado;
      if (detalhe !== undefined) p.detalhe = detalhe;
      if (estado === 'falha') ckAnunciar('Falha: ' + p.rotulo + (detalhe ? ' — ' + detalhe : ''));
      ckRender();
    }
    // conclui o que estava em andamento (fim normal) ou marca falha (erro)
    function ckConcluirAtual(estado, detalhe) {
      const p = ckPassos.find(x => x.estado === 'atual');
      if (p) ckPasso(p.id, estado || 'ok', detalhe);
    }
    // texto da checklist para o alert de erro (o véu já foi escondido)
    function ckResumo() {
      if (!ckPassos.length) return '';
      return '\n\nPassos:\n' + ckPassos.map(p => (CK_ICONE[p.estado] || '○') + ' ' + p.rotulo +
        (p.estado === 'pendente' ? ' (não executado)' : '') + (p.detalhe && p.estado !== 'ok' ? ' — ' + p.detalhe : '')).join('\n');
    }
    // Encerra e limpa o checklist.
    function ckFim() {
      ckPassos = [];
      const ck = $('ovCk');
      if (ck) ck.hidden = true;
      if ($('ovCkLista')) $('ovCkLista').innerHTML = '';
      ckAnunciar('');
    }

    // log em tela (usado na criação de fluxo/formulários pela IA). O painel de
    // acompanhamento (#iaAcomp) fica ACIMA do véu para o log e as ações
    // ficarem visíveis/clicáveis. iaLogInicio limpa/mostra o painel; iaLog
    // acrescenta uma linha; iaLogFim esconde. ok/erro/aviso mudam a cor.
    function iaAcompVisivel(on) { const p = $('iaAcomp'); if (p) p.hidden = !on; }
    // spinner do cabeçalho: ligado enquanto trabalha, desligado quando o painel
    // aguarda uma decisão do usuário (botões de ação renderizados).
    function iaAcompBusy(on) { const s = $('iaAcompSpin'); if (s) s.style.display = on ? '' : 'none'; }
    // Define o título do painel de acompanhamento da criação por IA.
    function iaAcompTitulo(txt) { const t = $('iaAcompTitulo'); if (t) t.textContent = txt; }
    // Remove os botões de ação do painel de acompanhamento.
    function iaAcompLimparAcoes() { const bar = $('iaAcompAcoes'); if (bar) bar.textContent = ''; }
    // renderiza botões de ação DENTRO do painel (nunca alert/confirm). Cada
    // ação = { texto, tipo:'a'|'s'|'ok', onClick }. Texto sempre via
    // textContent. Enquanto há ações, o painel está "aguardando o usuário".
    function iaAcompAcao(acoes) {
      const bar = $('iaAcompAcoes'); if (!bar) return;
      bar.textContent = '';
      (acoes || []).forEach(a => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-' + (a.tipo || 's');
        b.textContent = a.texto;
        b.addEventListener('click', () => { try { a.onClick && a.onClick(b); } catch (e) { iaLog('Ação falhou: ' + e.message, 'erro'); } });
        bar.appendChild(b);
      });
      iaAcompVisivel(true);
      iaAcompBusy(false);
    }

    // log em tela (usado na criação de fluxo/formulários pela IA). iaLogInicio
    // limpa e mostra; iaLog acrescenta uma linha; ok/erro/aviso mudam a cor.
    function iaLogInicio() {
      const el = $('iaAcompLog'); if (!el) return;
      el.textContent = '';
      iaAcompLimparAcoes();
      iaAcompTitulo('Criando fluxo…');
      iaAcompBusy(true);
      iaAcompVisivel(true);
    }
    // Registra uma linha no painel de acompanhamento.
    function iaLog(msg, tipo) {
      const el = $('iaAcompLog'); if (!el) return;
      iaAcompVisivel(true);
      const cor = tipo === 'ok' ? 'var(--ok)' : tipo === 'erro' ? 'var(--danger)' : tipo === 'aviso' ? 'var(--warn)' : 'var(--text)';
      const marca = tipo === 'ok' ? '✓' : tipo === 'erro' ? '✕' : tipo === 'aviso' ? '!' : '›';
      const hora = new Date().toLocaleTimeString('pt-BR');
      const linha = document.createElement('div');
      linha.style.color = cor;
      const sp = document.createElement('span');
      sp.style.opacity = '.55';
      sp.textContent = hora + ' ';
      linha.appendChild(sp);
      linha.appendChild(document.createTextNode(marca + ' ' + msg));  // texto via nó de texto (sem HTML)
      el.appendChild(linha);
      el.scrollTop = el.scrollHeight;
    }
    // Fecha o painel de acompanhamento e limpa ações extras.
    function iaLogFim() { iaAcompVisivel(false); iaAcompLimparAcoes(); iaAcompLimparExtra(); }

    // ── tratamento em tela do erro de inserção por campo específico ──────────
    function iaAcompLimparExtra() {
      const b = $('iaAcompExtra'); if (b) { b.textContent = ''; b.hidden = true; }
      iaErroFormAtual = null; iaCampoRemoverIdx = null;
    }
    // A mensagem do ACTO identifica UNICAMENTE um campo? Compara o texto do erro
    // com os apelidos de cada campo da etapa (nome/legenda e suas normalizações);
    // devolve o índice se exatamente um bate, senão null (aí o usuário escolhe).
    function iaMsgIdentificaCampo(msg, campos) {
      const m = String(msg || '').toUpperCase();
      const bate = (campos || []).filter(c => {
        const aliases = [c.nome, c.legenda, iaNomeToken(c.nome), iaNomeToken(c.legenda)]
          .filter(Boolean).map(s => String(s).toUpperCase()).filter(s => s.length >= 3);
        return aliases.some(a => m.indexOf(a) >= 0);
      });
      return bate.length === 1 ? bate[0].idx : null;
    }
    // Monta a lista segura (radios) de campos DA IA para remover. Rótulo sempre
    // via textContent (nada de HTML externo). Pré-seleciona quando o ACTO
    // identifica um campo único.
    function iaAcompTratarErroForm(err) {
      const box = $('iaAcompExtra'); if (!box) return;
      box.textContent = '';
      box.hidden = false;
      iaErroFormAtual = err;
      iaCampoRemoverIdx = null;
      const hd = document.createElement('div');
      hd.className = 'ia-acomp-extra-hd';
      hd.textContent = 'O ACTO recusou o formulário "' + err.formNomeActo + '". Escolha um campo criado pela IA para remover e continuar:';
      box.appendChild(hd);
      const pre = iaMsgIdentificaCampo(err.acto, err.camposEtapa);
      (err.camposEtapa || []).forEach(c => {
        const lab = document.createElement('label');
        lab.className = 'ia-acomp-campo';
        const rb = document.createElement('input');
        rb.type = 'radio';
        rb.name = 'iaCampoRemover';
        rb.value = String(c.idx);
        if (c.idx === pre) { rb.checked = true; iaCampoRemoverIdx = c.idx; }
        rb.addEventListener('change', () => { iaCampoRemoverIdx = c.idx; });
        const span = document.createElement('span');
        span.textContent = (c.legenda || c.nome || ('campo #' + c.idx)) + (c.nome && c.legenda ? ' (' + c.nome + ')' : '');
        lab.appendChild(rb);
        lab.appendChild(span);
        box.appendChild(lab);
      });
    }
    // Ação "Remover campo e continuar": grava a exclusão por chave estável
    // (formulário + índice do campo em f.campos), registra no log e retoma.
    function iaRemoverCampoSelecionado() {
      const err = iaErroFormAtual;
      const L = iaExecLedger;
      if (!err || !L) return;
      if (iaCampoRemoverIdx == null) { iaLog('Selecione um campo da lista para remover.', 'aviso'); return; }
      const lista = L.camposRemovidos[err.chave] || (L.camposRemovidos[err.chave] = []);
      if (!lista.includes(iaCampoRemoverIdx)) lista.push(iaCampoRemoverIdx);
      const campo = (err.camposEtapa || []).find(c => c.idx === iaCampoRemoverIdx) || {};
      iaLog('Campo "' + (campo.legenda || campo.nome || ('#' + iaCampoRemoverIdx)) +
        '" removido de "' + err.formNome + '" após rejeição do ACTO (' + err.acto + '). Recriando o formulário sem ele…', 'aviso');
      iaAcompLimparExtra();
      iaExecutarPlano(true);   // retoma: reconstrói o formulário sem o campo
    }

    // Mostra ou oculta o texto de um campo de senha.
    function toggleEye(inp, ico) {
      const el = $(inp); const show = el.type === 'password'; el.type = show ? 'text' : 'password';
      $(ico).innerHTML = show
        ? '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
        : '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
    }

    // ── telas ──────────────────────────────────────────────────────────────
    function showScreen(name) {
      const dmap = { Login: 'flex', Service: 'block', FormPicker: 'block', Editor: 'flex' };
      ['Login', 'Service', 'FormPicker', 'Editor'].forEach(n =>
        $('screen' + n).style.display = n.toLowerCase() === name ? dmap[n] : 'none'
      );
      $('bcLogin').classList.toggle('on', name === 'login');
      document.body.classList.toggle('login-active', name === 'login');
      $('bcLogin').style.display = name === 'login' ? '' : 'none';
      $('bcArrow1').style.display = name !== 'login' ? '' : 'none';
      $('bcSvc').style.display = name !== 'login' ? '' : 'none';
      $('bcArrow2').style.display = name === 'editor' ? '' : 'none';
      $('bcForm').style.display = name === 'editor' ? '' : 'none';
      // Neste módulo o chat é a interface principal, não um acessório: assim
      // que o login sai da frente ele abre sozinho — mas só depois que um
      // CLIENTE for selecionado (ver `copTentarAberturaAuto`), porque antes
      // disso a Ísis não tem contexto nenhum pra ajudar (nem fluxo, nem
      // formulário, só a tela de escolher cliente).
      copTentarAberturaAuto();
    }
    let copAberturaAuto = false;
    // Abre o painel da Ísis automaticamente quando a tela atual permite.
    function copTentarAberturaAuto() {
      const name = ['Login', 'Service', 'FormPicker', 'Editor']
        .find(n => $('screen' + n).style.display !== 'none');
      const tela = (name || '').toLowerCase();
      if (tela === 'login' || tela === '' || copAberturaAuto) return;
      if (activeClientIdx < 0) return; // sem cliente escolhido ainda: não abre
      copAberturaAuto = true;
      setTimeout(() => copAbrirAssistente(), 0);
    }

    // Atualiza a trilha de navegação (serviço e formulário).
    function setBc(svcName, formName) {
      $('bcSvc').textContent = svcName || '';
      $('bcSvc').classList.toggle('on', true);
      if (formName) { $('bcForm').textContent = formName; $('bcForm').classList.add('on'); }
    }

