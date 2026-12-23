// Nomes dos formulários clonados: FOR_<ETAPA>_<fluxo sem FLX_>.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', 'original', 'js', nome), 'utf8');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(ler('12-salvar-copiar-clientes.js'), ctx);

const fluxo = 'FLX_CONSTRUCAO_BOCA_LOBO_ZELADORIA';
assert.strictEqual(ctx.copNomeFormularioEtapa(fluxo, 'Abertura'), 'FOR_ABERTURA_CONSTRUCAO_BOCA_LOBO_ZELADORIA');
assert.strictEqual(ctx.copNomeFormularioEtapa(fluxo, 'Análise Prévia'), 'FOR_ANALISE_PREVIA_CONSTRUCAO_BOCA_LOBO_ZELADORIA');

// formulário usado em várias etapas: vincula em todas e é nomeado pela primeira do fluxo
const forms = [{ codOrigem: 100, nome: 'Antigo', etapas: ['Encerramento'] }];
ctx.copJuntarEtapas(forms, [{ nome: 'Abertura', codFormulario: 100 }, { nome: 'Encerramento', codFormulario: 100 }]);
assert.deepStrictEqual([...forms[0].etapas], ['Abertura', 'Encerramento']);

const usados = new Set(['FOR_ABERTURA_CONSTRUCAO_BOCA_LOBO_ZELADORIA']);
assert.strictEqual(ctx.copNomeNovoFormulario(forms[0], {}, fluxo, usados), 'FOR_ABERTURA_CONSTRUCAO_BOCA_LOBO_ZELADORIA_1');
assert.strictEqual(ctx.copNomeNovoFormulario(forms[0], { 100: 'MEU_NOME' }, fluxo, usados), 'MEU_NOME');
console.log('nomes dos formulários clonados — OK');
