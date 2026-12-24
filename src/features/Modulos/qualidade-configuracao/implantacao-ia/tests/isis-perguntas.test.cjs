// Dúvida da Ísis: o JSON de perguntas vira um quadro e a resposta segue a conversa.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'original', 'js', '31-isis-perguntas.js'), 'utf8');
const ctx = { console, Array, Object, String, Set };
vm.createContext(ctx);
vm.runInContext(codigo + ';this.__t = { copLerPerguntas };', ctx);

const perguntas = ctx.__t.copLerPerguntas({ perguntas: [
  { titulo: 'Executor', pergunta: 'Quem executa?', opcoes: ['Fiscalização', { rotulo: 'Atendimento', descricao: 'balcão' }, {}] },
  { titulo: '', pergunta: '' },
] });
assert.deepStrictEqual(JSON.parse(JSON.stringify(perguntas)), [{ titulo: 'Executor', pergunta: 'Quem executa?', multipla: false,
  opcoes: [{ rotulo: 'Fiscalização', descricao: '' }, { rotulo: 'Atendimento', descricao: 'balcão' }] }]);
// uma pergunta solta também vale; respostas que não são pergunta ficam vazias
assert.strictEqual(ctx.__t.copLerPerguntas({ pergunta: { pergunta: 'Qual etapa?' } }).length, 1);
for (const outra of [null, [], { mensagem: 'oi' }, { criar: [] }]) assert.strictEqual(ctx.__t.copLerPerguntas(outra).length, 0);
console.log('perguntas da Ísis — OK');
