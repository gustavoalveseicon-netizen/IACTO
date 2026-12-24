'use strict';
// Teste original do IACTO (t_copiar_estruturas.js), agora sobre a tela portada.
/*
 * Implantação IA — assistente "Copiar estruturas…" do Editor de Fluxo.
 *
 * O que este teste prova, executando o código REAL extraído do index.html
 * contra um fetch falso que grava as chamadas na ordem em que acontecem:
 *
 *   1. o PRÓPRIO fluxo aberto é oferecido como origem ("copiar entre etapas")
 *      e, nesse modo, a etapa de origem nunca aparece como destino de si mesma
 *      e nada é pré-marcado;
 *   2. uma etapa de origem pode ter VÁRIAS etapas de destino — cada estrutura
 *      selecionada gera um vínculo por destino (1ª etapa → todas as demais);
 *   3. a opção "Replicar condições" só aparece quando alguma estrutura
 *      selecionada tem condição; marcada, cada condição é remapeada para o
 *      campo de MESMO NOME no formulário da etapa destino (codFormularioCampo
 *      e codEtapa novos, nunca os de origem) e enviada UMA por chamada;
 *      condição que aponta para etapa não mapeada, no mesmo fluxo, continua
 *      apontando para o campo original (que existe neste fluxo);
 *   4. desmarcada, o vínculo é criado sem NENHUMA chamada a
 *      AdicionarCondicaoEtapa e o relatório diz quantas condições ficaram de fora;
 *   5. campo ausente na etapa destino → a estrutura NÃO é vinculada (nenhum
 *      AtualizarEstruturas para aquele destino) e a falha aparece no relatório;
 *   6. vindo de OUTRO fluxo, a sugestão de mapeamento por nome continua
 *      funcionando (1 par = pré-marcado; sem par = vermelho/sem destino).
 *
 * Roda com Node puro: node t_copiar_estruturas.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const HTML_PATH = process.env.IMPLANTACAO_HTML || require('./montarHtml.cjs');
const SRC = fs.readFileSync(HTML_PATH, 'utf-8');

// ---------------------------------------------------------------------------
// Extrator estático (mesma técnica do t_estruturas_clone.js do Editor)
// ---------------------------------------------------------------------------
function extrairDeclaracao(src, nome) {
  const reFn = new RegExp('(^|[^.\\w$])((?:async\\s+)?function\\s+' + nome + '\\s*\\()');
  const mFn = reFn.exec(src);
  const reConst = new RegExp('(^|[^.\\w$])(const\\s+' + nome + '\\s*=)');
  const mConst = reConst.exec(src);
  let modo, m;
  if (mFn && (!mConst || mFn.index <= mConst.index)) { modo = 'fn'; m = mFn; }
  else if (mConst) { modo = 'const'; m = mConst; }
  else throw new Error('declaracao nao encontrada: ' + nome);
  const declStart = m.index + m[1].length;
  if (modo === 'fn') {
    let i = src.indexOf('(', declStart);
    let depth = 0;
    for (; i < src.length; i++) {
      if (src[i] === '(') depth++;
      else if (src[i] === ')') { depth--; if (depth === 0) { i++; break; } }
    }
    while (src[i] !== '{') i++;
    return src.slice(declStart, varrerBalanceado(src, i, '{', '}'));
  }
  return src.slice(declStart, varrerAteSemicolon(src, m.index + m[0].length));
}
function varrerBalanceado(src, start, abre, fecha) {
  let depth = 0, k = start, inS = null, inTemplate = false, inLine = false, inBlock = false;
  for (; k < src.length; k++) {
    const c = src[k], prev = src[k - 1];
    if (inLine) { if (c === '\n') inLine = false; continue; }
    if (inBlock) { if (prev === '*' && c === '/') inBlock = false; continue; }
    if (inS) { if (c === inS && prev !== '\\') inS = null; continue; }
    if (inTemplate) { if (c === '`' && prev !== '\\') inTemplate = false; continue; }
    if (c === '/' && src[k + 1] === '/') { inLine = true; k++; continue; }
    if (c === '/' && src[k + 1] === '*') { inBlock = true; k++; continue; }
    if (c === '"' || c === "'") { inS = c; continue; }
    if (c === '`') { inTemplate = true; continue; }
    if (c === abre) depth++;
    else if (c === fecha) { depth--; if (depth === 0) { k++; break; } }
  }
  return k;
}
function varrerAteSemicolon(src, start) {
  let depth = 0, k = start, inS = null, inTemplate = false, inLine = false, inBlock = false;
  for (; k < src.length; k++) {
    const c = src[k], prev = src[k - 1];
    if (inLine) { if (c === '\n') inLine = false; continue; }
    if (inBlock) { if (prev === '*' && c === '/') inBlock = false; continue; }
    if (inS) { if (c === inS && prev !== '\\') inS = null; continue; }
    if (inTemplate) { if (c === '`' && prev !== '\\') inTemplate = false; continue; }
    if (c === '/' && src[k + 1] === '/') { inLine = true; k++; continue; }
    if (c === '/' && src[k + 1] === '*') { inBlock = true; k++; continue; }
    if (c === '"' || c === "'") { inS = c; continue; }
    if (c === '`') { inTemplate = true; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === ';' && depth === 0) { k++; break; }
  }
  return k;
}

console.log('== 0. superfície: botão na picker-toolbar e modal presentes ==');
assert.ok(/onclick="abrirCopiaEstrutModal\(\)"/.test(SRC), 'botão "Copiar estruturas…" ausente da tela de formulários do fluxo');
assert.ok(/id="copiaEstrutModal"/.test(SRC), 'modal copiaEstrutModal ausente');
assert.ok(/id="cesReplicarCond"/.test(SRC), 'checkbox "Replicar condições" ausente');

// ---------------------------------------------------------------------------
// Mini-DOM: elementos de verdade com árvore, ids registrados e
// querySelectorAll para os dois seletores que o assistente usa.
// ---------------------------------------------------------------------------
function criarDom() {
  const registro = {};
  class El {
    constructor(tag) {
      this.tagName = String(tag || 'div').toUpperCase();
      this._id = ''; this.className = ''; this.dataset = {}; this.style = {};
      this.children = []; this.parent = null; this.value = ''; this.checked = false;
      this.disabled = false; this._t = ''; this.innerHTML = ''; this.type = ''; this.label = '';
      this.classList = { add: () => {}, remove: () => {} };
    }
    get id() { return this._id; }
    set id(v) { this._id = v; registro[v] = this; }
    appendChild(c) { if (typeof c === 'string') c = { textContent: c }; c.parent = this; this.children.push(c); return c; }
    append(...cs) { cs.forEach(c => this.appendChild(c)); }
    replaceChildren(...cs) { this.children = []; this._t = ''; this.innerHTML = ''; this.append(...cs); }
    get textContent() { return this._t + this.children.map(c => c.textContent || '').join(''); }
    set textContent(v) { this._t = String(v ?? ''); this.children = []; this.innerHTML = ''; }
    descendentes(acc = []) {
      this.children.forEach(c => { if (c instanceof El) { acc.push(c); c.descendentes(acc); } });
      return acc;
    }
  }
  const el = id => registro[id] || (() => { const e = new El('div'); e.id = id; return e; })();
  const querySelectorAll = sel => {
    const m = /^#(\S+)\s+\.([\w-]+)(?:\[data-(\w+)="([^"]*)"\])?$/.exec(sel);
    if (!m) throw new Error('seletor não suportado pelo mini-DOM: ' + sel);
    const raiz = registro[m[1]];
    if (!raiz) return [];
    return raiz.descendentes().filter(e =>
      String(e.className || '').split(/\s+/).includes(m[2]) &&
      (!m[3] || String(e.dataset[m[3]]) === m[4]));
  };
  const document = {
    getElementById: el,
    createElement: tag => new El(tag),
    createTextNode: t => ({ textContent: String(t) }),
    querySelectorAll: sel => querySelectorAll(sel)
  };
  Object.values(registro).forEach(e => { e.querySelectorAll = querySelectorAll; });
  return { $: el, document, registro, El };
}

// ---------------------------------------------------------------------------
// Fixture — fluxo ABERTO (destino) = 500, com 4 etapas; fluxo OUTRO = 600.
// ---------------------------------------------------------------------------
const FLUXO = 500, OUTRO = 600;
const ET_A = 101, ET_B = 102, ET_C = 103, ET_X = 104;           // ABERTURA, ANALISE, REVISAO, PARECER
const FORM_A = 201, FORM_B = 202, FORM_C = 203, FORM_X = 204;
const CPF_A = 301, CPF_B = 302, CPF_C = 303, TIPO_X = 304;      // CPF existe em A/B/C; TIPO só em X
const EST1 = 5001, EST2 = 5002, EST3 = 5003;
const OUTRO_ET_ABERTURA = 601, OUTRO_ET_FISCAL = 602;

let vinculos = [];           // {codFluxo, codEtapa, codEstrutura, tipo}
let chamadas = [];
let proxCodCondicao = 700;

function jsonResp(obj, status) {
  const txt = JSON.stringify(obj);
  const r = {
    ok: (status || 200) < 400, status: status || 200,
    json: async () => JSON.parse(txt), text: async () => txt
  };
  r.clone = () => ({ ...r });
  return r;
}
const grupoDe = tipo => (tipo === 1 ? 'estruturasAdm' : (tipo === 2 ? 'estruturasExe' : 'estruturasCon'));

async function fetchFake(url, opts) {
  const u = new URL(url);
  const method = (opts && opts.method) || 'GET';
  const body = opts && opts.body ? JSON.parse(opts.body) : null;
  const q = Object.fromEntries(u.searchParams);
  const p = u.pathname;
  chamadas.push({ method, path: p, query: q, body });

  if (p === '/api/Fluxo/Pesquisar' && String(q.codFluxo) === String(FLUXO)) {
    return jsonResp({ result: true, data: { etapas: [
      { codEtapa: ET_A, nome: 'ABERTURA', sequencia: 1, codFormulario: FORM_A },
      { codEtapa: ET_B, nome: 'ANALISE', sequencia: 2, codFormulario: FORM_B },
      { codEtapa: ET_C, nome: 'REVISAO', sequencia: 3, codFormulario: FORM_C },
      { codEtapa: ET_X, nome: 'PARECER', sequencia: 4, codFormulario: FORM_X }
    ] } });
  }
  if (p === '/api/Fluxo/Pesquisar' && String(q.codFluxo) === String(OUTRO)) {
    return jsonResp({ result: true, data: { etapas: [
      { codEtapa: OUTRO_ET_ABERTURA, nome: 'Abertura', sequencia: 1, codFormulario: 0 },
      { codEtapa: OUTRO_ET_FISCAL, nome: 'FISCAL', sequencia: 2, codFormulario: 0 }
    ] } });
  }
  if (p === '/api/Etapa/Carregar') {
    const codEtapa = Number(q.codEtapa), codFluxo = Number(q.codFluxo);
    const det = { codEtapa, codFormulario: { [ET_A]: FORM_A, [ET_B]: FORM_B, [ET_C]: FORM_C, [ET_X]: FORM_X }[codEtapa] || 0,
      estruturasAdm: [], estruturasExe: [], estruturasCon: [] };
    vinculos.filter(v => v.codFluxo === codFluxo && v.codEtapa === codEtapa)
      .forEach(v => det[grupoDe(v.tipo)].push({ codEstrutura: v.codEstrutura, nome: v.nome, tipo: v.tipo, condicoes: v.condicoes || [] }));
    if (codFluxo === OUTRO && codEtapa === OUTRO_ET_ABERTURA) {
      det.estruturasAdm.push({ codEstrutura: EST3, nome: 'EST OUTRO', tipo: 1, condicoes: [] });
    }
    return jsonResp({ result: true, data: det });
  }
  if (p === '/api/Formulario/PesquisarCampos') {
    const f = Number(q.codFormulario);
    const campos = {
      [FORM_A]: [{ codFormularioCampo: CPF_A, codFormulario: FORM_A, codCampo: 2, nome: 'CPF', tipo: 'TEXTBOX' }],
      [FORM_B]: [{ codFormularioCampo: CPF_B, codFormulario: FORM_B, codCampo: 2, nome: 'cpf', tipo: 'TEXTBOX' }],
      [FORM_C]: [{ codFormularioCampo: CPF_C, codFormulario: FORM_C, codCampo: 2, nome: 'CPF', tipo: 'TEXTBOX' }],
      [FORM_X]: [{ codFormularioCampo: TIPO_X, codFormulario: FORM_X, codCampo: 5, nome: 'TIPO', tipo: 'RADIO' }]
    }[f] || [];
    return jsonResp({ result: true, data: campos });
  }
  if (p === '/api/Formulario/ObterValorComponete') {
    return jsonResp({ result: true, data: { dominios: Number(q.codFormularioCampo) === TIPO_X
      ? [{ id: 9, descricao: 'SIM' }, { id: 10, descricao: 'NÃO' }] : [] } });
  }
  if (p === '/api/Etapa/AtualizarEstruturas' && method === 'PUT') {
    body.forEach(v => vinculos.push({ codFluxo: Number(v.codFluxo), codEtapa: Number(v.codEtapa),
      codEstrutura: Number(v.codEstrutura), tipo: Number(v.tipo), nome: v.nome, condicoes: [] }));
    return jsonResp({ result: true, data: true });
  }
  if (p === '/api/Etapa/AdicionarCondicaoEtapa' && method === 'PUT') {
    const v = vinculos.find(x => x.codFluxo === Number(body.codFluxo) && x.codEtapa === Number(body.codEtapa) &&
      x.codEstrutura === Number(body.codEstrutura) && x.tipo === Number(body.tipo));
    assert.ok(v, 'condição enviada para vínculo inexistente');
    const cod = proxCodCondicao++;
    v.condicoes.push({ ...body.condicoes[0], codCondicao: cod });
    return jsonResp({ result: true, data: { codCondicao: cod } });
  }
  throw new Error('endpoint não mockado: ' + method + ' ' + p);
}

// ---------------------------------------------------------------------------
// Programa: as declarações reais do index.html
// ---------------------------------------------------------------------------
const NOMES = [
  'pausa', 'extrairArray', 'fetchRetry', 'ES_CHAVE_CON', 'esCarregarDetalhe',
  'etapasDoFluxo', 'nkTxt', 'estCamposConfigModeCache', 'estCamposConfigMode',
  'opcoesCache', 'opcoesDoCampo', 'remapearValorPorDescricao', 'esEnviar',
  'estruturaClonarUma', 'coletarEstruturasFluxo', 'CES_ROT',
  'cesCodFluxoAtual', 'cesMesmoFluxo', 'cesBloquearNavegacao',
  'abrirCopiaEstrutModal', 'fecharCopiaEstrutModal', 'cesEscolherFluxo', 'cesRenderMapa',
  'cesPintarLinhaMapa', 'cesAtualizarResumoMapa', 'cesMudarMapa', 'cesMarcarDestinos',
  'cesAtalhoPrimeiraParaDemais', 'cesLimparMapa', 'cesConfirmarMapeamento',
  'cesClonarMapa', 'cesVoltarMapeamento', 'cesCarregarEstruturas', 'cesAtualizarProgressoLeitura',
  'cesRenderLista', 'cesAtualizarOpcaoCondicoes', 'cesAtualizarProgressoGravacao',
  'cesExecutar', 'cesExecutarSemLock'
];
const programa = NOMES.map(n => extrairDeclaracao(SRC, n)).join('\n\n') + `
  let esDetalheCache = {};
  let cesFluxoOrigem = null;
  let cesEtapasOrigem = [];
  let cesColeta = null;
  let cesMapaEtapas = {};
  let cesMapaStatus = {};
  let cesUltimoAnuncioLeitura = 0;
  let cesUltimoAnuncioGravacao = 0;
  let cesCargaEtapasSeq = 0;
  let cesCargaEstruturasSeq = 0;
  let cesGravando = false;
`;
new vm.Script(programa, { filename: 'ces-implantacao.js' });
console.log('   as ' + NOMES.length + ' declarações extraídas compilam isoladamente');

// estruturaClonarUma precisa aceitar o 6º parâmetro (opcoes.replicarCondicoes)
assert.ok(/function\s+estruturaClonarUma\s*\([^)]*opcoes\)/.test(extrairDeclaracao(SRC, 'estruturaClonarUma')),
  'estruturaClonarUma não recebe "opcoes" (replicarCondicoes)');

function novoSandbox() {
  const dom = criarDom();
  const sb = {
    console, URL, URLSearchParams, setTimeout, clearTimeout, AbortController,
    fetch: fetchFake, copRegistrarChamada: () => {},
    ACTO: 'https://acto.test',
    activeEnvKey: 'teste', activeClientIdx: 0, paramClientes: [{ id: 4861, valor: '191' }],
    navigator: { locks: { request: async (nome, opts, cb) => cb({ name: nome }) } },
    $: dom.$, document: dom.document,
    selFluxo: { codFluxo: FLUXO, nome: 'FLUXO ABERTO' },
    allFluxos: [{ codFluxo: FLUXO, nome: 'FLUXO ABERTO' }, { codFluxo: OUTRO, nome: 'OUTRO FLUXO' }],
    fluxoEtapasTodas: [
      { codEtapa: ET_A, nome: 'ABERTURA', sequencia: 1 },
      { codEtapa: ET_B, nome: 'ANALISE', sequencia: 2 },
      { codEtapa: ET_C, nome: 'REVISAO', sequencia: 3 },
      { codEtapa: ET_X, nome: 'PARECER', sequencia: 4 }
    ],
    carregarEstruturasDoPicker: async () => {}
  };
  vm.createContext(sb);
  vm.runInContext(programa, sb, { filename: 'ces-implantacao.js' });
  return { sb, dom };
}
const run = (sb, code) => vm.runInContext(code, sb, { filename: 'ces-passo.js' });

function resetarAcervo() {
  // origem: etapa A com EST1 (2 condições: CPF em A, TIPO em X) e EST2 (sem condição)
  vinculos = [
    { codFluxo: FLUXO, codEtapa: ET_A, codEstrutura: EST1, tipo: 1, nome: 'EST COM CONDICAO', condicoes: [
      { codEtapa: ET_A, codFormulario: FORM_A, codFormularioCampo: CPF_A, nomeCampo: 'CPF', valor: '123', valorDescricao: '123', codCondicao: 1 },
      { codEtapa: ET_X, codFormulario: FORM_X, codFormularioCampo: TIPO_X, nomeCampo: 'TIPO', valor: '9', valorDescricao: 'SIM', codCondicao: 2 }
    ] },
    { codFluxo: FLUXO, codEtapa: ET_A, codEstrutura: EST2, tipo: 2, nome: 'EST SIMPLES', condicoes: [] }
  ];
  chamadas = [];
}
const novos = () => vinculos.filter(v => !(v.codEtapa === ET_A && v.codFluxo === FLUXO));
const putsCond = () => chamadas.filter(c => c.path === '/api/Etapa/AdicionarCondicaoEtapa');
const putsVinc = () => chamadas.filter(c => c.path === '/api/Etapa/AtualizarEstruturas');

(async () => {
  // =========================================================================
  console.log('== 1. mesmo fluxo como origem: sem sugestão, sem a própria etapa como destino ==');
  resetarAcervo();
  let { sb, dom } = novoSandbox();
  await run(sb, 'abrirCopiaEstrutModal();');
  const opts = dom.registro.cesFluxoSel.descendentes().filter(e => e.tagName === 'OPTION');
  assert.ok(opts.some(o => o.value === String(FLUXO) && /próprio fluxo/.test(o.textContent)), 'opção "Do próprio fluxo" ausente');
  const grupo = dom.registro.cesFluxoSel.children.find(e => e.tagName === 'OPTGROUP');
  assert.ok(grupo && !grupo.children.some(o => o.value === String(FLUXO)), 'o fluxo aberto não pode repetir em "Outros fluxos"');
  assert.ok(dom.registro.cesDestinoNome.textContent.length > 0, 'cabeçalho mostra o fluxo destino');

  dom.registro.cesFluxoSel.value = String(FLUXO);
  await run(sb, 'cesEscolherFluxo();');
  assert.strictEqual(run(sb, 'cesEtapasOrigem.length'), 4, 'etapas de origem = as 4 do fluxo aberto (sem chamada extra)');
  assert.ok(!chamadas.some(c => c.path === '/api/Fluxo/Pesquisar'), 'mesmo fluxo não reconsulta Fluxo/Pesquisar ao escolher a origem');
  const mapa1 = JSON.parse(run(sb, 'JSON.stringify(cesMapaEtapas)'));
  assert.deepStrictEqual(Object.values(mapa1).map(v => v.length), [0, 0, 0, 0], 'nada pré-marcado no mesmo fluxo');
  const destA = dom.document.querySelectorAll('#cesMapa .ces-dest[data-orig="' + ET_A + '"]').map(c => Number(c.value));
  assert.deepStrictEqual(destA, [ET_B, ET_C, ET_X], 'a etapa A não aparece como destino de si mesma');
  assert.strictEqual(dom.registro.cesBtnMapa.disabled, true, 'sem destino marcado, não avança');
  assert.notStrictEqual(dom.registro['cesLbl_' + ET_A].style.color, 'var(--danger)', 'no mesmo fluxo, linha sem destino não é erro');
  assert.strictEqual(dom.registro.cesAtalhos.style.display, 'flex', 'atalhos visíveis no mesmo fluxo');
  console.log('   ok');

  // =========================================================================
  console.log('== 1b. atalho "primeira etapa → todas as demais" ==');
  run(sb, 'cesAtalhoPrimeiraParaDemais();');
  const mapaAt = JSON.parse(run(sb, 'JSON.stringify(cesMapaEtapas)'));
  assert.deepStrictEqual(mapaAt[String(ET_A)], [ET_B, ET_C, ET_X], 'primeira etapa aponta para as outras três');
  assert.deepStrictEqual([mapaAt[String(ET_B)], mapaAt[String(ET_C)], mapaAt[String(ET_X)]], [[], [], []], 'demais ficam sem destino');
  assert.strictEqual(dom.registro.cesBtnMapa.disabled, false, 'com destino marcado, avança');
  assert.ok(/1 etapa\(s\) de origem → 3 vínculo/.test(dom.registro.cesResumoMapa.textContent), dom.registro.cesResumoMapa.textContent);
  run(sb, 'cesLimparMapa();');
  assert.strictEqual(dom.registro.cesBtnMapa.disabled, true, 'limpar volta a desabilitar');
  console.log('   ok');

  // =========================================================================
  console.log('== 2. "todas" marca todos os destinos; desmarcar um recalcula o mapa ==');
  run(sb, 'cesMarcarDestinos("' + ET_A + '", true);');
  assert.deepStrictEqual(JSON.parse(run(sb, 'JSON.stringify(cesMapaEtapas["' + ET_A + '"])')), [ET_B, ET_C, ET_X]);
  const chkX = dom.document.querySelectorAll('#cesMapa .ces-dest[data-orig="' + ET_A + '"]').find(c => Number(c.value) === ET_X);
  chkX.checked = false; chkX.onchange();
  assert.deepStrictEqual(JSON.parse(run(sb, 'JSON.stringify(cesMapaEtapas["' + ET_A + '"])')), [ET_B, ET_C]);
  assert.strictEqual(run(sb, 'cesMapaStatus["' + ET_A + '"]'), 'manual');
  assert.ok(/2 destinos/.test(dom.registro['cesLbl_' + ET_A].textContent), 'rótulo mostra a quantidade de destinos');
  console.log('   ok');

  // =========================================================================
  console.log('== 3. confirmar mapeamento carrega as estruturas e mostra a opção de condições ==');
  await run(sb, 'cesConfirmarMapeamento();');
  const coleta = run(sb, 'cesColeta');
  assert.ok(coleta, 'estruturas não carregadas: ' + dom.registro.cesStatus.textContent);
  assert.strictEqual(coleta.porEtapa.length, 1, 'só a etapa A tem estruturas');
  const chks = dom.document.querySelectorAll('#cesLista .ces-chk');
  assert.strictEqual(chks.length, 2);
  assert.ok(chks.every(c => c.checked && !c.disabled), 'as duas estruturas de A vêm marcadas (A tem destino)');
  assert.strictEqual(dom.registro.cesCondWrap.style.display, 'flex', 'opção "Replicar condições" visível (EST1 tem 2 condições)');
  assert.ok(/1 estrutura\(s\).*2 condição/.test(dom.registro.cesCondResumo.textContent), dom.registro.cesCondResumo.textContent);
  // desmarcar a estrutura com condição esconde a opção
  const chkEst1 = chks.find(c => c.dataset.grupo === 'adm');
  chkEst1.checked = false; chkEst1.onchange();
  assert.strictEqual(dom.registro.cesCondWrap.style.display, 'none', 'sem estrutura com condição selecionada, não há o que decidir');
  chkEst1.checked = true; chkEst1.onchange();
  assert.strictEqual(dom.registro.cesCondWrap.style.display, 'flex');
  console.log('   ok');

  // =========================================================================
  console.log('== 4. executar COM replicação: 1 vínculo por destino, condição remapeada por nome ==');
  dom.registro.cesReplicarCond.checked = true;
  await run(sb, 'cesExecutar();');
  assert.strictEqual(putsVinc().length, 4, 'EST1→B, EST1→C, EST2→B, EST2→C = 4 AtualizarEstruturas');
  assert.deepStrictEqual(
    novos().map(v => v.codEtapa + ':' + v.codEstrutura).sort(),
    [ET_B + ':' + EST1, ET_B + ':' + EST2, ET_C + ':' + EST1, ET_C + ':' + EST2].sort());
  assert.ok(putsVinc().every(c => c.body.length === 1 && c.body[0].condicoes === null), 'vínculo nasce sem condição');
  const conds = putsCond();
  assert.strictEqual(conds.length, 4, '2 condições × 2 destinos = 4 chamadas, UMA condição por chamada');
  assert.ok(conds.every(c => c.body.condicoes.length === 1), 'nunca a lista acumulada');
  const condDe = (codEtapaDest, nomeCampo) => conds.find(c => Number(c.body.codEtapa) === codEtapaDest && c.body.condicoes[0].nomeCampo === nomeCampo).body;
  const cpfB = condDe(ET_B, 'CPF'), cpfC = condDe(ET_C, 'CPF');
  assert.strictEqual(cpfB.condicoes[0].codFormularioCampo, CPF_B, 'CPF remapeado para o campo de mesmo nome (case-insensitive) da etapa B');
  assert.strictEqual(cpfB.condicoes[0].codEtapa, ET_B);
  assert.strictEqual(cpfB.condicoes[0].codFormulario, FORM_B);
  assert.strictEqual(cpfB.campo.codFormularioCampo, CPF_B);
  assert.strictEqual(cpfB.condicoes[0].valor, '123', 'TEXTBOX preserva o valor literal');
  assert.strictEqual(cpfC.condicoes[0].codFormularioCampo, CPF_C, 'CPF remapeado para a etapa C');
  assert.ok(!conds.some(c => c.body.condicoes[0].codFormularioCampo === CPF_A), 'nenhuma condição carrega o campo de ORIGEM');
  const tipoB = condDe(ET_B, 'TIPO');
  assert.strictEqual(tipoB.condicoes[0].codEtapa, ET_X, 'condição de etapa não mapeada, no mesmo fluxo, continua na etapa original');
  assert.strictEqual(tipoB.condicoes[0].codFormularioCampo, TIPO_X);
  assert.strictEqual(tipoB.condicoes[0].valor, '9', 'opção de domínio resolvida pela descrição "SIM"');
  assert.strictEqual(tipoB.condicoes[0].valorDescricao, 'SIM');
  const rel = dom.registro.cesRelatorio.textContent;
  assert.ok(/4\/4 vínculo\(s\) criado\(s\), 4 condição\(ões\) recriada\(s\)/.test(rel), rel);
  assert.ok(!/Falhas/.test(rel), rel);
  console.log('   ok');

  // =========================================================================
  console.log('== 5. executar SEM replicação: vínculo sem condição, zero AdicionarCondicaoEtapa ==');
  resetarAcervo();
  ({ sb, dom } = novoSandbox());
  await run(sb, 'abrirCopiaEstrutModal();');
  dom.registro.cesFluxoSel.value = String(FLUXO);
  await run(sb, 'cesEscolherFluxo();');
  run(sb, 'cesMarcarDestinos("' + ET_A + '", true);');
  await run(sb, 'cesConfirmarMapeamento();');
  dom.registro.cesReplicarCond.checked = false;
  await run(sb, 'cesExecutar();');
  assert.strictEqual(putsVinc().length, 6, '2 estruturas × 3 destinos');
  assert.strictEqual(putsCond().length, 0, 'opção desmarcada: nenhuma condição enviada');
  assert.ok(!chamadas.some(c => c.path === '/api/Formulario/PesquisarCampos'), 'sem replicar, nem lê campos do destino');
  const rel5 = dom.registro.cesRelatorio.textContent;
  assert.ok(/6\/6 vínculo\(s\)/.test(rel5) && /0 condição\(ões\) recriada/.test(rel5), rel5);
  assert.ok(/6 condição\(ões\) da origem não replicadas/.test(rel5), 'relatório diz quantas condições ficaram de fora: ' + rel5);
  console.log('   ok');

  // =========================================================================
  console.log('== 6. campo ausente na etapa destino → estrutura NÃO vinculada lá, falha no relatório ==');
  resetarAcervo();
  ({ sb, dom } = novoSandbox());
  await run(sb, 'abrirCopiaEstrutModal();');
  dom.registro.cesFluxoSel.value = String(FLUXO);
  await run(sb, 'cesEscolherFluxo();');
  // A → X apenas: X não tem campo CPF
  const chkAX = dom.document.querySelectorAll('#cesMapa .ces-dest[data-orig="' + ET_A + '"]').find(c => Number(c.value) === ET_X);
  chkAX.checked = true; chkAX.onchange();
  await run(sb, 'cesConfirmarMapeamento();');
  dom.registro.cesReplicarCond.checked = true;
  await run(sb, 'cesExecutar();');
  assert.ok(!novos().some(v => v.codEstrutura === EST1), 'EST1 não pode ficar vinculada a X sem a condição de CPF');
  assert.ok(novos().some(v => v.codEstrutura === EST2 && v.codEtapa === ET_X), 'EST2 (sem condição) vai normalmente');
  const rel6 = dom.registro.cesRelatorio.textContent;
  assert.ok(/1\/2 vínculo/.test(rel6) && /Falhas:.*"CPF" não encontrado.*PARECER/.test(rel6), rel6);
  console.log('   ok');

  // =========================================================================
  console.log('== 7. outro fluxo como origem: sugestão por nome continua valendo ==');
  resetarAcervo();
  ({ sb, dom } = novoSandbox());
  await run(sb, 'abrirCopiaEstrutModal();');
  dom.registro.cesFluxoSel.value = String(OUTRO);
  await run(sb, 'cesEscolherFluxo();');
  assert.strictEqual(run(sb, 'cesMesmoFluxo()'), false);
  const mapa7 = JSON.parse(run(sb, 'JSON.stringify(cesMapaEtapas)'));
  const status7 = JSON.parse(run(sb, 'JSON.stringify(cesMapaStatus)'));
  assert.deepStrictEqual(mapa7[String(OUTRO_ET_ABERTURA)], [ET_A], '"Abertura" casa por nome normalizado com ABERTURA');
  assert.strictEqual(status7[String(OUTRO_ET_ABERTURA)], 'ok');
  assert.deepStrictEqual(mapa7[String(OUTRO_ET_FISCAL)], [], 'FISCAL não tem par');
  assert.strictEqual(status7[String(OUTRO_ET_FISCAL)], 'unmatched');
  assert.strictEqual(dom.registro['cesLbl_' + OUTRO_ET_FISCAL].style.color, 'var(--danger)');
  // no outro fluxo a etapa de destino de MESMO código não é excluída (são fluxos diferentes)
  assert.strictEqual(dom.document.querySelectorAll('#cesMapa .ces-dest[data-orig="' + OUTRO_ET_ABERTURA + '"]').length, 4);
  await run(sb, 'cesConfirmarMapeamento();');
  const chks7 = dom.document.querySelectorAll('#cesLista .ces-chk');
  assert.strictEqual(chks7.length, 1, 'EST OUTRO, da etapa Abertura');
  assert.strictEqual(dom.registro.cesCondWrap.style.display, 'none', 'sem condição, sem opção');
  await run(sb, 'cesExecutar();');
  assert.ok(vinculos.some(v => v.codEstrutura === EST3 && v.codEtapa === ET_A && v.codFluxo === FLUXO), 'EST OUTRO vinculada à ABERTURA do fluxo aberto');
  assert.ok(!/Falhas/.test(dom.registro.cesRelatorio.textContent), dom.registro.cesRelatorio.textContent);
  console.log('   ok');

  console.log('\nTODOS OS TESTES PASSARAM');
})().catch(e => { console.error('\nFALHOU:', e); process.exit(1); });
