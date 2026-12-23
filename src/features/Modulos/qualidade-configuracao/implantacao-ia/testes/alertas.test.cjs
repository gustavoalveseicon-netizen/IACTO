// Teste original do IACTO (t_alertas.js), agora sobre a tela portada.
// Teste do bloco ALERTAS DA ETAPA do Implantação IA (index.html).
// Roda o trecho entre "── ALERTAS DA ETAPA" e "── REGRAS DE INVISIBILIDADE" num
// sandbox com DOM mínimo e confere o payload contra o InserirAlerta capturado
// no HAR "har Alerta.har" (17/09/2026) e as regras do fluxoEtapaAlertasController.
//   node t_alertas.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('./montarHtml.cjs'), 'utf8');
const ini = html.indexOf('// ── ALERTAS DA ETAPA');
const fim = html.indexOf('// ── REGRAS DE INVISIBILIDADE', ini);
assert(ini > 0 && fim > ini, 'bloco de alertas não encontrado');
const src = html.slice(ini, fim);

// ── DOM mínimo ──────────────────────────────────────────────────────────────
const els = {};
function el(id) {
  if (!els[id]) els[id] = { id, value: '', checked: false, disabled: false, innerHTML: '', textContent: '', title: '', style: {}, dataset: {}, classList: { add() { }, remove() { } } };
  return els[id];
}
let marcados = {};   // seletor → lista de {checked, dataset}
const ctx = {
  console, JSON, Number, String, parseInt, parseFloat, isNaN, Math, Promise, Set, Array, Object, Error, RegExp, Date,
  $: el,
  document: { querySelectorAll: sel => marcados[sel] || [] },
  esc: s => String(s ?? ''),
  norm: s => String(s ?? '').toLowerCase(),
  selFluxo: { codFluxo: 18998 },
  fluxoEtapasTodas: [],
  ACTO: '', fetchRetry: async () => { throw new Error('sem rede no teste'); }, jsonArr: async () => [],
  extrairArray: d => (d && d.data) || [],
  showOv() { }, hideOv() { }, alert() { }, confirmarAsync: async () => true,
  linhasDaEtapa: () => [], acenderIco() { }, window: {}, FileReader: function () { },
};
ctx.window = ctx;
vm.createContext(ctx);
// `let/const` de nível de script viram globais do contexto por meio de um wrapper
// que exporta o que o teste precisa
vm.runInContext(src + `
;this.__t = { AL_DESTINOS, AL_BIT_OUTROS, AL_BIT_CAMPO, alConteudoEmail, alParaMinutos, alMontarCanal, alMontarAnexo,
  alValidar, alTemposAtivos, alMaskAtual, alCarregarCanal, setEstado(o) { Object.assign(this, o); },
  get() { return { alOrigCanal, alTagsTodas, alCamposAnexo, alAnexos, alImagem, alEmails }; },
  set(o) { if (o.alOrigCanal) alOrigCanal = o.alOrigCanal; if (o.alTagsTodas) alTagsTodas = o.alTagsTodas;
    if (o.alCamposAnexo) alCamposAnexo = o.alCamposAnexo; if (o.alAnexos) alAnexos = o.alAnexos;
    if ('alImagem' in o) alImagem = o.alImagem; if (o.alEmails) alEmails = o.alEmails; } };`, ctx);
const T = ctx.__t;
// objetos vêm de outro realm (vm): compara por forma, não por protótipo
const eq = (a, b, msg) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), msg);

let n = 0, ok = 0;
function caso(nome, fn) {
  n++;
  try { fn(); ok++; console.log('  ok  ' + nome); }
  catch (e) { console.log('  FALHA ' + nome + '\n        ' + (e.message || e).toString().split('\n')[0]); }
}

// estado de formulário: zera tudo e aplica valores
function form(P, v) {
  const base = { Corpo: '', Tipo: '1', Sla: '', Percentual: '0', Instantaneo: true, Conteudo: '1',
    PendDias: '0', PendHoras: '0', PendMin: '0', PerDias: '0', PerHoras: '0', PerMin: '0' };
  Object.entries({ ...base, ...v }).forEach(([k, val]) => {
    const e = el('al' + P + k);
    if (typeof val === 'boolean') e.checked = val; else e.value = String(val);
  });
}
function formEmail(v) {
  const base = { Assunto: '', Remetente: '', Historico: true, ConteudoDesc: true, ConteudoInfoEtapa: false,
    AlertaAnexo: false, EtapaAnexo: false, AlertaPdf: false, CampoForm: '' };
  Object.entries({ ...base, ...v }).forEach(([k, val]) => {
    const e = el('alE' + k);
    if (typeof val === 'boolean') e.checked = val; else e.value = String(val);
  });
}
function destinos(P, bits) {
  marcados['#al' + P + 'Notificar .al-dest-' + P] = bits.map(b => ({ checked: true, dataset: { bit: String(b) } }));
}
// canal aplicação não tem periodicidade na tela — o $ nunca deve criá-lo
function semPerA() { delete els.alAPerDias; delete els.alAPerHoras; delete els.alAPerMin; delete els.alAFreqWrap; }

console.log('1. conteudo do e-mail (validarForm do ACTO)');
caso('descrição só → 1', () => assert.strictEqual(T.alConteudoEmail(true, false), 1));
caso('descrição + info → 2', () => assert.strictEqual(T.alConteudoEmail(true, true), 2));
caso('só info → 3', () => assert.strictEqual(T.alConteudoEmail(false, true), 3));
caso('nenhum → 0', () => assert.strictEqual(T.alConteudoEmail(false, false), 0));

console.log('2. durações (converterDuracao)');
caso('7 dias = 10080 min (HAR)', () => assert.strictEqual(T.alParaMinutos(7, 0, 0), 10080));
caso('1d 2h 3min', () => assert.strictEqual(T.alParaMinutos('1', '2', '3'), 1563));

console.log('3. payload do canal e-mail = HAR InserirAlerta');
const HAR_EMAIL = { destinatario: 8, envioEmail: 1, envioAplicacao: 0, instantaneo: 1, percentual: 0, tempoFrequencia: 10080,
  tempoPendente: 0, tipo: 1, conteudo: 1, conteudoInfoEtapa: false, alertaPdf: false, historico: 1, assunto: 'Teste',
  remetente: 'Teste', imagem: '', tipoEnvio: 1 };
caso('chaves e valores do detalhe e-mail', () => {
  T.set({ alOrigCanal: {}, alTagsTodas: [{ descricao: '{FLUXO/AREAINTERESSADO}', origem: 'FLUXO' }, { descricao: '{FLUXO/NAOUSADA}' }] });
  form('E', { Corpo: '<div><span>{FLUXO/AREAINTERESSADO}</span></div>', Tipo: '1', Instantaneo: true, PerDias: '7' });
  formEmail({ Assunto: 'Teste', Remetente: 'Teste', Historico: true, ConteudoDesc: true });
  destinos('E', [8]);
  const ch = T.alMontarCanal('E');
  Object.entries(HAR_EMAIL).forEach(([k, v]) => eq(ch[k], v, 'chave ' + k));
  assert.strictEqual(ch.valorTagForm, ch.corpo);
  assert.strictEqual(ch.tagsFormCampo.length, 1, 'só a tag presente no corpo');
  assert.strictEqual(ch.tagsFormCampo[0].seq, 'alertaEmail');
  eq(ch.alertasTag, []);
  assert.ok(!('imagemEmail' in ch), 'sem imagem não manda imagemEmail');
  assert.ok(!('anexosEtapa' in ch));
});
caso('só Informação de Etapa → conteudo 3 e corpo vazio', () => {
  form('E', { Corpo: 'texto', PerDias: '7' }); formEmail({ ConteudoDesc: false, ConteudoInfoEtapa: true }); destinos('E', [1]);
  const ch = T.alMontarCanal('E');
  assert.strictEqual(ch.conteudo, 3); assert.strictEqual(ch.corpo, ''); assert.strictEqual(ch.conteudoInfoEtapa, true);
});
caso('pendente não instantâneo: manda pendência e periodicidade', () => {
  form('E', { Tipo: '1', Instantaneo: false, PendDias: '1', PerHoras: '2' }); formEmail({}); destinos('E', [1]);
  const ch = T.alMontarCanal('E');
  assert.strictEqual(ch.tempoPendente, 1440); assert.strictEqual(ch.tempoFrequencia, 120); assert.strictEqual(ch.instantaneo, 0);
});
caso('tipo SLA: codSla, percentual ×100, sem pendência', () => {
  form('E', { Tipo: '0', Sla: '77', Percentual: '50', PendDias: '3', PerDias: '1' }); formEmail({}); destinos('E', [1]);
  const ch = T.alMontarCanal('E');
  assert.strictEqual(ch.codSla, 77); assert.strictEqual(ch.percentual, 5000);
  assert.strictEqual(ch.tempoPendente, 0); assert.strictEqual(ch.tempoFrequencia, 1440);
});
caso('Atender/Finalizar: nenhum tempo, percentual 0', () => {
  form('E', { Tipo: '3', Instantaneo: false, PendDias: '3', PerDias: '1', Percentual: '20' }); formEmail({}); destinos('E', [1]);
  const ch = T.alMontarCanal('E');
  assert.strictEqual(ch.tempoPendente, 0); assert.strictEqual(ch.tempoFrequencia, 0); assert.strictEqual(ch.percentual, 0); assert.strictEqual(ch.codSla, 0);
});

console.log('4. canal aplicação (tipoEnvio 3) = HAR');
const HAR_APLIC = { envioAplicacao: 1, destinatario: 3, envioApp: 0, percentual: 0, tempoPendente: 0, tipo: 1, instantaneo: 1, tipoEnvio: 3 };
caso('detalhe aplicação', () => {
  semPerA();
  form('A', { Corpo: '<div>Teste 123</div>', Conteudo: '1' }); destinos('A', [1, 2]);
  const ch = T.alMontarCanal('A');
  Object.entries(HAR_APLIC).forEach(([k, v]) => eq(ch[k], v, 'chave ' + k));
  assert.strictEqual(ch.tempoFrequencia, 0, 'aplicação nunca tem periodicidade');
  assert.strictEqual(ch.envioEmail, 0);
  assert.ok(!('assunto' in ch) && !('historico' in ch), 'campos de e-mail não vazam para aplicação');
});
caso('aplicação pendente não instantânea: só pendência', () => {
  form('A', { Instantaneo: false, PendHoras: '5' }); destinos('A', [1]);
  const ch = T.alMontarCanal('A');
  assert.strictEqual(ch.tempoPendente, 300); assert.strictEqual(ch.tempoFrequencia, 0);
});
caso('app (push, tipoEnvio 2) tem pendência e periodicidade', () => {
  form('P', { Instantaneo: false, PendMin: '30', PerDias: '1' }); destinos('P', [2]);
  const ch = T.alMontarCanal('P');
  assert.strictEqual(ch.tipoEnvio, 2); assert.strictEqual(ch.envioApp, 1);
  assert.strictEqual(ch.tempoPendente, 30); assert.strictEqual(ch.tempoFrequencia, 1440);
  assert.strictEqual(ch.tagsFormCampo.length, 0);
});

console.log('5. edição preserva o que a tela não edita');
caso('codConfigAlertaDetalhe e propriedade sobrevivem; propriedade vira string', () => {
  T.set({ alOrigCanal: { E: { codConfigAlertaDetalhe: 555, propriedade: { x: 1 }, anexosEtapa: [{ codEtapa: 1 }], imagemEmail: { base64: 'velho' }, corpo: 'antigo', destinatario: 4096 } } });
  form('E', { Corpo: 'novo', PerDias: '1' }); formEmail({}); destinos('E', [1]);
  const ch = T.alMontarCanal('E');
  assert.strictEqual(ch.codConfigAlertaDetalhe, 555);
  assert.strictEqual(ch.propriedade, '{"x":1}');
  assert.strictEqual(ch.corpo, 'novo'); assert.strictEqual(ch.destinatario, 1);
  assert.ok(!('anexosEtapa' in ch), 'anexosEtapa antigo não volta se a opção estiver desmarcada');
  assert.ok(!('imagemEmail' in ch), 'imagem removida na tela não volta do original');
  T.set({ alOrigCanal: {} });
});
caso('propriedade já string passa intacta', () => {
  T.set({ alOrigCanal: { E: { propriedade: '{"a":2}' } } });
  form('E', { PerDias: '1' }); formEmail({}); destinos('E', [1]);
  assert.strictEqual(T.alMontarCanal('E').propriedade, '{"a":2}');
  T.set({ alOrigCanal: {} });
});

console.log('6. anexos, PDF e imagem do e-mail');
caso('imagem escolhida vai em imagemEmail {base64, nome} e imagem = ""', () => {
  T.set({ alImagem: { base64: 'QUJD', nome: 'logo.png' } });
  form('E', { PerDias: '1' }); formEmail({}); destinos('E', [1]);
  const ch = T.alMontarCanal('E');
  eq(ch.imagemEmail, { base64: 'QUJD', nome: 'logo.png' }); assert.strictEqual(ch.imagem, '');
  T.set({ alImagem: null });
});
caso('anexos da etapa: marcados vão; nenhum marcado = todos; camposVinculados expandem', () => {
  T.set({ alCamposAnexo: [
    { codEtapa: 1, codFormularioCampo: 10, codFormularioCampoPai: 0 },
    { codEtapa: 2, codFormularioCampo: 20, codFormularioCampoPai: 0, camposVinculados: [{ codEtapa: 2, codFormularioCampo: 21, codFormularioCampoPai: 20 }, { codEtapa: 2, codFormularioCampo: 22, codFormularioCampoPai: 20 }] }] });
  form('E', { PerDias: '1' }); formEmail({ EtapaAnexo: true }); destinos('E', [1]);
  marcados['#alEEtapaAnexoLista .al-anexo-etapa'] = [{ checked: true, dataset: { i: '1' } }];
  let ch = T.alMontarCanal('E');
  eq(ch.anexosEtapa, [{ codEtapa: 2, codFormularioCampo: 21, codFormularioCampoPai: 20 }, { codEtapa: 2, codFormularioCampo: 22, codFormularioCampoPai: 20 }]);
  marcados['#alEEtapaAnexoLista .al-anexo-etapa'] = [];
  ch = T.alMontarCanal('E');
  assert.strictEqual(ch.anexosEtapa.length, 3, 'nenhum marcado = todos (1 simples + 2 vinculados)');
  T.set({ alCamposAnexo: [] });
});
caso('PDF: etapas marcadas; nenhuma = todasEtapas com todas as tipoPDF=1', () => {
  ctx.fluxoEtapasTodas = [{ codEtapa: 11, nome: 'A', tipoPDF: 1 }, { codEtapa: 12, nome: 'B', tipoPDF: 0 }, { codEtapa: 13, nome: 'C', tipoPDF: 1 }];
  formEmail({ AlertaPdf: true });
  marcados['#alEPdfLista .al-pdf-etapa'] = [{ checked: true, dataset: { cod: '13' } }];
  let an = T.alMontarAnexo();
  eq(an, { etapas: [13] });
  marcados['#alEPdfLista .al-pdf-etapa'] = [];
  an = T.alMontarAnexo();
  assert.strictEqual(an.todasEtapas, true); eq(an.etapas, [11, 13]);
  formEmail({ AlertaPdf: false });
  eq(T.alMontarAnexo(), {}, 'sem PDF nem arquivos → anexo vazio, como no HAR');
});
caso('arquivos do alerta → anexo.valoresAnexo', () => {
  T.set({ alAnexos: [{ extensao: 'pdf', base64: 'QQ==', nome: 'a.pdf', imagem: false }] });
  formEmail({ AlertaAnexo: true });
  eq(T.alMontarAnexo().valoresAnexo, [{ extensao: 'pdf', base64: 'QQ==', nome: 'a.pdf', imagem: false }]);
  T.set({ alAnexos: [] });
});

console.log('7. carga para edição (carregarAlertaEtapa)');
caso('conteudo 2 marca descrição e info; percentual /100; codSla', () => {
  T.alCarregarCanal('E', { corpo: 'x', tipo: 0, codSla: 9, percentual: 5000, instantaneo: 0, tempoPendente: 1500, tempoFrequencia: 10080, conteudo: 2, historico: 1, destinatario: 8 });
  assert.strictEqual(el('alEConteudoDesc').checked, true); assert.strictEqual(el('alEConteudoInfoEtapa').checked, true);
  assert.strictEqual(String(el('alEPercentual').value), '50'); assert.strictEqual(el('alESla').value, '9'); assert.strictEqual(el('alETipo').value, '0');
  assert.strictEqual(String(el('alEPendDias').value), '1'); assert.strictEqual(String(el('alEPendHoras').value), '1'); assert.strictEqual(String(el('alEPerDias').value), '7');
});
caso('conteudo 0 desmarca os dois', () => {
  T.alCarregarCanal('E', { conteudo: 0, destinatario: 1 });
  assert.strictEqual(el('alEConteudoDesc').checked, false); assert.strictEqual(el('alEConteudoInfoEtapa').checked, false);
});

console.log('8. validação (validarNotificar/validarTempo)');
function prepValid() {
  el('alNome').value = 'X'; el('alChkE').checked = true; el('alChkA').checked = false; el('alChkP').checked = false;
  form('E', { Corpo: 'c', PerDias: '7' }); formEmail({}); destinos('E', [1]); T.set({ alEmails: [] });
}
caso('válido → sem mensagem', () => { prepValid(); assert.strictEqual(T.alValidar(), ''); });
caso('sem destinatário', () => { prepValid(); destinos('E', []); assert.match(T.alValidar(), /destinatário/); });
caso('tipo SLA sem SLA escolhido', () => { prepValid(); form('E', { Corpo: 'c', Tipo: '0', PerDias: '1' }); assert.match(T.alValidar(), /SLA/); });
caso('periodicidade zero', () => { prepValid(); form('E', { Corpo: 'c', PerDias: '0' }); assert.match(T.alValidar(), /periodicidade/); });
caso('pendência zero quando não instantâneo', () => { prepValid(); form('E', { Corpo: 'c', Instantaneo: false, PerDias: '1' }); assert.match(T.alValidar(), /pendência/); });
caso('Atender não exige tempo', () => { prepValid(); form('E', { Corpo: 'c', Tipo: '3' }); assert.strictEqual(T.alValidar(), ''); });
caso('outros e-mails (bit 16) sem lista', () => { prepValid(); destinos('E', [16]); assert.match(T.alValidar(), /e-mail/); });
caso('bit 16 com lista passa', () => { prepValid(); destinos('E', [16]); T.set({ alEmails: [{ email: 'a@b.co' }] }); assert.strictEqual(T.alValidar(), ''); });
caso('campo do formulário (bit 64) sem campo', () => { prepValid(); destinos('E', [64]); assert.match(T.alValidar(), /campo do formulário/i); });
caso('descrição marcada com corpo vazio', () => { prepValid(); form('E', { Corpo: '', PerDias: '7' }); assert.match(T.alValidar(), /corpo/); });
caso('aplicação exige corpo salvo conteudo 3', () => {
  prepValid(); el('alChkA').checked = true; semPerA(); form('A', { Corpo: '', Conteudo: '1' }); destinos('A', [1]);
  assert.match(T.alValidar(), /aplicação/);
  form('A', { Corpo: '', Conteudo: '3' }); assert.strictEqual(T.alValidar(), '');
});

console.log('\n' + ok + '/' + n + ' casos OK');
process.exit(ok === n ? 0 : 1);
