// Clonagem de alertas e eventos: todos os IDs trocados pelos do fluxo novo, casados pelo nome.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', 'original', 'js', nome), 'utf8');
const clonagem19 = ler('19-clonar-servico-alertas-etapas.js');
const remapTexto = clonagem19.slice(clonagem19.indexOf('function iaRemapIdsTexto'), clonagem19.indexOf('// Clona o fluxo completo'));

const ORIGEM = 1, NOVO = 2;
const etapas = {
  [ORIGEM]: [{ codEtapa: 10, nome: 'ABERTURA', codFormulario: 100 }, { codEtapa: 11, nome: 'ANÁLISE', codFormulario: 101 }],
  [NOVO]: [{ codEtapa: 20, nome: 'ABERTURA', codFormulario: 200 }, { codEtapa: 21, nome: 'ANÁLISE', codFormulario: 201 }],
};
const campos = {
  100: [{ codFormularioCampo: 609132, nome: 'TXT_NOME' }, { codFormularioCampo: 609133, nome: 'TXT_SOMENTE_ORIGEM' }],
  101: [{ codFormularioCampo: 609200, nome: 'RAD_PARECER' }],
  200: [{ codFormularioCampo: 709132, nome: 'TXT_NOME' }],
  201: [{ codFormularioCampo: 709200, nome: 'RAD_PARECER' }],
};
const alerta = { codConfigAlerta: 1, codEtapa: 11, nome: 'Aviso', alertaPdf: true, anexo: { etapas: [10] },
  camposFormulario: [{ codFormularioCampo: 609132, codEtapa: 10, codFluxo: ORIGEM, nome: 'TXT_NOME' }],
  detalhesEnvio: [{ codConfigAlertaDetalhe: 55, codConfigAlerta: 1, corpo: 'Olá {ABERTURA/NOME(TEXTBOX)(ID609132)}',
    tagsFormCampo: [{ codFormularioCampo: 609132, descricao: '{ID609132}' }], propriedade: { campo: 'ID609200' },
    imagem: '{"base64":"SUQ2MDkxMzI=","nome":"logo.png"}' }] };
const evento = { codConfigAlerta: 2, codEtapa: 11, nome: 'Cobrança',
  detalhesEnvio: [{ codConfigAlertaDetalhe: 66, codAcao: 5, codCatalogo: 7, preencherValores: 1, tipo: 1, instantaneo: 2 }],
  alertaCriterio: [{ codConfigAlertaDetalhe: 66, periodo: 2, codEtapa: 10, codFormularioCampo: 609132 }] };
const quebrado = { codConfigAlerta: 3, codEtapa: 10, nome: 'Sem par', detalhesEnvio: [{ corpo: 'ID609133' }] };

const gravados = [];
let proximo = 900, lista = [];
const resposta = dados => ({ ok: true, json: async () => dados });
const ctx = {
  console, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error,
  ACTO: '', pausa: async () => {}, ckPasso() {}, ckResultado() {}, showOv() {},
  etapasDoFluxo: async cod => etapas[cod],
  jsonArr: async url => {
    if (url.includes('PesquisarCamposComValor')) return campos[Number(url.split('=')[1])];
    if (url.includes('ObterAlertaEventoPorFluxo?')) return url.endsWith('=' + ORIGEM)
      ? [{ codConfigAlerta: 1, codEtapa: 11, qtdAlertaEtapa: 1 }, { codConfigAlerta: 2, codEtapa: 11, qtdEventoEtapa: 1 },
        { codConfigAlerta: 3, codEtapa: 10, qtdAlertaFluxo: 1 }]
      : lista;
    if (url.includes('ObterCondicoesAlerta')) return url.endsWith('=11')
      ? [{ codConfigAlerta: 1, codEtapa: 11, codFormulario: 101, codFormularioCampo: 609200, valor: '1', condicao: 1, codCondicao: 8 }]
      : [];
    return [];
  },
  fetchRetry: async (url, opcoes) => {
    if (opcoes?.method === 'POST') {
      const corpo = JSON.parse(opcoes.body);
      gravados.push({ url, corpo });
      if (url.includes('Inserir')) lista = [...lista, { codConfigAlerta: ++proximo, nome: corpo.nome }];
      return resposta({ result: true, data: true });
    }
    if (url.includes('Fluxo/Pesquisar')) return resposta({ data: { servicos: [{ codCatalogo: 7, nome: 'Poda' }] } });
    if (url.includes('ConfiguracaoAlerta/Pesquisar')) {
      return resposta({ data: [alerta, evento, quebrado][Number(url.split('=')[1]) - 1] });
    }
    if (url.includes('ObterEtapaEvento')) {
      const origem = url.includes('codFluxo=' + ORIGEM);
      return resposta({ data: { codCatalogo: origem ? 7 : 9, fluxoEtapaAtual: [{ codFormulario: origem ? 101 : 201,
        formularioCampos: [{ codFormularioCampo: origem ? 609200 : 709200, nome: 'RAD_PARECER', codCampo: 5, valor: origem ? '2' : '' }] }] } });
    }
    throw new Error('chamada inesperada ' + url);
  },
};
vm.createContext(ctx);
vm.runInContext(remapTexto + ler('26-clonar-alertas-eventos.js') + ler('28-progresso-clone.js')
  + ';this.__t = { coletarAlertasEventos, clonarAlertasEventos };', ctx);

(async () => {
  const coleta = await ctx.__t.coletarAlertasEventos(ORIGEM, { alertas: true, eventos: true });
  const res = await ctx.__t.clonarAlertasEventos(coleta, NOVO, { servicos: [{ codCatalogo: 9, nome: 'Poda' }] });
  const json = v => JSON.parse(JSON.stringify(v));

  assert.strictEqual(res.alertas.ok, 1);
  assert.match(res.alertas.falhas[0], /Sem par: campo\(s\) sem correspondente no fluxo novo: ABERTURA\.TXT_SOMENTE_ORIGEM/);
  assert.strictEqual(res.eventos.ok, 1);
  assert.deepStrictEqual(gravados.map(g => g.url.split('/').pop()), ['InserirAlerta', 'IncluirCondicaoAlerta', 'InserirEvento']);

  const [al, cond, ev] = gravados.map(g => g.corpo);
  assert.strictEqual(al.codEtapa, '21');
  assert.strictEqual(al.detalhesEnvio[0].corpo, 'Olá {ABERTURA/NOME(TEXTBOX)(ID709132)}');
  assert.deepStrictEqual(json(al.detalhesEnvio[0].tagsFormCampo), [{ codFormularioCampo: 709132, descricao: '{ID709132}' }]);
  assert.strictEqual(al.detalhesEnvio[0].propriedade, '{"campo":"ID709200"}');
  assert.deepStrictEqual(al.detalhesEnvio[0].imagemEmail, { base64: 'SUQ2MDkxMzI=', nome: 'logo.png' });
  assert.strictEqual(al.detalhesEnvio[0].codConfigAlertaDetalhe, 0);
  assert.deepStrictEqual(al.camposFormulario[0], { codFormularioCampo: 709132, codEtapa: 20, codFluxo: NOVO, nome: 'TXT_NOME' });
  assert.deepStrictEqual(al.anexo, { etapas: [20] });
  assert.ok(!JSON.stringify(al).includes('"codConfigAlerta"'), 'o id do alerta de origem não vai');
  assert.deepStrictEqual(cond, { codConfigAlerta: 901, codEtapa: 21, codFormulario: 201, codFormularioCampo: 709200, valor: '1', condicao: 1 });
  assert.strictEqual(ev.detalhesEnvio[0].codCatalogo, 9);
  assert.strictEqual(ev.alertaCriterio[0].codFormularioCampo, 709132);
  assert.strictEqual(ev.alertaCriterio[0].codEtapa, 20);
  assert.deepStrictEqual(ev.detalhesForm.ValoresFormulario.map(v => [v.chave, v.valor]), [[709200, '2']]);
  assert.strictEqual(ev.detalhesForm.CodFormulario, 201);
  console.log('alertas e eventos clonados com os IDs novos — OK');
})().catch(e => { console.error(e); process.exit(1); });
