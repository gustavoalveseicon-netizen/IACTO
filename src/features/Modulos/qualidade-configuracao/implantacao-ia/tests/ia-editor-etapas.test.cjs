'use strict';
// Teste original do IACTO (t_ia_editor_etapas.js), agora sobre a tela portada.
/*
 * Editor completo por etapa do rascunho (Implantação IA): carrega do HTML as
 * funções de base/linhagem/propagação e testa em vm, sem navegador nem rede.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(process.env.IMPL_HTML || require('./montarHtml.cjs'), 'utf8');

function extrair(nome) {
  const i = html.search(new RegExp('\\n    (async )?function ' + nome + '\\('));
  assert.ok(i >= 0, 'função ausente: ' + nome);
  const ini = html.indexOf('function', i);
  const m = /\r?\n    \}\r?\n/g;
  m.lastIndex = ini;
  const r = m.exec(html);
  assert.ok(r);
  return html.slice(html.lastIndexOf('\n', ini) + 1, r.index + r[0].length);
}

const nomes = ['iaBaseRegistroIdx', 'iaCamposComBase', 'iaRenumerarSecoes', 'iaCriarCampoLocal',
  'iaCampoActoParaPlano', 'normalizarCamposEditor', 'iaClonarCamposEditor', 'iaVincularCamposPlano',
  'iaLinhagensEditor', 'iaResumoEstadoEditor', 'iaDeltaEditor', 'iaConfigComparavel', 'iaOrdemEditor',
  'iaRemapearConfig', 'iaAplicarDeltaEditor', 'iaPropagarRascunho', 'iaPrepararEditor', 'iaCamposFormularioPlano',
  // dependências trazidas na unificação com o /ia (itens de radio/combo)
  'campoTemFonteExterna', 'aiResumoOpcoes', 'aiValidarOpcoes', 'aiAplicarOpcoes', 'aplicarItensInternos',
  'iaCopiarItensEditor', 'propObjOf', 'iaEhSubform'];

let seqCampo = 0;
const ctx = vm.createContext({
  JSON, Map, Set, WeakMap, Math, Number, String, Object, Array, parseInt, Error,
  novoCampoActo: cod => ({ codCampo: cod, codFormularioCampo: 'tmp' + (++seqCampo), nome: 'CAMPO', title: '',
    legenda: 'Campo', descricao: '', habilitado: 1, habilitadoActo: 1, habilitadoPortal: 1,
    mandatory: '0', mandatoryActo: 0, mandatoryPortal: 0, propriedade: {} }),
  flag: v => v === true || v === 1 || v === '1' || v === 'true',
  campoLargura: c => parseInt(c.colbsmd, 10) || 12,
  iaEditKey: null, iaModoEdicao: false, iaPlano: null,
  selCampo: null, campos: [], selCampos: []
});
vm.runInContext(`
  const iaUP = s => String(s || '').trim().toUpperCase();
  const IA_LABEL_STYLE = '{}';
  ${html.match(/^ *const iaChaveCampoEditor = .*$/m)[0]}
  let iaBase = { campos: [
    { codFormularioCampo: 990, codFormularioCampoPai: 1, codCampo: 2, nome: 'TXT_BASE', legenda: 'Base', ordenacao: 1 },
    { codFormularioCampo: 991, codFormularioCampoPai: 2, codCampo: 1, nome: 'LBL_REGISTRO', legenda: 'REGISTRO', ordenacao: 1 }] };
  const iaEditor = { ativo: null, original: null, formularios: new WeakMap(), vinculos: new WeakMap(), seq: 0 };
  let iaExecLedger = null;
  ${nomes.map(extrair).join('\n')}
`, ctx);
const run = c => JSON.parse(JSON.stringify(vm.runInContext(`(${c})`, ctx) ?? null));
const runRaw = c => vm.runInContext(c, ctx);

// 1) iaCamposComBase: uma seção por Label, base preservado, rodapé no fim
const campos = run(`iaCamposComBase([
  { nome: 'LBL_A', tipoCampo: 1, legenda: 'A' }, { nome: 'TXT_1', tipoCampo: 2, legenda: 'Um' },
  { nome: 'LBL_B', tipoCampo: 1, legenda: 'B' }, { nome: 'TXT_2', tipoCampo: 2, legenda: 'Dois' }])`);
const nm = campos.map(c => c.nome);
assert.deepEqual(nm, ['TXT_BASE', 'LBL_A', 'TXT_1', 'LBL_B', 'TXT_2', 'LBL_REGISTRO']);
const pai = n => campos.find(c => c.nome === n).codFormularioCampoPai;
assert.equal(pai('LBL_A'), pai('TXT_1'));
assert.equal(pai('LBL_B'), pai('TXT_2'));
assert.notEqual(pai('LBL_A'), pai('LBL_B'));
assert.ok(pai('LBL_B') < pai('LBL_REGISTRO'), 'rodapé fica na última seção');

// indices/pulados: campo inválido é pulado sem derrubar os demais
const idx = [], pul = [];
const parcial = run(`(() => { const i = [], p = []; const r = iaCamposComBase([null, { nome: 'TXT_OK', tipoCampo: 2 }], p, i); return { n: r.map(c => c.nome), i, p: p.length }; })()`);
assert.ok(parcial.n.includes('TXT_OK'));
assert.deepEqual(parcial.i, [1]);
assert.equal(parcial.p, 1);

// 2) propagação: campo incluído na etapa 1 chega à etapa 2 como herdado
runRaw(`iaPlano = { nome: 'X', etapas: ['E1', 'E2'], acoes: [], formularios: [
  { etapa: 'E1', nome: 'F1', campos: [{ nome: 'TXT_A', tipoCampo: 2, legenda: 'A' }] },
  { etapa: 'E2', nome: 'F2', campos: [{ nome: 'TXT_A', tipoCampo: 2, legenda: 'A', editavel: false }] }] };
iaVincularCamposPlano(iaPlano);`);
run(`(() => {
  const f1 = iaPlano.formularios[0];
  const e1 = iaPrepararEditor(f1);
  iaLinhagensEditor(f1, e1);
  e1.marco = iaClonarCamposEditor(e1.campos);
  const novo = iaCriarCampoLocal({ nome: 'TXT_NOVO', tipoCampo: 2, legenda: 'Novo', obrigatorio: true }, new Set(), 9);
  novo.codFormularioCampo = 'iaDraft_99';
  novo.codFormularioCampoPai = e1.campos.find(c => c.nome === 'TXT_A').codFormularioCampoPai;
  e1.campos.splice(e1.campos.findIndex(c => c.nome === 'LBL_REGISTRO'), 0, novo);
  iaPropagarRascunho(f1, e1);
})()`);
const e2 = runRaw('iaEditor.formularios.get(iaPlano.formularios[1])');
const herdado = e2.campos.find(c => c.nome === 'TXT_NOVO');
assert.ok(herdado, 'campo incluído na etapa 1 deve existir na etapa 2');
assert.match(String(herdado.codFormularioCampo), /^iaHerdado_/);
assert.equal(Number(herdado.habilitado), 0, 'herdado nasce desabilitado');
assert.ok(run('iaPlano.formularios[1].campos.some(c => c.nome === "TXT_NOVO")'), 'resumo do plano atualizado');
// exclusivo da etapa 2 não é tocado
assert.ok(e2.campos.some(c => c.nome === 'TXT_A'));
assert.equal(run(`iaCamposFormularioPlano(iaPlano.formularios[1], [], []).filter(c => c.nome === 'TXT_NOVO').length`), 1);

console.log('t_ia_editor_etapas: OK');
