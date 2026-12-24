// "Só alertas": o que já existe no destino não é recriado, só tem os IDs e as condições ligados.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ler = nome => fs.readFileSync(path.join(__dirname, '..', 'original', 'js', nome), 'utf8');
const clonagem19 = ler('19-clonar-servico-alertas-etapas.js');
const remapTexto = clonagem19.slice(clonagem19.indexOf('function iaRemapIdsTexto'), clonagem19.indexOf('// Clona o fluxo completo'));

const ORIGEM = 1, DESTINO = 2;
const etapas = {
  [ORIGEM]: [{ codEtapa: 10, nome: 'ABERTURA', codFormulario: 100 }, { codEtapa: 11, nome: 'ANÁLISE', codFormulario: 101 },
    { codEtapa: 12, nome: 'VISTORIA', codFormulario: 0 }],
  [DESTINO]: [{ codEtapa: 20, nome: 'ABERTURA', codFormulario: 200 }, { codEtapa: 21, nome: 'ANÁLISE', codFormulario: 201 }],
};
const campos = {
  100: [{ codFormularioCampo: 609132, nome: 'TXT_NOME', codCampo: 2 }],
  101: [{ codFormularioCampo: 609200, nome: 'RAD_PARECER', codCampo: 5 }],
  200: [{ codFormularioCampo: 709132, nome: 'TXT_NOME', codCampo: 2 }],
  201: [{ codFormularioCampo: 709200, nome: 'RAD_PARECER', codCampo: 5 }],
};
const opcoes = { 609200: [{ id: 1, valor: '1', descricao: 'Deferido' }], 709200: [{ id: 9, valor: '9', descricao: 'Deferido' }] };
const envio = { tipoEnvio: 1, tipo: 1, codAcao: 3 };
const alertas = {
  1: { codEtapa: 11, nome: 'Aviso', detalhesEnvio: [{ ...envio, codConfigAlertaDetalhe: 55, corpo: 'ID609132' }] },
  2: { codEtapa: 10, nome: 'Novo', detalhesEnvio: [{ ...envio, corpo: 'oi' }] },
  3: { codEtapa: 12, nome: 'Sumiu', detalhesEnvio: [{ ...envio }] },
  // copiado antes: ainda cita o campo e a opção da origem
  50: { codEtapa: 21, nome: 'Aviso', detalhesEnvio: [{ ...envio, codConfigAlertaDetalhe: 77, corpo: 'ID609132' }] },
  // só no destino: o campo está apenas escrito, sem ID (aplicação)
  51: { codEtapa: 21, nome: 'App parecer', detalhesEnvio: [{ tipoEnvio: 3, corpo: 'Parecer: {ANÁLISE/PARECER:(RADIO)}', tagsFormCampo: [] }] },
  // só no destino e já ligado
  52: { codEtapa: 20, nome: 'Certo', detalhesEnvio: [{ tipoEnvio: 1, corpo: '{ABERTURA/NOME:(TEXTBOX)(ID709132)}',
    tagsFormCampo: [{ descricao: '{ABERTURA/NOME:(TEXTBOX)(ID709132)}', codFormularioCampo: 709132 }] }] },
};
const tagsDestino = [{ descricao: '{ABERTURA/NOME:(TEXTBOX)(ID709132)}', codFormularioCampo: 709132 },
  { descricao: '{ANÁLISE/PARECER:(RADIO)(ID709200)}', codFormularioCampo: 709200 }];
let condicoesDestino = [{ codCondicao: 5, codConfigAlerta: 50, codEtapa: 11, codFormularioCampo: 609200, valor: '1', valorDescricao: 'Deferido' }];
const listaDestino = [50, 51, 52].map(c => ({ codConfigAlerta: c, codEtapa: alertas[c].codEtapa, nome: alertas[c].nome, qtdAlertaEtapa: 1 }));
const gravados = [];
const resposta = dados => ({ ok: true, json: async () => dados });

const ctx = {
  console, JSON, Number, String, Object, Array, Set, Map, Promise, RegExp, Error,
  ACTO: '', pausa: async () => {}, ckPasso() {}, ckResultado() {}, showOv() {}, ckPassos: [], PRESERVAR_ZERO_CLONE: new Set(),
  etapasDoFluxo: async cod => etapas[cod],
  jsonArr: async url => {
    if (url.includes('PesquisarCamposComValor')) return campos[Number(url.split('=')[1])];
    if (url.includes('listarFormularioTag')) return tagsDestino;
    if (url.includes('ObterAlertaEventoPorFluxo?')) {
      return url.endsWith('=' + ORIGEM)
        ? [1, 2, 3].map(c => ({ codConfigAlerta: c, codEtapa: alertas[c].codEtapa, qtdAlertaEtapa: 1 }))
        : listaDestino;
    }
    if (url.includes('ObterCondicoesAlerta')) {
      if (url.endsWith('=11')) {
        return [{ codConfigAlerta: 1, codEtapa: 11, codFormulario: 101, codFormularioCampo: 609200, valor: '1', valorDescricao: 'Deferido', condicao: 1 }];
      }
      return url.endsWith('=21') ? condicoesDestino : [];
    }
    return [];
  },
  fetchRetry: async (url, opcoesHttp) => {
    const metodo = opcoesHttp?.method;
    if (metodo) {
      const corpo = opcoesHttp.body ? JSON.parse(opcoesHttp.body) : null;
      gravados.push({ metodo, url, corpo });
      if (url.includes('InserirAlerta')) {
        const cod = 900;
        alertas[cod] = corpo;
        listaDestino.push({ codConfigAlerta: cod, codEtapa: Number(corpo.codEtapa), nome: corpo.nome, qtdAlertaEtapa: 1 });
      }
      if (url.includes('AtualizarAlerta')) alertas[corpo.codConfigAlerta] = corpo;
      if (url.includes('IncluirCondicaoAlerta')) condicoesDestino.push({ codCondicao: 6, ...corpo });
      if (url.includes('ExcluirCondicaoAlerta')) condicoesDestino = condicoesDestino.filter(c => c.codCondicao !== 5);
      return resposta({ result: true });
    }
    if (url.includes('ConfiguracaoAlerta/Pesquisar')) return resposta({ data: alertas[Number(url.split('=')[1])] });
    if (url.includes('Fluxo/Pesquisar')) return resposta({ data: { servicos: [] } });
    if (url.includes('ObterValorComponete')) return resposta({ data: { dominios: opcoes[Number(url.split('=')[1])] || [] } });
    throw new Error('chamada inesperada ' + url);
  },
};
vm.createContext(ctx);
vm.runInContext(remapTexto + ler('26-clonar-alertas-eventos.js') + ler('27-relatorio-clone.js') + ler('28-progresso-clone.js')
  + ler('29-clonar-so-alertas.js') + ';this.__t = { coletarAlertasEventos, saExecutarPlano, rcNovo };', ctx);

(async () => {
  const coleta = await ctx.__t.coletarAlertasEventos(ORIGEM, { alertas: true });
  const rel = ctx.__t.rcNovo();
  await ctx.__t.saExecutarPlano(coleta, DESTINO, { outroCliente: false }, rel);

  const acao = g => g.url.split('/').pop().split('?')[0];
  assert.deepStrictEqual(gravados.map(acao), ['InserirAlerta', 'AtualizarAlerta', 'IncluirCondicaoAlerta', 'ExcluirCondicaoAlerta', 'AtualizarAlerta']);
  const [novo, atualizado, condicao, exclusao, aplicacao] = gravados;
  assert.strictEqual(novo.corpo.nome, 'Novo');
  assert.strictEqual(atualizado.metodo, 'PUT');
  assert.strictEqual(atualizado.corpo.codConfigAlerta, 50);
  assert.strictEqual(atualizado.corpo.detalhesEnvio[0].codConfigAlertaDetalhe, 77);
  assert.strictEqual(atualizado.corpo.detalhesEnvio[0].corpo, 'ID709132');
  assert.deepStrictEqual([condicao.corpo.codConfigAlerta, condicao.corpo.codEtapa, condicao.corpo.codFormulario,
    condicao.corpo.codFormularioCampo, condicao.corpo.valor], [50, 21, 201, 709200, '9']);
  assert.match(exclusao.url, /codCondicao=5$/);
  // campo só escrito vira a tag com ID e entra em tagsFormCampo
  assert.strictEqual(aplicacao.corpo.codConfigAlerta, 51);
  assert.strictEqual(aplicacao.corpo.detalhesEnvio[0].corpo, 'Parecer: {ANÁLISE/PARECER:(RADIO)(ID709200)}');
  assert.deepStrictEqual(Array.from(aplicacao.corpo.detalhesEnvio[0].tagsFormCampo, t => [t.codFormularioCampo, t.seq]), [[709200, 'alertaAplicacao']]);
  assert.deepStrictEqual(Array.from(rel.falhas, f => f.item), ['Sumiu']);
  assert.match(rel.resumo[0], /^Alertas: 1 criado\(s\), 2 já existia\(m\) e só conectei os IDs, 1 já existia\(m\) com os IDs certos/);
  // por etapa, com os IDs trocados
  assert.ok(rel.resumo.includes('ANÁLISE · Alerta 1 — Aviso: já existia, apenas conectei os IDs'
    + '\n     E-mail · Corpo: TXT_NOME 609132 → 709132\n     Gerenciar condições: RAD_PARECER 609200 → 709200 = Deferido'), rel.resumo.join('\n'));
  assert.ok(rel.resumo.includes('ANÁLISE · Alerta 2 — App parecer: já existia, apenas conectei os IDs'
    + '\n     Aplicação · Corpo: RAD_PARECER sem ID → 709200'), rel.resumo.join('\n'));

  // repetir não grava nada: já está ligado
  gravados.length = 0;
  await ctx.__t.saExecutarPlano(coleta, DESTINO, { outroCliente: false }, ctx.__t.rcNovo());
  assert.deepStrictEqual(gravados, []);
  console.log('só alertas: cria o que falta, liga o que existe e não duplica — OK');

  // o ACTO apagou as {tags} no destino: sobraram só os rótulos
  const nome = '{ABERTURA/NOME:(TEXTBOX)(ID709132)}', parecer = '{ANÁLISE/PARECER:(RADIO)(ID709200)}';
  const canal = corpo => ({ codEtapa: 11, detalhesEnvio: [{ tipoEnvio: 1, corpo }] });
  const origemCorpo = '<p>Nome: {ABERTURA/NOME:(TEXTBOX)(ID609132)}</p><p>Parecer: {ANÁLISE/PARECER:(RADIO)(ID609200)}</p>';
  alertas[1] = { ...canal(origemCorpo), nome: 'Sem tags' };
  alertas[2] = { ...canal(origemCorpo), nome: 'Outro texto', codEtapa: 11 };
  alertas[70] = { ...canal('<p>Nome:&nbsp;</p><p>Parecer: </p>'), codEtapa: 21, nome: 'Sem tags' };
  alertas[71] = { ...canal('<p>Texto ajustado à mão</p>'), codEtapa: 21, nome: 'Outro texto' };
  alertas[72] = { ...canal('<p>Nome: </p><p>Até logo</p>'), codEtapa: 21, nome: 'Só no destino' };
  listaDestino.length = 0;
  listaDestino.push(...[70, 71, 72].map(c => ({ codConfigAlerta: c, codEtapa: 21, nome: alertas[c].nome, qtdAlertaEtapa: 1 })));
  condicoesDestino = [];
  const nova = { ...coleta, eventos: [], alertas: [1, 2].map(c => ({ codConfigAlerta: c, codEtapa: 11,
    nome: alertas[c].nome, dados: alertas[c], condicoes: [], slas: {} })) };

  gravados.length = 0;
  const relTexto = ctx.__t.rcNovo();
  await ctx.__t.saExecutarPlano(nova, DESTINO, { outroCliente: false }, relTexto);
  const corpos = () => Object.fromEntries(gravados.map(g => [g.corpo.codConfigAlerta, g.corpo.detalhesEnvio[0].corpo]));
  assert.deepStrictEqual(corpos(), {
    70: '<p>Nome: ' + nome + '</p><p>Parecer: ' + parecer + '</p>',
    72: '<p>Nome: ' + nome + '</p><p>Até logo</p>',
  });
  // texto diferente não é trocado sem o usuário pedir
  assert.deepStrictEqual(Array.from(relTexto.falhas, f => f.item), ['Outro texto']);

  gravados.length = 0;
  await ctx.__t.saExecutarPlano(nova, DESTINO, { outroCliente: false, substituir: new Set([71]) }, ctx.__t.rcNovo());
  assert.deepStrictEqual(corpos(), { 71: '<p>Nome: ' + nome + '</p><p>Parecer: ' + parecer + '</p>' });
  assert.strictEqual(gravados[0].corpo.detalhesEnvio[0].tagsFormCampo.length, 2);
  console.log('só alertas: repõe os campos apagados e só troca texto diferente com opção marcada — OK');

  // campo que a leitura dos formulários não traz, mas existe na lista de tags; alerta do fluxo não é da etapa
  const comTag = (etapa, id) => ({ origem: etapa, campo: 'TXT_NOME_INTERESSADO',
    descricao: '{' + etapa + '/NOME:(TEXTBOX)(ID' + id + ')}', codFormularioCampo: id });
  tagsDestino.push(comTag('ABERTURA', 999));
  const doFluxo = { codConfigAlerta: 80, nome: 'Finalizado', doFluxo: true, codEtapa: 0, condicoes: [], slas: {},
    dados: { detalhesEnvio: [{ tipoEnvio: 1, corpo: '{ABERTURA/NOME:(TEXTBOX)(ID888)}' }] } };
  // no destino há um alerta de etapa com o mesmo nome: não é o do fluxo
  alertas[81] = { codEtapa: 20, nome: 'Finalizado', detalhesEnvio: [{ tipoEnvio: 1, corpo: 'oi' }] };
  listaDestino.length = 0;
  listaDestino.push({ codConfigAlerta: 81, codEtapa: 20, nome: 'Finalizado', qtdAlertaEtapa: 1 });
  gravados.length = 0;
  await ctx.__t.saExecutarPlano({ ...coleta, tags: [comTag('ABERTURA', 888)], eventos: [], alertas: [doFluxo] },
    DESTINO, { outroCliente: false }, ctx.__t.rcNovo());
  assert.deepStrictEqual(gravados.map(acao), ['InserirAlerta']);
  assert.strictEqual(gravados[0].corpo.codEtapa, undefined);
  assert.strictEqual(gravados[0].corpo.detalhesEnvio[0].corpo, '{ABERTURA/NOME:(TEXTBOX)(ID999)}');
  console.log('só alertas: acha o campo pela lista de tags e grava o alerta do fluxo sem etapa — OK');
})().catch(e => { console.error(e); process.exit(1); });
