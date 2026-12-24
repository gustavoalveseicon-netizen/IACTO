'use strict';
/*
 * A Ísis devolve só o que muda nos campos ({criar, alterar, excluir}): nada
 * além disso é marcado para salvar e omitir um campo nunca o apaga.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(require('./montarHtml.cjs'), 'utf8');
const trecho = (inicio, fim) => {
  const i = html.indexOf(inicio), f = html.indexOf(fim, i);
  assert.ok(i >= 0 && f > i, 'trecho ausente: ' + inicio);
  return html.slice(i, f);
};

let seq = 0;
const ctx = vm.createContext({
  flag: v => v === true || v === 1 || v === '1',
  campoLargura: c => c.colbsmd,
  campoTemFonteExterna: () => false,
  aplicarItensInternos: () => {},
  novoCampoActo: cod => ({ codCampo: cod, codFormularioCampo: 'tmp' + (++seq), nome: 'CAMPO', legenda: '', descricao: '',
    mandatoryActo: 0, mandatoryPortal: 0 }),
  clearProps() {}, renderMultiBar() {}, buildTree() {}, renderCanvas() {}, fillProps() {},
});
vm.runInContext('let campos = [], selCampo = null, selCampos = [];'
  + trecho('    // Contrato de ajuste', '    // Normaliza a resposta da IA para um array'), ctx);
const run = codigo => JSON.parse(JSON.stringify(vm.runInContext(codigo, ctx) ?? null));
const montar = () => run(`campos = Array.from({ length: 64 }, (_, i) => ({ codFormularioCampo: 100 + i, codCampo: 2,
  nome: 'TXT_' + i, legenda: 'Campo ' + i, descricao: '', mandatoryActo: 0, mandatoryPortal: 0,
  colbsmd: 6, codFormularioCampoPai: 1, ordenacao: i + 1 })); null`);
const aplicar = (resposta, protegidos) => {
  ctx.resposta = resposta; ctx.protegidos = protegidos;
  return vm.runInContext('aiAplicarCampos(resposta, true, protegidos)', ctx);
};
const alterados = () => run('campos.filter(c => c.campoAlterado).map(c => c.nome)');

// Criar dois campos: os 64 existentes não são tocados.
montar();
assert.equal(aplicar({ criar: [{ nome: 'TXT_OLA_MUNDO', legenda: 'Ola mundo', tipoCampo: 2, largura: 6 },
  { nome: 'TXT_OLA_MUNDO', legenda: 'Ola mundo', tipoCampo: 2, largura: 6 }] }),
'0 alterado(s), 0 excluído(s), 2 criado(s).');
assert.deepEqual(run('campos.slice(-2).map(c => c.nome)'), ['TXT_OLA_MUNDO', 'TXT_OLA_MUNDO_2']);
assert.equal(run('campos.length'), 66);
assert.deepEqual(alterados(), []);

// Alterar por código e por nome, excluir por nome; valor igual não conta como mudança.
montar();
assert.equal(aplicar({ alterar: [{ codFormularioCampo: 101, obrigatorio: true }, { campo: 'txt_2', legenda: 'Novo' },
  { codFormularioCampo: 103, legenda: 'Campo 3', largura: 6, obrigatorio: false, mascara: '' }], excluir: ['TXT_4'] }),
'2 alterado(s), 1 excluído(s), 0 criado(s).');
assert.deepEqual(alterados(), ['TXT_1', 'TXT_2']);
assert.equal(run('campos.length'), 63);

// Array parcial (formato antigo) não apaga os omitidos.
montar();
assert.equal(aplicar([{ codFormularioCampo: 100, legenda: 'Primeiro' }, { nome: 'TXT_X', tipoCampo: 2 }]),
  '1 alterado(s), 0 excluído(s), 1 criado(s).');
assert.equal(run('campos.length'), 65);

// Referência errada ou ambígua: nada é aplicado, nem a parte válida.
montar();
assert.throws(() => aplicar({ criar: [{ nome: 'TXT_Y' }], excluir: ['TXT_NAO_EXISTE'] }), /Não achei o campo/);
run("campos[1].legenda = 'Campo 0'; null");
assert.throws(() => aplicar({ alterar: [{ campo: 'Campo 0', obrigatorio: true }] }), /mais de um campo/);
assert.equal(run('campos.length'), 64);
assert.deepEqual(alterados(), []);

// Campo herdado do formulário padrão não é excluído.
montar();
assert.equal(aplicar({ excluir: [100, 101] }, new Set([100])), '0 alterado(s), 1 excluído(s), 0 criado(s).');

// O resumo em linhas é bem menor que o JSON que ia antes.
montar();
const json = run('JSON.stringify(aiResumoFormularioAtual()).length');
const linhas = run("aiLinhasCampos(aiResumoFormularioAtual()).join('\\n').length");
assert.ok(linhas * 4 < json, `linhas ${linhas} x json ${json}`);

console.log('Ajuste de campos: só o que muda é aplicado; omitir não apaga; prompt enxuto.');
