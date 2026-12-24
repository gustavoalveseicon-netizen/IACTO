// Relatório final da clonagem: o que não foi clonado, por quê, e diferenças no JSON (sem alarme por ID).
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', 'original', 'js', nome), 'utf8');

const ORIGEM = 1, NOVO = 2;
const campo = (id, nome, extra = {}) => ({ codFormularioCampo: id, codFormulario: id > 500 ? 200 : 100, nome, codCampo: 1, ...extra });
const formOrigem = {
  nome: 'Dados', campos: [
    campo(111, 'TXT_NOME', { mask: '999', habilitado: 0, formula: 'ID222 + 1', propriedade: '{"cor":"azul"}' }),
    campo(222, 'NUM_VALOR'),
    campo(333, 'TXT_PERDIDO'),
  ],
  extras: { regras: [{ origNome: 'TXT_NOME', destNome: 'NUM_VALOR', descAcao: 'Sim' }], integracoes: [] },
};
const formDestino = {
  nome: 'Dados', campos: [
    campo(511, 'TXT_NOME', { mask: '', habilitado: 0, formula: 'ID522 + 1' }),
    campo(522, 'NUM_VALOR'),
  ],
  extras: { regras: [], integracoes: [] },
};
const etapa = (cod, extra) => ({ codEtapa: cod, nome: 'ABERTURA', codFormulario: cod === 10 ? 100 : 200, ...extra });
const detalhe = (id, cod) => ({ codConfigAlertaDetalhe: cod, corpo: 'Olá (ID' + id + ')', codFormularioCampo: id });

const fetchFalso = async url => {
  const n = Number(/codFluxo=(\d+)/.exec(url)?.[1]);
  let data;
  if (url.includes('Fluxo/Pesquisar')) data = { codFluxo: n, nome: n === ORIGEM ? 'A' : 'B', descricao: 'Fluxo' };
  else if (url.includes('Etapa/Carregar')) {
    data = n === ORIGEM ? etapa(10, { GruposExe: [{ codGrupo: 5, nome: 'Fiscais' }] }) : etapa(20, { GruposExe: [] });
  } else if (url.includes('ConfiguracaoAlerta/Pesquisar')) data = { nome: 'Aviso', detalhesEnvio: [detalhe(511, 77)] };
  else throw new Error('chamada inesperada ' + url);
  return { ok: true, json: async () => ({ result: true, data }) };
};

const ctx = {
  console, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error,
  ACTO: '', fetchRetry: fetchFalso, tipoLabel: c => 'tipo ' + c,
  PRESERVAR_ZERO_CLONE: new Set(['habilitado']),
  etapasDoFluxo: async cod => (cod === ORIGEM ? [etapa(10)] : [etapa(20)]),
  lerFormularioOrigem: async cod => { assert.strictEqual(cod, 200); return JSON.parse(JSON.stringify(formDestino)); },
  coletarAcoesOrigem: async () => ({ acoes: [] }),
  jsonArr: async url => {
    if (url.includes('SLA/PesquisarPorEtapa')) return url.endsWith('=' + ORIGEM) ? [{ nome: 'Prazo 2 dias' }] : [];
    if (url.includes('ObterCopiaCampo')) {
      return url.endsWith('=' + ORIGEM) ? [{ codFluxoFonte: ORIGEM, codFluxoDestino: 99, nomeFonte: 'TXT_NOME', nomeDestino: 'OUTRO' }] : [];
    }
    if (url.includes('ObterRegrasFormulario')) return [{ codRegra: 2, formularioCampoRegraOrig: 'TXT_NOME', formularioCampoRegraDest: 'NUM_VALOR' }];
    if (url.includes('ObterAlertaEventoPorFluxo')) return [{ codConfigAlerta: 901, codEtapa: 20, nome: 'Aviso', qtdAlertaEtapa: 1 }];
    if (url.includes('ObterCondicoesAlerta')) return [];
    throw new Error('lista inesperada ' + url);
  },
};
vm.createContext(ctx);
vm.runInContext(ler('26-clonar-alertas-eventos.js') + ler('27-relatorio-clone.js') + ler('28-progresso-clone.js')
  + ';this.__t = { rcNovo, rcLerOrigem, rcCompararDestino, rcTexto, rcFalhas };', ctx);

(async () => {
  const { rcNovo, rcLerOrigem, rcCompararDestino, rcTexto, rcFalhas } = ctx.__t;
  const rel = rcNovo();
  const opts = { forms: true, invis: true, integ: true, copias: true };
  const origem = await rcLerOrigem(ORIGEM, new Map([['100', formOrigem]]), opts, rel);
  await rcCompararDestino(rel, origem, {
    codFluxo: NOVO, mapaForms: { 100: 200 }, opts, acoes: null, removidos: [],
    alertas: { eventos: [], etapas: [etapa(10)], alertas: [{ nome: 'Aviso', codEtapa: 10, condicoes: [{ valor: '1' }],
      dados: { nome: 'Aviso', detalhesEnvio: [detalhe(111, 55)] } }] },
  });

  const falhas = rel.falhas.map(f => f.area + ' | ' + f.item + ' | ' + f.motivo);
  const tem = (re) => assert.ok(falhas.some(f => re.test(f)), 'faltou ' + re + '\n' + falhas.join('\n'));
  tem(/Formulário "Dados" \| TXT_PERDIDO \| .*não o gravou/);
  tem(/invisibilidade TXT_NOME→NUM_VALOR/);
  tem(/regra do tipo 2/);
  tem(/SLA \| ABERTURA \| .*Prazo 2 dias/);
  tem(/Cópias de campo .*outro fluxo/);
  tem(/Alertas \| Aviso \| .*0 de 1 condição/);
  assert.ok(!rel.falhas.some(f => f.area === 'Não conferido'), falhas.join('\n'));

  const dif = rel.diferencas.map(d => d.onde + ' | ' + d.caminho + ' | ' + d.tipo);
  assert.deepStrictEqual([...dif].sort(), [
    'Etapas | GruposExe | valor',
    'Formulário "Dados" | mask | valor',
    'Formulário "Dados" | propriedade | so-origem',
  ], 'só diferenças reais, nunca por ID ou tag remapeada');

  rcFalhas(rel, 'Ações', ['Deferir (destino não mapeado: FIM)', 'integração "X (y)": campo não encontrado']);
  assert.deepStrictEqual([...rel.falhas.slice(-2).map(f => f.item)], ['Deferir', 'integração "X (y)"']);
  const texto = rcTexto(rel, 'Clonagem');
  assert.match(texto, /NÃO CLONADO \(\d+\)/);
  assert.match(texto, /Como resolver:/);
  assert.match(texto, /propriedade: só existe na origem \(\{"cor":"azul"\}\)/);
  console.log('relatório final da clonagem — OK');
})().catch(e => { console.error(e); process.exit(1); });
