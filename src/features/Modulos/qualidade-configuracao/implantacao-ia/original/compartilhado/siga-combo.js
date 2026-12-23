/* ─────────────────────────────────────────────────────────────────────────
   IActo — Combobox pesquisável e ordenada
   ─────────────────────────────────────────────────────────────────────────
   Carregado por TODAS as telas de módulo (<script src="/siga-combo.js"
   defer>), no mesmo esquema do /siga.css e do /siga-report.js: caminho
   absoluto porque as telas são servidas por containers diferentes e, em
   produção, sob o prefixo /iacto do gateway.

   O QUE FAZ, em duas frentes independentes:

   1. ORDENA alfabeticamente as opções de todo <select>, em pt-BR e
      ignorando acento/caixa. As opções "de convite" (`Selecione...`,
      `Todos`, `Carregando…`, ou qualquer uma de valor vazio) ficam FIXAS no
      topo, fora da ordenação — são âncora da lista, não conteúdo dela.
      A ordenação é feita reordenando os próprios nós <option> dentro do
      <select> nativo, dentro de cada <optgroup>; a ordem dos grupos é
      preservada.

   2. Abre um PAINEL DE BUSCA no lugar da lista nativa quando o usuário
      clica (ou abre pelo teclado). O campo de busca só aparece a partir de
      MIN_BUSCA opções — pesquisar numa lista de duas linhas é atrito puro,
      sem ganho.

   POR QUE O <select> NATIVO CONTINUA NO DOM, VISÍVEL E INTACTO
   Esta é a decisão central do componente. Não existe elemento novo tomando
   o lugar do <select>: ele continua sendo o que a tela desenha e o que o
   JS dos módulos lê e escreve. Isso significa que:

     · cada módulo mantém o SEU CSS de select (`.prop-select`, `.text-input`,
       `.sel`…) — não há um segundo visual competindo com a identidade;
     · o rótulo exibido é o da <option> selecionada pelo próprio navegador,
       então não existe "label espelho" para dessincronizar;
     · todo o código existente (`sel.value`, `sel.disabled`, `sel.innerHTML`,
       `onchange=`, `sel.options`, `selectedIndex`) segue funcionando sem
       uma linha de adaptação, em ~190 selects de 11 telas.

   O único desvio do comportamento nativo é o `preventDefault()` no
   mousedown, que impede a lista nativa de abrir para o painel entrar no
   lugar. Ao escolher, o componente grava em `sel.value` e dispara `input` e
   `change` que BORBULHAM — é o que faz os `onchange=` inline das telas
   rodarem exatamente como rodavam no clique nativo.

   FORA DE ESCOPO, de propósito:
     · `<select multiple>` e `size > 1` — são caixas de lista, não
       comboboxes; já mostram tudo aberto e várias já têm busca própria;
     · `.f-select` e qualquer select dentro de `#formCanvas` — esses são os
       campos do FORMULÁRIO SENDO EDITADO no Editor de Formulários com IA e
       no Implantação IA. São conteúdo do formulário do cliente, não
       controle da ferramenta: nem ordena, nem torna pesquisável;
     · `[data-combo="off"]` — escotilha de saída para um caso pontual,
       válida no próprio select ou em qualquer ancestral.
   ───────────────────────────────────────────────────────────────────────── */
(function () {
  'use strict';
  if (window.__sigaCombo) return;            // evita duplicar se a tela incluir 2x
  window.__sigaCombo = true;

  // A partir de quantas opções o campo de busca aparece no painel.
  var MIN_BUSCA = 8;
  // Acima da modal dos módulos e abaixo da modal do /siga-report.js.
  var Z = 2147483500;

  var colator = (typeof Intl !== 'undefined' && Intl.Collator)
    ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })
    : null;

  function comparar(a, b) {
    return colator ? colator.compare(a, b) : (a < b ? -1 : a > b ? 1 : 0);
  }

  function norm(s) {
    s = String(s == null ? '' : s);
    return (s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s).toLowerCase();
  }

  function texto(op) {
    return (op.textContent || '').replace(/\s+/g, ' ').trim();
  }

  // ── Quem entra na brincadeira ───────────────────────────────────────
  function aplicavel(sel) {
    if (!sel || sel.nodeName !== 'SELECT') return false;
    if (sel.multiple) return false;
    if (sel.size > 1) return false;
    if (sel.classList.contains('f-select')) return false;
    if (sel.getAttribute('data-combo') === 'off') return false;
    if (sel.closest && (sel.closest('#formCanvas') || sel.closest('[data-combo="off"]'))) return false;
    return true;
  }

  // ── 1. Ordenação ────────────────────────────────────────────────────
  // "Convite" = âncora da lista: fica no topo, na ordem original em que
  // as âncoras aparecem. Valor vazio é o sinal mais confiável; o texto
  // cobre os casos de "Todos" com valor real.
  var RE_ANCORA = /^(—\s*)?(selecione|selecionar|todos|todas|todo|nenhum|nenhuma|carregando|aguarde|escolha|ambos|qualquer|--|\.\.\.)\b/i;

  function ehAncora(op) {
    if (op.value === '') return true;
    var t = texto(op);
    return !t || RE_ANCORA.test(t);
  }

  // Reordena os <option> dentro de cada container (o próprio <select> e
  // cada <optgroup>). A ordem dos grupos entre si é preservada.
  function ordenar(sel) {
    var containers = [sel];
    var grupos = sel.getElementsByTagName('optgroup');
    for (var g = 0; g < grupos.length; g++) containers.push(grupos[g]);

    var mudou = false;
    for (var c = 0; c < containers.length; c++) {
      var box = containers[c];
      var ops = [];
      for (var n = box.firstChild; n; n = n.nextSibling) {
        if (n.nodeName === 'OPTION') ops.push(n);
      }
      if (ops.length < 2) continue;

      var ancoras = [];
      var itens = [];
      for (var i = 0; i < ops.length; i++) {
        (ehAncora(ops[i]) ? ancoras : itens).push(ops[i]);
      }
      if (itens.length < 2) continue;

      var ordenados = itens.slice().sort(function (a, b) {
        return comparar(texto(a), texto(b));
      });
      // Só mexe no DOM se a ordem realmente mudou — evita trabalho e
      // mutação inútil em lista que já vem ordenada do servidor.
      var igual = true;
      for (var k = 0; k < itens.length; k++) {
        if (itens[k] !== ordenados[k]) { igual = false; break; }
      }
      if (igual) continue;

      var alvo = ancoras.concat(ordenados);
      for (var j = 0; j < alvo.length; j++) box.appendChild(alvo[j]);
      mudou = true;
    }
    return mudou;
  }

  // Mover nós <option> pode zerar a seleção em alguns navegadores, e a
  // reordenação não pode ter efeito observável nenhum sobre o valor.
  //
  // Sobre o laço observer → ordenação → observer: quem o estanca é a
  // idempotência de `ordenar()`, que só toca no DOM se a ordem mudou de
  // fato — a segunda passada não gera mutação e o ciclo morre. A flag
  // `ordenando` NÃO ajuda nisso: o callback do observer é assíncrono e as
  // mutações da ordenação chegam depois de ela voltar a false. Ela cobre
  // apenas reentrância síncrona. Como depender de idempotência é frágil
  // (basta alguém reescrever o texto das options a cada passada), o
  // disjuntor abaixo é o limite de verdade.
  var ordenando = false;
  var passes = (typeof WeakMap === 'function') ? new WeakMap() : null;
  var TETO_PASSES = 20, JANELA_MS = 1000;

  // Duas metades de propósito: a consulta acontece ANTES de tocar no DOM e a
  // contagem só DEPOIS de a seleção ser restaurada. Juntar as duas faria o
  // disjuntor abandonar o select no pior momento possível — logo após
  // `ordenar()` ter movido os nós (o que pode zerar a seleção) e antes da
  // restauração. O select ficaria exibindo outro valor, sem disparar
  // `change`, e um submit posterior enviaria o valor errado.
  function desistiu(sel) {
    if (!passes) return false;
    var r = passes.get(sel);
    if (!r) return false;
    if ((Date.now ? Date.now() : +new Date()) - r.t > JANELA_MS) return false;
    return r.n > TETO_PASSES;
  }

  function contarPasse(sel) {
    if (!passes) return;
    var agora = (Date.now ? Date.now() : +new Date());
    var r = passes.get(sel);
    if (!r || agora - r.t > JANELA_MS) { passes.set(sel, { n: 1, t: agora }); return; }
    r.n++;
    if (r.n === TETO_PASSES + 1 && window.console && console.warn) {
      console.warn('[siga-combo] ordenação instável neste <select>; desistindo para não travar a aba.');
    }
  }

  function ordenarPreservandoValor(sel) {
    if (ordenando || !aplicavel(sel) || !sel.options || sel.options.length < 2) return;
    if (desistiu(sel)) return;
    ordenando = true;
    try {
      var idx = sel.selectedIndex;
      var valor = sel.value;
      var marcadas = [];
      for (var i = 0; i < sel.options.length; i++) {
        if (sel.options[i].selected) marcadas.push(sel.options[i]);
      }
      // Daqui em diante ou não mexemos, ou mexemos E restauramos.
      if (!ordenar(sel)) return;
      // Restaura pela referência do nó, não pelo índice (que mudou).
      if (marcadas.length) {
        for (var m = 0; m < marcadas.length; m++) marcadas[m].selected = true;
      } else if (sel.value !== valor) {
        sel.value = valor;
        if (sel.selectedIndex < 0 && idx >= 0) sel.selectedIndex = 0;
      }
      // Só conta a passada que realmente mutou o DOM: é a mutação, não a
      // chamada, que pode realimentar o observer.
      contarPasse(sel);
    } finally {
      ordenando = false;
    }
  }

  function ordenarTodos(raiz) {
    var sels = (raiz || document).querySelectorAll ? (raiz || document).querySelectorAll('select') : [];
    for (var i = 0; i < sels.length; i++) ordenarPreservandoValor(sels[i]);
  }

  // ── 2. Painel de busca ──────────────────────────────────────────────
  var pop = null;      // painel aberto
  var alvo = null;     // <select> dono do painel
  var popBusca = null; // campo de busca do painel, quando existe
  var itensPop = [];   // [{el, option}] das linhas selecionáveis
  var ativo = -1;      // índice destacado pelo teclado
  var tecladoBuf = ''; // acumulador do type-ahead (lista curta, sem busca)
  var tecladoT = 0;
  var seqId = 0;       // gera id único por linha, para o aria-activedescendant

  function estilos() {
    var st = document.createElement('style');
    st.textContent =
      '.sgc-pop{position:fixed;z-index:' + Z + ';background:var(--surface,#fff);' +
      'border:1px solid var(--border-2,#cfcfcf);border-radius:var(--radius,8px);' +
      'box-shadow:var(--shadow-md,0 4px 16px rgba(0,0,0,.12));display:flex;' +
      'flex-direction:column;overflow:hidden;font-family:var(--sans,Inter,system-ui,sans-serif);' +
      'font-size:13px;color:var(--text,#222529)}' +
      '.sgc-busca{border:0;border-bottom:1px solid var(--border,#e3e3e3);padding:9px 11px;' +
      'font:inherit;color:inherit;outline:none;background:var(--surface,#fff);width:100%;' +
      'box-sizing:border-box}' +
      // O campo recebe foco automático; sem anel visível sobraria só o
      // cursor. `--acento` (3,46:1) é o tom certo aqui: anel de foco é
      // componente de interface, não texto — `--acento-light` some no branco.
      '.sgc-busca:focus{box-shadow:inset 0 0 0 2px var(--acento,#0097b2)}' +
      '.sgc-busca::placeholder{color:var(--text-3,#949494)}' +
      // `position:relative` é obrigatório, não decorativo: sem ele o
      // offsetParent das linhas vira o .sgc-pop, e o offsetTop lido em
      // destacar() passa a incluir a altura do campo de busca — régua
      // diferente do scrollTop, que é medido dentro da lista. O item
      // destacado sairia da área visível ao subir com a seta.
      '.sgc-lista{position:relative;overflow-y:auto;max-height:260px;padding:4px}' +
      // --text-2 e não --text-3: 5,3:1 contra branco, passa na AA. O rótulo
      // de grupo e o aviso de "nada encontrado" são texto que precisa ser lido.
      '.sgc-grupo{padding:7px 10px 3px;font-size:11px;font-weight:600;letter-spacing:.02em;' +
      'text-transform:uppercase;color:var(--text-2,#676767)}' +
      // Nome de cliente/serviço é longo e o painel acompanha a largura de um
      // select às vezes estreito: quebra em mais linhas em vez de truncar,
      // porque a busca casa com o texto inteiro e o usuário precisa lê-lo.
      '.sgc-item{padding:7px 10px;border-radius:6px;cursor:pointer;line-height:1.35;' +
      'overflow-wrap:anywhere}' +
      '.sgc-item:hover{background:var(--n100,#f1f1f1)}' +
      '.sgc-item.sgc-on{background:var(--blue-light,#e6f5f7);' +
      'box-shadow:inset 0 0 0 1px var(--blue,#00768b)}' +
      '.sgc-item.sgc-sel{font-weight:600}' +
      '.sgc-item.sgc-off{color:var(--text-3,#949494);cursor:not-allowed}' +
      '.sgc-item.sgc-off:hover{background:transparent}' +
      '.sgc-vazio{padding:12px 10px;color:var(--text-2,#676767)}';
    document.head.appendChild(st);
  }

  function fechar() {
    if (!pop) return;
    if (pop.parentNode) pop.parentNode.removeChild(pop);
    if (alvo) alvo.setAttribute('aria-expanded', 'false');
    pop = null; alvo = null; popBusca = null; itensPop = []; ativo = -1;
    tecladoBuf = ''; window.clearTimeout(tecladoT);
    soltarAncoragem();
  }

  // `posicionar` lê getBoundingClientRect/offsetHeight e em seguida escreve
  // estilo — layout síncrono. Em captura, o scroll de QUALQUER container da
  // página chega aqui, então o trabalho vai para o quadro seguinte.
  var reposAgendado = false;
  function reposicionar() {
    if (reposAgendado) return;
    reposAgendado = true;
    proximoQuadro(function () { reposAgendado = false; posicionar(); });
  }
  function prenderAncoragem() {
    window.addEventListener('resize', reposicionar, true);
    window.addEventListener('scroll', reposicionar, true);
  }
  function soltarAncoragem() {
    window.removeEventListener('resize', reposicionar, true);
    window.removeEventListener('scroll', reposicionar, true);
  }

  function posicionar() {
    if (!pop || !alvo) return;
    var r = alvo.getBoundingClientRect();
    // Select escondido ou sem caixa: não há a que ancorar.
    if (!r.width && !r.height) { fechar(); return; }
    var larg = Math.max(r.width, 220);
    larg = Math.min(larg, Math.max(220, document.documentElement.clientWidth - 16));
    pop.style.width = larg + 'px';

    var esq = Math.min(r.left, document.documentElement.clientWidth - larg - 8);
    pop.style.left = Math.max(8, esq) + 'px';

    var alt = pop.offsetHeight || 240;
    var abaixo = window.innerHeight - r.bottom;
    // Abre para cima quando não cabe embaixo mas cabe em cima.
    if (abaixo < alt + 8 && r.top > abaixo) {
      pop.style.top = Math.max(8, r.top - alt - 4) + 'px';
    } else {
      // O Math.max segura o topo dentro da tela quando a viewport é mais
      // baixa que o painel (celular deitado, janela pequena).
      pop.style.top = Math.max(8, Math.min(r.bottom + 4, window.innerHeight - alt - 8)) + 'px';
    }
  }

  function escolher(op) {
    if (!alvo || !op || op.disabled) return;
    var sel = alvo;                 // `fechar()` zera `alvo`; guarde antes
    var antes = sel.value;
    op.selected = true;
    fechar();
    sel.focus();
    if (sel.value !== antes) {
      // Borbulham porque é assim que os `onchange=` inline das telas
      // (e qualquer listener em ancestral) enxergam a escolha.
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function destacar(i) {
    if (!itensPop.length) return;
    if (ativo >= 0 && itensPop[ativo]) itensPop[ativo].el.classList.remove('sgc-on');
    ativo = Math.max(0, Math.min(i, itensPop.length - 1));
    var it = itensPop[ativo];
    if (!it) return;
    it.el.classList.add('sgc-on');
    // Sem isto o leitor de tela não anuncia o movimento das setas: o foco
    // continua no campo de busca, quem anda é só o destaque visual.
    if (popBusca) popBusca.setAttribute('aria-activedescendant', it.el.id);
    var lista = it.el.parentNode;
    var t = it.el.offsetTop, h = it.el.offsetHeight;
    if (t < lista.scrollTop) lista.scrollTop = t;
    else if (t + h > lista.scrollTop + lista.clientHeight) lista.scrollTop = t + h - lista.clientHeight;
  }

  var MAX_ITENS = 300;   // teto de linhas renderizadas por vez

  // Três listeners por linha custariam 3N registros a cada tecla digitada.
  // Delegando no container são 3 no total, independentemente do tamanho.
  function ligarLista(lista) {
    lista.addEventListener('mousedown', function (ev) {
      if (alvoItem(ev) >= 0) ev.preventDefault();
    });
    lista.addEventListener('click', function (ev) {
      var i = alvoItem(ev);
      if (i >= 0 && itensPop[i]) escolher(itensPop[i].option);
    });
    lista.addEventListener('mousemove', function (ev) {
      var i = alvoItem(ev);
      if (i >= 0 && i !== ativo && itensPop[i]) destacar(i);
    });
  }

  function alvoItem(ev) {
    var el = ev.target;
    while (el && el !== ev.currentTarget && !(el.classList && el.classList.contains('sgc-item'))) {
      el = el.parentNode;
    }
    if (!el || el === ev.currentTarget) return -1;
    var i = el.getAttribute('data-sgc-i');
    return i === null ? -1 : parseInt(i, 10);
  }

  function preencher(lista, filtro) {
    lista.innerHTML = '';
    itensPop = []; ativo = -1;
    var q = norm(filtro || '');
    var grupoAtual = null;
    var achou = false;
    var frag = document.createDocumentFragment();
    var render = 0, cortou = false;

    for (var i = 0; i < alvo.options.length; i++) {
      var op = alvo.options[i];
      if (op.hidden) continue;
      var t = texto(op);
      if (q && norm(t).indexOf(q) === -1 && norm(op.value).indexOf(q) === -1) continue;
      achou = true;
      if (render >= MAX_ITENS) { cortou = true; break; }

      var gp = (op.parentNode && op.parentNode.nodeName === 'OPTGROUP') ? op.parentNode.label : null;
      if (gp && gp !== grupoAtual) {
        var hg = document.createElement('div');
        hg.className = 'sgc-grupo';
        hg.textContent = gp;
        frag.appendChild(hg);
      }
      grupoAtual = gp;

      var off = !!(op.disabled || (op.parentNode && op.parentNode.disabled));
      var el = document.createElement('div');
      el.className = 'sgc-item' + (op.selected ? ' sgc-sel' : '') + (off ? ' sgc-off' : '');
      el.id = 'sgc-op-' + (++seqId);
      el.setAttribute('role', 'option');
      el.setAttribute('aria-selected', op.selected ? 'true' : 'false');
      if (off) el.setAttribute('aria-disabled', 'true');
      el.textContent = t || '\u00a0';
      el.title = t;
      frag.appendChild(el);
      render++;

      if (!off) {
        el.setAttribute('data-sgc-i', String(itensPop.length));
        itensPop.push({ el: el, option: op });
        if (op.selected && ativo < 0) ativo = itensPop.length - 1;
      }
    }

    lista.appendChild(frag);

    if (!achou) {
      var v = document.createElement('div');
      v.className = 'sgc-vazio';
      v.textContent = 'Nenhuma opção encontrada. Ajuste ou apague a busca.';
      lista.appendChild(v);
      if (popBusca) popBusca.removeAttribute('aria-activedescendant');
    } else if (cortou) {
      var c = document.createElement('div');
      c.className = 'sgc-vazio';
      c.textContent = 'Mostrando as ' + MAX_ITENS + ' primeiras opções. Refine a busca para ver as demais.';
      lista.appendChild(c);
    }
    destacar(ativo < 0 ? 0 : ativo);
  }

  function abrir(sel) {
    if (pop && alvo === sel) { fechar(); return; }
    fechar();
    if (!aplicavel(sel) || sel.disabled) return;
    ordenarPreservandoValor(sel);
    alvo = sel;

    pop = document.createElement('div');
    pop.className = 'sgc-pop';

    var idLista = 'sgc-lista-' + (++seqId);
    var busca = null;
    if (sel.options.length >= MIN_BUSCA) {
      busca = document.createElement('input');
      busca.className = 'sgc-busca';
      busca.type = 'text';
      busca.placeholder = 'Pesquisar...';
      busca.setAttribute('aria-label', 'Pesquisar opção');
      // O combobox da ARIA é o campo de busca, e a listbox é a lista de
      // baixo — pendurar `listbox` no painel inteiro deixaria o <input>
      // como filho inválido dela.
      busca.setAttribute('role', 'combobox');
      busca.setAttribute('aria-expanded', 'true');
      busca.setAttribute('aria-controls', idLista);
      busca.setAttribute('aria-autocomplete', 'list');
      pop.appendChild(busca);
      popBusca = busca;
    }

    var lista = document.createElement('div');
    lista.className = 'sgc-lista';
    lista.id = idLista;
    lista.setAttribute('role', 'listbox');
    pop.appendChild(lista);
    document.body.appendChild(pop);
    ligarLista(lista);

    preencher(lista, '');
    sel.setAttribute('aria-expanded', 'true');
    // Antes de `posicionar`, que pode chamar `fechar()` (select sem caixa):
    // registrar depois deixaria o par de listeners órfão para sempre, já que
    // o `fechar()` seguinte sai no `if (!pop) return`.
    prenderAncoragem();
    posicionar();
    if (!pop) return;

    if (busca) {
      // A navegação por teclado fica só no listener de captura do document
      // (abaixo) — registrar aqui também faria cada seta andar duas casas.
      busca.addEventListener('input', function () { preencher(lista, busca.value); });
      busca.focus();
    }
  }

  function navegar(e) {
    if (!pop) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); destacar(ativo + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); destacar(ativo - 1); }
    // Com campo de busca, Home/End pertencem ao texto digitado, não à lista.
    else if (e.key === 'Home' && !popBusca) { e.preventDefault(); destacar(0); }
    else if (e.key === 'End' && !popBusca) { e.preventDefault(); destacar(itensPop.length - 1); }
    else if (e.key === 'Enter') {
      if (itensPop[ativo]) { e.preventDefault(); escolher(itensPop[ativo].option); }
    } else if (e.key === 'Tab') {
      // Confirma e deixa o Tab seguir: a ação padrão roda depois deste
      // handler e parte do <select>, que `escolher` acabou de focar — o
      // foco vai para o campo seguinte num toque só.
      if (itensPop[ativo]) escolher(itensPop[ativo].option); else fechar();
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      var s = alvo; fechar(); if (s) s.focus();
    } else if (!popBusca && e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // Lista curta não tem campo de busca, mas o select nativo tinha
      // type-ahead: digitar "c" pulava para "Cancelado". Preserva isso.
      e.preventDefault();
      window.clearTimeout(tecladoT);
      tecladoT = window.setTimeout(function () { tecladoBuf = ''; }, 900);
      tecladoBuf += norm(e.key);
      var achou = -1;
      for (var i = 0; i < itensPop.length; i++) {
        if (norm(itensPop[i].el.textContent).indexOf(tecladoBuf) === 0) { achou = i; break; }
      }
      // Uma letra repetida percorre as opções que começam com ela.
      if (achou === -1 && tecladoBuf.length > 1
          && tecladoBuf === new Array(tecladoBuf.length + 1).join(tecladoBuf.charAt(0))) {
        tecladoBuf = tecladoBuf.charAt(0);
        for (var j = 1; j <= itensPop.length; j++) {
          var k = (ativo + j) % itensPop.length;
          if (norm(itensPop[k].el.textContent).indexOf(tecladoBuf) === 0) { achou = k; break; }
        }
      }
      if (achou >= 0) destacar(achou);
    }
  }

  // ── Ligações globais ────────────────────────────────────────────────
  // Delegação no document (captura) para pegar também os selects criados
  // depois, sem precisar registrar nada por elemento.
  document.addEventListener('mousedown', function (e) {
    var t = e.target;
    if (pop && (t === pop || (pop.contains && pop.contains(t)))) return;
    var sel = t && t.closest ? t.closest('select') : null;
    if (sel && aplicavel(sel) && !sel.disabled) {
      e.preventDefault();          // segura a lista nativa
      sel.focus();
      abrir(sel);
      return;
    }
    if (pop) fechar();
  }, true);

  document.addEventListener('keydown', function (e) {
    // Com o painel aberto, ele é o dono do teclado. `navegar` só trata as
    // teclas de navegação; letra nenhuma é interceptada, então a digitação
    // segue para o campo de busca normalmente.
    if (pop) { navegar(e); return; }
    var sel = e.target;
    if (!sel || sel.nodeName !== 'SELECT' || !aplicavel(sel) || sel.disabled) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      abrir(sel);
    }
  }, true);

  // Rolagem dentro de container próprio (modal) e perda de foco fecham.
  document.addEventListener('focusin', function (e) {
    if (pop && alvo !== e.target && !pop.contains(e.target)) fechar();
  }, true);

  // ── Ordenação contínua ──────────────────────────────────────────────
  // As telas preenchem quase todos os selects por JS depois do load, então
  // ordenar só uma vez no início não resolveria. Um observer único no
  // documento cobre todos, inclusive os selects criados dinamicamente.
  var pendentes = [];
  var naFila = (typeof Set === 'function') ? new Set() : null;
  var agendado = false;
  // Desanexado do `window` o rAF lança "Illegal invocation" — daí o bind.
  var proximoQuadro = window.requestAnimationFrame
    ? window.requestAnimationFrame.bind(window)
    : function (fn) { return window.setTimeout(fn, 0); };

  function agendar() {
    if (agendado) return;
    agendado = true;
    proximoQuadro(function () {
      agendado = false;
      var lote = pendentes;
      pendentes = [];
      if (naFila) naFila.clear();
      for (var i = 0; i < lote.length; i++) ordenarPreservandoValor(lote[i]);
    });
  }

  // Filtra AQUI, e não no rAF: no Editor de Formulários e na Implantação IA
  // o #formCanvas é refeito por innerHTML a cada tecla, e todos os selects
  // dele são fora de escopo. Sem este teste a fila encheria a cada tecla só
  // para ser descartada no quadro seguinte. O Set evita o indexOf O(n²).
  function enfileirar(sel) {
    if (!sel || !aplicavel(sel)) return;
    if (naFila) {
      if (naFila.has(sel)) return;
      naFila.add(sel);
    } else if (pendentes.indexOf(sel) !== -1) return;
    pendentes.push(sel);
    agendar();
  }

  function observar() {
    if (!window.MutationObserver) return;
    new MutationObserver(function (muts) {
      // Não há `if (ordenando) return` aqui de propósito: o callback é
      // assíncrono, então isso nunca pegaria as mutações da ordenação — só
      // descartaria lotes legítimos que caíssem no mesmo instante.
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        var alvoM = m.target;
        if (alvoM && alvoM.nodeName === 'OPTGROUP') alvoM = alvoM.parentNode;
        if (alvoM && alvoM.nodeName === 'SELECT') { enfileirar(alvoM); continue; }
        for (var a = 0; a < m.addedNodes.length; a++) {
          var nd = m.addedNodes[a];
          if (!nd || nd.nodeType !== 1) continue;
          if (nd.nodeName === 'SELECT') enfileirar(nd);
          else if (nd.querySelectorAll) {
            var dentro = nd.querySelectorAll('select');
            for (var d = 0; d < dentro.length; d++) enfileirar(dentro[d]);
          }
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  function iniciar() {
    estilos();
    ordenarTodos(document);
    observar();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

  // Escotilha para a tela reordenar na mão logo após popular um select.
  window.sigaComboOrdenar = function (sel) {
    if (typeof sel === 'string') sel = document.getElementById(sel);
    if (sel) ordenarPreservandoValor(sel); else ordenarTodos(document);
  };
})();
