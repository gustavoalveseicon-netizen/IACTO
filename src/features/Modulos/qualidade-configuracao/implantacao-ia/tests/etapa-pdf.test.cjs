'use strict';
// Teste original do IACTO (t_etapa_pdf.js), agora sobre a tela portada.
/*
 * Implantação IA — "Etapa PDF" (layout do relatório + caixas de texto).
 *
 * Executa o bloco REAL entre os marcadores ===ETAPA-PDF-INICIO/FIM=== do
 * index.html com fixtures tiradas do HAR "har PDF da ETAPA" (fluxo 18998,
 * etapa 38894) e prova que:
 *
 *   1. etapa nunca configurada (pdfConfigurado 0, zeros no Carregar) abre com
 *      o padrão A4 do ACTO (21×29,7, margens 2,5, QR superior direito);
 *   2. o PUT Etapa/Atualizar leva o objeto inteiro do Carregar com os campos
 *      do layout alterados, pdfConfigurado 1 e `propriedade` como JSON em
 *      string — igual ao que o front do ACTO enviou no HAR;
 *   3. QR Code personalizado grava recuoHorizontal/recuoVertical dentro de
 *      `propriedade` e os limita à página menos o lado do QR (3,18 cm);
 *      qualquer outra posição remove os recuos;
 *   4. perfis viram o bitmask habPdf (Solic=1, Benef=2, UsuIdent=4, Exec=8)
 *      e voltam desmontados ao reabrir;
 *   5. ObterEtapaPdfCaixaTexto devolve as caixas do fluxo inteiro e só as da
 *      etapa aberta ficam na lista;
 *   6. o payload da caixa carrega em tagsFormCampo exatamente as tags
 *      {ORIGEM/CAMPO} presentes no HTML, no formato do InserirEtapaPdfCaixaTexto
 *      do HAR (seq 'caixaTextoEtapapdf', checked true), com codFluxo/codEtapa
 *      em string; edição preserva codEtapaPdf; validação barra nome/posição/
 *      texto vazios e imagem sem posição.
 *
 * Roda com Node puro: node t_etapa_pdf.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const HTML_PATH = process.env.IMPLANTACAO_HTML || require('./montarHtml.cjs');
const SRC = fs.readFileSync(HTML_PATH, 'utf-8');

const INI = '// ===ETAPA-PDF-INICIO===', FIM = '// ===ETAPA-PDF-FIM===';
const a = SRC.indexOf(INI), b = SRC.indexOf(FIM);
assert.ok(a > 0 && b > a, 'marcadores ETAPA-PDF não encontrados no index.html');
const BLOCO = SRC.slice(a, b);

// ---------------------------------------------------------------------------
// Fixtures (HAR "har PDF da ETAPA", fluxo 18998 / etapa 38894 — trechos)
// ---------------------------------------------------------------------------
const CARREGAR = { codFluxo: 18998, codEtapa: 38894, codFormulario: 26947, codCliente: 191, tipo: 0, sequencia: 3, tempo: 2, nome: 'ETAPA 1',
  estruturasAdm: [{ codEstrutura: 5581, tipo: 1, nome: 'INMOV' }], estruturasExe: [], estruturasCon: [],
  etapaAcoes: [{ codAcao: 1, codGrupoRegra: 93283, nome: 'AVANÇAR', codEtapaDestino: 38949 }],
  tipoPDF: 0, assDigital: 0, largura: 0, altura: 0, margemSuperior: 0, margemInferior: 0, margemDireita: 0, margemEsquerda: 0,
  paginacao: 0, qrCodePosicao: 0, pdfConfigurado: 0, incluirEmPdfFluxo: 0, inteiroTeor: 0, codUsuario: 0 };

// o que o front do ACTO enviou no PUT Etapa/Atualizar (só os campos do PDF)
const ATUALIZAR_HAR = { tipoPDF: 1, assDigital: 0, largura: 21, altura: 29.7, margemSuperior: 2.5, margemInferior: 2.5,
  margemDireita: 2.5, margemEsquerda: 2.5, paginacao: 0, qrCodePosicao: 3, pdfConfigurado: 1, caixasTexto: [] };

const OBTER_CAIXAS = [
  { codEtapaPdf: 14441, codFluxo: 18998, codEtapa: 38894, codCliente: 191, nome: 'Cabeçalho', posicaoTexto: 3, posicaoTextoDesc: 'Esquerda',
    valor: '<div><span>{FLUXO/AREAREPRESENTANTE}</span></div><div><span>{FLUXO/CARGOINTERESSADO}</span> <span>{FLUXO/CARGOREPRESENTANTE}</span></div>',
    replicarPaginas: 2, ocultarMoldura: 1, alteradoEmFmt: '24/09/2026', tagsFormCampo: [] },
  { codEtapaPdf: 99, codFluxo: 18998, codEtapa: 38949, nome: 'Rodapé outra etapa', posicaoTexto: 2, valor: 'x', replicarPaginas: 1, ocultarMoldura: 0 }
];

const TAGS = [
  { codEtapa: 0, codFluxo: 18998, codFormularioCampo: 0, descricao: '{FLUXO/AREAREPRESENTANTE}', codFormularioCampoFilho: 0, id: '0-0-0-60-18998-0', origem: '(FLUXO)', formularioCampo: 'ÁREA DO REPRESENTANTE 1, 2, 3 OU 4', campo: '(FLUXO)', dadosEtapa: 0, codTag: 60, sequencia: -2, codProtocolo: 0, codCampo: 0 },
  { codEtapa: 0, codFluxo: 18998, codFormularioCampo: 0, descricao: '{FLUXO/CARGOINTERESSADO}', codFormularioCampoFilho: 0, id: '0-0-0-50-18998-0', origem: '(FLUXO)', formularioCampo: 'CARGO DO INTERESSADO', campo: '(FLUXO)', dadosEtapa: 0, codTag: 50, sequencia: -2, codProtocolo: 0, codCampo: 0 },
  { codEtapa: 0, codFluxo: 18998, codFormularioCampo: 0, descricao: '{FLUXO/CARGOREPRESENTANTE}', codFormularioCampoFilho: 0, id: '0-0-0-61-18998-0', origem: '(FLUXO)', formularioCampo: 'CARGO DO REPRESENTANTE 1, 2, 3 OU 4', campo: '(FLUXO)', dadosEtapa: 0, codTag: 61, sequencia: -2, codProtocolo: 0, codCampo: 0 },
  { codEtapa: 0, codFluxo: 18998, codFormularioCampo: 0, descricao: '{INTEIROTEOR/DATAEMISSAO}', id: '0-0-0-86-18998-0', origem: '(INTEIROTEOR)', formularioCampo: 'DATA EMISSÃO', codTag: 86, sequencia: -3 }
];

// ---------------------------------------------------------------------------
// Contexto mínimo: o bloco referencia $, document, fetchRetry etc. só dentro
// das funções de DOM — aqui exercitamos as funções puras.
// ---------------------------------------------------------------------------
function novoContexto() {
  const sb = {
    console, JSON, Number, String, Object, Array, Map, Set, Promise, parseInt, parseFloat, encodeURIComponent, Error,
    ACTO: '', selFluxo: { codFluxo: 18998 },
    $: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} } }),
    document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, createElement: () => ({ style: {}, classList: { toggle() {} }, append() {}, appendChild() {} }) },
    fetchRetry: async () => { throw new Error('fetch não deveria ser chamado neste teste'); },
    esCarregarDetalhe: async () => CARREGAR, esEnviar: async () => ({}), esDetalheCache: {}, esResumoHtml: () => '',
    extrairArray: d => Array.isArray(d) ? d : (d && Array.isArray(d.data) ? d.data : []),
    norm: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    esc: s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), confirm: () => true, FileReader: function () {}
  };
  vm.createContext(sb);
  vm.runInContext(BLOCO, sb, { filename: 'etapa-pdf.js' });
  return sb;
}
const run = (sb, code) => vm.runInContext(code, sb);
const runJson = (sb, code) => JSON.parse(run(sb, 'JSON.stringify(' + code + ')'));

const sb = novoContexto();
sb.CARREGAR = CARREGAR; sb.OBTER_CAIXAS = OBTER_CAIXAS; sb.TAGS = TAGS;

let ok = 0;
function caso(nome, fn) { fn(); ok++; console.log('  ✔ ' + nome); }

console.log('\n1. valores iniciais de etapa nunca configurada');
caso('abre com o padrão A4 do ACTO', () => {
  const v = runJson(sb, 'epValoresIniciais(CARREGAR)');
  assert.strictEqual(v.tipoPDF, 0);
  assert.strictEqual(v.largura, 21); assert.strictEqual(v.altura, 29.7);
  ['margemSuperior', 'margemInferior', 'margemEsquerda', 'margemDireita'].forEach(k => assert.strictEqual(v[k], 2.5));
  assert.strictEqual(v.paginacao, 0); assert.strictEqual(v.qrCodePosicao, 3);
  assert.deepStrictEqual(v.perfis, { solic: false, benef: false, usuIdent: false, executor: false });
  assert.strictEqual(v.marcaDagua, null);
});
caso('etapa já configurada respeita o que veio do Carregar', () => {
  const v = runJson(sb, 'epValoresIniciais(Object.assign({}, CARREGAR, { pdfConfigurado: 1, largura: 10, altura: 15, paginacao: 2, qrCodePosicao: 7, propriedade: \'{"recuoHorizontal":1.5,"recuoVertical":2,"habPdf":9}\' }))');
  assert.strictEqual(v.largura, 10); assert.strictEqual(v.altura, 15); assert.strictEqual(v.paginacao, 2);
  assert.strictEqual(v.recuoHorizontal, 1.5); assert.strictEqual(v.recuoVertical, 2);
  assert.deepStrictEqual(v.perfis, { solic: true, benef: false, usuIdent: false, executor: true });
});

console.log('\n2. PUT Etapa/Atualizar reproduz o HAR');
caso('objeto inteiro + campos do PDF + propriedade em string', () => {
  const p = runJson(sb, 'epMontarPayload(CARREGAR, { tipoPDF: 1, assDigital: 0, largura: "21", altura: "29.7", margemSuperior: "2.5", margemInferior: "2.5", margemEsquerda: "2.5", margemDireita: "2.5", paginacao: "0", qrCodePosicao: "3", perfis: {} })');
  Object.keys(ATUALIZAR_HAR).forEach(k => assert.deepStrictEqual(p[k], ATUALIZAR_HAR[k], 'campo ' + k));
  // nada do Carregar se perde (estruturas, ações, códigos)
  assert.strictEqual(p.codEtapa, 38894); assert.strictEqual(p.codFormulario, 26947);
  assert.strictEqual(p.etapaAcoes.length, 1); assert.strictEqual(p.estruturasAdm.length, 1);
  assert.strictEqual(typeof p.propriedade, 'string');
  assert.deepStrictEqual(JSON.parse(p.propriedade), { habPdf: 0 });
  assert.strictEqual(p.marcaDagua, null);
});
caso('desativar zera assDigital mesmo com a caixa marcada', () => {
  const p = runJson(sb, 'epMontarPayload(CARREGAR, { tipoPDF: 0, assDigital: 1, perfis: {} })');
  assert.strictEqual(p.tipoPDF, 0); assert.strictEqual(p.assDigital, 0);
});
caso('vírgula decimal e campo vazio caem no padrão', () => {
  const p = runJson(sb, 'epMontarPayload(CARREGAR, { tipoPDF: 1, largura: "18,5", altura: "", perfis: {} })');
  assert.strictEqual(p.largura, 18.5); assert.strictEqual(p.altura, 29.7);
});

console.log('\n3. QR Code personalizado e recuos');
caso('posição 7 grava recuos limitados à página − 3,18 cm', () => {
  const p = runJson(sb, 'epMontarPayload(CARREGAR, { tipoPDF: 1, largura: 21, altura: 29.7, qrCodePosicao: "7", recuoHorizontal: "50", recuoVertical: "-3", perfis: {} })');
  const prop = JSON.parse(p.propriedade);
  assert.strictEqual(prop.recuoHorizontal, 17.8);
  assert.strictEqual(prop.recuoVertical, 0);
});
caso('outra posição remove recuos antigos da propriedade', () => {
  const p = runJson(sb, 'epMontarPayload(Object.assign({}, CARREGAR, { propriedade: \'{"recuoHorizontal":1,"recuoVertical":1,"habPdf":2,"outra":"fica"}\' }), { tipoPDF: 1, qrCodePosicao: "3", perfis: { benef: true } })');
  const prop = JSON.parse(p.propriedade);
  assert.strictEqual(prop.recuoHorizontal, undefined); assert.strictEqual(prop.recuoVertical, undefined);
  assert.strictEqual(prop.outra, 'fica'); assert.strictEqual(prop.habPdf, 2);
});
caso('propriedade inválida não derruba a montagem', () => {
  const p = runJson(sb, 'epMontarPayload(Object.assign({}, CARREGAR, { propriedade: "lixo{" }), { tipoPDF: 1, perfis: {} })');
  assert.deepStrictEqual(JSON.parse(p.propriedade), { habPdf: 0 });
});

console.log('\n4. bitmask habPdf');
caso('monta e desmonta igual ao permissaoPdf do ACTO', () => {
  assert.strictEqual(run(sb, 'epHabPdfMontar({ solic: true })'), 1);
  assert.strictEqual(run(sb, 'epHabPdfMontar({ benef: true })'), 2);
  assert.strictEqual(run(sb, 'epHabPdfMontar({ usuIdent: true })'), 4);
  assert.strictEqual(run(sb, 'epHabPdfMontar({ executor: true })'), 8);
  assert.strictEqual(run(sb, 'epHabPdfMontar({ solic: true, benef: true, usuIdent: true, executor: true })'), 15);
  assert.deepStrictEqual(runJson(sb, 'epHabPdfDesmontar(6)'), { solic: false, benef: true, usuIdent: true, executor: false });
  assert.deepStrictEqual(runJson(sb, 'epHabPdfDesmontar(undefined)'), { solic: false, benef: false, usuIdent: false, executor: false });
});

console.log('\n5. caixas de texto — filtro por etapa');
caso('só as caixas da etapa aberta', () => {
  const l = runJson(sb, 'epFiltrarCaixas(OBTER_CAIXAS, 38894)');
  assert.strictEqual(l.length, 1); assert.strictEqual(l[0].codEtapaPdf, 14441);
  assert.deepStrictEqual(runJson(sb, 'epFiltrarCaixas(null, 1)'), []);
});

console.log('\n6. payload da caixa de texto');
const CTX = 'ctx';
sb.ctx = { codFluxo: 18998, codEtapa: 38894, nomeEtapa: 'ETAPA 1' };
caso('inserção: tags do HTML no formato do HAR, códigos em string', () => {
  const p = runJson(sb, 'pcMontarPayload(' + CTX + ', null, { nome: " Cabeçalho ", posicaoTexto: "3", replicarPaginas: "2", ocultarMoldura: true, imagem: null, posicaoImagem: "", valor: OBTER_CAIXAS[0].valor }, TAGS)');
  assert.strictEqual(p.codFluxo, '18998'); assert.strictEqual(p.codEtapa, '38894');
  assert.strictEqual(p.codEtapaPdf, undefined);
  assert.strictEqual(p.nome, 'Cabeçalho'); assert.strictEqual(p.posicaoTexto, 3); assert.strictEqual(p.replicarPaginas, 2);
  assert.strictEqual(p.ocultarMoldura, 1); assert.strictEqual(p.ocultarMolduraCaixaTexto, 1);
  assert.strictEqual(p.imagem, null); assert.strictEqual(p.posicaoImagem, '');
  assert.strictEqual(p.obrigatorioTagForm, true); assert.strictEqual(p.valorTagForm, p.valor);
  assert.deepStrictEqual(p.tagsFormCampo.map(t => t.descricao), ['{FLUXO/AREAREPRESENTANTE}', '{FLUXO/CARGOINTERESSADO}', '{FLUXO/CARGOREPRESENTANTE}']);
  const t0 = p.tagsFormCampo[0];
  assert.strictEqual(t0.codTag, 60); assert.strictEqual(t0.id, '0-0-0-60-18998-0'); assert.strictEqual(t0.codFluxo, 18998);
  assert.strictEqual(t0.seq, 'caixaTextoEtapapdf'); assert.strictEqual(t0.selected, 0); assert.strictEqual(t0.checked, true);
  assert.strictEqual(t0.origem, '(FLUXO)'); assert.strictEqual(t0.formularioCampo, 'ÁREA DO REPRESENTANTE 1, 2, 3 OU 4');
});
caso('edição preserva codEtapaPdf e demais campos do Obter', () => {
  const p = runJson(sb, 'pcMontarPayload(' + CTX + ', OBTER_CAIXAS[0], { nome: "Novo", posicaoTexto: "1", replicarPaginas: "1", ocultarMoldura: false, imagem: "data:image/png;base64,QUJD", posicaoImagem: "2", valor: "<p>{INTEIROTEOR/DATAEMISSAO} e {TAG/INEXISTENTE}</p>" }, TAGS)');
  assert.strictEqual(p.codEtapaPdf, 14441); assert.strictEqual(p.codCliente, 191);
  assert.strictEqual(p.nome, 'Novo'); assert.strictEqual(p.posicaoTexto, 1); assert.strictEqual(p.replicarPaginas, 1);
  assert.strictEqual(p.ocultarMoldura, 0); assert.strictEqual(p.posicaoImagem, 2);
  assert.deepStrictEqual(p.tagsFormCampo.map(t => t.codTag), [86], 'tag desconhecida não entra');
});
caso('tag repetida no texto entra uma vez; sem tag → array vazio', () => {
  assert.deepStrictEqual(runJson(sb, 'pcExtrairTagsDoTexto("{A/B} x {A/B} {C}")'), ['{A/B}', '{C}']);
  assert.deepStrictEqual(runJson(sb, 'pcMontarTagsFormCampo("<b>sem tag</b>", TAGS, 18998)'), []);
  assert.deepStrictEqual(runJson(sb, 'pcMontarTagsFormCampo("{fluxo/cargointeressado}", TAGS, 18998).map(t => t.codTag)'), [50], 'casa sem diferenciar maiúsculas');
});
caso('validação barra o que o ACTO exige', () => {
  assert.deepStrictEqual(runJson(sb, 'pcValidar({ nome: "", posicaoTexto: "", valor: "" })'), ['informe o nome', 'escolha a posição', 'informe o texto']);
  assert.deepStrictEqual(runJson(sb, 'pcValidar({ nome: "a", posicaoTexto: "1", valor: "x", imagem: "data:image/png;base64,QQ==", posicaoImagem: "" })'), ['escolha a posição da imagem']);
  assert.deepStrictEqual(runJson(sb, 'pcValidar({ nome: "a", posicaoTexto: "1", valor: "x" })'), []);
});
caso('só data URL de imagem vai para o <img>', () => {
  assert.strictEqual(run(sb, 'epDataUrlImagemValida("data:image/png;base64,iVBORw0KGgo=")'), true);
  assert.strictEqual(run(sb, 'epDataUrlImagemValida("data:image/svg+xml;base64,PHN2Zz4=")'), true);
  assert.strictEqual(run(sb, 'epDataUrlImagemValida("javascript:alert(1)")'), false);
  assert.strictEqual(run(sb, 'epDataUrlImagemValida("data:text/html;base64,PHNjcmlwdD4=")'), false);
  assert.strictEqual(run(sb, 'epDataUrlImagemValida(null)'), false);
});

console.log('\n7. editor visual');
caso('documento do editor: HTML preservado, tags como badge, CSP', () => {
  const h = run(sb, 'pcMontarPreviaHtml("<b>Protocolo</b> {FLUXO/PROTOCOLO}")');
  assert.ok(h.startsWith('<!doctype html>'));
  assert.ok(h.includes('<b>Protocolo</b> <span class="ep-tag"'), 'HTML do usuário mantido');
  assert.ok(/<span class="ep-tag" contenteditable="false" data-tag="\{FLUXO\/PROTOCOLO\}">\{FLUXO\/PROTOCOLO\}<button[^>]*class="ep-tag-x"/.test(h), 'badge não editável com botão de remover');
  assert.ok(h.includes("default-src 'none'"), 'CSP bloqueia recurso externo');
  assert.ok(run(sb, 'pcMontarPreviaHtml(null)').includes('<body></body>'));
});
caso('badge escapa a tag e não mexe em tag dentro de atributo/elemento', () => {
  const h = run(sb, 'pcHtmlParaEditor("<a title=\\"{X<b>}\\">{A/B}</a> {C&D}")');
  assert.ok(!h.includes('data-tag="{X'), 'chave com < não é tag');
  assert.ok(h.includes('data-tag="{A/B}"'));
  assert.ok(h.includes('data-tag="{C&amp;D}"'), 'conteúdo escapado no atributo');
});

console.log('\n8. clone da Etapa PDF para outro fluxo');
// iaRemapIdsTexto vive fora do bloco: extrai a função REAL do fonte (nível de
// módulo) em vez de reescrevê-la no harness
const mRemap = SRC.match(/^ {4}function iaRemapIdsTexto\(txt, mapa\) \{[\s\S]*?^ {4}\}/m);
assert.ok(mRemap, 'iaRemapIdsTexto não encontrada no index.html');
run(sb, mRemap[0]);
sb.TAGS_DEST = [
  { codEtapa: 900, codFluxo: 777, codFormularioCampo: 555, descricao: '{ETAPA1/CANAL:(COMBOBOX)(ID555)}', origem: 'ETAPA 1', codTag: 0, sequencia: 3, codCampo: 7 },
  { codEtapa: 0, codFluxo: 777, codFormularioCampo: 0, descricao: '{FLUXO/CARGOINTERESSADO}', origem: '(FLUXO)', codTag: 50, sequencia: -2 }
];
sb.CAIXA_ORIG = { codEtapaPdf: 14441, codFluxo: 18998, codEtapa: 38894, nome: 'Cabeçalho', posicaoTexto: 3, replicarPaginas: 1, ocultarMoldura: 1,
  imagem: null, posicaoImagem: '', valor: '<p>{FLUXO/CARGOINTERESSADO} {ETAPA1/CANAL:(COMBOBOX)(ID785856)} {ETAPA1/SUMIU:(TEXT)(ID785999)}</p>' };
caso('valida as tags do HTML contra as do fluxo destino', () => {
  const v = runJson(sb, 'epValidarTagsDestino("{FLUXO/CARGOINTERESSADO} {fluxo/cargointeressado} {X/Y}", TAGS_DEST)');
  assert.deepStrictEqual(v.ok, ['{FLUXO/CARGOINTERESSADO}', '{fluxo/cargointeressado}']);
  assert.deepStrictEqual(v.faltantes, ['{X/Y}']);
});
caso('caixa clonada: IDs remapeados, tags conferidas, sem herdar codEtapaPdf', () => {
  const p = runJson(sb, 'epPrepararCaixaClone(CAIXA_ORIG, { codFluxo: 777, codEtapa: 900 }, { "785856": 555 }, TAGS_DEST)');
  assert.ok(p.payload.valor.includes('(ID555)'), 'ID do campo trocado pelo do destino');
  assert.ok(!p.payload.valor.includes('785856'));
  assert.strictEqual(p.payload.valorTagForm, p.payload.valor);
  assert.strictEqual(p.payload.codFluxo, '777'); assert.strictEqual(p.payload.codEtapa, '900');
  assert.strictEqual(p.payload.codEtapaPdf, undefined, 'insere caixa nova, não atualiza a da origem');
  assert.strictEqual(p.payload.nome, 'Cabeçalho'); assert.strictEqual(p.payload.posicaoTexto, 3);
  assert.strictEqual(p.payload.replicarPaginas, 1); assert.strictEqual(p.payload.ocultarMoldura, 1);
  assert.deepStrictEqual(p.payload.tagsFormCampo.map(t => t.descricao).sort(), ['{ETAPA1/CANAL:(COMBOBOX)(ID555)}', '{FLUXO/CARGOINTERESSADO}']);
  assert.ok(p.payload.tagsFormCampo.every(t => t.codFluxo === 777 && t.seq === 'caixaTextoEtapapdf'));
  assert.deepStrictEqual(p.faltantes, ['{ETAPA1/SUMIU:(TEXT)(ID785999)}'], 'campo sem correspondente vai ao relatório');
});
caso('detecta PDF configurado e texto com ID de campo', () => {
  assert.strictEqual(run(sb, 'epTemPdf(CARREGAR)'), false);
  assert.strictEqual(run(sb, 'epTemPdf(Object.assign({}, CARREGAR, { tipoPDF: 1 }))'), true);
  assert.strictEqual(run(sb, 'epTemPdf(Object.assign({}, CARREGAR, { pdfConfigurado: 1 }))'), true);
  assert.strictEqual(run(sb, 'epTextoTemIdCampo("{FLUXO/X}")'), false);
  assert.strictEqual(run(sb, 'epTextoTemIdCampo("{E/X:(TEXT)(ID12-3)}")'), true);
});
caso('relatório do clone', () => {
  assert.strictEqual(run(sb, 'epMsgClone({ layoutsTotal: 0, caixasTotal: 0, falhas: [], tagsFaltantes: [] })'), '');
  const m = run(sb, 'epMsgClone({ layoutsOk: 2, layoutsTotal: 2, caixasOk: 1, caixasTotal: 2, falhas: ["Rodapé @ ETAPA 2 (HTTP 500)"], tagsFaltantes: ["Cabeçalho @ ETAPA 1: {X/Y}"] })');
  assert.ok(m.includes('2/2 layout(s), 1/2 caixa(s)'));
  assert.ok(m.includes('Tags sem correspondente no destino') && m.includes('{X/Y}'));
  assert.ok(m.includes('Falhas: Rodapé @ ETAPA 2 (HTTP 500)'));
  assert.ok(!m.includes('✓'));
  assert.ok(run(sb, 'epMsgClone({ layoutsOk: 1, layoutsTotal: 1, caixasOk: 0, caixasTotal: 0, falhas: [], tagsFaltantes: [] })').endsWith('✓'));
});

console.log('\n' + ok + ' casos OK\n');
