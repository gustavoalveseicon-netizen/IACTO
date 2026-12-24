'use strict';
// Teste original do IACTO (t_contexto_tela.js), agora sobre a tela portada.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(require('./montarHtml.cjs'), 'utf8');
const inicio = html.indexOf('    const COP_HTML_MAX =');
const fim = html.indexOf('    // ÍNDICE das chamadas', inicio);
assert.ok(inicio >= 0 && fim > inicio, 'bloco de contexto da tela não encontrado');

let conteudo = '';
const clone = {
  get outerHTML() { return conteudo; },
  querySelectorAll() { return []; },
};
const contexto = vm.createContext({
  copContainerAtivo: () => ({ cloneNode: () => clone }),
  document: { createNodeIterator: () => ({ nextNode: () => null }) },
  NodeFilter: { SHOW_COMMENT: 128, SHOW_TEXT: 4 },
});
vm.runInContext(html.slice(inicio, fim), contexto);

conteudo = 'a'.repeat(8001);
assert.equal(vm.runInContext('copHtmlResumido()', contexto), conteudo);

conteudo = 'a'.repeat(600000);
assert.equal(vm.runInContext('copHtmlResumido()', contexto), conteudo);

conteudo = 'a'.repeat(600001);
const resultado = vm.runInContext('copHtmlResumido()', contexto);
assert.equal(resultado.slice(0, 600000), 'a'.repeat(600000));
assert.match(resultado.slice(600000), /^ …\(cortado em 600000 car\./);

console.log('Contexto HTML: tamanho anterior, novo limite e corte acima do limite verificados.');
