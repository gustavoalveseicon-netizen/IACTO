import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarApp } from '../server/app.js';
import { criarBiblioteca } from '../server/bibliotecaIsis/index.js';
import { criarArmazem } from '../server/bibliotecaIsis/armazem.js';
import { ErroActo } from '../server/acto.js';
import { criarCofreIsis } from '../server/qaFluxo/isis/cofre.js';
import { criarAutenticacaoIsis } from '../server/qaFluxo/isis/autenticacao.js';
import { montarEvidencias, sanitizarContexto, validarDiagnostico, investigarFluxo, compactarEvidencias } from '../server/qaFluxo/isis/investigacao.js';
import { criarColetor } from '../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/original/coleta.js';
import { qaAnalisar } from '../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/original/analise.js';
import { criarQaOriginal } from '../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/original/execucao.js';
import { lerNavegacaoDaUrl, adicionarNavegacaoAoHistorico } from '../src/app/navigationHistory.js';

const s = () => ({ username: 'operador', ambiente: 'acto', clientId: '8', clientes: [{ id: 8, nome: 'Cliente fictício' }] });
function etapa(dados = {}) { return { codEtapa: 1, nome: 'Abertura', sequencia: 1, codFormulario: 10, nomeFormulario: 'Formulário',
  campos: [{ codFormularioCampo: 100, nome: 'CBO_ORIGEM', codCampo: 2 }], integracoes: {}, acoes: [{ nome: 'Finalizar', destinos: [], regras: [], etapaSeguinteFim: true }],
  alertas: [], eventos: [], estruturaAdm: { encontrada: true, vazia: false, nomes: ['Equipe'] },
  estruturaExe: { encontrada: true, vazia: false, nomes: ['Equipe'] }, estruturaCon: { encontrada: false, vazia: null, nomes: [] }, ...dados }; }
const relatorio = () => ({ svc: { nome: 'Serviço fictício', codFluxo: 3, clientId: 8 }, etapas: [etapa()], copias: [], achados: [], geradoEm: '2026-12-17T00:00:00Z' });
function cofreMemoria(inicial = []) { let dados = inicial; return { ler: () => structuredClone(dados), gravar: novo => { dados = structuredClone(novo); } }; }
function resposta(dados, status = 200) { return new Response(JSON.stringify(dados), { status }); }
function resultadoModelo(item, evidencia, classificacao = 'correto') { return { id: item.id, classificacao, problema: 'Configuração coerente',
  evidencia: 'Mapeamento configurado observado.', impacto: 'Sem impacto demonstrado.', correcao: 'Nenhuma correção proposta.',
  rastreio: 'ID → integração → CBO_ORIGEM; execução não testada.', evidencias: [evidencia] }; }
function actoFake() {
  const chamadas = [];
  return { chamadas, async entrar(username, password, ambiente) { return { ...s(), username, ambiente, clientId: null, preScoped: false }; },
    async selecionarCliente(sessao, id) { sessao.clientId = String(id); },
    async consultar(sessao, caminho, metodo, corpo, signal) {
      signal?.throwIfAborted(); chamadas.push({ cliente: sessao.clientId, caminho, metodo, corpo });
      const u = new URL(caminho, 'http://localhost');
      let dados = [];
      if (u.pathname === '/api/Catalogo/ObterCatalogoServico') dados = [{ codCatalogo: 7, nome: 'Serviço fictício' }];
      if (u.pathname === '/api/Fluxo/PesquisarServicosFluxoPrimeiros') dados = [{ codFluxo: 3, nome: 'Serviço fictício', servicos: [{ codCatalogo: 7, nome: 'Serviço fictício' }] }];
      if (u.pathname === '/api/Fluxo/Pesquisar') dados = { nome: 'Serviço fictício', etapas: [{ codEtapa: 1, nome: 'Abertura', sequencia: 1, codFormulario: 10 }] };
      if (u.pathname === '/api/atividade/GetFormularioInicialParam') dados = { fluxo: { codFluxo: 3, seqFluxo: 0 },
        fluxoEtapaAtual: [{ codEtapa: 1, codFormulario: 10, formularioCampos: [{ codFormularioCampo: 100, nome: 'CBO_ORIGEM', valor: 'valor-privado-ficticio' }] }] };
      if (u.pathname === '/api/Etapa/Carregar') dados = { codEtapa: 1, codFluxo: 3, codFormulario: 10, estruturasAdm: [{ nome: 'Equipe' }], estruturasExe: [{ nome: 'Equipe' }] };
      if (u.pathname === '/api/Formulario/PesquisarFormularioCodigo') dados = { codFormulario: 10, nome: 'Formulário' };
      if (u.pathname.startsWith('/api/Formulario/PesquisarCampos')) dados = etapa().campos;
      if (u.pathname === '/api/Etapa/ObterEtapaAcoes') dados = [{ codGrupoRegra: 20, nome: 'Finalizar', etapaSeguinteFim: 1, regras: [{ codRegra: 30 }] }];
      return { result: true, data: dados };
    } };
}
async function servidor(t, autenticacao) {
  const acto = actoFake(), handler = criarApp({ acto, qaFluxo: { autenticacao },
    biblioteca: criarBiblioteca({ armazem: criarArmazem({ memoria: true }) }) });
  const server = createServer(handler);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { handler.fechar(); await new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const login = await (await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'operador', password: 'ficticia', destino: 'acto' }) })).json();
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` };
  await fetch(`${base}/api/auth/select-client`, { method: 'POST', headers, body: JSON.stringify({ clientId: 8 }) });
  return { acto, base, headers, chamar: (rota, corpo) => fetch(`${base}/api/qa-fluxo${rota}`, { method: corpo === undefined ? 'GET' : 'POST', headers,
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }) }) };
}

test('rota própria do QA mantém Auditoria como pai e endereço completo', () => {
  const nav = { current: 'QA do fluxo', parentCategory: 'Auditoria' };
  assert.deepEqual(lerNavegacaoDaUrl('http://localhost/qualidade&configuracao/auditoria/qa-do-fluxo'), nav);
  let url;
  adicionarNavegacaoAoHistorico({ state: null, pushState(a, b, c) { url = c; } }, nav, 'http://localhost/');
  assert.equal(url, '/qualidade&configuracao/auditoria/qa-do-fluxo');
});
test('QA preserva ações, estruturas, direcionamento e obrigatoriedade de integração', () => {
  const etapas = [etapa({ acoes: [], estruturaAdm: { encontrada: true, vazia: true, nomes: [] },
    integracoes: { Consultar: { parametros: [{ campoNome: 'CBO_ORIGEM', entrada: 1, saida: 0 }] } } }),
  etapa({ codEtapa: 2, nome: 'Análise', sequencia: 2, campos: [] })];
  const achados = qaAnalisar(etapas, [], new Set());
  for (const tipo of ['acoes', 'estruturas', 'direcionamento', 'obrigatoriedade']) assert(achados.some(a => a.tipo === tipo), tipo);
  assert(achados.every(a => a.id && a.mensagem && a.severidade));
  assert.equal(achados.find(a => a.tipo === 'acoes').severidade, 'critica');
  assert.equal(achados.find(a => a.tipo === 'estruturas').severidade, 'alta');
  assert.equal(achados.find(a => a.tipo === 'direcionamento').severidade, 'alta');
  assert.equal(achados.find(a => a.tipo === 'obrigatoriedade').severidade, 'media');
});
test('diferença de grafia é baixa e diferença de tipo é média', () => {
  const etapas = [etapa({ campos: [{ nome: 'Campo', tipo: 'TEXTO' }] }),
    etapa({ codEtapa: 2, nome: 'Análise', sequencia: 2, campos: [{ nome: 'CAMPO', tipo: 'TEXTO' }] })];
  assert.equal(qaAnalisar(etapas, [], []).find(a => a.tipo === 'campos').severidade, 'baixa');
  etapas[1].campos[0].tipo = 'DATA';
  assert.equal(qaAnalisar(etapas, [], []).find(a => a.tipo === 'campos').severidade, 'media');
});
test('QA não exige entrada obrigatória quando existe preenchimento automático ou outra integração produtora', () => {
  const integracoes = { Consumir: { parametros: [{ campoNome: 'CBO_ORIGEM', entrada: 1, saida: 0 }] },
    Produzir: { parametros: [{ campoNome: 'CBO_ORIGEM', entrada: 0, saida: 1 }] } };
  assert.equal(qaAnalisar([etapa({ integracoes })], [], []).some(a => a.tipo === 'obrigatoriedade'), false);
  assert.equal(qaAnalisar([etapa({ campos: [{ nome: 'CBO_ORIGEM', tipoObterValor: 1 }], integracoes: { Consumir: integracoes.Consumir } })], [], []).some(a => a.tipo === 'obrigatoriedade'), false);
  const ambos = { Consulta: { parametros: [{ campoNome: 'CBO_ORIGEM', entrada: 1, saida: 1 }] } };
  assert.equal(qaAnalisar([etapa({ integracoes: ambos })], [], []).find(a => a.tipo === 'ambos').severidade, 'informativa');
});
test('cópia ausente só é apontada quando o destino não tem preenchimento garantido', () => {
  const campo = 'TXA_DESCRICAO_SOLICITACAO';
  const destino = (dados = {}) => [
    etapa({ codEtapa: 1, nome: 'Abertura', sequencia: 1, campos: [{ nome: campo }], acoes: [{ nome: 'Avançar', destinos: [2], regras: [] }] }),
    etapa({ codEtapa: 2, nome: 'Análise prévia', sequencia: 2, campos: [{ nome: campo }], acoes: [{ nome: 'Avançar', destinos: [3], regras: [] }] }),
    etapa({ codEtapa: 3, nome: 'Comunicação', sequencia: 3, campos: [{ nome: campo }], ...dados }),
  ];
  const copias = [
    { etapaFonte: 'Abertura', nomeFonte: 'OUTRA_ORIGEM', etapaDestino: 'Comunicação', nomeDestino: campo },
    { etapaFonte: 'Abertura', nomeFonte: campo, etapaDestino: 'Análise prévia', nomeDestino: campo },
    { etapaFonte: 'Abertura', nomeFonte: 'NAO_RELACIONADO', etapaDestino: 'Comunicação', nomeDestino: 'OUTRO_DESTINO' },
  ];
  const faltas = etapas => qaAnalisar(etapas, copias, []).filter(a => a.tipo === 'copias');
  const [achado, ...extras] = faltas(destino());
  assert.equal(extras.length, 0);
  assert.equal(achado.severidade, 'informativa');
  assert.match(achado.mensagem, /OUTRA_ORIGEM.*Abertura/);
  assert.match(achado.mensagem, /necessidade da cópia é inconclusiva/i);
  assert.doesNotMatch(achado.mensagem, /NAO_RELACIONADO/);
  assert.match(achado.correcao.rotulo, /após validação/);

  for (const id of [{ nome: 'ID', codCampo: 2 }, { nome: 'TXT_ID_SERVICO', codCampo: 2 }, { nome: 'TXT_X', legenda: 'ID do Serviço:', codCampo: 2 }]) {
    assert.equal(faltas(destino({ campos: [id, { nome: campo }] })).length, 0, JSON.stringify(id));
  }
  assert.equal(faltas(destino({ campos: [{ nome: 'ID', codCampo: 1 }, { nome: campo }] })).length, 1, 'Label "ID" não preenche');
  assert.equal(faltas(destino({ campos: [{ nome: 'IDADE', codCampo: 2 }, { nome: campo }] })).length, 1);
  assert.equal(faltas(destino({ campos: [{ nome: campo, tipoObterValor: 1 }] })).length, 0);
  const consulta = { parametros: [{ campoNome: 'CPF', entrada: 1 }, { campoNome: campo, saida: 1 }] };
  assert.equal(faltas(destino({ integracoes: { Consulta: consulta } })).length, 0);
  assert.equal(faltas(destino({ integracoes: { Eco: { parametros: [{ campoNome: campo, entrada: 1, saida: 1 }] } } })).length, 1);
});
test('evidências complementares são incluídas uma vez por fonte e conservam sua etapa', () => {
  const r = relatorio();
  r.etapas.push(etapa({ codEtapa: 2, nome: 'Comunicação', sequencia: 2, codFormulario: 11 }));
  const fontes = [
    { caminho: '/api/Regra/ObterRegrasFormulario?codFormulario=11', categoria: 'regras-formulario', etapa: 2, dados: { data: [{ expressao: 'OUTRO_CAMPO' }] } },
    { caminho: '/api/ConfiguracaoAlerta/Pesquisar?codConfigAlerta=1', categoria: 'alerta-evento', dados: { data: { nome: 'Evento' } } },
  ];
  const { evidencias } = montarEvidencias(r, fontes);
  assert.equal(evidencias.filter(e => e.tipo === 'regras-formulario').length, 1);
  assert.equal(evidencias.find(e => e.tipo === 'regras-formulario').etapa, 2);
  assert.equal(evidencias.filter(e => e.tipo === 'alerta-evento').length, 1);
});
test('investigação recebe detalhe de alerta global mesmo sem etapa identificada', async () => {
  const acto = actoFake(), consultar = acto.consultar, pedidos = [];
  acto.consultar = async (...args) => {
    if (args[1].startsWith('/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo')) {
      return { result: true, data: [{ codConfigAlerta: 12 }] };
    }
    if (args[1].startsWith('/api/ConfiguracaoAlerta/Pesquisar?')) return { result: true, data: { nome: 'Alerta global' } };
    return consultar(...args);
  };
  const autenticacao = {
    modelos: async () => [{ id: 'teste', entrada: 100000, janela: null, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens) => {
      const carga = JSON.parse(mensagens[1].content); pedidos.push(carga);
      return { texto: JSON.stringify({ resultados: carga.itens.map(i => resultadoModelo(i, i.evidencias[0])) }),
        uso: { entrada: 1, saida: 1, total: 2 } };
    },
  };
  await investigarFluxo({ acto, sessao: s(), codFluxo: 3, modelo: 'teste', autenticacao, dono: 'conta', signal: new AbortController().signal });
  assert(pedidos.every(p => p.evidencias.some(e => e.tipo === 'alerta-evento' && e.dados.nome === 'Alerta global')));
});
test('coleta original identifica formulário pela etapa e mantém configuração, estruturas e parâmetros', async () => {
  const acto = actoFake();
  const coletor = criarColetor({ consultar: async (caminho, opcoes) => resposta(await acto.consultar(s(), caminho, opcoes?.method)) });
  const etapas = await coletor.qaObterEtapasFluxo(3), dados = await coletor.qaCarregarEtapa(3, etapas[0], []);
  assert.equal(dados.codFormulario, 10); assert.equal(dados.campos[0].nome, 'CBO_ORIGEM'); assert.equal(dados.estruturaExe.vazia, false);
  assert(acto.chamadas.some(c => c.caminho.includes('configMode=true')));
  assert.equal(dados.acoes[0].etapaSeguinteFim, true);
  const consultar = acto.consultar;
  acto.consultar = async (...args) => {
    const resposta = await consultar(...args);
    if (args[1].startsWith('/api/Etapa/ObterEtapaAcoes')) resposta.data[0].etapaSeguinteFim = '0';
    return resposta;
  };
  assert.equal((await coletor.qaCarregarEtapa(3, etapas[0], [])).acoes[0].etapaSeguinteFim, false);
});
test('configuração do editor prevalece mesmo quando limpa um valor automático anterior', async () => {
  const acto = actoFake(), consultar = acto.consultar;
  acto.consultar = async (...args) => {
    const r = await consultar(...args);
    if (args[1].includes('PesquisarCamposComValor')) r.data = [{ codFormularioCampo: 100, nome: 'TXT_SERVICO', tipoObterValor: 10, valorInicial: 'antigo' }];
    if (args[1].includes('PesquisarCampos?')) r.data = [{ codFormularioCampo: 100, nome: 'TXT_SERVICO', tipoObterValor: 0, valorInicial: '' }];
    return r;
  };
  const coletor = criarColetor({ consultar: async (caminho, opcoes) => resposta(await acto.consultar(s(), caminho, opcoes?.method)) });
  const dados = await coletor.qaCarregarEtapa(3, (await coletor.qaObterEtapasFluxo(3))[0], []);
  assert.equal(dados.campos[0].tipoObterValor, 0);
  assert.equal(dados.campos[0].valorInicial, '');
});
test('Ísis recebe propriedades do editor e campo homônimo de outra etapa mesmo em lotes separados', async () => {
  const acto = actoFake(), consultar = acto.consultar, pedidos = [];
  acto.consultar = async (...args) => {
    const r = await consultar(...args), u = new URL(args[1], 'http://localhost');
    if (u.pathname === '/api/Fluxo/Pesquisar') r.data.etapas.push({ codEtapa: 2, nome: 'Análise', sequencia: 2, codFormulario: 11 });
    if (u.pathname === '/api/Etapa/Carregar' && u.searchParams.get('codEtapa') === '2') r.data = { codFormulario: 11 };
    if (u.pathname.startsWith('/api/Formulario/PesquisarCampos')) {
      const destino = u.searchParams.get('codFormulario') === '11';
      r.data = [{ codFormularioCampo: destino ? 200 : 100, nome: 'TXT_SERVICO', codCampo: 2,
        tipoObterValor: 10, legenda: 'Nome do Serviço:', maxlength: '100', propriedade: '{"formula":""}', ocultarPdf: '0' }];
      if (!destino) r.data.push(...Array.from({ length: 10 }, (_, i) => ({ codFormularioCampo: 300 + i, nome: `OUTRO_${i}` })));
    }
    return r;
  };
  const autenticacao = {
    modelos: async () => [{ id: 'teste', entrada: 1000000, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens) => {
      const carga = JSON.parse(mensagens[1].content); pedidos.push(carga);
      return { texto: JSON.stringify({ resultados: carga.itens.map(i => resultadoModelo(i, i.evidencias[0])) }),
        uso: { entrada: 1, saida: 1, total: 2 } };
    },
  };
  await investigarFluxo({ acto, sessao: s(), codFluxo: 3, modelo: 'teste', autenticacao, dono: 'conta', signal: new AbortController().signal });
  const lote = pedidos.find(p => p.itens.some(i => i.id === 'campo:1:100'));
  assert(!lote.itens.some(i => i.id === 'campo:2:200'));
  const campo = lote.evidencias.find(e => e.tipo === 'campo' && e.etapa === 2 && e.campo === 'TXT_SERVICO');
  assert.equal(campo.dados.fonteAutomatica, 'Nome do serviço/catálogo');
  assert.equal(campo.dados.configuracao.maxlength, '100');
  assert.equal(campo.dados.configuracao.propriedade, '{"formula":""}');
});
test('campo ausente na resposta do editor torna a investigação parcial', async () => {
  const acto = actoFake(), consultar = acto.consultar, pedidos = [];
  acto.consultar = async (...args) => {
    const r = await consultar(...args);
    if (args[1].includes('/api/Formulario/PesquisarCampos?')) r.data = [];
    return r;
  };
  const autenticacao = {
    modelos: async () => [{ id: 'teste', entrada: 100000, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens) => {
      const carga = JSON.parse(mensagens[1].content); pedidos.push(carga);
      return { texto: JSON.stringify({ resultados: carga.itens.map(i => resultadoModelo(i, i.evidencias[0], 'inconclusivo')) }),
        uso: { entrada: 1, saida: 1, total: 2 } };
    },
  };
  const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, modelo: 'teste', autenticacao, dono: 'conta', signal: new AbortController().signal });
  assert.equal(resultado.parcial, true);
  assert.match(resultado.falhas[0].mensagem, /Configuração do editor indisponível/);
  assert.equal(pedidos[0].evidencias.find(e => e.tipo === 'campo').dados.configuracaoDisponivel, false);
});
test('PDF, XLSX e ZIP do QA original são arquivos reais com conteúdo e estrutura válidos', async t => {
  const anteriorWindow = globalThis.window, anteriorDocument = globalThis.document;
  globalThis.window = { location: { href: 'http://localhost/qa' } }; globalThis.document = {};
  t.after(() => {
    if (anteriorWindow === undefined) delete globalThis.window; else globalThis.window = anteriorWindow;
    if (anteriorDocument === undefined) delete globalThis.document; else globalThis.document = anteriorDocument;
  });
  const motor = criarQaOriginal({ raiz: {}, sessao: { ...s(), usuario: 'operador', cliente: s().clientes[0] }, consultar() {}, progresso() {} });
  const rastreio = motor.handlers.htmlRastreioFalhas([{ id: 'A1', tipo: 'estruturas', severidade: 'warn',
    etapas: [], mensagem: 'Estrutura não configurada', correcao: { rotulo: 'Corrigir' } }]);
  assert.match(rastreio, /Estrutura não configurada/);
  assert.doesNotMatch(rastreio, /Aplicar correções|Corrigir ações|Corrigir estruturas|qa-corr-chk/);
  assert.equal(motor.handlers.qaAplicarCorrecoes, undefined);
  assert.equal(motor.handlers.qaAbrirAcoesModal, undefined);
  assert.equal(motor.handlers.qaAbrirEstruturasModal, undefined);
  const severidades = ['critica', 'alta', 'media', 'baixa', 'informativa'];
  const achados = severidades.map((severidade, i) => ({ id: `S${i}`, tipo: 'campos', severidade, etapas: [], mensagem: `Achado ${i}` }));
  const rastreioCompleto = motor.handlers.htmlRastreioFalhas(achados);
  const planilha = motor.handlers.gerarPlanilhaRastreioXml({ achados });
  for (const [indice, [id, label]] of severidades.map((s, i) => [s, ['Crítica', 'Alta', 'Média', 'Baixa', 'Informativa'][i]]).entries()) {
    assert.match(rastreioCompleto, new RegExp(`data-sev="${id}"`));
    assert.match(planilha, new RegExp(`<t>${label}</t>`));
    assert.match(rastreioCompleto, new RegExp(`id="rastreio-S${indice}" data-sev="${id}"`));
  }
  assert.match(motor.handlers.htmlRegrasQA(), /Compromete o funcionamento do serviço/);
  assert.match(motor.handlers.htmlRegrasQA(), /não representa necessariamente um erro/);
  const pdf = Buffer.from(motor.handlers.gerarPdfRelatorio(relatorio()));
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-'); assert(pdf.toString('latin1').includes('CBO_ORIGEM'));
  const xlsx = await motor.handlers.construirXlsxRelatorio(relatorio()).arrayBuffer();
  const zip = Buffer.from(await motor.handlers.criarZipSemCompressao([
    { nome: 'relatorio.pdf', conteudo: new Uint8Array(pdf) }, { nome: 'relatorio.xlsx', conteudo: new Uint8Array(xlsx) },
  ]).arrayBuffer());
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);
  assert(zip.includes(Buffer.from('relatorio.pdf'))); assert(zip.includes(Buffer.from('xl/workbook.xml')));
  assert(zip.length > pdf.length);
});
function authFake(t, opcoes = {}) {
  let agora = Date.now(); t.mock.method(Date, 'now', () => agora);
  const chamadas = [], cofre = opcoes.cofre || cofreMemoria();
  const auth = criarAutenticacaoIsis({ cofre, fetchImpl: async (url, opts) => {
    const u = new URL(url); chamadas.push({ url, opts });
    if (opcoes.fetchImpl) { const valor = await opcoes.fetchImpl(url, opts, chamadas); if (valor) return valor; }
    if (u.pathname === '/login/device/code') return resposta({ device_code: 'dispositivo-secreto-ficticio', user_code: 'ABCD-EFGH', interval: 5,
      expires_in: 900, verification_uri: 'https://eicon.ghe.com/login/device' });
    if (u.pathname === '/login/oauth/access_token') return resposta(opcoes.pending ? { error: opcoes.pending } : { access_token: 'ghu_ficticio' });
    if (u.pathname === '/user') return resposta({ login: 'conta-ficticia' });
    if (u.pathname === '/copilot_internal/v2/token') return resposta({ token: 'copilot-ficticio', chat_enabled: opcoes.licenca !== false,
      expires_at: Math.floor((Date.now() + 1800000) / 1000), endpoints: { api: opcoes.endpoint || 'https://copilot-api.eicon.ghe.com' } });
    if (u.pathname === '/models') return resposta({ data: [{ id: 'modelo-ficticio', capabilities: { type: 'chat',
      limits: { max_prompt_tokens: 100000, max_output_tokens: 8192 } } }] });
    if (u.pathname === '/chat/completions') {
      const pedido = JSON.parse(opts.body), dados = JSON.parse(pedido.messages[1].content);
      return resposta({ usage: { prompt_tokens: 120, completion_tokens: 40, total_tokens: 160 }, choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({
        resultados: dados.itens.map(i => resultadoModelo(i, i.evidencias[0])) }) } }] });
    }
    throw new Error(`Requisição fictícia inesperada: ${url}`);
  } });
  return { auth, chamadas, cofre, avancar: ms => { agora += ms; } };
}
test('login GHE guarda tokens apenas no cofre e isola códigos por conta', async t => {
  const { auth, cofre, avancar, chamadas } = authFake(t);
  const d = await auth.iniciar('conta1');
  assert(!JSON.stringify(d).includes('dispositivo-secreto'));
  await assert.rejects(auth.verificar('outra-conta', d.id), e => e.status === 410);
  assert.equal((await auth.verificar('conta1', d.id)).pending, true);
  assert.equal(chamadas.length, 1);
  avancar(6000);
  assert.deepEqual(await auth.verificar('conta1', d.id), { conectado: true, login: 'conta-ficticia' });
  assert.equal(cofre.ler()[0].token, 'ghu_ficticio');
  assert(!JSON.stringify(auth.status('conta1')).includes('ghu_'));
  assert.equal(auth.status('outra-conta').conectado, false);
});
test('sem licença, o login não é salvo e o QA permanece bloqueado', async t => {
  const { auth, avancar, cofre } = authFake(t, { licenca: false });
  const d = await auth.iniciar('conta'); avancar(6000);
  await assert.rejects(auth.verificar('conta', d.id), e => e.status === 403);
  assert.equal(cofre.ler().length, 0);
  assert.throws(() => auth.exigir('conta'), e => e.status === 428);
});
test('código expirado e slow_down respeitam a validade e intervalo GHE', async t => {
  const { auth, avancar, chamadas } = authFake(t, { pending: 'slow_down' });
  const d = await auth.iniciar('conta'); avancar(6000);
  assert.deepEqual(await auth.verificar('conta', d.id), { pending: true, interval: 10 });
  const n = chamadas.length; await auth.verificar('conta', d.id); assert.equal(chamadas.length, n);
  avancar(900000); await assert.rejects(auth.verificar('conta', d.id), e => e.status === 410);
});
test('troca de token compartilhada e renovação após 401 sem JSON', async t => {
  let chats = 0;
  const { auth, chamadas } = authFake(t, { cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]),
    fetchImpl(url) { if (url.endsWith('/chat/completions') && chats++ === 0) return new Response('Unauthorized', { status: 401 }); } });
  await Promise.all([auth.modelos('conta'), auth.modelos('conta')]);
  assert.equal(chamadas.filter(c => c.url.endsWith('/token')).length, 1);
  const { texto, uso } = await auth.conversar('conta', 'modelo-ficticio', [{ role: 'system', content: '' },
    { role: 'user', content: '{"itens":[]}' }], 1000);
  assert.equal(texto, '{"resultados":[]}');
  assert.deepEqual(uso, { entrada: 120, saida: 40, total: 160 });
  assert.equal(chamadas.filter(c => c.url.endsWith('/token')).length, 2); assert.equal(chats, 2);
});
test('endpoint arbitrário do Copilot é recusado antes de enviar qualquer token', async t => {
  const { auth, chamadas } = authFake(t, { endpoint: 'https://example.org/coletar', cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]) });
  await assert.rejects(auth.modelos('conta'), /não permitido/);
  assert(chamadas.every(c => !c.url.includes('example.org')));
});
test('cofre cifrado restaura a conexão sem texto claro e bloqueia chave errada', t => {
  const diretorio = mkdtempSync(path.join(os.tmpdir(), 'iacto-qa-cofre-'));
  t.after(() => rmSync(diretorio, { recursive: true, force: true }));
  const cofre = criarCofreIsis({ diretorio, chave: 'ab'.repeat(32) });
  cofre.gravar([{ id: 'conta', token: 'ghu_ficticio', login: 'teste' }]);
  const antes = readFileSync(path.join(diretorio, 'tokens.enc'), 'utf8');
  assert(!antes.includes('ghu_ficticio'));
  assert.equal(criarCofreIsis({ diretorio, chave: 'ab'.repeat(32) }).ler()[0].login, 'teste');
  assert.throws(() => criarCofreIsis({ diretorio, chave: 'cd'.repeat(32) }).ler(), /decifrar/);
  assert.equal(readFileSync(path.join(diretorio, 'tokens.enc'), 'utf8'), antes);
});
test('evidências incluem a integração produtora de CBO_ORIGEM e sua entrada ID', () => {
  const r = relatorio(); r.etapas[0].integracoes.Consulta = { parametros: [
    { parametro: 'id', campoNome: 'ID', entrada: 1, saida: 0 }, { parametro: 'cbo', campoNome: 'CBO_ORIGEM', entrada: 0, saida: 1 },
  ] };
  const { evidencias, itens } = montarEvidencias(r);
  assert(evidencias.some(e => e.tipo === 'integracao' && e.dados.parametros[1].campoNome === 'CBO_ORIGEM'));
  assert(itens.some(i => i.id === 'campo:1:100'));
  const contexto = sanitizarContexto({ password: 'segredo', descricao: 'Bearer ghu_abcd senha=segredo pessoa@example.com 123.456.789-00' });
  assert(!JSON.stringify(contexto).includes('segredo')); assert(!JSON.stringify(contexto).includes('pessoa@'));
});
test('compactação elimina duplicações com referências reversíveis, sem alterar evidências originais', () => {
  const regra = { codRegra: 30, campo: 'CBO_ORIGEM', criterio: 'igual', observacao: 'Condição de negócio '.repeat(20) };
  const acao = { nome: 'Prosseguir', destinos: [2], regras: [regra, { ...regra, codRegra: 31 }] };
  const r = relatorio(); r.etapas[0].acoes = [acao];
  r.etapas[0].integracoes.Consulta = { parametros: [{ campoNome: 'ID', entrada: 1 }, { campoNome: 'CBO_ORIGEM', saida: 1 }] };
  const { evidencias } = montarEvidencias(r);
  const antes = JSON.stringify(evidencias), compactas = compactarEvidencias(evidencias);
  const porId = new Map(compactas.map(e => [e.id, e]));
  const etapa = compactas.find(e => e.tipo === 'etapa');
  const restauradas = etapa.dados.acoes.map(ref => {
    const a = porId.get(ref.evidencia).dados;
    return { ...a, regras: a.regras.map(regra => regra.evidencia ? porId.get(regra.evidencia).dados : regra) };
  });
  assert.deepEqual(restauradas, [acao]);
  assert.deepEqual(compactas.find(e => e.tipo === 'integracao').dados, evidencias.find(e => e.tipo === 'integracao').dados);
  assert.equal(JSON.stringify(evidencias), antes);
  const reducao = 1 - Buffer.byteLength(JSON.stringify(compactas)) / Buffer.byteLength(antes);
  assert(reducao >= 0.30, `Redução de ${Math.round(reducao * 100)}% abaixo de 30% na fixture`);
});
test('compactação não substitui configurações se faltam evidências correspondentes', () => {
  const regra = { detalhe: 'x'.repeat(100) };
  const evidencias = [{ id: 'E1', tipo: 'etapa', etapa: 1, dados: { acoes: [{ nome: 'A', regras: [regra] }] } },
    { id: 'E2', tipo: 'acao', etapa: 1, dados: { nome: 'A', regras: [regra] } }];
  const compactas = compactarEvidencias(evidencias);
  assert.deepEqual(compactas.find(e => e.id === 'E2').dados.regras, [regra]);
  assert.deepEqual(compactarEvidencias([evidencias[0]]), [evidencias[0]]);
});
test('requisições completas enviam menos bytes mantendo todos os itens e evidências no relatório', async () => {
  const acto = actoFake(), consultar = acto.consultar, pedidos = [];
  acto.consultar = async (...args) => {
    const resposta = await consultar(...args);
    if (args[1].startsWith('/api/Etapa/ObterEtapaAcoes')) resposta.data = [1, 2].map(n => ({
      codGrupoRegra: n, nome: `Ação ${n}`, regras: [1, 2].map(i => ({
        codRegra: n * 10 + i, campo: 'CBO_ORIGEM', criterio: 'condição detalhada '.repeat(40),
      })),
    }));
    return resposta;
  };
  const autenticacao = {
    modelos: async () => [{ id: 'teste', entrada: 1000000, janela: null, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens) => {
      const carga = JSON.parse(mensagens[1].content); pedidos.push({ mensagens, carga });
      return { texto: JSON.stringify({ resultados: carga.itens.map(i => resultadoModelo(i, i.evidencias[0])) }),
        uso: { entrada: 10, saida: 5, total: 15 } };
    },
  };
  const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, modelo: 'teste',
    expectativa: 'Preservar CBO_ORIGEM', autenticacao, dono: 'conta', signal: new AbortController().signal });
  assert.equal(resultado.resultados.length, resultado.itens.length);
  assert(pedidos.length >= 2);
  const originais = new Map(resultado.evidencias.map(e => [e.id, e]));
  let bytesAtual = 0, bytesAnterior = 0;
  for (const { mensagens, carga } of pedidos) {
    const anterior = { ...carga, fluxo: resultado.fluxo, evidencias: carga.evidencias.map(e => originais.get(e.id)) };
    const instrucaoAnterior = mensagens[0].content.replace(' Em listas de ações ou regras, {"evidencia":"E..."} referencia o conteúdo completo da evidência de mesmo ID neste lote.', '');
    bytesAtual += Buffer.byteLength(JSON.stringify(mensagens));
    bytesAnterior += Buffer.byteLength(JSON.stringify([{ ...mensagens[0], content: instrucaoAnterior },
      { ...mensagens[1], content: JSON.stringify(anterior) }]));
    assert(carga.evidencias.some(e => e.tipo === 'regra-esperada'));
    assert(carga.itens.every(i => i.evidencias.every(id => originais.has(id))));
  }
  assert(bytesAtual <= bytesAnterior * 0.8, `${bytesAtual} bytes comparados a ${bytesAnterior}`);
});
test('diagnóstico não aceita cobertura incompleta, provas inventadas ou conclusão em coleta parcial', () => {
  const itens = [{ id: 'campo:1', evidencias: ['E1'] }], evidencias = [{ id: 'E1' }];
  const valido = { resultados: [resultadoModelo(itens[0], 'E1')] };
  assert.equal(validarDiagnostico(JSON.stringify(valido), itens, evidencias, false)[0].classificacao, 'correto');
  assert.throws(() => validarDiagnostico('{"resultados":[]}', itens, evidencias, false), /incompleta/);
  assert.throws(() => validarDiagnostico(JSON.stringify({ resultados: [resultadoModelo(itens[0], 'inventada')] }), itens, evidencias, false), /inexistentes/);
  assert.throws(() => validarDiagnostico(JSON.stringify(valido), itens, evidencias, true), /coleta incompleta/);
  const defeito = { ...resultadoModelo(itens[0], 'E1', 'defeito-confirmado'), severidade: 'media', impactoCliente: 'nao' };
  assert.equal(validarDiagnostico(JSON.stringify({ resultados: [defeito] }), itens, evidencias, false)[0].severidade, 'media');
  assert.throws(() => validarDiagnostico(JSON.stringify({ resultados: [{ ...defeito, impactoCliente: 'talvez' }] }), itens, evidencias, false), /severidade e impacto/);
  assert.throws(() => validarDiagnostico(JSON.stringify({ resultados: [resultadoModelo(itens[0], 'E1', 'falso-positivo')] }), itens, evidencias, false), /Falso positivo/);
  assert.throws(() => validarDiagnostico(JSON.stringify({ resultados: [resultadoModelo(itens[0], 'E2')] }), itens, [...evidencias, { id: 'E2' }], false), /evidência principal/);
});
test('investigação faz nova coleta somente leitura, usa referências e cobre todos os itens', async t => {
  const { auth, chamadas } = authFake(t, { cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]) });
  const progresso = [];
  const acto = actoFake(), resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, modelo: 'modelo-ficticio',
    expectativa: 'O CBO deve vir da integração.', documentos: 'Manual fictício do processo.', autenticacao: auth, dono: 'conta',
    signal: new AbortController().signal, progresso: p => progresso.push(p) });
  const ids = resultado.resultados.map(r => r.id);
  for (const id of ['etapa:1', 'verificacao:estruturas:1', 'verificacao:alertas:1', 'verificacao:eventos:1',
    'formulario:1:10', 'campo:1:100', 'acao:1:0', 'condicao:1:0:0', 'verificacao:gerais:geral',
    'fonte:dependencias:1', 'fonte:alertas:1', 'fonte:condicoes:1', 'fonte:carregamento:1',
    'fonte:consultas:1', 'fonte:pdf:geral', 'fonte:responsabilidades:geral', 'fonte:unificacao:geral']) assert(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(resultado.itens.length, resultado.resultados.length);
  assert.equal(resultado.parcial, false);
  assert.deepEqual(resultado.consumo, { chamadas: Math.ceil(ids.length / 8),
    entrada: 120 * Math.ceil(ids.length / 8), saida: 40 * Math.ceil(ids.length / 8), total: 160 * Math.ceil(ids.length / 8) });
  assert(acto.chamadas.every(c => c.metodo === 'GET'));
  assert(progresso.some(p => p.fase === 'Coletando configurações' && /Etapa 1 de 1/.test(p.detalhe)));
  assert(progresso.some(p => p.fase === 'Ísis analisando as evidências' && /Lote 1 de \d+/.test(p.detalhe)));
  assert.equal(progresso.at(-1).fase, 'Finalizando o relatório');
  const pedido = JSON.parse(chamadas.find(c => c.url.endsWith('/chat/completions')).opts.body);
  assert(pedido.messages[1].content.includes('Manual fictício')); assert(pedido.messages[1].content.includes('CBO_ORIGEM'));
  const carga = JSON.parse(pedido.messages[1].content);
  assert(!('fluxo' in carga));
  assert(carga.evidencias.some(e => e.tipo === 'fluxo'));
});
test('progresso acompanha a investigação ativa e é isolado por identificador e sessão', async t => {
  let iniciar, liberar;
  const inicio = new Promise(resolve => { iniciar = resolve; });
  const espera = new Promise(resolve => { liberar = resolve; });
  t.after(() => liberar());
  const autenticacao = { exigir() {}, modelos: async () => [{ id: 'm', entrada: 100000, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens) => {
      iniciar(); await espera;
      const dados = JSON.parse(mensagens[1].content);
      return { texto: JSON.stringify({ resultados: dados.itens.map(i => resultadoModelo(i, i.evidencias[0])) }),
        uso: { entrada: 1, saida: 1, total: 2 } };
    } };
  const api = await servidor(t, autenticacao), id = 'a'.repeat(32);
  assert.equal((await api.chamar('/isis/progresso?id=invalido')).status, 400);
  assert.equal((await api.chamar('/acto', { caminho: '/api/Fluxo/Pesquisar?codFluxo=3' })).status, 200);
  const investigacao = api.chamar('/isis/investigar', { codFluxo: 3, modelo: 'm', progressoId: id });
  await inicio;
  const estado = await (await api.chamar(`/isis/progresso?id=${id}`)).json();
  assert.equal(estado.ativo, true);
  assert.equal(estado.progresso.fase, 'Ísis analisando as evidências');
  assert.match(estado.progresso.detalhe, /Lote 1 de \d+/);
  assert.deepEqual(await (await api.chamar(`/isis/progresso?id=${'b'.repeat(32)}`)).json(), { ativo: false });
  const outraSessao = await (await fetch(`${api.base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'outro', password: 'ficticia', destino: 'acto' }) })).json();
  const outro = await fetch(`${api.base}/api/qa-fluxo/isis/progresso?id=${id}`, { headers: { Authorization: `Bearer ${outraSessao.token}` } });
  assert.deepEqual(await outro.json(), { ativo: false });
  liberar();
  assert.equal((await investigacao).status, 200);
  assert.deepEqual(await (await api.chamar(`/isis/progresso?id=${id}`)).json(), { ativo: false });
});
test('coleta fontes capturadas de edição de etapa, regras, PDF, vínculos e responsabilidades sem enviar binários', async () => {
  const acto = actoFake(), consultar = acto.consultar, pedidos = [];
  acto.consultar = async (...args) => {
    const caminho = args[1];
    if (caminho.startsWith('/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo')) return { result: true, data: [{ codConfigAlerta: 40, codEtapa: 1, nome: 'Alerta fictício', qtdAlertaEtapa: 1 }] };
    if (caminho.startsWith('/api/ConfiguracaoAlerta/Pesquisar?')) return { result: true, data: { nome: 'Alerta fictício', emailDestinatarios: 'teste@example.com', imagem: 'data:image/png;base64,abc' } };
    if (caminho.startsWith('/api/Etapa/ObterEtapaDependente?')) return { result: true, data: [{ codEtapaDependente: 2 }] };
    if (caminho.startsWith('/api/Regra/ObterRegrasFormulario?')) return { result: true, data: [{ codRegra: 1, codFormularioCampo: 100 }] };
    if (caminho.startsWith('/api/Etapa/Carregar?')) return { result: true, data: { codEtapa: 1, codFormulario: 10, inteiroTeor: 1, naoAutocopiarCampos: 1 } };
    return consultar(...args);
  };
  const autenticacao = { modelos: async () => [{ id: 'm', entrada: 1000000, janela: null, saida: 8192 }],
    conversar: async (_d, _m, mensagens) => {
      const carga = JSON.parse(mensagens[1].content); pedidos.push(carga);
      return { texto: JSON.stringify({ resultados: carga.itens.map(i => resultadoModelo(i, i.evidencias[0])) }), uso: { entrada: 1, saida: 1, total: 2 } };
    } };
  const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, modelo: 'm', autenticacao, dono: 'conta', signal: new AbortController().signal });
  const e = resultado.evidencias;
  assert.equal(e.find(x => x.tipo === 'configuracao-etapa').dados.inteiroTeor, 1);
  assert.equal(e.find(x => x.tipo === 'dependencias').dados[0].codEtapaDependente, 2);
  assert.equal(e.find(x => x.tipo === 'regras-formulario').dados[0].codRegra, 1);
  assert(e.some(x => x.tipo === 'caixas-pdf') && e.some(x => x.tipo === 'responsabilidades') && e.some(x => x.tipo === 'anexos-subscritos'));
  assert.equal(e.find(x => x.tipo === 'alerta-evento').dados.imagem, '[conteúdo binário não enviado]');
  assert(!JSON.stringify(pedidos).includes('teste@example.com'));
  assert(pedidos.some(p => p.evidencias.some(x => x.tipo === 'configuracao-etapa' && x.dados.naoAutocopiarCampos === 1)));
});
test('falha em fonte complementar é informada e impede conclusão definitiva', async () => {
  const acto = actoFake(), consultar = acto.consultar;
  acto.consultar = async (...args) => {
    if (args[1].startsWith('/api/Etapa/ObterEtapaDependente?')) throw new ErroActo('Fonte indisponível', 502);
    return consultar(...args);
  };
  const autenticacao = { modelos: async () => [{ id: 'm', entrada: 1000000, janela: null, saida: 8192 }],
    conversar: async (_d, _m, mensagens) => {
      const carga = JSON.parse(mensagens[1].content);
      return { texto: JSON.stringify({ resultados: carga.itens.map(i => resultadoModelo(i, i.evidencias[0], 'inconclusivo')) }),
        uso: { entrada: 1, saida: 1, total: 2 } };
    } };
  const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, modelo: 'm', autenticacao, dono: 'conta', signal: new AbortController().signal });
  assert.equal(resultado.parcial, true);
  assert(resultado.falhas.some(f => f.caminho.startsWith('/api/Etapa/ObterEtapaDependente')));
  assert(resultado.resultados.every(r => r.classificacao === 'inconclusivo'));
});
test('modelos são atualizados da conta com limites e multiplicador apenas quando fornecidos', async t => {
  const { auth } = authFake(t, { cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]),
    fetchImpl(url) {
      if (url.endsWith('/models')) return resposta({ data: [
        { id: 'novo', name: 'Novo modelo', billing: { multiplier: 0.33 }, capabilities: { type: 'chat',
          limits: { max_prompt_tokens: 64000, max_context_window_tokens: 96000, max_output_tokens: 8000 } } },
        { id: 'sem-dados', capabilities: { type: 'chat' } },
      ] });
    } });
  assert.deepEqual(await auth.modelos('conta'), [
    { id: 'novo', nome: 'Novo modelo', entrada: 64000, janela: 96000, saida: 8000, multiplicador: 0.33 },
    { id: 'sem-dados', nome: 'sem-dados', entrada: null, janela: null, saida: 4096, multiplicador: null },
  ]);
});
test('limite de entrada não desconta saída e lotes são divididos sem descartar evidências', async () => {
  const pedidos = [];
  const autenticacao = {
    modelos: async () => [{ id: 'teste', entrada: 10900, janela: null, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens, saida) => {
      const dados = JSON.parse(mensagens[1].content); pedidos.push({ dados, saida });
      return { texto: JSON.stringify({ resultados: dados.itens.map(i => resultadoModelo(i, i.evidencias[0])) }),
        uso: { entrada: 10, saida: 5, total: 15 } };
    },
  };
  const resultado = await investigarFluxo({ acto: actoFake(), sessao: s(), codFluxo: 3, modelo: 'teste',
    expectativa: 'regra '.repeat(400), autenticacao, dono: 'conta', signal: new AbortController().signal });
  assert.equal(resultado.resultados.length, resultado.itens.length);
  assert(pedidos.length > 1, `Esperava divisão de lote, recebeu ${pedidos.length}`);
  assert.equal(resultado.consumo.total, pedidos.length * 15);
  assert(pedidos.every(p => p.dados.evidencias.some(e => e.tipo === 'regra-esperada')));
  assert(pedidos.every(p => p.dados.itens.every(i => i.evidencias.every(id => p.dados.evidencias.some(e => e.id === id)))));
});
test('falha antes de enviar se um único item e suas referências não cabem', async () => {
  let chamadas = 0;
  const autenticacao = { modelos: async () => [{ id: 'teste', entrada: 3000, janela: null, saida: 4096 }],
    conversar: async () => { chamadas++; throw new Error('não deveria enviar'); } };
  await assert.rejects(investigarFluxo({ acto: actoFake(), sessao: s(), codFluxo: 3, modelo: 'teste',
    expectativa: 'regra '.repeat(700), autenticacao, dono: 'conta', signal: new AbortController().signal }), /Nenhuma evidência foi descartada nem enviada/);
  assert.equal(chamadas, 0);
});
test('API lê o ACTO sem a Ísis, exige Ísis nas rotas dela e recusa escritas', async t => {
  let conectado = false;
  const api = await servidor(t, { status: () => ({ conectado }), exigir() { if (!conectado) throw new ErroActo('Conecte Ísis.', 428); },
    modelos: async () => [{ id: 'm', entrada: 100000, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens) => {
      const carga = JSON.parse(mensagens[1].content);
      return { texto: JSON.stringify({ resultados: carga.apontamentos.map(a => ({ id: a.id, veredito: 'descartado', motivo: 'Correto.' })),
        novos: [{ tipo: 'campos', severidade: 'media', referencia: 'CBO_ORIGEM', mensagem: 'Real' },
          { tipo: 'campos', severidade: 'alta', referencia: 'CAMPO_INVENTADO', mensagem: 'Inventado' }] }), uso: { total: 3 } };
    } });
  const revisao = { codFluxo: 3, modelo: 'm', carga: { etapa: { nome: 'Abertura', campos: [{ nome: 'CBO_ORIGEM' }] },
    apontamentos: [{ id: 'CAM-01', tipo: 'campos', severidade: 'media', mensagem: 'Conferir' }], permitirNovos: true } };
  assert.equal((await api.chamar('/acto', { caminho: '/api/Fluxo/Pesquisar?codFluxo=3' })).status, 200);
  assert.equal((await api.chamar('/isis/revisar', revisao)).status, 428);
  assert.equal((await api.chamar('/isis/investigar', { codFluxo: 3, modelo: 'm' })).status, 428);
  conectado = true;
  assert.equal((await api.chamar('/isis/revisar', { ...revisao, codFluxo: 4 })).status, 403);
  assert.equal((await api.chamar('/isis/revisar', { ...revisao, carga: { etapa: {} } })).status, 400);
  const resposta = await (await api.chamar('/isis/revisar', revisao)).json();
  assert.equal(resposta.resultados[0].veredito, 'descartado');
  assert.deepEqual(resposta.novos.map(n => n.mensagem), ['Real']);
  assert.equal((await api.chamar('/acto', { caminho: 'https://example.org' })).status, 400);
  assert.equal((await api.chamar('/acto', { caminho: '/api/Usuario/Excluir', metodo: 'POST' })).status, 403);
  const correcao = { caminho: '/api/Formulario/Atualizar', metodo: 'POST', corpo: { formulario: { codFormulario: 10 }, campos: [] } };
  assert.equal((await api.chamar('/acto', correcao)).status, 403);
  assert.equal((await api.chamar('/acto', { caminho: '/api/Fluxo/Pesquisar?codFluxo=3' })).status, 200);
  assert.equal((await api.chamar('/acto', { caminho: '/api/Etapa/Carregar?codFluxo=3&codEtapa=1&sequencia=1' })).status, 200);
  assert.equal((await api.chamar('/acto', correcao)).status, 403);
  for (const [caminho, metodo] of [
    ['/api/Fluxo/InserirCopiaCampo', 'POST'], ['/api/Etapa/Atualizar', 'PUT'],
    ['/api/Etapa/AtualizarEtapaAcao', 'PUT'], ['/api/Etapa/ExcluirEtapaAcao', 'DELETE'],
    ['/api/Etapa/InserirEtapaAcoesRegra', 'POST'], ['/api/Etapa/ExcluirEtapaAcoesRegra', 'DELETE'],
    ['/api/Fluxo/Pesquisar?codFluxo=3', 'POST'],
  ]) assert.equal((await api.chamar('/acto', { caminho, metodo })).status, 403);
  assert.equal(api.acto.chamadas.filter(c => c.metodo !== 'GET').length, 0);
  assert.equal((await api.chamar('/isis/investigar', { codFluxo: 3, codCatalogo: 0, modelo: 'ficticio' })).status, 400);
});

test('Ísis distingue serviços do mesmo fluxo e preserva catálogo inativo com alias catalogo', async t => {
  const { auth } = authFake(t, { cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]) });
  const acto = actoFake(), consultar = acto.consultar;
  acto.consultar = async (...args) => {
    if (args[1] === '/api/Catalogo/ObterCatalogoServico') return { data: [
      { codCatalogo: 7, nome: 'Serviço A', descricao: 'Objetivo A', ativo: 1 },
      { catalogo: 8, nome: 'Serviço B', descricao: 'Objetivo B', ativo: 0 },
    ] };
    if (args[1] === '/api/Fluxo/PesquisarServicosFluxoPrimeiros') return { data: [
      { codFluxo: 3, servicos: [{ codCatalogo: 7 }, { codCatalogo: 8 }] },
    ] };
    return consultar(...args);
  };
  for (const [codCatalogo, nome, descricao] of [[7, 'Serviço A', 'Objetivo A'], [8, 'Serviço B', 'Objetivo B']]) {
    const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, codCatalogo, modelo: 'modelo-ficticio',
      autenticacao: auth, dono: 'conta', signal: new AbortController().signal });
    assert.equal(resultado.fluxo.nome, nome);
    assert.equal(resultado.evidencias.find(e => e.tipo === 'fluxo').dados.descricao, descricao);
    assert.equal(resultado.fluxo.codCatalogo, codCatalogo);
  }
});
test('abertura usa somente a primeira etapa e não envia valores observados à IA', async t => {
  const { auth, chamadas } = authFake(t, { cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]) });
  const acto = actoFake();
  const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, codCatalogo: 7, modelo: 'modelo-ficticio',
    autenticacao: auth, dono: 'conta', signal: new AbortController().signal });
  const abertura = resultado.evidencias.find(e => e.tipo === 'abertura-servico');
  assert.equal(abertura.dados.campos[0].valorPresenteNaRespostaInicial, true);
  assert.equal(abertura.dados.campos[0].configuracaoEncontrada, true);
  assert.equal(abertura.dados.campos[0].valorIgualAoInicialConfigurado, null);
  assert.doesNotMatch(JSON.stringify(resultado), /valor-privado-ficticio/);
  assert.doesNotMatch(JSON.stringify(chamadas), /valor-privado-ficticio/);
  const posts = acto.chamadas.filter(c => c.metodo !== 'GET');
  assert.deepEqual(posts.map(c => [c.caminho, c.metodo, c.corpo]), [
    ['/api/atividade/GetFormularioInicialParam', 'POST', { codCatalogo: '7', paramIni: [] }],
  ]);
});
test('abertura compara literalmente valor inicial sem tratar lista vazia como preenchida', async t => {
  const { auth } = authFake(t, { cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]) });
  const acto = actoFake(), consultar = acto.consultar;
  acto.consultar = async (...args) => {
    if (args[1].startsWith('/api/Formulario/PesquisarCampos?')) return { data: [
      { codFormularioCampo: 100, nome: 'CBO_ORIGEM', valorInicial: 'padrao' },
    ] };
    if (args[1] === '/api/atividade/GetFormularioInicialParam') return { data: { fluxo: { codFluxo: 3, seqFluxo: 0 },
      fluxoEtapaAtual: [{ codEtapa: 1, codFormulario: 10, formularioCampos: [
        { codFormularioCampo: 100, valor: 'padrao' }, { codFormularioCampo: 101, valor: [] },
      ] }] } };
    return consultar(...args);
  };
  const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, codCatalogo: 7, modelo: 'modelo-ficticio',
    autenticacao: auth, dono: 'conta', signal: new AbortController().signal });
  const campos = resultado.evidencias.find(e => e.tipo === 'abertura-servico').dados.campos;
  assert.equal(campos[0].valorIgualAoInicialConfigurado, true);
  assert.equal(campos[1].valorPresenteNaRespostaInicial, false);
  assert.equal(campos[1].configuracaoEncontrada, false);
});
test('abertura incompatível é coleta parcial, não prova de preenchimento', async () => {
  const acto = actoFake(), consultar = acto.consultar;
  acto.consultar = async (...args) => {
    if (args[1] === '/api/atividade/GetFormularioInicialParam') return { data: { fluxo: { codFluxo: 3, seqFluxo: 1 },
      fluxoEtapaAtual: [{ codEtapa: 1, codFormulario: 10, formularioCampos: [] }] } };
    return consultar(...args);
  };
  const autenticacao = { modelos: async () => [{ id: 'm', entrada: 100000, saida: 8192 }],
    conversar: async (_dono, _modelo, mensagens) => {
      const dados = JSON.parse(mensagens[1].content);
      return { texto: JSON.stringify({ resultados: dados.itens.map(i => resultadoModelo(i, i.evidencias[0], 'inconclusivo')) }),
        uso: { entrada: 1, saida: 1, total: 2 } };
    } };
  const resultado = await investigarFluxo({ acto, sessao: s(), codFluxo: 3, codCatalogo: 7, modelo: 'm',
    autenticacao, dono: 'conta', signal: new AbortController().signal });
  assert.equal(resultado.parcial, true);
  assert(resultado.falhas.some(f => f.caminho.includes('GetFormularioInicialParam')));
  assert.equal(resultado.evidencias.some(e => e.tipo === 'abertura-servico'), false);
});
test('Ísis não aceita associação de serviço inexistente nem ausência de lista como configuração correta', async t => {
  const { auth, chamadas } = authFake(t, { cofre: cofreMemoria([{ id: 'conta', login: 'teste', token: 'ghu_ficticio' }]) });
  const opcoes = { sessao: s(), codFluxo: 3, modelo: 'modelo-ficticio', autenticacao: auth, dono: 'conta', signal: new AbortController().signal };
  await assert.rejects(investigarFluxo({ ...opcoes, acto: actoFake(), codCatalogo: 8 }), /confirmar o vínculo/);
  assert.equal(chamadas.length, 0);
  const acto = actoFake(), consultar = acto.consultar;
  acto.consultar = async (...args) => args[1].startsWith('/api/Formulario/PesquisarCampos?') ? { data: {} } : consultar(...args);
  await assert.rejects(investigarFluxo({ ...opcoes, acto }), /coleta incompleta/);
});
