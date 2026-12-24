// Seleção múltipla no editor: mover o grupo mantendo a ordem e aplicar propriedades em todos.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', 'original', 'js', nome), 'utf8');
const controles = {};
const $ = id => controles[id] || (controles[id] = { type: 'select-one', value: '', checked: false, innerHTML: '', style: {}, classList: { add() {}, remove() {} } });
const ctx = { console, $, document: { addEventListener() {}, querySelectorAll: () => [] }, window: {} };
vm.createContext(ctx);
vm.runInContext('var campos = [], rows = [], selCampos = [], selCampo = null;' + ler('08-editor-canvas.js') + ler('10-modais-campo.js')
  + ';this.__t = { buildTree, placeCampos, camposNaOrdem, fotografarProps, aplicarEmLote };', ctx);

const campo = (id, pai, ordenacao, extra = {}) => ({ codFormularioCampo: id, codFormularioCampoPai: pai, ordenacao, codCampo: 2, nome: 'C' + id, ...extra });
ctx.renderCanvas = () => {};
ctx.campos = [campo(101, 1, 1), campo(102, 1, 2), campo(103, 1, 3), campo(104, 2, 1)];
ctx.__t.buildTree();

// move 101 e 103 para a 2ª seção, antes do 104
ctx.__t.placeCampos([ctx.campos[0], ctx.campos[2]], 1, 104, false);
assert.deepStrictEqual([...ctx.__t.camposNaOrdem()].map(c => c.codFormularioCampo), [102, 101, 103, 104]);
assert.strictEqual(ctx.campos[0].codFormularioCampoPai, 2);

// só a largura mudou no painel: vai para os outros selecionados, o nome não
const [a, b] = [ctx.campos[0], ctx.campos[1]];
ctx.selCampos = [b, a];
ctx.__t.fotografarProps();
$('pLargura').value = '6';
Object.assign(a, { colbsmd: 6, nome: 'NOVO_NOME', mandatory: '1' });
ctx.__t.aplicarEmLote(a);
assert.strictEqual(b.colbsmd, 6);
assert.strictEqual(b.nome, 'C102');
assert.strictEqual(b.mandatory, undefined);
console.log('seleção múltipla no editor — OK');
