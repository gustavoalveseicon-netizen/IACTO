/* ══════════════════════════════════════════════════════════
   MOTOR DE FÓRMULAS DOS CAMPOS CALCULADOS DO ACTO

   Arquivo próprio, sem DOM, para dois consumidores que não podem divergir: a
   tela de Operação (que recalcula enquanto o operador digita) e o modo de
   depuração (que roda uma fórmula de cada vez com valores editados). Carrega
   no navegador como `window.SigaFormulas` e em Node via `require`, que é como
   os testes o exercitam sem montar tela.

   `propriedade.formula` estava sendo lido e jogado fora: `propsCampo()` só era
   consultado para `invisivel`. Dos 1.943 campos que os bundles em cache
   descrevem, **97 têm fórmula** — e todos ficavam em branco na tela. É o que
   deixava a idade, a contagem de membros e a renda per capita vazias mesmo com
   a composição familiar preenchida.

   O ACTO tem três dialetos na mesma propriedade (`calculaValorVariosCampos` no
   bundle dele). Implementamos os três:

   - `FRM<expressão>` — JavaScript, com `{id}` trocado pelo valor do campo.
     Ex.: `FRM{841135}>0?'3':'2'`.
   - `mask: maskdiffdate` — diferença entre duas datas, formatada por
     `propriedade.formato` (1=dias … 7=anos, meses e dias). É o `{HOJE}-{id}`
     que calcula idade, o caso de longe mais comum (48 dos 97).
   - `mask: maskConcatenar` — junta os pedaços como texto, ignorando operador.
   - qualquer outra — aritmética sobre os valores, campo vazio valendo 0.

   Referência ausente vale 0 (e '' na concatenação), como no ACTO: fórmula que
   aponta para campo escondido por regra não deve travar a conta.

   **De onde vêm os valores.** O motor não lê campo nenhum: quem chama passa
   `valorDe(ref)`, que devolve o texto do campo `ref` como a fórmula deve vê-lo
   (data em dd/mm/aaaa, checkbox em '1'/'0', '' para campo oculto por regra).
   Na Operação ele lê o DOM; na depuração, a tabela de valores editados.
   ══════════════════════════════════════════════════════════ */
(function (raiz, fabrica) {
  const api = fabrica();
  // A depuração recria o motor dentro de um Worker isolado (fórmula com laço
  // sem fim não pode travar a tela que serve para achá-la): precisa da fonte.
  Object.defineProperty(api, 'fonteDoMotor', { value: () => `(${String(fabrica)})()` });
  // Depuração e Operação (modo portal) avaliam a conta crua no mesmo executor.
  Object.defineProperty(api, 'criarAvaliador', { value: (doc, win) => criarAvaliador(api, doc, win) });
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.SigaFormulas = api;

  /* O ACTO e o portal avaliam a conta com os valores crus dentro; aqui ela roda
     isolada: iframe sem origem (sandbox só com scripts: não alcança a página,
     os cookies nem a sessão) e, dentro dele, um Worker com o motor, encerrado
     se passar do tempo — um laço sem fim não trava a tela. A resposta é só dado.
     Fica fora da fábrica: não entra na fonte que vai para o Worker. */
  function criarAvaliador(motor, document, window) {
    const LIMITE_MS = 1500;
    const ESPERA_MS = 3000;
    const MAX_TEXTO = 2000;
    let frame = null;
    let pronto = null;
    let seq = 0;
    let ouvindo = false;
    const pendentes = new Map();

    // Montado na primeira avaliação: sem o motor carregado, a tela ainda abre.
    function documentoIsolado() {
      const fonteWorker = `'use strict';
const MOTOR = ${motor.fonteDoMotor()};
const MAX = ${MAX_TEXTO};
// Texto gigante ('a'.repeat(2**28)) travaria a aba na cópia e no desenho: corta aqui.
const curto = (x) => JSON.parse(JSON.stringify(x, (k, v) => (typeof v === 'string' && v.length > MAX ? v.slice(0, MAX) + '… (cortado)' : v)));
onmessage = (e) => {
  const d = e.data || {};
  let r;
  try {
    r = MOTOR.descreverValor((0, eval)(String(d.expr)));
    r = curto(r);
  } catch (x) { r = curto({ ok: false, erro: (x && x.name ? x.name + ': ' : '') + (x && x.message || String(x)) }); }
  postMessage(r);
};`;
      // CSP: o Worker herda e fica sem rede (connect-src cai em 'none').
      return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; worker-src blob: data:"><script>
const FONTE = ${JSON.stringify(fonteWorker).replace(/</g, '\\u003c')};
let url = null;
try { url = URL.createObjectURL(new Blob([FONTE], { type: 'text/javascript' })); } catch (e) { url = null; }
const responder = (id, resp) => parent.postMessage({ id, resp }, '*');
onmessage = (ev) => {
  if (ev.source !== parent) return;
  const { id, pedido, limite } = ev.data || {};
  let w = null;
  for (const src of [url, 'data:text/javascript,' + encodeURIComponent(FONTE)]) {
    if (!src) continue;
    try { w = new Worker(src); break; } catch (e) { w = null; }
  }
  if (!w) return responder(id, { ok: false, infra: true, erro: 'o navegador não permitiu criar o executor da fórmula' });
  const t = setTimeout(() => { w.terminate(); responder(id, { ok: false, tempoEsgotado: true, erro: 'tempo esgotado' }); }, limite);
  w.onmessage = (m) => { clearTimeout(t); w.terminate(); responder(id, m.data); };
  w.onerror = (er) => { er.preventDefault(); clearTimeout(t); w.terminate(); responder(id, { ok: false, infra: true, erro: er.message || 'o executor da fórmula falhou' }); };
  w.postMessage(pedido);
};
parent.postMessage({ pronto: true }, '*');
<\/script>`;
    }

    function aoReceber(ev) {
      if (!frame || ev.source !== frame.contentWindow) return;
      const d = ev.data;
      if (d && d.pronto) { pronto?.liberar(); return; }
      const p = d && pendentes.get(d.id);
      if (!p) return;
      pendentes.delete(d.id);
      clearTimeout(p.t);
      const r = d.resp || {};
      // Só os campos esperados, com tipo conferido e tamanho limitado: nada do que vem dali é executado.
      if (r.ok !== true) {
        p.resolve({ ok: false, erro: texto(r.erro) || 'o executor da fórmula falhou', tempoEsgotado: !!r.tempoEsgotado, infra: !!r.infra });
      } else {
        p.resolve({ ok: true, tipo: String(r.tipo).slice(0, 20), texto: texto(r.texto) ?? '', numero: typeof r.numero === 'number' ? r.numero : null });
      }
    }

    const texto = (v) => (v === null || v === undefined ? null : String(v).slice(0, MAX_TEXTO + 20));
    function descartar() {
      frame?.remove();
      frame = null;
      pronto = null;
    }

    function preparar() {
      if (pronto) return pronto.promessa;
      if (!ouvindo) { window.addEventListener('message', aoReceber); ouvindo = true; }
      frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('aria-hidden', 'true');
      frame.setAttribute('tabindex', '-1');
      frame.title = 'executor isolado de fórmulas';
      frame.hidden = true;
      let liberar;
      let falhar;
      const promessa = new Promise((ok, erro) => { liberar = ok; falhar = erro; });
      const t = setTimeout(() => { descartar(); falhar(new Error('o executor da fórmula não iniciou')); }, ESPERA_MS);
      pronto = { promessa, liberar: () => { clearTimeout(t); liberar(); } };
      frame.srcdoc = documentoIsolado();
      document.body.append(frame);
      return promessa;
    }

    async function enviar(pedido) {
      await preparar();
      // Outro pedido pode ter descartado o iframe enquanto este esperava.
      if (!frame) return { ok: false, infra: true, erro: 'o executor da fórmula foi reiniciado' };
      const id = ++seq;
      return new Promise((resolve) => {
        const t = setTimeout(() => {
          pendentes.delete(id);
          // Sem resposta nem do tempo-limite do Worker: o iframe travou. Recomeça.
          descartar();
          resolve({ ok: false, infra: true, erro: 'o executor da fórmula não respondeu' });
        }, ESPERA_MS);
        pendentes.set(id, { resolve, t });
        frame.contentWindow.postMessage({ id, pedido, limite: LIMITE_MS }, '*');
      });
    }

    // Um pedido por vez: o descarte por tempo de um não derruba o outro no meio.
    let fila = Promise.resolve();
    function pedir(pedido) {
      const r = fila.then(() => enviar(pedido));
      fila = r.catch(() => {});
      return r;
    }

    /** A conta montada → `{ok, tipo, texto, numero}`. */
    const avaliar = (expr) => pedir({ expr: String(expr) });
    return { avaliar };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /** `campo.propriedade` como objeto. Vem como string JSON ou objeto, e **às
   *  vezes como array** (critérios de data): esse formato devolve `{}` de
   *  propósito — quem precisa dos critérios lê o array diretamente. */
  function propsCampo(c) {
    if (!c || !c.propriedade) return {};
    try {
      const p = typeof c.propriedade === 'string' ? JSON.parse(c.propriedade) : c.propriedade;
      return (p && typeof p === 'object' && !Array.isArray(p)) ? p : {};
    } catch { return {}; }
  }

  /** Varre o bundle e devolve as fórmulas, o índice de campos por código
   *  (principal e de subformulário) e, em `subPorCc`, o subformulário de cada
   *  campo de linha — chave em texto, que é como a fórmula escreve o código. */
  function indexarFormulas(bundle) {
    const formulas = [];          // {cc, codSub, codCampo, formula, mask, formato, considerarInicio}
    const campoPorCc = new Map(); // codFormularioCampo → campo
    const subPorCc = new Map();   // '<codFormularioCampo>' → codSub

    const varrer = (campos, codSub) => {
      for (const c of campos || []) {
        if (c?.codFormularioCampo == null) continue;
        campoPorCc.set(c.codFormularioCampo, c);
        if (codSub != null) subPorCc.set(String(c.codFormularioCampo), codSub);
        const p = propsCampo(c);
        if (!p.formula) continue;
        formulas.push({
          cc: c.codFormularioCampo,
          codSub,
          // O tipo do campo muda o dialeto no ACTO: COMBOBOX e RADIO com fórmula
          // não fazem conta, só trocam os {campos} pelo texto.
          codCampo: Number(c.codCampo) || 0,
          formula: String(p.formula),
          mask: String(c.mask || ''),
          formato: Number(p.formato ?? c.formato ?? 0),
          considerarInicio: !!p.considerarDataInicio,
        });
      }
    };

    varrer(bundle?.campos, null);
    for (const [codSub, sub] of Object.entries(bundle?.subformularios || {})) {
      varrer(sub?.campos, Number(codSub));
    }
    return { formulas, campoPorCc, subPorCc };
  }

  /** Número a partir do que o campo mostra. `maskmoney` escreve "1.234,56", que
   *  `Number()` lê como NaN — e um NaN no meio da soma zera a linha inteira. */
  function numeroDeCampo(v) {
    const s = String(v ?? '').trim();
    if (!s) return 0;
    const limpo = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)
      ? s.replace(/\./g, '').replace(',', '.')       // 1.234,56
      : s.replace(',', '.');                         // 1234,56
    const n = Number(limpo);
    return Number.isFinite(n) ? n : 0;
  }

  /** Higieniza um valor antes de ele virar **código** dentro de uma expressão.
   *
   *  A fórmula vem do catálogo (quem a escreve é o administrador no ACTO), mas os
   *  valores interpolados vêm do cidadão e da integração. O ACTO concatena tudo
   *  cru e passa para `eval`; aqui um nome com aspa ou parêntese não vira código.
   *  Sobram letras, números e a pontuação que aparece em CPF, data e dinheiro. */
  const seguroParaExpr = (v) => String(v ?? '').replace(/[^\p{L}\p{N} .,:/@_-]/gu, '');

  /** Percorre a fórmula devolvendo `{ref}` e operadores na ordem. */
  function* pedacosFormula(formula) {
    const re = /\{([^}]*)\}|([-+*/()])/g;
    let m;
    while ((m = re.exec(formula)) !== null) {
      if (m[1] !== undefined) yield { ref: m[1].trim() };
      else yield { op: m[2] };
    }
  }

  /** Data **local** em dd/mm/aaaa: `toISOString()` é UTC e, das 21h à
   *  meia-noite em Brasília, devolveria o dia seguinte — a idade de quem faz
   *  aniversário amanhã já apareceria somada. */
  function dataLocal(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
  }

  /** `{T}` e `{S<índices>}` não são campo: marcam a fórmula para somar o campo
   *  de subformulário em **todas** as linhas (ou nas dos subformulários
   *  listados). Tratá-los como campo fazia `{858675}{T}` virar `(x)(0)` —
   *  TypeError, campo em branco — e a análise acusar "{T} inexistente". */
  function tipoRef(ref) {
    const R = ref.toUpperCase();
    if (R === 'HOJE') return 'HOJE';
    if (R.startsWith('CTE')) return 'CTE';
    if (ref === 'T') return 'TOTAL';
    if (/^S[\d,]+$/.test(ref)) return 'SUBTOTAL';
    return 'campo';
  }
  const ehTotal = (tipo) => tipo === 'TOTAL' || tipo === 'SUBTOTAL';

  /** Resolve uma referência: `{HOJE}`, `{CTE<valor>}` ou `{<codFormularioCampo>}`. */
  function resolverRef(ref, valorDe, agora) {
    const tipo = tipoRef(ref);
    if (tipo === 'HOJE') return dataLocal(agora || new Date());
    if (tipo === 'CTE') return ref.slice(3);
    if (ehTotal(tipo)) return '';
    const v = valorDe(ref);
    return v == null ? '' : String(v);
  }

  // Compilar é caro; avaliar não é. Sem cache, cada passada de recálculo
  // recompilava a mesma expressão para cada linha do subformulário — e o recálculo
  // roda a cada quadro em que o operador digita. A chave é a expressão **já com os
  // valores dentro**, então linhas com o mesmo valor reaproveitam a compilação e
  // duas linhas diferentes não se confundem.
  const exprCompiladas = new Map();
  const MAX_EXPR_CACHE = 500;

  function avaliarExpressao(expr) {
    // `new Function` e não `eval`: mesma semântica de expressão, sem enxergar o
    // escopo léxico deste arquivo. O `try` fica com quem chama.
    let fn = exprCompiladas.get(expr);
    if (!fn) {
      fn = Function('"use strict"; return (' + expr + ');');
      // Teto simples: o formulário troca de serviço sem recarregar a página, e um
      // Map sem limite guardaria a expressão de todos os catálogos já abertos.
      if (exprCompiladas.size >= MAX_EXPR_CACHE) exprCompiladas.clear();
      exprCompiladas.set(expr, fn);
    }
    return fn();
  }

  /** Diferença entre duas datas dd/mm/aaaa, no formato que o campo pede. */
  function calcularDiffDatas(maior, menor, formato, considerarInicio) {
    const parse = (s) => {
      const m = String(s).match(/(\d{2})\/(\d{2})\/(\d{4})/);
      return m ? new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : null;
    };
    const a = parse(maior);
    const b = parse(menor);
    if (!a || !b) return null;

    const DIA = 86400000;
    const extra = considerarInicio ? 1 : 0;
    const dias = Math.floor((a - b) / DIA);
    if (dias < 0) return '0';

    let anos = a.getFullYear() - b.getFullYear();
    let meses = a.getMonth() - b.getMonth();
    let d = a.getDate() - b.getDate();
    if (d < 0) { meses -= 1; d += new Date(a.getFullYear(), a.getMonth(), 0).getDate(); }
    if (meses < 0) { meses += 12; anos -= 1; }
    d += extra;

    switch (formato) {
      case 1: return `${dias + extra} dia(s)`;
      case 2: return `${anos * 12 + meses} mes(es)`;
      case 3: return `${anos * 12 + meses} mes(es), ${d} dia(s)`;
      case 4: return `${anos} ano(s)`;
      case 5: return `${anos} ano(s), ${d} dia(s)`;
      case 6: return `${anos} ano(s), ${meses} mes(es)`;
      case 7: return `${anos} ano(s), ${meses} mes(es), ${d} dia(s)`;
      default: return String(dias + extra);
    }
  }

  const ehEscolha = (f) => Number(f.codCampo) === 5 || Number(f.codCampo) === 7;

  /** O dialeto **do SIGA**. Difere do ACTO num ponto, de propósito: COMBOBOX e
   *  RADIO com `FRM` aqui são executados (e o resultado escolhe a opção); o
   *  ACTO não executa FRM nesses campos. A depuração mostra os dois lados. */
  function dialetoDe(f) {
    if (f.formula.slice(0, 3).toUpperCase() === 'FRM') return 'FRM';
    if (ehEscolha(f)) return 'combo';
    if (f.mask === 'maskdiffdate') return 'diffdate';
    if (f.mask === 'maskConcatenar') return 'concat';
    return 'aritmetica';
  }

  /** Calcula uma fórmula e conta **como** chegou ao resultado.
   *
   *  É o que a depuração mostra: cada referência com o valor lido (`bruto`) e o
   *  que de fato entrou na conta (`usado`), a expressão final avaliada, e o
   *  motivo quando não sai resultado. `erro` é exceção (fórmula malformada,
   *  referência a variável inexistente); `motivo` é "não deu para calcular" sem
   *  exceção (data inválida, NaN, expressão vazia).
   *
   *  `opcoes.agora` fixa o `{HOJE}` — o teste e a simulação precisam de data
   *  reproduzível. `opcoes.valoresLinhas(ref)` devolve o valor do campo em
   *  cada linha do subformulário (ou `null` se `ref` não é campo de linha); só
   *  é consultado quando a fórmula tem `{T}`/`{S…}`. */
  function calcularFormulaDetalhado(f, valorDe, opcoes = {}) {
    const agora = opcoes.agora;
    const dialeto = dialetoDe(f);
    const refs = [];
    const ler = (ref) => {
      const bruto = resolverRef(ref, valorDe, agora);
      const item = { ref, tipo: tipoRef(ref), bruto, usado: bruto };
      refs.push(item);
      return item;
    };
    const saida = (resultado, extra = {}) =>
      ({ dialeto, formula: f.formula, refs, expr: null, resultado, erro: null, motivo: null, ...extra });

    let expr = null;
    try {
      if (dialeto === 'FRM') {
        const corpo = f.formula.slice(3);
        expr = corpo;
        for (const p of pedacosFormula(corpo)) {
          if (!p.ref) continue;
          const it = ler(p.ref);
          it.usado = seguroParaExpr(it.bruto) || '0';
          expr = expr.split(`{${p.ref}}`).join(it.usado);
        }
        const r = avaliarExpressao(expr);
        return (r === undefined || r === null)
          ? saida(null, { expr, motivo: `a expressão resultou em ${r}` })
          : saida(String(r), { expr });
      }

      if (dialeto === 'diffdate') {
        // As datas vêm como dd/mm/aaaa, então o `-` que sobra entre elas é o
        // operador da fórmula — nunca um separador interno da data.
        const partes = [];
        let atual = '';
        for (const p of pedacosFormula(f.formula)) {
          if (p.op === '-') { partes.push(atual); atual = ''; continue; }
          if (p.ref) atual += ler(p.ref).bruto;
        }
        partes.push(atual);
        expr = partes.join(' - ');
        if (partes.length < 2) return saida(null, { expr, motivo: 'a fórmula não tem duas datas separadas por "-"' });
        const r = calcularDiffDatas(partes[0], partes[1], f.formato, f.considerarInicio);
        return r === null
          ? saida(null, { expr, motivo: 'data vazia ou fora do formato dd/mm/aaaa' })
          : saida(r, { expr });
      }

      if (dialeto === 'concat') {
        let s = '';
        for (const p of pedacosFormula(f.formula)) {
          if (p.ref) s += ler(p.ref).bruto;
        }
        return saida(s, { expr: s });
      }

      if (dialeto === 'combo') {
        // Como o ACTO: cada {campo} vira o texto do campo, e o texto resultante
        // é o valor da opção. Não há conta — fazer conta zerava todo valor que
        // não fosse número ("S" virava 0 e nenhuma opção casava).
        let s = f.formula;
        for (const p of pedacosFormula(f.formula)) {
          if (!p.ref || tipoRef(p.ref) !== 'campo') continue;
          s = s.split(`{${p.ref}}`).join(ler(p.ref).bruto);
        }
        return saida(s, { expr: s });
      }

      const pedacos = [...pedacosFormula(f.formula)];
      const totaliza = pedacos.some((p) => p.ref && ehTotal(tipoRef(p.ref)));
      expr = '';
      let ultimoFoiOperador = false;
      for (const p of pedacos) {
        if (p.op) { expr += p.op; ultimoFoiOperador = true; continue; }
        const tipo = tipoRef(p.ref);
        if (ehTotal(tipo)) {
          // O marcador não soma nada; depois de operador vale 0, como no ACTO,
          // para `{a}+{T}` não terminar em "+".
          refs.push({ ref: p.ref, tipo, bruto: '', usado: '' });
          if (ultimoFoiOperador) expr += '(0)';
          ultimoFoiOperador = false;
          continue;
        }
        ultimoFoiOperador = false;
        const linhas = totaliza && tipo === 'campo' && opcoes.valoresLinhas
          ? opcoes.valoresLinhas(p.ref) : null;
        if (Array.isArray(linhas)) {
          const nums = linhas.map(numeroDeCampo);
          refs.push({ ref: p.ref, tipo, bruto: linhas.map((v) => String(v ?? '')).join(' | '),
            usado: nums.length ? nums.join('+') : '0', linhas: linhas.length });
          expr += `(${nums.length ? nums.join('+') : 0})`;
          continue;
        }
        const it = ler(p.ref);
        const n = numeroDeCampo(it.bruto);
        it.usado = String(n);
        expr += `(${n})`;
      }
      if (!expr.trim()) return saida(null, { expr, motivo: 'a fórmula não tem referência nem operador' });
      const r = avaliarExpressao(expr);
      return Number.isFinite(r)
        ? saida(String(r), { expr })
        : saida(null, { expr, motivo: `a conta resultou em ${r}` });
    } catch (e) {
      // Fórmula malformada no catálogo não pode derrubar o formulário: quem
      // chama recebe `resultado: null` e o motivo, e o campo fica como está.
      return saida(null, { expr, erro: `${e?.name || 'Error'}: ${e?.message || e}` });
    }
  }

  /** O valor calculado de um campo, ou `null` quando não dá para calcular. */
  function calcularFormula(f, valorDe, opcoes) {
    return calcularFormulaDetalhado(f, valorDe, opcoes).resultado;
  }

  /** Códigos de campo que a fórmula lê (sem `HOJE`/`CTE`), na ordem, sem repetir. */
  function referenciasDe(f) {
    const vistos = new Set();
    for (const p of pedacosFormula(f.formula)) {
      if (p.ref && tipoRef(p.ref) === 'campo') vistos.add(p.ref);
    }
    return [...vistos];
  }

  /* ══════════════════════════════════════════════════════════
     O ACTO COMO ELE É — "modo ACTO cru" da depuração

     Reprodução de `calculaValorVariosCampos` / `calculaDiferencaDatas` do
     bundle público do ACTO (app172.js), ramo por ramo, **inclusive os
     defeitos**: valor cru sem higienizar, cada algarismo fora de {} tratado
     como código de campo, `{a}/100` virando `(a)/0`, negativo zerado quando a
     máscara não tem "neg", erro engolido em silêncio. O SIGA corrige vários
     desses pontos; a depuração mostra os dois lados para achar a diferença.

     Nada aqui executa a expressão. `simularActo` só **monta** o que o ACTO
     passaria ao `eval`; quem avalia é o sandbox da tela (iframe sem origem +
     Worker com tempo-limite), porque a expressão leva valor cru e pode ter
     laço sem fim. `finalizarActo` aplica o pós-processamento do ACTO à
     resposta (`descreverValor`).

     Premissa da simulação: o recálculo parte de um campo **do mesmo lugar** da
     fórmula — do principal para fórmula do principal, da mesma linha para
     fórmula de subformulário. É o caso normal; as outras origens viram aviso
     na análise estática (`sub-sem-total`, `sub-le-principal`).
     ══════════════════════════════════════════════════════════ */
  const LIDOS_NO_PRINCIPAL = new Set([2, 3, 4, 5, 7, 9]); // TEXTO, ÁREA, CHECKBOX, RADIO, COMBO, DATA
  const MASK_ZEROS_ESQ = new Set(['maskmoney', 'numberneg', 'maskdecimal', 'masknumber', 'moneyneg']);
  const MASK_COM_MASCARA = new Set(['maskcnpj', 'maskcpf', 'maskcep', 'maskphone', 'maskphonecel']);
  const OPERADOR_ACTO = new Set(['+', '-', '*', '/', '(', ')']);

  /** A tokenização do ACTO, copiada: tira espaços e quebra **cada caractere**
   *  fora de {} num pedaço — `{11}/100` vira `11 / 1 0 0`. */
  function tokensActo(formula) {
    return String(formula).split(' ').join('').split(/(?![^{]*\})/).filter(Boolean)
      .map((i) => i.replace('{', '').replace('}', ''));
  }

  /** Conteúdo cru de cada `{...}`, sem aparar: FRM e combo do ACTO trocam
   *  `'{' + código + '}'` literal, então `{ 12 }` não é trocado. */
  function refsBrutas(formula) {
    return [...new Set([...String(formula).matchAll(/\{([^}]*)\}/g)].map((m) => m[1]))];
  }

  const semMascara = (v) => (v == null ? v : String(v).replace(/\D/g, ''));
  const tiraZerosEsq = (v) => String(v).replace(/^0+(?=\d)/, '') || '0';
  const dataSemSeparador = (v) => String(v).replaceAll('/', '').replaceAll(' ', '').replaceAll(':', '');
  const p2 = (n) => String(n).padStart(2, '0');
  const dataHoraCompacta = (d) => `${p2(d.getDate())}${p2(d.getMonth() + 1)}${d.getFullYear()}${p2(d.getHours())}${p2(d.getMinutes())}`;

  // Datas do ACTO em UTC: `moment` conta dias de calendário, e UTC não tem
  // horário de verão para comer uma hora e arredondar o dia para baixo.
  function dataUtc(a, m, d) {
    const x = new Date(Date.UTC(2000, 0, 1));
    x.setUTCFullYear(a, m, d);
    return x;
  }
  const diasNoMes = (a, m) => dataUtc(a, m + 1, 0).getUTCDate();
  function somarMeses(dt, n) {
    const total = dt.getUTCFullYear() * 12 + dt.getUTCMonth() + n;
    const a = Math.floor(total / 12);
    const m = total - a * 12;
    return dataUtc(a, m, Math.min(dt.getUTCDate(), diasNoMes(a, m)));
  }
  const absFloor = (n) => (n < 0 ? (Math.ceil(n) || 0) : Math.floor(n));
  // `monthDiff` do moment: meses inteiros mais a fração até a âncora.
  function diffMesesFracao(a, b) {
    if (a.getUTCDate() < b.getUTCDate()) return -diffMesesFracao(b, a);
    const inteiro = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    const ancora = somarMeses(a, inteiro);
    let ajuste;
    if (b - ancora < 0) ajuste = (b - ancora) / (ancora - somarMeses(a, inteiro - 1));
    else ajuste = (b - ancora) / (somarMeses(a, inteiro + 1) - ancora);
    return -(inteiro + ajuste) || 0;
  }
  const diffDias = (a, b) => absFloor((a - b) / 864e5);
  const diffMeses = (a, b) => absFloor(diffMesesFracao(a, b));
  const diffAnos = (a, b) => absFloor(diffMesesFracao(a, b) / 12);

  /** `moment(s, 'DD/MM/YYYY')` não estrito: acha cada pedaço onde estiver
   *  (por isso "(01/01/1990)" funciona), completa com hoje o que falta à
   *  esquerda e recusa dia/mês fora da faixa. `null` = data inválida. */
  function dataActo(s, agora) {
    let resto = String(s ?? '');
    const pegar = (re) => {
      const m = resto.match(re);
      if (!m) return null;
      resto = resto.slice(m.index + m[0].length);
      return m[0];
    };
    const dd = pegar(/\d\d?/); pegar(/\//);
    const mm = pegar(/\d\d?/); pegar(/\//);
    const aa = pegar(/\d{1,4}/);
    if (dd == null && mm == null && aa == null) return null;
    const hoje = agora || new Date();
    const v = [
      aa == null ? null : (aa.length === 2 ? Number(aa) + (Number(aa) > 68 ? 1900 : 2000) : Number(aa)),
      mm == null ? null : Number(mm) - 1,
      dd == null ? null : Number(dd),
    ];
    const atual = [hoje.getFullYear(), hoje.getMonth(), hoje.getDate()];
    let i = 0;
    for (; i < 3 && v[i] == null; i++) v[i] = atual[i];
    for (; i < 3; i++) if (v[i] == null) v[i] = i === 2 ? 1 : 0;
    const [a, m, d] = v;
    if (m < 0 || m > 11 || d < 1 || d > diasNoMes(a, m)) return null;
    return dataUtc(a, m, d);
  }

  /** `calculaDiferencaDatas` do ACTO. Devolve `{resultado}` ou `{mantem, motivo}`
   *  — "mantém" é o ACTO sair sem tocar no campo, que fica com o valor velho. */
  function diferencaDatasActo(op, opArr, formato, considerarInicio, agora) {
    const dt = op.split('-');
    if (!formato) return { mantem: true, motivo: 'o campo não tem formato de diferença de datas: o ACTO não mexe nele' };
    const maior = dataActo(dt[0], agora);
    let menor = dataActo(dt[1], agora);
    const cons = considerarInicio && menor ? 1 : 0;
    const dif = maior && menor ? diffDias(maior, menor) : NaN;
    if (dif >= 0 && opArr[1] === '-') {
      let anos = '';
      let meses = '';
      let dias = '';
      if (formato !== 1 && formato !== 2 && formato !== 4) {
        anos = diffAnos(maior, menor);
        meses = diffMeses(maior, menor) - anos * 12;
        menor = somarMeses(somarMeses(menor, anos * 12), meses);
        dias = diffDias(maior, menor) + cons;
      }
      switch (formato) {
        case 1: return { resultado: `${dif + cons} dia(s)` };
        case 2: return { resultado: `${diffMeses(maior, menor)} mes(es)` };
        case 3: {
          menor = dataActo(dt[1], agora);
          meses = diffMeses(maior, menor);
          menor = somarMeses(somarMeses(menor, anos * 12), meses - anos * 12);
          return { resultado: `${meses} mes(es), ${diffDias(maior, menor) + cons} dia(s)` };
        }
        case 4: return { resultado: `${diffAnos(maior, menor)} ano(s)` };
        case 5: {
          menor = somarMeses(dataActo(dt[1], agora), anos * 12);
          return { resultado: `${anos} ano(s), ${diffDias(maior, menor) + cons} dia(s)` };
        }
        case 6: return { resultado: `${anos} ano(s), ${meses} mes(es)` };
        case 7: return { resultado: `${anos} ano(s), ${meses} mes(es), ${dias} dia(s)` };
        default: return { mantem: true, motivo: `formato ${formato} desconhecido: o ACTO não mexe no campo` };
      }
    }
    if (dif < 0) return { resultado: '0' };
    if (dif >= 0) return { mantem: true, motivo: 'o segundo pedaço da fórmula não é "-": o ACTO não calcula' };
    return { mantem: true, motivo: 'data vazia ou inválida: o ACTO não mexe no campo, que fica com o valor que já tinha' };
  }

  /** Monta o que o ACTO calcularia para a fórmula `f` (um item de
   *  `indexarFormulas`/`analisarFormulas`).
   *
   *  `ctx.campoDe(ref)` → `{codCampo, mask, codSub}` do campo, ou `null` se não
   *  existe; `ctx.valorDe(ref)` → valor **como o ACTO guarda** (`null` = sem
   *  valor ou oculto); `ctx.valoresLinhas(ref)` → valores em todas as linhas,
   *  para `{T}`/`{S…}`; `ctx.agora` fixa o `{HOJE}`.
   *
   *  Devolve `{dialeto, tokens, expr, precisaAvaliar, resultado, mantem,
   *  motivo, leituras}`. Com `precisaAvaliar`, `expr` vai para o sandbox e a
   *  resposta passa por `finalizarActo`. */
  function simularActo(f, ctx = {}) {
    const campoDe = ctx.campoDe || (() => null);
    const valorDe = ctx.valorDe || (() => null);
    const agora = ctx.agora || new Date();
    const noSub = f.codSub != null;
    const mask = String(f.mask || '');
    const leituras = [];
    const base = { dialeto: null, tokens: null, expr: null, precisaAvaliar: false,
      resultado: undefined, mantem: false, motivo: null, erro: null, leituras, mask };
    const tem = (v) => v !== null && v !== undefined;
    const codCampoAlvo = Number(f.codCampo) || 0;

    if (codCampoAlvo === 10) {
      return { ...base, dialeto: 'link', mantem: true,
        motivo: 'em HIPERLINK a fórmula só troca o texto do título; o valor não muda' };
    }

    if (codCampoAlvo === 5 || codCampoAlvo === 7) {
      let s = f.formula;
      for (const ref of refsBrutas(f.formula)) {
        const c = campoDe(ref);
        if (!c) { leituras.push({ ref, entrou: `{${ref}}`, nota: 'não é campo do formulário: fica escrito no texto' }); continue; }
        if (c.codSub != null && !noSub) {
          leituras.push({ ref, entrou: `{${ref}}`, nota: 'campo de subformulário: a fórmula do principal não o troca' });
          continue;
        }
        const v = valorDe(ref);
        const t = c.codSub != null ? String(v ?? '') : (v ? String(v) : '');
        s = s.split(`{${ref}}`).join(t);
        leituras.push({ ref, entrou: t, nota: t ? null : 'vazio: entra texto vazio' });
      }
      return { ...base, dialeto: 'combo', expr: s, resultado: s,
        motivo: 'campo de escolha: o ACTO não calcula, grava este texto como valor' };
    }

    if (f.formula.substring(0, 3) === 'FRM') {
      let frm = f.formula.substring(3);
      for (const ref of refsBrutas(frm)) {
        const c = campoDe(ref);
        if (!c) { leituras.push({ ref, entrou: `{${ref}}`, nota: 'não é campo do formulário: o ACTO deixa o texto como está' }); continue; }
        if (c.codSub != null && !noSub) {
          leituras.push({ ref, entrou: `{${ref}}`, nota: 'campo de subformulário: o FRM do principal não o troca' });
          continue;
        }
        const v = valorDe(ref);
        const t = v ? String(v) : '0';
        frm = frm.split(`{${ref}}`).join(t);
        leituras.push({ ref, entrou: t, nota: v ? null : 'vazio: entra 0' });
      }
      return { ...base, dialeto: 'FRM', expr: frm, precisaAvaliar: true };
    }

    const concat = mask === 'maskConcatenar';
    const opArr = tokensActo(f.formula);
    let totaliza = false;
    let subtotaliza = false;
    for (const itm of opArr) {
      if (itm === 'T') totaliza = true;
      else if (itm.startsWith('S')) subtotaliza = true;
    }
    let op = '';
    let ultimoFoiOperador = false;
    for (const itm of opArr) {
      if (OPERADOR_ACTO.has(itm)) {
        if (!concat) op += itm;
        ultimoFoiOperador = true;
        continue;
      }
      if (itm.substring(0, 3) === 'CTE') { op += itm.substring(3); ultimoFoiOperador = false; continue; }
      if (itm.toUpperCase() === 'HOJE') {
        op += concat ? dataHoraCompacta(agora) : dataLocal(agora);
        ultimoFoiOperador = false;
        continue;
      }

      let vals = '';
      let direto = '';
      let nota = null;
      const c = campoDe(itm);
      if (!c) {
        nota = itm === 'T' || itm.startsWith('S') ? 'marcador de total'
          : /^\d$/.test(itm) ? 'algarismo fora de {}: o ACTO o procura como código de campo e não acha'
            : 'não é campo do formulário';
      } else if (c.codSub == null) {
        if (noSub) nota = 'campo do principal: a fórmula de subformulário não o lê';
        else if (!LIDOS_NO_PRINCIPAL.has(Number(c.codCampo))) nota = `campo de tipo ${c.codCampo}: o ACTO não lê esse tipo em fórmula`;
        else {
          const v = valorDe(itm);
          if (!tem(v)) nota = 'sem valor';
          else if (Number(c.codCampo) === 9 && concat) direto = dataSemSeparador(v);
          else {
            let vu = String(v);
            if (concat && MASK_COM_MASCARA.has(c.mask)) vu = semMascara(vu);
            if (vu && MASK_ZEROS_ESQ.has(c.mask)) vu = tiraZerosEsq(vu);
            vals += vu;
          }
        }
      } else {
        let linhas = [];
        if (totaliza || subtotaliza) {
          const l = ctx.valoresLinhas ? ctx.valoresLinhas(itm) : null;
          linhas = Array.isArray(l) ? l : [valorDe(itm)];
          if (!totaliza) nota = '{S…} soma só os subformulários listados; a simulação usa as linhas informadas';
        } else if (noSub && Number(c.codSub) === Number(f.codSub)) {
          linhas = [valorDe(itm)];
        } else {
          nota = noSub ? 'campo de outro subformulário: o ACTO só lê a mesma linha do mesmo subformulário'
            : 'campo de subformulário sem {T}: a fórmula do principal não lê as linhas';
        }
        for (const lv of linhas) {
          if (vals && vals.trim().length > 0) vals += '+';
          let vs = lv;
          if (MASK_COM_MASCARA.has(c.mask)) vs = semMascara(vs);
          if (concat) vals += !vs ? '' : (Number(c.codCampo) === 9 ? dataSemSeparador(vs) : String(vs));
          else {
            if (vs && MASK_ZEROS_ESQ.has(c.mask)) vs = tiraZerosEsq(vs);
            vals += vs ? vs : 0;
          }
        }
      }

      let entrou = direto;
      if (!concat) {
        if (vals && vals.trim().length > 0) entrou = '(' + vals + ')';
        else if (ultimoFoiOperador) entrou = '0';
      } else entrou += vals;
      op += entrou;
      leituras.push({ ref: itm, entrou, nota });
      ultimoFoiOperador = false;
    }

    const dialeto = mask === 'maskdiffdate' ? 'diffdate' : concat ? 'concat' : 'aritmetica';
    const comum = { ...base, dialeto, tokens: opArr, expr: op };
    if (!op.length) {
      return { ...comum, mantem: true, motivo: 'a expressão montada ficou vazia: o ACTO não mexe no campo' };
    }
    if (dialeto === 'diffdate') {
      return { ...comum, ...diferencaDatasActo(op, opArr, f.formato, f.considerarInicio, agora) };
    }
    if (concat) return { ...comum, resultado: op };
    let expr = op;
    if ((op[0] === '*' || op[0] === '/') && op.length > 1 && op[op.length - 1] !== '0') expr = '0' + op;
    return { ...comum, expr, precisaAvaliar: true };
  }

  /** O que o sandbox devolve por expressão avaliada. Fica aqui para o sandbox
   *  (via `toString()`) e os testes descreverem o valor do mesmo jeito: não
   *  pode depender de nada de fora da função. */
  function descreverValor(v) {
    let texto;
    try { texto = String(v); } catch (e) { texto = Object.prototype.toString.call(v); }
    return { ok: true, tipo: typeof v, texto, numero: typeof v === 'number' ? v : null };
  }

  /** O pós-`eval` do ACTO sobre a resposta do sandbox
   *  (`{ok, tipo, texto, numero}` ou `{ok: false, erro, tempoEsgotado}`). */
  function finalizarActo(prep, resp) {
    if (!prep.precisaAvaliar) return prep;
    const fim = { ...prep, avaliado: resp || null };
    if (!resp || !resp.ok) {
      return { ...fim, mantem: true, erro: resp?.erro || 'sem resposta do avaliador',
        motivo: resp?.tempoEsgotado
          ? 'a conta não terminou no tempo-limite (laço sem fim?): no ACTO a tela travaria'
          : 'o ACTO engole o erro em silêncio: o campo fica com o valor que já tinha' };
    }
    if (resp.tipo === 'number' && !Number.isFinite(resp.numero)) {
      return { ...fim, resultado: null, motivo: `a conta deu ${resp.texto}: o ACTO grava vazio` };
    }
    if (prep.dialeto === 'aritmetica' && resp.tipo === 'number' && resp.numero < 0 && !prep.mask.includes('neg')) {
      return { ...fim, resultado: '0', motivo: `deu ${resp.texto}, mas a máscara não tem "neg": o ACTO grava 0` };
    }
    if (resp.tipo === 'undefined' || (resp.tipo === 'object' && resp.texto === 'null')) {
      return { ...fim, resultado: null, motivo: `a expressão devolveu ${resp.texto}: o campo fica vazio` };
    }
    return { ...fim, resultado: resp.texto };
  }

  /* ══════════════════════════════════════════════════════════
     O PORTAL DO CIDADÃO COMO ELE É

     O portal (Osasco Digital: Angular 18, `FormConsumoBaseComponent` no
     `main.<hash>.js`) **não** usa o código do ACTO Gestão: tem motor próprio,
     `calcularFormula` → `calcularValorFormulaMatematica` / `concatenarValores`.
     Reproduzido aqui ramo por ramo, com os defeitos, para a depuração dizer se
     a fórmula que funciona no ACTO também funciona para o cidadão. Diferenças
     que importam (conferidas no bundle de 22/10/2026):

     - FRM em qualquer lugar do texto manda para a conta, até em combo e rádio;
       só "FRM" no início roda como JavaScript (checkbox entra '1'/'0').
     - Combo, rádio e maskConcatenar sem FRM só **emendam os valores** dos
       `{código}`: texto solto, operador, {CTE…} e {HOJE} somem.
     - `{T}`/`{S…}` só valem colados ao campo (`{123}{T}`): o portal troca
       `}{T` por `T` antes de tirar espaços. Separado, a soma vira 0.
     - Número com vírgula ou campo com máscara é normalizado ("1.234,56" →
       1234.56); área de texto entra 0; campo de outro formulário some.
     - Conta inválida não é engolida: o campo recebe **o texto da conta**.
       Resultado não finito vira 0 e negativo fica negativo.
     - maskdiffdate não exige "-" logo após a 1ª data, e data inválida ou
       campo sem formato deixa o campo **vazio** (o ACTO mantém o valor).
     ══════════════════════════════════════════════════════════ */
  const LIDOS_NO_PORTAL = new Set([2, 4, 5, 7]); // TEXTO, CHECKBOX, RADIO, COMBO (+ DATA à parte)
  const marcado = (v) => !!v && !/^(0|false|n[aã]o|n)$/i.test(String(v).trim());

  /** `extrairNumero`/normalização do portal: "1.234,56" → 1234.56, NaN → 0. */
  function numeroPortal(v) {
    if (v == null || v === '') return 0;
    if (typeof v === 'number') return Number.isNaN(v) ? 0 : v;
    let s = String(v).trim();
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    const n = parseFloat(s.replace(/[^\d.-]/g, ''));
    return Number.isNaN(n) ? 0 : n;
  }

  function minutosDeHora(s) {
    const p = String(s).split(':');
    if (p.length !== 2) return 0;
    const h = parseInt(p[0], 10);
    const m = parseInt(p[1], 10);
    return Number.isNaN(h) || Number.isNaN(m) ? 0 : 60 * h + m;
  }

  function minutosParaHora(v, largura) {
    const n = Number(v);
    if (!(n > 0)) return largura === 4 ? '0000:00' : '00:00';
    const h = Math.floor(n / 60);
    const m = String(n - h * 60).split('.')[0];
    return String(h).padStart(largura, '0').slice(-largura) + ':' + m.padStart(2, '0').slice(-2);
  }

  /** Monta o que o portal calcularia para `f`. Mesmo `ctx` de `simularActo`.
   *  Com `precisaAvaliar`, `expr` vai ao sandbox e a resposta passa por
   *  `finalizarPortal`. */
  function simularPortal(f, ctx = {}) {
    const campoDe = ctx.campoDe || (() => null);
    const valorDe = ctx.valorDe || (() => null);
    const agora = ctx.agora || new Date();
    const mask = String(f.mask || '');
    const leituras = [];
    const base = { dialeto: null, expr: null, precisaAvaliar: false, resultado: undefined,
      mantem: false, motivo: null, erro: null, leituras, mask, formato: f.formato,
      considerarInicio: f.considerarInicio };
    // O portal lê o grupo do próprio campo: o principal, ou a linha do subformulário.
    const noGrupo = (c) => !!c && (f.codSub == null ? c.codSub == null : Number(c.codSub) === Number(f.codSub));
    const formula = String(f.formula);
    const codCampoAlvo = Number(f.codCampo) || 0;

    if (!formula.includes('FRM') && (mask === 'maskConcatenar' || codCampoAlvo === 5 || codCampoAlvo === 7)) {
      let s = '';
      for (const m of formula.matchAll(/\{(\d+)\}/g)) {
        const c = campoDe(m[1]);
        const v = noGrupo(c) ? valorDe(m[1]) : null;
        const t = v == null ? '' : String(v);
        s += t;
        leituras.push({ ref: m[1], entrou: t,
          nota: !c ? 'não é campo do formulário: entra vazio' : !noGrupo(c) ? 'campo de outro formulário: entra vazio'
            : t ? null : 'vazio' });
      }
      return { ...base, dialeto: 'concat', expr: s, resultado: s,
        motivo: 'o portal só emenda os valores dos {campos}: texto fora deles, operadores, {CTE} e {HOJE} são descartados' };
    }

    const f1 = formula.replace(/}{T/g, 'T').replace(/}{S/g, 'S');
    if (f1.substring(0, 3) === 'FRM') {
      let frm = f1.substring(3);
      for (const ref of refsBrutas(frm)) {
        const c = campoDe(ref);
        if (!noGrupo(c)) {
          leituras.push({ ref, entrou: `{${ref}}`, nota: c ? 'campo de outro formulário: o portal deixa o texto como está'
            : 'não é campo do formulário: o portal deixa o texto como está' });
          continue;
        }
        const v = valorDe(ref);
        const t = Number(c.codCampo) === 4 ? (marcado(v) ? '1' : '0') : (v ? String(v) : '0');
        frm = frm.split(`{${ref}}`).join(t);
        leituras.push({ ref, entrou: t, nota: v ? null : 'vazio: entra 0' });
      }
      return { ...base, dialeto: 'FRM', expr: frm, precisaAvaliar: true };
    }

    const itens = f1.replace(/ /g, '').split(/(?![^{]*\})/).filter(Boolean)
      .map((i) => i.replace('{', '').replace('}', ''));
    let op = '';
    for (const item of itens) {
      if (OPERADOR_ACTO.has(item)) { op += ` ${item} `; continue; }
      if (item.substring(0, 3) === 'CTE') {
        const cte = item.substring(3);
        op += cte.includes(':') ? String(minutosDeHora(cte)) : cte;
        continue;
      }
      if (item.includes('T') || item.includes('S')) {
        const m = item.match(/(\d+)([A-Za-z])([\d,]*)$/);
        let entrou = '(0)';
        let nota = 'sem campo colado: no portal {T}/{S} precisa vir junto do campo ({123}{T}); a soma vira 0';
        if (m) {
          const c = campoDe(m[1]);
          const linhas = c && c.codSub != null && ctx.valoresLinhas ? (ctx.valoresLinhas(m[1]) || []) : null;
          if (!linhas) nota = 'o campo não é de subformulário: soma 0';
          else if (m[2] === 'T') {
            nota = null;
            if (linhas.length) entrou = '(' + linhas.map(numeroPortal).reduce((a, b) => a + b, 0) + ')';
          } else if (m[2] === 'S' && m[3] !== '') {
            nota = 'soma só as linhas listadas';
            let soma = 0;
            for (const n of m[3].split(',')) soma += numeroPortal(linhas[Number(n) - 1]);
            entrou = '(' + soma + ')';
          } else nota = 'marcador desconhecido: soma 0';
        }
        op += entrou;
        leituras.push({ ref: item, entrou, nota });
        continue;
      }
      if (item.includes('HOJE')) { op += dataLocal(agora); continue; }

      const c = campoDe(item);
      let entrou = '';
      let nota = null;
      if (noGrupo(c) && LIDOS_NO_PORTAL.has(Number(c.codCampo))) {
        const v = valorDe(item);
        if (Number(c.codCampo) === 4) entrou = marcado(v) ? '1' : '0';
        else {
          entrou = v != null && v !== '' ? String(v) : '0';
          if (entrou.includes(',') || c.mask) entrou = String(numeroPortal(entrou));
        }
        if (v == null || v === '') nota = 'vazio: entra 0';
      } else if (noGrupo(c) && Number(c.codCampo) === 9) {
        const v = valorDe(item);
        const d = dataActo(v || '0', agora);
        entrou = d ? `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}` : 'Invalid date';
        if (!d) nota = 'data vazia ou inválida';
      } else if (noGrupo(c)) {
        entrou = '0';
        nota = `campo de tipo ${c.codCampo}: o portal não lê esse tipo e usa 0`;
      } else {
        nota = !c ? (/^\d$/.test(item) ? 'algarismo fora de {}: o portal o procura como campo e não acha; some da conta'
          : 'não é campo do formulário: some da conta')
          : 'campo de outro formulário: some da conta';
      }
      op += entrou;
      leituras.push({ ref: item, entrou, nota });
    }

    const dialeto = mask === 'maskdiffdate' ? 'diffdate' : 'aritmetica';
    const comum = { ...base, dialeto, expr: op };
    if (dialeto === 'diffdate') return { ...comum, ...diferencaDatasPortal(op, f.formato, f.considerarInicio, agora) };
    return { ...comum, precisaAvaliar: true };
  }

  /** `calcularDiffDatas` do portal: parte a conta no "-" sem exigir posição, e
   *  tudo que não dá resultado vira campo vazio. */
  function diferencaDatasPortal(op, formato, considerarInicio, agora) {
    if (!formato) return { resultado: '', motivo: 'o campo não tem formato de diferença de datas: o portal deixa vazio' };
    const e = op.split('-');
    if (e.length < 2 || !dataActo(e[0], agora) || !dataActo(e[1], agora)) {
      return { resultado: '', motivo: 'data vazia ou inválida: o portal deixa o campo vazio' };
    }
    const r = diferencaDatasActo(`${e[0]}-${e[1]}`, ['', '-'], formato, considerarInicio, agora);
    return r.mantem ? { resultado: '', motivo: r.motivo.replace('o ACTO não mexe no campo', 'o portal deixa vazio') } : r;
  }

  /** O pós-`eval` do portal sobre a resposta do sandbox. */
  function finalizarPortal(prep, resp) {
    if (!prep.precisaAvaliar) return prep;
    const fim = { ...prep, avaliado: resp || null };
    if (!resp || !resp.ok) {
      if (resp?.tempoEsgotado) {
        return { ...fim, mantem: true, falha: true, erro: resp.erro,
          motivo: 'a conta não terminou no tempo-limite (laço sem fim?): a página do cidadão travaria' };
      }
      if (prep.dialeto === 'FRM') {
        return { ...fim, mantem: true, falha: true, erro: resp?.erro || 'sem resposta do avaliador',
          motivo: 'o portal registra o erro no console e não mexe no campo' };
      }
      return { ...fim, resultado: prep.expr, falha: true, erro: resp?.erro || 'sem resposta do avaliador',
        motivo: 'a conta não roda: o portal grava no campo o texto da própria conta' };
    }
    let valor = resp.texto;
    let motivo = null;
    if (resp.tipo === 'number' && !Number.isFinite(resp.numero)) { valor = '0'; motivo = `a conta deu ${resp.texto}: o portal grava 0`; }
    else if (resp.tipo === 'undefined' || (resp.tipo === 'object' && resp.texto === 'null')) { valor = ''; motivo = `a expressão devolveu ${resp.texto}: o campo fica vazio`; }
    if (prep.dialeto === 'aritmetica') {
      const n = Number(valor);
      if (prep.mask === 'maskTempoCorrido') valor = minutosParaHora(n, 4);
      else if (prep.mask === 'time') valor = minutosParaHora(n, 2);
    }
    return { ...fim, resultado: valor, motivo };
  }

  /** Veredito "funciona no portal?" a partir dos dois lados já finalizados:
   *  `ok` (mesmo efeito), `diverge` (efeito diferente) ou `falha` (no portal a
   *  conta não roda). */
  function compararPortal(acto, portal) {
    if (!portal) return null;
    const efeito = (r) => (r.mantem ? { mantem: true } : { valor: r.resultado == null ? '' : String(r.resultado) });
    const a = efeito(acto || {});
    const p = efeito(portal);
    if (portal.falha) {
      return { veredito: 'falha', msg: portal.mantem
        ? 'Não funciona no portal: a conta dá erro e o campo não é preenchido.'
        : `Não funciona no portal: a conta dá erro e o campo recebe o texto ${JSON.stringify(String(portal.resultado))}.` };
    }
    if (a.mantem && p.mantem) return { veredito: 'ok', msg: 'Mesmo comportamento no portal: o campo não muda.' };
    if (!a.mantem && !p.mantem && a.valor === p.valor) return { veredito: 'ok', msg: 'Funciona no portal com o mesmo resultado do ACTO.' };
    const desc = (x) => (x.mantem ? 'mantém o valor que já estava' : x.valor === '' ? 'fica vazio' : `grava ${JSON.stringify(x.valor)}`);
    return { veredito: 'diverge', msg: `Resultado diferente: no ACTO ${desc(a)}; no portal ${desc(p)}.` };
  }

  /** Avisos de portal só pelo texto da fórmula (sem valores). */
  function avisosPortal(f, refs) {
    const avisos = [];
    const formula = String(f.formula);
    const temFrm = formula.includes('FRM');
    const vaiConcatenar = !temFrm && (f.mask === 'maskConcatenar' || ehEscolha(f));
    const ehFrm = formula.substring(0, 3) === 'FRM';
    const pre = 'Portal: ';
    if (vaiConcatenar) {
      if (formula.replace(/\{\d+\}/g, '').trim()) {
        avisos.push({ nivel: 'aviso', codigo: 'portal-concat', onde: 'portal',
          msg: pre + 'só os valores dos {campos} são emendados; texto solto, operadores, {CTE} e {HOJE} somem.' });
      }
      return avisos;
    }
    if (temFrm && !ehFrm) {
      avisos.push({ nivel: 'erro', codigo: 'portal-frm-meio', onde: 'portal',
        msg: pre + '"FRM" fora do início faz a fórmula ir para a conta comum, que não roda: o campo recebe o texto da conta.' });
    }
    if (temFrm && ehEscolha(f)) {
      avisos.push({ nivel: 'aviso', codigo: 'portal-combo-frm', onde: 'portal',
        msg: pre + 'em campo de escolha o portal executa a FRM (o ACTO não): o valor escolhido difere entre os dois.' });
    }
    if (ehFrm) return avisos;
    if (/(^|[^}])\{(T|S[\d,]*)\}/.test(formula)) {
      avisos.push({ nivel: 'erro', codigo: 'portal-total-solto', onde: 'portal',
        msg: pre + '{T}/{S…} precisa vir colado ao campo, como {123}{T}; separado (ou com espaço), a soma vira 0.' });
    }
    if (f.mask !== 'maskdiffdate' && /\d/.test(formula.replace(/\{[^}]*\}/g, ''))) {
      avisos.push({ nivel: 'erro', codigo: 'portal-literal', onde: 'portal',
        msg: pre + 'número fora de {} some da conta, que fica inválida, e o campo recebe o texto da conta. Use {CTE<valor>}.' });
    }
    for (const r of refs) {
      if (r.tipo === 'campo' && r.existe && r.codCampo === 3) {
        avisos.push({ nivel: 'aviso', codigo: 'portal-area-texto', onde: 'portal',
          msg: pre + `"${r.rotulo || '#' + r.ref}" é área de texto: o portal usa 0 no lugar do valor.` });
      }
    }
    if (f.mask === 'maskdiffdate' && !f.formato) {
      avisos.push({ nivel: 'aviso', codigo: 'portal-diffdate-formato', onde: 'portal',
        msg: pre + 'sem formato de diferença de datas o campo fica vazio (o ACTO mantém o valor).' });
    }
    return avisos;
  }

  /** Roda um item da análise com os valores digitados na depuração, nos dois
   *  motores. `entradas.valores[ref]` é o valor do campo (na linha simulada,
   *  se for de subformulário); `entradas.linhas[ref]` lista os valores em
   *  todas as linhas, para `{T}`. Devolve `{siga, acto, portal}`; `acto` e
   *  `portal` ainda passam pelo sandbox quando `precisaAvaliar`. `opcoes.lado`
   *  ('siga' | 'acto' | 'portal', ou lista deles) monta só esses — o lado SIGA
   *  executa a fórmula, e a tela o roda no Worker isolado; ACTO e portal só
   *  montam a expressão. */
  function rodarFormula(item, entradas = {}, opcoes = {}) {
    const lados = opcoes.lado == null ? null : [].concat(opcoes.lado);
    const quer = (l) => !lados || lados.includes(l);
    const info = new Map();
    for (const r of item.refs || []) if (r.tipo === 'campo' && r.existe) info.set(r.ref, r);
    const valores = entradas.valores || {};
    const val = (ref) => (Object.prototype.hasOwnProperty.call(valores, ref) ? String(valores[ref] ?? '') : '');
    const linhasDe = (ref) => {
      const r = info.get(ref);
      if (!r || r.codSub == null) return null;
      const l = entradas.linhas?.[ref];
      return Array.isArray(l) ? l.map((x) => String(x ?? '')) : [val(ref)];
    };
    const siga = !quer('siga') ? null : calcularFormulaDetalhado(item, (ref) => {
      // Na Operação, fórmula do principal não acha campo de linha sem {T}.
      const r = info.get(ref);
      if (r && r.codSub != null && item.codSub == null) return '';
      return val(ref);
    }, { agora: opcoes.agora, valoresLinhas: linhasDe });
    // A análise apara o código (`{ 12 }` → '12'); o ACTO não, então a busca
    // por campo aqui é exata.
    const ctx = {
      campoDe: (ref) => info.get(ref) || null,
      valorDe: (ref) => (val(ref) === '' ? null : val(ref)),
      valoresLinhas: linhasDe,
      agora: opcoes.agora,
    };
    const acto = !quer('acto') ? null : simularActo(item, ctx);
    const portal = !quer('portal') ? null : simularPortal(item, ctx);
    return { siga, acto, portal };
  }

  /** Quem lê quem entre os campos calculados, e os ciclos.
   *
   *  `dependencias` (cc → códigos que a fórmula lê) e `dependentes` (código →
   *  fórmulas que o leem) cobrem todo campo; os componentes fortemente conexos
   *  (Tarjan) só ligam campos calculados — campo digitado não fecha ciclo.
   *  `ordem` põe cada fórmula depois das que ela lê; `ciclos` lista os grupos
   *  que se leem em roda (inclusive a fórmula que lê a si mesma). */
  function grafoFormulas(analise) {
    const nos = new Set((analise || []).map((f) => String(f.cc)));
    const dependencias = new Map();
    const dependentes = new Map();
    for (const f of analise || []) {
      const cc = String(f.cc);
      const deps = [...new Set((f.refs || []).filter((r) => r.tipo === 'campo').map((r) => r.ref))];
      dependencias.set(cc, deps);
      for (const d of deps) {
        if (!dependentes.has(d)) dependentes.set(d, []);
        if (!dependentes.get(d).includes(cc)) dependentes.get(d).push(cc);
      }
    }

    let contador = 0;
    const indice = new Map();
    const baixo = new Map();
    const pilha = [];
    const naPilha = new Set();
    const componentes = [];
    const visitar = (v) => {
      indice.set(v, contador);
      baixo.set(v, contador);
      contador++;
      pilha.push(v);
      naPilha.add(v);
      for (const w of dependencias.get(v) || []) {
        if (!nos.has(w)) continue;
        if (!indice.has(w)) { visitar(w); baixo.set(v, Math.min(baixo.get(v), baixo.get(w))); }
        else if (naPilha.has(w)) baixo.set(v, Math.min(baixo.get(v), indice.get(w)));
      }
      if (baixo.get(v) === indice.get(v)) {
        const comp = [];
        let w;
        do { w = pilha.pop(); naPilha.delete(w); comp.push(w); } while (w !== v);
        componentes.push(comp.reverse());
      }
    };
    for (const v of nos) if (!indice.has(v)) visitar(v);

    const ciclos = componentes.filter((c) => c.length > 1 || (dependencias.get(c[0]) || []).includes(c[0]));
    return { ordem: componentes.flat(), ciclos, dependencias, dependentes };
  }

  /** Lê as fórmulas de um bundle **sem executar nenhuma** e aponta o que já
   *  dá para saber só pelo texto: referência a campo que não existe, campo que
   *  lê a si mesmo, `maskdiffdate` sem duas datas, FRM que nem compila.
   *
   *  A sintaxe do FRM é conferida compilando com cada `{ref}` trocado por `0`:
   *  `Function()` só compila, a expressão nunca é chamada. Quem executa, com
   *  valores, é `calcularFormulaDetalhado`.
   *
   *  Cada aviso tem `nivel`: `erro` (não sai resultado), `aviso` (sai, mas
   *  provavelmente não o que o autor quis) ou `info`. */
  function analisarFormulas(bundle) {
    const { formulas, campoPorCc, subPorCc } = indexarFormulas(bundle);
    // As chaves de `campoPorCc` são números; a referência na fórmula é texto.
    const campoDe = new Map();
    for (const [cc, c] of campoPorCc) campoDe.set(String(cc), c);
    const rotulo = (c) => (c ? String(c.legenda || c.nome || c.codFormularioCampo).trim() : null);

    const analise = formulas.map((f) => {
      const dialeto = dialetoDe(f);
      const corpo = dialeto === 'FRM' ? f.formula.slice(3) : f.formula;
      const avisos = [];
      const refs = [];
      const vistos = new Set();
      let tracos = 0;
      for (const p of pedacosFormula(corpo)) {
        if (p.op) { if (p.op === '-') tracos++; continue; }
        if (vistos.has(p.ref)) continue;
        vistos.add(p.ref);
        const item = { ref: p.ref, tipo: tipoRef(p.ref) };
        if (item.tipo === 'campo') {
          const c = campoDe.get(p.ref);
          item.existe = !!c;
          item.rotulo = rotulo(c);
          item.nome = c?.nome ?? null;
          item.tipoCampo = c?.tipo ?? null;
          item.codCampo = Number(c?.codCampo) || 0;
          item.mask = String(c?.mask || '');
          item.codSub = subPorCc.get(p.ref) ?? null;
        }
        refs.push(item);
      }
      const deCampo = refs.filter((r) => r.tipo === 'campo');
      const totais = refs.filter((r) => ehTotal(r.tipo));
      // O ACTO só troca {campo} em FRM e em campo de escolha; nos outros
      // dialetos ele monta a conta pedaço a pedaço.
      const porSubstituicao = dialeto === 'FRM' || ehEscolha(f);

      for (const r of deCampo) {
        if (!r.existe) {
          avisos.push({ nivel: 'aviso', codigo: 'ref-inexistente',
            msg: porSubstituicao
              ? `{${r.ref}} não é campo deste formulário: o ACTO deixa "{${r.ref}}" escrito na expressão; o SIGA usa vazio.`
              : `{${r.ref}} não é campo deste formulário: entra vazio na conta.` });
        }
        if (r.ref === String(f.cc)) {
          avisos.push({ nivel: 'erro', codigo: 'auto-referencia',
            msg: 'A fórmula lê o próprio campo: o resultado depende do que já estava nele.' });
        }
      }

      for (const r of deCampo.filter((x) => x.existe)) {
        const nome = r.rotulo || `#${r.ref}`;
        if (r.codSub != null && f.codSub == null && porSubstituicao) {
          avisos.push({ nivel: 'aviso', codigo: 'sub-literal',
            msg: `Lê "${nome}", campo de subformulário: aqui no principal o ACTO não troca {${r.ref}}, `
              + 'que fica escrito na expressão; o SIGA usa vazio.' });
        } else if (r.codSub != null && f.codSub == null && !totais.length) {
          avisos.push({ nivel: 'aviso', codigo: 'sub-sem-total',
            msg: `Lê "${nome}", campo de subformulário, sem {T}: a fórmula do principal não enxerga as linhas `
              + '(entra 0). Para somar todas as linhas, acrescente {T}.' });
        } else if (r.codSub == null && f.codSub != null && !porSubstituicao) {
          avisos.push({ nivel: 'aviso', codigo: 'sub-le-principal',
            msg: `Lê "${nome}", do formulário principal: pelo código do ACTO, a conta de uma linha não lê `
              + 'campo do principal (entra 0) e mudar o principal não recalcula a linha. O SIGA lê o valor.' });
        } else if (r.codSub != null && f.codSub != null && r.codSub !== f.codSub && !totais.length && !porSubstituicao) {
          avisos.push({ nivel: 'aviso', codigo: 'outro-sub',
            msg: `Lê "${nome}", de outro subformulário: o ACTO só lê a mesma linha do mesmo subformulário (entra 0).` });
        }
      }

      if (totais.length) {
        const sub = totais.find((r) => r.tipo === 'SUBTOTAL');
        avisos.push({ nivel: 'info', codigo: 'totaliza',
          msg: sub
            ? `{${sub.ref}}: soma o campo nas linhas dos subformulários de índice ${sub.ref.slice(1)}; o SIGA soma todas as linhas.`
            : '{T}: soma o campo em todas as linhas do subformulário.' });
        if (deCampo.length && deCampo.every((r) => r.existe) && !deCampo.some((r) => r.codSub != null)) {
          avisos.push({ nivel: 'aviso', codigo: 'total-sem-sub',
            msg: 'Tem {T}, mas não lê nenhum campo de subformulário: não há linha para somar.' });
        }
      }

      if (ehEscolha(f)) {
        avisos.push(dialeto === 'FRM'
          ? { nivel: 'aviso', codigo: 'combo-frm',
            msg: 'Campo de escolha com FRM: o ACTO não executa FRM aqui, só troca os {campos} e grava o texto da '
              + 'fórmula (nenhuma opção deve casar). O SIGA executa e escolhe a opção.' }
          : { nivel: 'info', codigo: 'combo-formula',
            msg: 'Campo de escolha: não há conta. Cada {campo} é trocado pelo valor e o texto resultante escolhe a opção.' });
      }

      if (dialeto === 'FRM') {
        if (f.formula.slice(0, 3) !== 'FRM') {
          avisos.push({ nivel: 'aviso', codigo: 'frm-caixa',
            msg: `Começa com "${f.formula.slice(0, 3)}": o SIGA roda como JavaScript, mas o ACTO só reconhece "FRM" `
              + 'em maiúsculas e a trata como conta comum.' });
        }
        if (!deCampo.length) {
          avisos.push({ nivel: 'info', codigo: 'sem-campo', msg: 'Não lê nenhum campo: o resultado é constante.' });
        }
        let expr = corpo;
        for (const r of refs) expr = expr.split(`{${r.ref}}`).join('0');
        try {
          Function('"use strict"; return (' + expr + ');');
        } catch (e) {
          avisos.push({ nivel: 'erro', codigo: 'sintaxe',
            msg: `Erro de sintaxe na fórmula, ela não roda (${e?.name || 'Error'}: ${e?.message || e}).` });
        }
      } else if (!refs.length) {
        avisos.push({ nivel: 'erro', codigo: 'sem-referencia',
          msg: 'Sem nenhuma {referência}: não há o que calcular.' });
      }

      if (dialeto === 'diffdate' && refs.length) {
        if (tracos === 0) {
          avisos.push({ nivel: 'erro', codigo: 'diffdate-partes',
            msg: 'maskdiffdate precisa de duas datas separadas por "-".' });
        } else {
          if (tracos > 1) {
            avisos.push({ nivel: 'aviso', codigo: 'diffdate-partes',
              msg: `Tem ${tracos + 1} partes separadas por "-": só as duas primeiras contam.` });
          }
          if (tokensActo(f.formula)[1] !== '-') {
            avisos.push({ nivel: 'erro', codigo: 'diffdate-acto',
              msg: 'O ACTO só calcula quando o "-" vem logo depois da primeira data (ex.: {HOJE}-{campo}); '
                + 'nesta forma o campo nunca é preenchido lá.' });
          }
        }
      }

      if (dialeto === 'aritmetica' && /\d/.test(f.formula.replace(/\{[^}]*\}/g, ''))) {
        avisos.push({ nivel: 'aviso', codigo: 'literal-ignorado',
          msg: 'Há número fora de {}: o ACTO lê cada algarismo como código de campo e, logo depois de um operador, '
            + 'ele vira 0 ({a}/100 vira (a)/0, que dá vazio); o SIGA descarta o número e a conta fica incompleta, '
            + 'sem resultado. Para constante, use {CTE<valor>}.' });
      }

      const c = campoDe.get(String(f.cc));
      return { ...f, dialeto, rotulo: rotulo(c), nome: c?.nome ?? null, refs, avisos,
        avisosPortal: avisosPortal(f, refs) };
    });

    // Ciclo entre fórmulas: no ACTO, recalcular uma chama a outra de novo, sem
    // fim, até estourar a pilha do navegador. O SIGA para após 4 passadas.
    const { ciclos } = grafoFormulas(analise);
    const porCc = new Map(analise.map((f) => [String(f.cc), f]));
    for (const ciclo of ciclos) {
      if (ciclo.length < 2) continue;   // a que lê a si mesma já tem `auto-referencia`
      const nomes = ciclo.map((cc) => porCc.get(cc)?.rotulo || `#${cc}`);
      for (const cc of ciclo) {
        porCc.get(cc).avisos.push({ nivel: 'erro', codigo: 'ciclo',
          msg: `Ciclo entre fórmulas (${nomes.join(' → ')} → ${nomes[0]}): no ACTO o recálculo pode entrar em laço `
            + 'sem fim e travar a tela; no SIGA para após 4 passadas.' });
      }
    }
    return analise;
  }

  /* ── Payload de envio: leitura, diff e máscara (modo depuração) ──────────
   *
   *  O SUBFORMULARIO (codCampo 24) vai com `valor` em **string JSON** de linhas
   *  `[[{chave,valor}]]` — é o formato que o ACTO exige. Estas funções só leem
   *  o corpo; nada aqui muda o que a Operação envia. */
  const CAMPO_SUB = 24;
  const CABECALHO_PAYLOAD = ['CodCatalogo', 'CodFormulario', 'CodAcao', 'SeqFluxo', 'SeqEtapa', 'Origem'];
  const clonar = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const ehItemSub = (it) => Number(it?.codCampo) === CAMPO_SUB;

  /** Linhas de um item de subformulário, ou `null` se o texto não for JSON de lista. */
  function linhasDoSub(it) {
    const v = it?.valor;
    if (v === '' || v == null) return [];
    if (Array.isArray(v)) return v;
    try { const x = JSON.parse(String(v)); return Array.isArray(x) ? x : null; } catch { return null; }
  }

  /** Cópia legível do corpo: subformulário vira lista de verdade (`linhas`).
   *  Texto que não for JSON de lista fica como veio, com `valorInvalido`. */
  function decodificarPayload(corpo) {
    const c = clonar(corpo) || {};
    for (const it of Array.isArray(c.ValoresFormulario) ? c.ValoresFormulario : []) {
      if (!it || !ehItemSub(it)) continue;
      const linhas = linhasDoSub(it);
      if (linhas) { it.valor = linhas; it.subformularioDecodificado = true; }
      else it.valorInvalido = true;
    }
    return c;
  }

  /** Mapa chave → {rotulo, valor} de tudo o que o corpo leva, com cada célula
   *  de subformulário como entrada própria (`<sub>[linha].<filho>`). */
  function achatarPayload(corpo, nomes = {}) {
    const m = new Map();
    if (!corpo || typeof corpo !== 'object') return m;
    const nomeDe = (cc) => nomes[cc]?.rotulo || nomes[cc]?.nome || `campo ${cc}`;
    for (const k of CABECALHO_PAYLOAD) if (k in corpo) m.set(k, { rotulo: k, valor: String(corpo[k] ?? '') });
    for (const it of Array.isArray(corpo.ValoresFormulario) ? corpo.ValoresFormulario : []) {
      if (!it) continue;
      const base = String(it.chave);
      const rot = nomes[base]?.rotulo || it.nomeCampo || nomeDe(base);
      if (ehItemSub(it)) {
        const linhas = linhasDoSub(it);
        if (!linhas) { m.set(base, { rotulo: rot, valor: String(it.valor) }); continue; }
        m.set(base, { rotulo: `${rot} (linhas)`, valor: String(linhas.length) });
        linhas.forEach((ln, i) => {
          for (const f of Array.isArray(ln) ? ln : []) {
            m.set(`${base}[${i + 1}].${f?.chave}`, { rotulo: `${rot} · linha ${i + 1} · ${nomeDe(f?.chave)}`,
              valor: f && 'valor' in f ? String(f.valor ?? '') : '(sem valor)' });
          }
        });
        continue;
      }
      m.set(base, { rotulo: rot, valor: 'valor' in it ? String(it.valor ?? '') : '(sem valor)' });
    }
    for (const a of Array.isArray(corpo.Anexos) ? corpo.Anexos : []) {
      if (!a) continue;
      m.set(`anexo:${a.codFormularioCampo}:${a.caminho || a.nome}`,
        { rotulo: `Anexo de ${nomeDe(a.codFormularioCampo)}`, valor: String(a.nome || '') });
    }
    return m;
  }

  /** Diferença entre dois corpos, chave a chave, na ordem do corpo novo
   *  (removidos no fim). `nomes` é opcional: dá nome às células de linha. */
  function diffPayload(antes, depois, nomes) {
    const a = achatarPayload(antes, nomes), b = achatarPayload(depois, nomes);
    const out = [];
    for (const [k, v] of b) {
      if (!a.has(k)) out.push({ chave: k, rotulo: v.rotulo, tipo: 'adicionado', antes: null, depois: v.valor });
      else if (a.get(k).valor !== v.valor) out.push({ chave: k, rotulo: v.rotulo, tipo: 'alterado', antes: a.get(k).valor, depois: v.valor });
    }
    for (const [k, v] of a) if (!b.has(k)) out.push({ chave: k, rotulo: v.rotulo, tipo: 'removido', antes: v.valor, depois: null });
    return out;
  }

  // Nome de campo que denuncia dado pessoal: o valor some por inteiro.
  const NOME_SENSIVEL = /nome|cpf|cnpj|(^|[^a-z])rg([^a-z]|$)|nis|telefone|celular|fone|email|endereco|logradouro|nascimento|mae|pai|cep/i;
  const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const omitido = (v) => `«omitido (${String(v).length} caracteres)»`;

  /** Troca padrões de dado pessoal dentro de um texto qualquer. */
  function mascararTexto(v) {
    return String(v)
      .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '«e-mail»')
      .replace(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g, '«cnpj»')
      .replace(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}/g, '«cpf»')
      .replace(/\(?\d{2}\)?\s?9?\d{4}-?\d{4}/g, '«telefone»');
  }

  function mascararValor(v, nome) {
    if (v == null || v === '') return v;
    if (NOME_SENSIVEL.test(semAcento(nome))) return omitido(v);
    return mascararTexto(v);
  }

  /** Cópia do corpo pronta para sair da tela (colar em chamado, chat…): valor
   *  de campo com nome pessoal vira «omitido (N caracteres)», e CPF, CNPJ,
   *  e-mail e telefone somem de qualquer outro valor. O subformulário continua
   *  string JSON — o formato real —, com as células mascaradas pelo nome do
   *  campo filho (`nomes`). Anexos levam só nome e tipo. */
  function mascararPayload(corpo, nomes = {}) {
    const c = clonar(corpo) || {};
    for (const it of Array.isArray(c.ValoresFormulario) ? c.ValoresFormulario : []) {
      if (!it || !('valor' in it)) continue;
      if (ehItemSub(it)) {
        const linhas = linhasDoSub(it);
        if (!linhas) { it.valor = mascararValor(it.valor, it.nomeCampo); continue; }
        for (const ln of linhas) {
          for (const f of Array.isArray(ln) ? ln : []) {
            if (f && 'valor' in f) f.valor = mascararValor(f.valor, nomes[f.chave]?.nome || '');
          }
        }
        it.valor = linhas.length ? JSON.stringify(linhas) : '';
        continue;
      }
      it.valor = mascararValor(it.valor, it.nomeCampo);
    }
    if (Array.isArray(c.Anexos)) {
      c.Anexos = c.Anexos.map((a) => {
        const ext = /\.([A-Za-z0-9]{1,8})$/.exec(String(a?.nome || ''));
        return { codFormularioCampo: a?.codFormularioCampo, tipo: a?.tipo,
          nome: a?.nome ? '«omitido»' + (ext ? '.' + ext[1] : '') : a?.nome,
          caminho: a?.caminho ? '«omitido»' : a?.caminho, base64: a?.base64 ? '«omitido»' : null };
      });
    }
    return c;
  }

  /* ── Máscaras e integrações (Depuração da Operação) ─────────────── */

  const soDigitos = (v) => String(v ?? '').replace(/\D/g, '');
  const todosIguais = (d) => /^(\d)\1*$/.test(d);

  function dvCpfOk(d) {
    const dv = (n) => {
      let s = 0;
      for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
      const r = (s * 10) % 11;
      return r === 10 ? 0 : r;
    };
    return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
  }

  function dvCnpjOk(d) {
    const dv = (n) => {
      const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      let s = 0;
      for (let i = 0; i < n; i++) s += Number(d[i]) * pesos[i];
      const r = s % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
  }

  function dataBrValida(t) {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})(\s+\d{2}:\d{2}(:\d{2})?)?$/.exec(t);
    if (!m) return false;
    const [d, mes, a] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const dt = new Date(a, mes - 1, d);
    return dt.getFullYear() === a && dt.getMonth() === mes - 1 && dt.getDate() === d;
  }

  /** Problema do valor diante da máscara do campo, ou `null` se está certo.
   *  Vazio não é problema de máscara (é de obrigatoriedade). A mensagem nunca
   *  repete o valor: ela vai para a tela e pode ser colada em chamado. */
  function validarMascara(mask, valor) {
    const t = String(valor ?? '').trim();
    if (!t) return null;
    const m = String(mask || '').toLowerCase();
    const d = soDigitos(t);
    if (m === 'maskcpf') {
      if (d.length !== 11) return `CPF incompleto: ${d.length} de 11 dígitos`;
      if (todosIguais(d)) return 'CPF inválido: todos os dígitos iguais';
      if (!dvCpfOk(d)) return 'CPF inválido: dígito verificador não confere';
      return null;
    }
    if (m === 'maskcnpj') {
      if (d.length !== 14) return `CNPJ incompleto: ${d.length} de 14 dígitos`;
      if (todosIguais(d)) return 'CNPJ inválido: todos os dígitos iguais';
      if (!dvCnpjOk(d)) return 'CNPJ inválido: dígito verificador não confere';
      return null;
    }
    if (m === 'maskcep') {
      if (d.length !== 8) return `CEP incompleto: ${d.length} de 8 dígitos`;
      if (todosIguais(d)) return 'CEP inválido: todos os dígitos iguais';
      return null;
    }
    if (m === 'maskphonecel') {
      if (d.length < 10 || d.length > 11) return `Telefone com ${d.length} dígitos: o esperado é DDD + 8 ou 9 dígitos`;
      if (d[0] === '0') return 'Telefone com DDD inválido (começa com 0)';
      if (d.length === 11 && d[2] !== '9') return 'Celular com 11 dígitos precisa começar com 9 depois do DDD';
      return null;
    }
    if (m === 'maskrg') {
      const r = t.replace(/[^\dxX]/g, '');
      if (r.length < 5) return `RG incompleto: ${r.length} caracteres`;
      return null;
    }
    if (m === 'masknumber') return /^\d+$/.test(t) ? null : 'Campo numérico com caracteres que não são dígitos';
    if (m === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? null : 'E-mail em formato inválido';
    if (m === 'maskdate' || m === 'data') return dataBrValida(t) ? null : 'Data inválida (o esperado é dd/mm/aaaa)';
    return null;
  }

  const ESTADO_UTIL = new Set(['preenchido', 'invalido']);
  const DESCR_ESTADO = {
    vazio: 'vazio',
    fachada: 'valor de fachada (zero ou dígito repetido), que não dispara a consulta',
    incompleto: 'incompleto para consultar',
    invalido: 'preenchido, mas com máscara inválida',
    ausente: 'não existe neste formulário',
  };

  /** Lê o retrato das integrações que a Operação monta e diz, por grupo, se
   *  ele está pronto para consultar, o que falta e o que está em conflito.
   *  `grupos`: [{ mi, nome, entidade, entradas: [{ cc, rotulo, parametro,
   *  obrigatorio, fixo, estado, oculto, detalhe }], saidas: [{ cc, rotulo,
   *  parametro, destino, editavel }] }]. */
  function analisarIntegracoes(grupos) {
    const lista = Array.isArray(grupos) ? grupos : [];
    const nomeCampo = (x) => x.rotulo || (x.cc != null ? `campo #${x.cc}` : 'filtro');

    // O mesmo campo como saída de dois grupos: quem responder por último vence.
    const saidaPor = new Map();
    for (const g of lista) {
      for (const s of g.saidas || []) {
        if (s.cc == null || s.destino === 'ausente') continue;
        const k = String(s.cc);
        if (!saidaPor.has(k)) saidaPor.set(k, { rotulo: nomeCampo(s), grupos: new Set() });
        saidaPor.get(k).grupos.add(String(g.mi));
      }
    }
    const nomeGrupo = new Map(lista.map((g) => [String(g.mi), g.nome || `grupo ${g.mi}`]));
    const conflitosGlobais = [];
    for (const [cc, x] of saidaPor) {
      if (x.grupos.size < 2) continue;
      conflitosGlobais.push({ cc, grupos: [...x.grupos],
        texto: `"${x.rotulo}" é preenchido por ${x.grupos.size} integrações (${[...x.grupos].map((m) => nomeGrupo.get(m)).join(', ')}): `
          + 'a que responder por último sobrescreve as outras.' });
    }

    const saida = lista.map((g) => {
      const entradas = g.entradas || [];
      const saidas = g.saidas || [];
      const pendencias = [];
      const conflitos = [];
      const avisos = [];
      const deCampo = entradas.filter((e) => !e.fixo && e.cc != null);

      for (const e of deCampo) {
        if (e.estado === 'ausente') conflitos.push(`Entrada "${e.parametro}" aponta para o campo #${e.cc}, que não existe neste formulário.`);
        else if (e.estado === 'invalido') avisos.push(`"${nomeCampo(e)}" vai na consulta com problema: ${e.detalhe || 'máscara inválida'}.`);
        else if (e.oculto && !ESTADO_UTIL.has(e.estado)) {
          avisos.push(`"${nomeCampo(e)}" é entrada da integração, mas está oculto: o operador não consegue preenchê-lo.`);
        }
        if (e.obrigatorio && !ESTADO_UTIL.has(e.estado) && e.estado !== 'ausente') {
          pendencias.push(`Obrigatório para a integração: "${nomeCampo(e)}" está ${DESCR_ESTADO[e.estado] || e.estado}`
            + `${e.detalhe && e.estado === 'incompleto' ? ` (${e.detalhe})` : ''}.`);
        }
      }
      const porParam = new Map();
      for (const e of entradas) {
        const p = String(e.parametro ?? '').trim();
        if (!p) { conflitos.push(`Há uma entrada sem nome de parâmetro (${nomeCampo(e)}).`); continue; }
        if (!porParam.has(p)) porParam.set(p, []);
        porParam.get(p).push(e);
      }
      for (const [p, es] of porParam) {
        if (es.length > 1) conflitos.push(`O parâmetro "${p}" recebe ${es.length} entradas (${es.map(nomeCampo).join(', ')}): só uma chega à consulta.`);
      }
      const ccEntrada = new Set(deCampo.map((e) => String(e.cc)));
      for (const s of saidas) {
        if (s.destino === 'ausente') {
          conflitos.push(`A saída "${s.parametro}" aponta para o campo #${s.cc}, que não existe neste formulário: o retorno se perde.`);
          continue;
        }
        if (s.cc != null && ccEntrada.has(String(s.cc))) {
          avisos.push(`"${nomeCampo(s)}" é entrada e saída da mesma integração: a resposta reescreve o valor que disparou a consulta.`);
        }
        if (s.editavel) avisos.push(`"${nomeCampo(s)}" é editável, mas a integração sobrescreve o que o operador digitar.`);
      }
      for (const cg of conflitosGlobais) if (cg.grupos.includes(String(g.mi))) conflitos.push(cg.texto);

      const uteis = deCampo.filter((e) => ESTADO_UTIL.has(e.estado));
      let status;
      if (!deCampo.length) {
        status = 'sem-gatilho';
        avisos.push('Só tem parâmetros fixos: nenhum campo deste formulário dispara a consulta.');
      } else if (!uteis.length) {
        status = 'faltando';
        const candidatos = deCampo.filter((e) => e.estado !== 'ausente');
        if (candidatos.length) {
          pendencias.unshift(`Para consultar, preencha ${candidatos.length > 1 ? 'um destes campos' : 'o campo'}: `
            + candidatos.map((e) => `"${nomeCampo(e)}" (${DESCR_ESTADO[e.estado] || e.estado}${e.detalhe && e.estado === 'incompleto' ? `: ${e.detalhe}` : ''})`).join(', ') + '.');
        }
      } else status = pendencias.length ? 'faltando' : 'pronta';
      if (conflitos.length) status = 'conflito';
      return { ...g, status, pendencias, conflitos, avisos, uteis: uteis.length, gatilhos: deCampo.length };
    });

    const conta = (s) => saida.filter((g) => g.status === s).length;
    return {
      grupos: saida,
      conflitosGlobais,
      resumo: { total: saida.length, prontas: conta('pronta'), faltando: conta('faltando'),
        conflito: conta('conflito'), semGatilho: conta('sem-gatilho') },
    };
  }

  return {
    validarMascara,
    analisarIntegracoes,
    decodificarPayload,
    achatarPayload,
    diffPayload,
    mascararTexto,
    mascararValor,
    mascararPayload,
    propsCampo,
    indexarFormulas,
    numeroDeCampo,
    seguroParaExpr,
    pedacosFormula,
    dataLocal,
    tipoRef,
    resolverRef,
    avaliarExpressao,
    calcularDiffDatas,
    dialetoDe,
    calcularFormulaDetalhado,
    calcularFormula,
    referenciasDe,
    analisarFormulas,
    grafoFormulas,
    tokensActo,
    dataActo,
    diferencaDatasActo,
    simularActo,
    descreverValor,
    finalizarActo,
    simularPortal,
    finalizarPortal,
    compararPortal,
    rodarFormula,
  };
});
