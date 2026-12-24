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

// organizar nomes: um item por formulário; o que já está certo fica e não colide
vm.runInContext(ler('30-organizar-nomes.js'), ctx);
vm.runInContext(`var etapas = [
    { codFormulario: 1, nome: 'FORM ANTIGO', nomeEtapa: 'Abertura' }, { codFormulario: 1, nome: 'FORM ANTIGO', nomeEtapa: 'Fim' },
    { codFormulario: 2, nome: 'FOR_FIM_CONSTRUCAO_BOCA_LOBO_ZELADORIA', nomeEtapa: 'Vistoria' }];
  var fluxoEtapasTodas = [{ codFormulario: 1, nome: 'Abertura' }, { codFormulario: 1, nome: 'Fim' }, { codFormulario: 2, nome: 'Fim' }];`, ctx);
const itens = ctx.nfMontarItens(fluxo, new Set(['FORM ANTIGO', 'FOR_FIM_CONSTRUCAO_BOCA_LOBO_ZELADORIA',
  'FOR_ABERTURA_CONSTRUCAO_BOCA_LOBO_ZELADORIA']));
assert.deepStrictEqual(Array.from(itens, i => [i.cod, i.novo]), [
  [1, 'FOR_ABERTURA_CONSTRUCAO_BOCA_LOBO_ZELADORIA_1'],
  [2, 'FOR_FIM_CONSTRUCAO_BOCA_LOBO_ZELADORIA'],
]);
assert.deepStrictEqual([...itens[0].etapas], ['Abertura', 'Fim']);
console.log('nomes dos formulários clonados — OK');
