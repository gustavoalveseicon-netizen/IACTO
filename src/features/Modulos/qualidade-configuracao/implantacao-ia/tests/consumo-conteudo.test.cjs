'use strict';
// Teste original do IACTO (t_consumo_conteudo.js), agora sobre a tela portada.
/*
 * Implantação IA — conteúdo do campo Consumos (codCampo 30), chamado IIAA-0001.
 *
 * Executa os blocos REAIS ===ETAPA-PDF-INICIO/FIM=== (modal e editor de tags
 * reaproveitados) e ===CONSUMO-INICIO/FIM=== do index.html e prova que o
 * conteúdo é gravado no campo com as mesmas chaves do botão "Dados" do ACTO
 * (form-prop: carregarDadosConsumos / salvarTags / validarSelecaoFluxoTagForm):
 *
 *   1. abrir exige formulário salvo (codFormulario) e lista os fluxos de
 *      Fluxo/ObterFluxosAtivoPorFormulario; codFluxo fora da lista é zerado;
 *   2. as tags vêm de Formulario/listarFormularioTag?codFluxo= sem o próprio campo;
 *   3. aplicar grava valorTagForm (HTML), valor (HTML ou '' se só sobrar
 *      marcação), tagsFormCampo (itens crus cuja descricao está no texto, sem
 *      o seq da caixa de PDF) e codFluxo = codFluxo da 1ª tag ('' sem tags);
 *   4. o modo caixa de texto do PDF continua independente (pcAplicarModo).
 *
 * Roda com Node puro: node t_consumo_conteudo.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const HTML_PATH = process.env.IMPLANTACAO_HTML || require('./montarHtml.cjs');
const SRC = fs.readFileSync(HTML_PATH, 'utf-8');

function bloco(nome) {
  const a = SRC.indexOf('// ===' + nome + '-INICIO==='), b = SRC.indexOf('// ===' + nome + '-FIM===');
  assert.ok(a > 0 && b > a, 'marcadores ' + nome + ' não encontrados no index.html');
  return SRC.slice(a, b);
}
const CODIGO = bloco('ETAPA-PDF') + '\n' + bloco('CONSUMO') + '\n' + funcao('iaRemapIdsTexto');

function funcao(nome) {
  const a = SRC.indexOf('function ' + nome + '(');
  assert.ok(a > 0, 'função ' + nome + ' não encontrada no index.html');
  const fim = /\r?\n    \}\r?\n/g;
  fim.lastIndex = a;
  const m = fim.exec(SRC);
  assert.ok(m, 'fim da função ' + nome + ' não encontrado');
  return SRC.slice(a, m.index + m[0].length);
}

const FLUXOS = [{ codFluxo: 18998, nome: 'Licença ambiental' }, { codFluxo: 19000, nome: 'Outro fluxo' }];
const TAGS = [
  { codEtapa: 0, codFluxo: 18998, codFormularioCampo: 0, descricao: '{FLUXO/PROTOCOLO}', origem: '(FLUXO)', formularioCampo: 'PROTOCOLO', codTag: 1 },
  { codEtapa: 0, codFluxo: 18998, codFormularioCampo: 555, descricao: '{FORM/NOME DO REQUERENTE}', origem: 'FORM', formularioCampo: 'NOME DO REQUERENTE' },
  { codEtapa: 0, codFluxo: 18998, codFormularioCampo: 777, descricao: '{FORM/CONSUMOS 1}', origem: 'FORM', formularioCampo: 'CONSUMOS 1' }
];

function elemento() {
  return {
    style: {}, value: '', _txt: '', disabled: false, filhos: [],
    // como no DOM: atribuir textContent descarta os filhos
    get textContent() { return this._txt; }, set textContent(v) { this._txt = v; this.filhos = []; },
    classList: { _on: false, add() { this._on = true; }, remove() { this._on = false; }, toggle() {} },
    appendChild(n) { this.filhos.push(n); return n; }, append() {}, removeAttribute() {}
  };
}

function novoContexto(opts = {}) {
  const els = {};
  const chamadas = [];
  const sb = {
    console, JSON, Number, String, Object, Array, Map, Set, Promise, parseInt, parseFloat, encodeURIComponent, Error,
    ACTO: 'https://acto', selFluxo: null, epCtx: null,
    $: id => (els[id] = els[id] || elemento()),
    document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, createElement: () => elemento() },
    fetchRetry: async url => {
      chamadas.push(url);
      if (url.includes('/api/Fluxo/ObterFluxosAtivoPorFormulario')) return { ok: true, status: 200, json: async () => ({ result: true, data: opts.fluxos || FLUXOS }) };
      if (url.includes('/api/Formulario/listarFormularioTag')) return { ok: true, status: 200, json: async () => ({ result: true, data: TAGS }) };
      const mCampos = url.match(/PesquisarCamposComValor\?codFormulario=(\d+)/);
      if (mCampos && opts.camposPorForm) return { ok: true, status: 200, json: async () => ({ result: true, data: opts.camposPorForm[mCampos[1]] || [] }) };
      throw new Error('URL inesperada: ' + url);
    },
    extrairArray: d => Array.isArray(d) ? d : (d && Array.isArray(d.data) ? d.data : []),
    norm: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    esc: s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    alertas: [], toasts: [], renders: 0,
    confirmarAsync: async () => true, FileReader: function () {}
  };
  sb.alert = m => sb.alertas.push(m);
  sb.showToast = (id, m) => sb.toasts.push(m);
  sb.renderCanvas = () => { sb.renders++; };
  sb.selCampo = opts.campo || null;
  sb.campos = sb.selCampo ? [sb.selCampo] : [];
  sb.formRaw = { codFormulario: opts.codFormulario === undefined ? 26947 : opts.codFormulario };
  vm.createContext(sb);
  vm.runInContext(CODIGO + '\n;globalThis.__modo = () => pcModo; globalThis.__csCtx = () => csCtx; globalThis.__filtradas = () => pcTagsFiltradas;', sb, { filename: 'consumo.js' });
  return { sb, els, chamadas };
}
const run = (sb, code) => vm.runInContext(code, sb);

let ok = 0;
async function caso(nome, fn) {
  await fn();
  ok++;
  console.log('ok -', nome);
}

(async () => {
  await caso('funções puras: vazio, tags do texto e codFluxo', async () => {
    const { sb } = novoContexto();
    assert.strictEqual(run(sb, 'csConteudoVazio("<p>&nbsp;</p><br>")'), true);
    assert.strictEqual(run(sb, 'csConteudoVazio("<p>&ZeroWidthSpace;\u200B</p>")'), true);
    assert.strictEqual(run(sb, 'csConteudoVazio("<p>{FLUXO/PROTOCOLO}</p>")'), false);
    sb.T = TAGS;
    const c = run(sb, 'csAplicarConteudo({ codCampo: 30 }, "<p>Protocolo {FLUXO/PROTOCOLO} de {FORM/NOME DO REQUERENTE}</p>", T, "18998")');
    assert.strictEqual(c.valor, c.valorTagForm);
    assert.strictEqual(c.tagsFormCampo.length, 2);
    assert.strictEqual(c.tagsFormCampo[0].descricao, '{FLUXO/PROTOCOLO}');
    assert.strictEqual(c.tagsFormCampo[0].seq, undefined, 'consumo não leva o seq da caixa de PDF');
    assert.strictEqual(c.codFluxo, 18998, 'codFluxo vem da 1ª tag');
    assert.strictEqual(c.campoAlterado, true);
    const v = run(sb, 'csAplicarConteudo({ codCampo: 30, valor: "x", codFluxo: 1 }, "<p>&nbsp;</p>", T, "18998")');
    assert.strictEqual(v.valor, '');
    assert.strictEqual(v.valorTagForm, '<p>&nbsp;</p>');
    assert.strictEqual(v.tagsFormCampo.length, 0);
    assert.strictEqual(v.codFluxo, '', 'sem tags o ACTO zera codFluxo');
    const s = run(sb, 'csTagsSemCorrespondente("{FLUXO/PROTOCOLO} {X/Y} {X/Y}", T)');
    assert.strictEqual(s.length, 1);
    assert.strictEqual(s[0], '{X/Y}');
    assert.strictEqual(run(sb, 'csFluxoValido([{ codFluxo: 5 }], 5)'), '5');
    assert.strictEqual(run(sb, 'csFluxoValido([{ codFluxo: 5 }], 6)'), '');
  });

  await caso('abrir → lista fluxos e tags sem o próprio campo → aplicar grava no campo', async () => {
    const campo = { codCampo: 30, codFormularioCampo: 777, legenda: 'Consumos 1', valor: '<p>Antigo</p>', codFluxo: 18998, propriedade: '{"x":1}' };
    const { sb, els, chamadas } = novoContexto({ campo });
    await run(sb, 'abrirConsumoConteudoModal()');
    assert.strictEqual(run(sb, '__modo()'), 'consumo');
    assert.ok(chamadas[0].endsWith('/api/Fluxo/ObterFluxosAtivoPorFormulario?codFormulario=26947'));
    assert.ok(chamadas[1].endsWith('/api/Formulario/listarFormularioTag?codFluxo=18998'));
    assert.strictEqual(els.pcValor.value, '<p>Antigo</p>', 'abre com o valor atual (valorTagForm = valor)');
    assert.strictEqual(els.pcFluxoConsumo.value, '18998');
    assert.strictEqual(els.pcFluxoConsumo.filhos.length, 3, 'opção vazia + 2 fluxos');
    assert.strictEqual(els.pcFluxoConsumo.filhos[1].textContent, 'LICENÇA AMBIENTAL');
    const filtradas = run(sb, '__filtradas()');
    assert.strictEqual(filtradas.length, 2);
    assert.ok(!filtradas.some(t => t.codFormularioCampo === 777), 'próprio campo fora da lista');
    assert.strictEqual(els.pcValorLabel.textContent, 'Texto de conteúdo de campo');
    assert.strictEqual(els.pcSalvarBtn.textContent, 'Aplicar ao campo');
    assert.ok(els.pdfCaixaModal.classList._on);

    els.pcValor.value = '<p>Protocolo {FLUXO/PROTOCOLO} {FORM/CONSUMOS 1} {X/Y}</p>';
    await run(sb, 'pcSalvar()');
    assert.strictEqual(campo.valorTagForm, els.pcValor.value);
    assert.strictEqual(campo.valor, els.pcValor.value);
    assert.strictEqual(campo.tagsFormCampo.length, 1, 'só a tag do fluxo; o próprio campo e {X/Y} ficam de fora');
    assert.strictEqual(campo.tagsFormCampo[0].descricao, '{FLUXO/PROTOCOLO}');
    assert.strictEqual(campo.codFluxo, 18998);
    assert.strictEqual(campo.propriedade, '{"x":1}', 'propriedade não é tocada');
    assert.strictEqual(campo.campoAlterado, true);
    assert.strictEqual(sb.renders, 1);
    assert.ok(/Salvar Formulário/.test(sb.toasts[0]) && sb.toasts[0].includes('{X/Y}') && sb.toasts[0].includes('{FORM/CONSUMOS 1}'));
    assert.ok(!els.pdfCaixaModal.classList._on, 'modal fechado');
  });

  await caso('codFluxo do campo fora dos fluxos ativos é zerado e não busca tags', async () => {
    const campo = { codCampo: 30, codFormularioCampo: 1, valor: '', codFluxo: 4242 };
    const { sb, els, chamadas } = novoContexto({ campo });
    await run(sb, 'abrirConsumoConteudoModal()');
    assert.strictEqual(run(sb, '__csCtx().codFluxo'), '');
    assert.strictEqual(els.pcFluxoConsumo.value, '');
    assert.strictEqual(chamadas.length, 1, 'sem fluxo não chama listarFormularioTag');
    els.pcValor.value = 'texto sem tag';
    await run(sb, 'pcSalvar()');
    assert.strictEqual(campo.valor, 'texto sem tag');
    assert.strictEqual(campo.codFluxo, '');
    assert.strictEqual(campo.tagsFormCampo.length, 0);
  });

  await caso('trocar fluxo recarrega as tags do novo fluxo', async () => {
    const campo = { codCampo: 30, codFormularioCampo: 1, valor: '', codFluxo: '' };
    const { sb, chamadas } = novoContexto({ campo });
    await run(sb, 'abrirConsumoConteudoModal()');
    await run(sb, 'csTrocarFluxo("19000")');
    assert.strictEqual(run(sb, '__csCtx().codFluxo'), '19000');
    assert.ok(chamadas[chamadas.length - 1].endsWith('listarFormularioTag?codFluxo=19000'));
  });

  await caso('formulário não salvo: avisa e não chama o ACTO', async () => {
    const campo = { codCampo: 30, codFormularioCampo: -1, valor: '' };
    const { sb, chamadas } = novoContexto({ campo, codFormulario: 0 });
    await run(sb, 'abrirConsumoConteudoModal()');
    assert.strictEqual(sb.alertas.length, 0);
    assert.ok(sb.toasts.some(m => /Salve o formul/.test(m)));
    assert.strictEqual(chamadas.length, 0);
    assert.strictEqual(run(sb, '__modo()'), 'caixa');
  });

  await caso('outro tipo de campo não abre; modo caixa restaura rótulos e solta o campo', async () => {
    const { sb, els, chamadas } = novoContexto({ campo: { codCampo: 2 } });
    await run(sb, 'abrirConsumoConteudoModal()');
    assert.strictEqual(chamadas.length, 0);
    run(sb, 'pcAplicarModo("consumo"); pcAplicarModo("caixa")');
    assert.strictEqual(run(sb, '__csCtx()'), null);
    assert.strictEqual(els.pcSalvarBtn.textContent, 'Salvar caixa de texto');
    assert.strictEqual(els.pcValorLabel.textContent, 'Texto (HTML) *');
  });

  await caso('ligações no index.html', async () => {
    assert.ok(/30: \[ \/\/ Consumos[\s\S]{0,400}fn: 'abrirConsumoConteudoModal\(\)'/.test(SRC), 'botão no TYPE_PROPS[30]');
    assert.ok(/async function epAbrirCaixa\(idx\) \{\s*pcAplicarModo\('caixa'\);/.test(SRC), 'caixa de PDF volta ao modo caixa');
    assert.ok(/async function pcSalvar\(\) \{\s*if \(pcModo === 'consumo'\) \{ csSalvarConsumo\(\); return; \}/.test(SRC));
    assert.ok(SRC.includes('id="pcFluxoConsumo"') && SRC.includes('id="pcValorLabel"'));
  });

  await caso('Inserir: Consumos vai sem conteúdo; outros campos e a origem ficam intactos', async () => {
    const { sb } = novoContexto();
    sb.C = { codCampo: 30, nome: 'CSM', valor: '<p>x</p>', editorTexto: '<p>y</p>', valorTagForm: '<p>x</p>', tagsFormCampo: [{}], codFluxo: 1, propriedade: '{}' };
    const c = run(sb, 'csLimparConteudoInserir({ ...C })');
    ['valor', 'editorTexto', 'valorTagForm', 'tagsFormCampo', 'codFluxo'].forEach(k => assert.ok(!(k in c), k + ' removido'));
    assert.strictEqual(c.propriedade, '{}');
    assert.strictEqual(sb.C.valor, '<p>x</p>', 'função atua só no objeto recebido');
    const t = run(sb, 'csLimparConteudoInserir({ codCampo: 2, valor: "abc" })');
    assert.strictEqual(t.valor, 'abc', 'textbox mantém valor');
    assert.ok(/delete copy\._iaSubArquivo;\s*csLimparConteudoInserir\(copy\);/.test(SRC), 'montarPayloadInserir limpa o Consumos na cópia');
  });

  await caso('clone: lista Consumos com conteúdo, mapeia IDs por nome e troca no HTML', async () => {
    const camposA = [
      { codCampo: 30, codFormularioCampo: 900, nome: 'CSM_EMISSAO', valor: '<p>{ANÁLISE/CPF:(TEXTBOX)(ID100)} {REQ/ÁREA(TEXTBOX)(ID200)} {SUB/X(ID100-300)} {FLUXO/SERVICO} {OUTRO/Y(ID555)}</p>' },
      { codCampo: 30, codFormularioCampo: 901, nome: 'CSM_VAZIO', valor: '<p>&nbsp;</p>' },
      { codCampo: 2, codFormularioCampo: 100, nome: 'TXT_CPF' }
    ];
    const camposB = [{ codCampo: 2, codFormularioCampo: 200, nome: 'TXT_AREA' }, { codCampo: 2, codFormularioCampo: 300, nome: 'TXT_X' }];
    const { sb, chamadas } = novoContexto({ camposPorForm: {
      11: [{ codFormularioCampo: 9900, nome: 'csm_emissao' }, { codFormularioCampo: 1100, nome: 'TXT_CPF' }],
      22: [{ codFormularioCampo: 2200, nome: 'TXT_AREA' }]   // TXT_X não veio: fica sem par
    } });
    sb.F = [{ formulario: 'FORM A - COPIA', campos: camposA }, { formulario: 'FORM B - COPIA', campos: camposB }];
    sb.P = [{ campos: camposA, cod: 11 }, { campos: camposB, cod: 22 }, { campos: camposB, cod: 0 }];
    assert.strictEqual(run(sb, 'csConsumosComConteudo(F)').length, 1, 'Consumos só com marcação não entra');

    const [it] = await run(sb, 'csPrepararConsumosClone(F, P)');
    assert.strictEqual(chamadas.length, 2, 'formulário sem código novo não é consultado');
    assert.strictEqual(it.formulario, 'FORM A - COPIA');
    assert.strictEqual(it.campo, 'CSM_EMISSAO');
    assert.ok(it.html.includes('(ID1100)') && it.html.includes('(ID2200)') && it.html.includes('(ID1100-300)'));
    assert.ok(it.html.includes('{FLUXO/SERVICO}') && it.html.includes('(ID555)'));
    assert.deepStrictEqual([...it.semPar], ['300', '555'], 'outro cliente: todo ID sem par é cobrado');
    assert.strictEqual(sb.F[0].campos[0].valor.includes('(ID100)'), true, 'origem não é alterada');

    const [mesmo] = await run(sb, 'csPrepararConsumosClone(F, P, { mesmoCliente: true })');
    assert.deepStrictEqual([...mesmo.semPar], ['300'], 'mesmo cliente: ID de formulário não recriado segue válido');
    const msg = run(sb, 'csMsgClone([{ formulario: "FORM A - COPIA", campo: "CSM_EMISSAO", semPar: ["300"] }])');
    assert.ok(msg.includes('FORM A - COPIA › CSM_EMISSAO') && msg.includes('1 ID(s)'));
    assert.strictEqual(run(sb, 'csMsgClone([])'), '');
  });

  await caso('clone: nomes repetidos casam pela ordem; contagem diferente fica sem par', async () => {
    const origem = [{ codFormularioCampo: 1, nome: 'NOME' }, { codFormularioCampo: 2, nome: 'NOME' }, { codFormularioCampo: 3, nome: 'UF' }];
    const { sb } = novoContexto({ camposPorForm: { 7: [{ codFormularioCampo: 10, nome: 'NOME' }, { codFormularioCampo: 20, nome: 'NOME' }] } });
    sb.P = [{ campos: origem, cod: 7 }];
    const mapa = await run(sb, 'csMapaIdsClone(P)');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(mapa)), { 1: 10, 2: 20 });
  });

  await caso('ligações dos clones e do Salvar como NOVO', async () => {
    assert.strictEqual((SRC.match(/csPrepararConsumosClone\(consumosForms, paresIds/g) || []).length, 3, 'mesmo cliente, outro cliente/ambiente e cópia de formulário');
    assert.ok(SRC.includes("csPrepararConsumosClone(consumosForms, paresIds, { mesmoCliente: true })"));
    assert.strictEqual((SRC.match(/abrirConsumosPendentesModal\(consumosItens/g) || []).length, 4);
    assert.ok(/if \(o\.consumos\) p\.push\(\{ id: 'consumos'/.test(SRC), 'passo na checklist');
    assert.ok(SRC.includes('id="csPendModal"') && SRC.includes('id="csPendLista"'));
  });

  console.log(`\n${ok} casos OK`);
})().catch(e => { console.error(e); process.exit(1); });
