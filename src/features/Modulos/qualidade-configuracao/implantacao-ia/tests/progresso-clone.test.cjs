// Pausa da clonagem: continuar do item sem duplicar, pular, parar e porcentagem que só avança.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', 'original', 'js', nome), 'utf8');

const escolhas = [], botoes = [];
const elementos = {};
const $ = id => elementos[id] || (elementos[id] = {
  hidden: false, value: 0, textContent: '', dataset: {}, classList: { add() {}, remove() {} },
  focus() { botoes.push(elementos.ovContinuar.textContent); setTimeout(() => ctx.pgEscolher(escolhas.shift())); },
});

// ACTO falso: o primeiro InserirAlerta grava, mas a resposta se perde.
let alertas = [], proximo = 900, perderResposta = true, excluidos = 0, inseridos = 0;
const resposta = dados => ({ ok: true, json: async () => dados });
const ctx = {
  console, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error, Math, setTimeout,
  ACTO: '', $, showOv() {}, ckAnunciar() {}, pausa: async () => {}, copLeituraCamposCtrl: null,
  ckPassos: [{ id: 'alertas', estado: 'pendente' }, { id: 'conferir', estado: 'pendente' }],
  ckPasso(id, estado) { const p = ctx.ckPassos.find(x => x.id === id); if (p) p.estado = estado; },
  etapasDoFluxo: async () => [{ codEtapa: 20, nome: 'ABERTURA', codFormulario: 0 }],
  jsonArr: async url => {
    if (url.includes('ObterAlertaEventoPorFluxo')) return alertas.map(a => ({ ...a }));
    return [];
  },
  fetchRetry: async (url) => {
    if (url.includes('InserirAlerta')) {
      inseridos++;
      alertas.push({ codConfigAlerta: ++proximo, nome: 'Aviso' });
      if (perderResposta) { perderResposta = false; throw new Error('Failed to fetch'); }
      return resposta({ result: true });
    }
    if (url.includes('ConfiguracaoAlerta/Excluir')) {
      excluidos++;
      alertas = alertas.filter(a => a.codConfigAlerta !== Number(/codConfigAlerta=(\d+)/.exec(url)[1]));
      return resposta({ result: true });
    }
    throw new Error('chamada inesperada ' + url);
  },
  formulariosExistentesMapa: async () => ({ 'DADOS - COPIA': 55 }),
  inserirFormularioNoDestino: async () => { throw new Error('não deveria criar de novo'); },
};
vm.createContext(ctx);
vm.runInContext(ler('26-clonar-alertas-eventos.js') + ler('27-relatorio-clone.js') + ler('28-progresso-clone.js')
  + ';this.__t = { clonarAlertasEventos, pgIniciar, pgItem, pgFim, pgCancelar, pgCriarFormulario, percentual: () => pgPercentual() };', ctx);

(async () => {
  const t = ctx.__t;
  const coleta = { codFluxo: 1, etapas: [{ codEtapa: 10, nome: 'ABERTURA' }], campos: [], servicos: [], camposAnexo: [], eventos: [],
    alertas: [{ nome: 'Aviso', codEtapa: 10, dados: { detalhesEnvio: [] }, condicoes: [], slas: {}, valores: [] }] };

  // 1) resposta perdida → pausa; continuar remove a sobra e recria uma vez só
  let retomadas = 0;
  t.pgIniciar({ alertas: 3, conferir: 1 }, async () => { retomadas++; });
  escolhas.push('continuar');
  const res = await t.clonarAlertasEventos(coleta, 2, { servicos: [] });
  assert.strictEqual(res.alertas.ok, 1);
  assert.deepStrictEqual([inseridos, excluidos, alertas.length, retomadas], [2, 1, 1, 1], 'sem alerta duplicado');
  assert.strictEqual(botoes[0], 'Continuar clonagem: Alerta 1/1');
  assert.strictEqual(t.percentual(), 71, '3 de 4 do peso, limitado a 95% do passo em andamento');

  // 2) pular devolve o erro original; "pular os próximos" não pausa de novo
  const falha = () => t.pgItem('Ação 2/3 — X', async () => { throw new Error('recusado'); });
  escolhas.push('pular');
  await assert.rejects(falha, /^Error: recusado$/);
  escolhas.push('todos');
  await assert.rejects(falha);
  const pausas = botoes.length;
  await assert.rejects(falha);
  assert.strictEqual(botoes.length, pausas);

  // 3) item obrigatório sempre pausa; parar marca a parada
  escolhas.push('parar');
  await assert.rejects(() => t.pgItem('Fluxo — Y', async () => { throw new Error('HTTP 503'); }, { obrigatorio: true }),
    e => e.pgParada === true && /Parada por você em "Fluxo — Y": HTTP 503/.test(e.message));
  assert.match($('ovPausaErro').textContent, /aguarde o ACTO/);
  assert.strictEqual($('ovPular').hidden, true);

  // a porcentagem nunca volta
  ctx.ckPassos[0].estado = 'pendente';
  assert.strictEqual(t.percentual(), 71);

  // 4) formulário já gravado na tentativa anterior é reaproveitado
  assert.strictEqual(await t.pgCriarFormulario({ nome: 'Dados - COPIA', campos: [] }, 1), 55);

  // 5) cancelar: nada novo começa
  t.pgIniciar({ alertas: 1 });
  t.pgCancelar(); t.pgCancelar();   // dois cliques
  let rodou = false;
  await assert.rejects(() => t.pgItem('Alerta 2/2', async () => { rodou = true; }), e => e.pgParada === true);
  assert.strictEqual(rodou, false);
  t.pgFim();
  console.log('pausa e retomada da clonagem — OK');
})().catch(e => { console.error(e); process.exit(1); });
