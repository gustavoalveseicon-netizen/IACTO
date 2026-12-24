// Rota da Ísis ("abra o fluxo X em Y"): escolhe o cliente e o fluxo certos.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'original', 'js', '32-isis-rota.js'), 'utf8');
const ctx = {
  console, Date, JSON, Array, String,
  norm: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
  fluxoServico: f => f.nomeServico || '',
  sessionStorage: { getItem: () => null, removeItem() {} },
  window: { addEventListener() {} },
};
vm.createContext(ctx);
vm.runInContext(codigo + ';this.__t = { rotaClientes, rotaFluxos };', ctx);

const clientes = [{ chave: 'OSASCO' }, { chave: 'OSASCO INTELIGENTE' }, { chave: 'OSASCO INTELIGENTE HOMOLOG' }];
assert.deepStrictEqual(Array.from(ctx.__t.rotaClientes(clientes, 'osasco inteligente'), x => x.i), [1]);
assert.deepStrictEqual(Array.from(ctx.__t.rotaClientes(clientes, 'osasco'), x => x.i), [0]);
assert.deepStrictEqual(Array.from(ctx.__t.rotaClientes(clientes, 'manaus'), x => x.i), []);

const fluxos = [
  { nome: 'FLX_CONSTRUCAO_BOCA_LOBO_ZELADORIA' },
  { nome: 'FLX_LIMPEZA', descricao: 'Limpeza de boca de lobo' },
  { nome: 'FLX_PODA' },
];
assert.deepStrictEqual(Array.from(ctx.__t.rotaFluxos(fluxos, 'boca de lobo'), f => f.nome), ['FLX_CONSTRUCAO_BOCA_LOBO_ZELADORIA']);
assert.deepStrictEqual(Array.from(ctx.__t.rotaFluxos(fluxos, 'limpeza'), f => f.nome), ['FLX_LIMPEZA']);
console.log('rota da Ísis — OK');
