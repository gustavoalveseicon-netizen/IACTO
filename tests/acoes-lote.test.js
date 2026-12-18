import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarApp } from '../server/app.js';
import { ErroActo } from '../server/acto.js';
import { criarArmazenamento } from '../server/acoesLote/armazenamento.js';
import { criarFila, publicarTrabalho } from '../server/acoesLote/fila.js';
import { criarOperacoes, validarFiltros, validarItens } from '../server/acoesLote/operacoes.js';
import { criarRotinas, donoDaSessao, proximaExecucao } from '../server/acoesLote/rotinas.js';

const log = { info() {}, warn() {}, error() {} };
const sessao = () => ({ username: 'operador', ambiente: 'acto', clientId: '8', codUsuario: '42', clientes: [{ id: 8 }], expira: Date.now() + 60000 });
const item = { seqFluxo: '100', codCatalogo: '7' };
const filtros = { codCatalogos: [7], status: -1 };
const campos = [
  { tipo: 'NUMBER', codFormularioCampo: 10, nome: 'Quantidade', codCampo: 11, valor: 0, valorPadrao: 5 },
  { tipo: 'TEXT', codFormularioCampo: 12, nome: 'Texto', codCampo: 13, valor: 'atual' },
  { tipo: 'FILE', valor: 'arquivo' }, { tipo: 'SPACE' },
];
function fakeActo({ acoes = [{ codAcao: 1, nome: 'Avançar', class: 'btn success' }], falhar, etapa = 2 } = {}) {
  const chamadas = [];
  return {
    chamadas,
    async entrar(username, password, ambiente) {
      if (password === 'recusada') throw new ErroActo('Login recusado.', 401);
      return { ...sessao(), username, ambiente, preScoped: false, clientId: null };
    },
    async selecionarCliente(s, codigo) { s.clientId = String(codigo); },
    async consultar(s, caminho, metodo, corpo, signal) {
      chamadas.push({ clientId: s.clientId, username: s.username, caminho, metodo, corpo });
      signal?.throwIfAborted();
      if (falhar) await falhar(caminho);
      if (caminho.includes('ObterCatalogoServico')) return { result: true, data: [{ catalogo: 7, nome: 'Serviço' }] };
      if (caminho.includes('PesquisarAcompanhamento')) return { result: true, data: {
        totalRegistros: 1, solicitacoes: [{ ...item, servico: 'Serviço', etapa: 'Análise', status: 'Pendente', dataCriacaoFmt: '17/12/2026 08:00' }],
      } };
      if (caminho.includes('GetEtapasFluxo')) return { result: true, data: [{ atual: true, seqEtapa: etapa, codEtapa: 3 }] };
      if (caminho.includes('GetFormulariosFluxo')) return { result: true, data: {
        fluxoEtapaAtual: [{ atual: true, seqEtapa: etapa, codEtapa: 3, codFormulario: 4, codFluxo: 5, nome: 'Análise', acoes, formularioCampos: campos }],
      } };
      return { result: true, data: true };
    },
  };
}
function armazenamentoTeste(t) {
  const diretorio = mkdtempSync(path.join(os.tmpdir(), 'iacto-lote-'));
  t.after(() => rmSync(diretorio, { recursive: true, force: true }));
  return { diretorio, ...criarArmazenamento({ diretorio, chave: '12'.repeat(32) }) };
}
async function servidorTeste(t, acto, armazenamento = { configurado: false }) {
  const app = criarApp({ acto, acoesLote: { armazenamento, delayMs: 0, log } });
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.fechar(); return new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function api(caminho, token, body, method = body === undefined ? 'GET' : 'POST') {
    const response = await fetch(`${base}${caminho}`, { method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, dados: await response.json() };
  }
  async function login(username = 'operador') {
    const { dados } = await api('/api/auth/login', null, { username, password: 'teste', destino: 'acto' });
    await api('/api/auth/select-client', dados.token, { clientId: 8 });
    return dados.token;
  }
  async function terminar(token, id) {
    for (let i = 0; i < 50; i++) {
      const { dados } = await api(`/api/acoes-lote/trabalhos/${id}`, token);
      if (['concluido', 'falhou', 'cancelado'].includes(dados.status)) return dados;
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    throw new Error('O trabalho não terminou.');
  }
  return { api, login, terminar };
}

test('consulta valida filtros e envia o status, limita a 20 páginas sem esconder o corte', async () => {
  assert.throws(() => validarFiltros({ codCatalogos: Array.from({ length: 11 }, (_, i) => i + 1) }), /1 a 10/);
  assert.throws(() => validarFiltros({ ...filtros, dataDe: '2026-02-30' }), /inválida/);
  assert.throws(() => validarFiltros({ ...filtros, dataDe: '2026-12-18', dataAte: '2026-12-17' }), /antes/);
  assert.throws(() => validarItens([item, item]), /repetidas/);
  assert.throws(() => validarItens([null]), /identificação/);
  assert.throws(() => validarItens(Array(1001).fill(item)), /1000/);
  let chamadas = 0;
  const operacoes = criarOperacoes({ async consultar(_s, _c, _m, corpo) {
    assert.equal(corpo.codStatus, 0);
    assert.deepEqual(corpo.CodCatalogos, [7]);
    assert.equal(corpo.tamanhoPagina, 200);
    chamadas++;
    return { result: true, data: {
      totalRegistros: 4500,
      solicitacoes: Array.from({ length: 200 }, (_, i) => ({ seqFluxo: corpo.paginaAtual * 200 + i + 1, codCatalogo: 7, etapa: 'Análise', dataCriacaoFmt: '17/12/2026' })),
    } };
  } });
  const consulta = await operacoes.consultar(sessao(), validarFiltros({ ...filtros, status: 0, etapa: 'analise', dataDe: '2026-12-17' }));
  assert.equal(chamadas, 20);
  assert.equal(consulta.linhas.length, 4000);
  assert.equal(consulta.truncado, true);
  await assert.rejects(criarOperacoes({ async consultar() { return { data: {} }; } }).consultar(sessao(), validarFiltros(filtros)), /lista e total válidos/);
});

test('assume para o executor do login, preserva os valores e não escolhe avanço ambíguo', async () => {
  const acto = fakeActo();
  const resultado = await criarOperacoes(acto).executar(sessao(), item, 'assumir-avancar');
  assert.equal(resultado.tipo, 'ok');
  const atribuicao = acto.chamadas.find(c => c.caminho.endsWith('AtribuirSolicitacao'));
  assert.equal(atribuicao.corpo.solicitacoes[0].CodUsuario, 42);
  const avancar = acto.chamadas.find(c => c.caminho.endsWith('AvancarFormulario'));
  assert.equal(avancar.corpo.ValoresFormulario.length, 2);
  assert.equal(avancar.corpo.ValoresFormulario[0].valor, 0);
  const ambiguo = fakeActo({ acoes: [{ codAcao: 1, nome: 'Devolver' }, { codAcao: 2, nome: 'Encerrar' }] });
  const pendente = await criarOperacoes(ambiguo).executar(sessao(), item, 'assumir-avancar');
  assert.equal(pendente.tipo, 'pendente');
  assert.equal(pendente.opcoes.length, 2);
  assert.equal(ambiguo.chamadas.some(c => c.caminho.endsWith('AvancarFormulario')), false);
  const mudou = criarOperacoes(fakeActo({ etapa: 9 }));
  await assert.rejects(mudou.resolver(sessao(), pendente, 2), /etapa mudou/);
  await assert.rejects(criarOperacoes(ambiguo).resolver(sessao(), pendente, 99), /não está mais disponível/);
});

test('uma falha depois de assumir é incerta, não é repetida e o cancelamento exige confirmação do ACTO', async () => {
  const acto = fakeActo({ falhar(caminho) { if (caminho.endsWith('AvancarFormulario')) throw new ErroActo('Sem resposta.', 502); } });
  await assert.rejects(criarOperacoes(acto).executar(sessao(), item, 'assumir-avancar'), /OS assumida.*incerto/);
  assert.equal(acto.chamadas.filter(c => c.caminho.endsWith('AvancarFormulario')).length, 1);
  const cancelar = fakeActo();
  await criarOperacoes(cancelar).executar(sessao(), item, 'cancelar', 'Duplicidade confirmada');
  assert.equal(cancelar.chamadas.find(c => c.caminho.endsWith('CancelarSolicitacao')).corpo.observacaoCancelamento, 'Duplicidade confirmada');
  await assert.rejects(criarOperacoes({ ...fakeActo(), async consultar(_s, c) {
    if (c.endsWith('CancelarSolicitacao')) return false;
    return fakeActo().consultar(_s, c);
  } }).executar(sessao(), item, 'cancelar', 'Motivo'), /não confirmou/);
});

test('fila divide envios em 100, serializa tudo e permite retirar apenas o que não começou', async () => {
  let liberar;
  const bloqueio = new Promise(resolve => { liberar = resolve; });
  let iniciou;
  const inicio = new Promise(resolve => { iniciou = resolve; });
  let simultaneas = 0;
  let max = 0;
  const fila = criarFila({ delayMs: 0, log, operacoes: { async executar(_s, i) {
    simultaneas++; max = Math.max(max, simultaneas); iniciou();
    await bloqueio; simultaneas--;
    return { tipo: 'ok', ...i };
  } } });
  const itens = Array.from({ length: 101 }, (_, i) => ({ ...item, seqFluxo: String(i + 1) }));
  const trabalhos = fila.enfileirar({ owner: 'um', itens, tipo: 'cancelar', obterSessao: async () => sessao() });
  assert.deepEqual(trabalhos.map(t => t.total), [100, 1]);
  await inicio;
  assert.throws(() => fila.cancelar('um', trabalhos[0].id), /ainda não começaram/);
  assert.throws(() => fila.buscar('outro', trabalhos[0].id), /não encontrado/);
  fila.cancelar('um', trabalhos[1].id);
  const outra = fila.enfileirar({ owner: 'outro', itens: [item], tipo: 'cancelar', obterSessao: async () => sessao() });
  assert.equal(outra[0].status, 'na-fila');
  liberar();
  await fila.ociosa();
  assert.equal(max, 1);
  assert.equal(trabalhos[0].feito, 100);
  assert.equal(trabalhos[1].feito, 0);
  assert.equal(outra[0].feito, 1);
  assert.equal(JSON.stringify(publicarTrabalho(trabalhos[0], true)).includes('owner'), false);
  fila.fechar();
});

test('fila limita trabalhos por operador entre clientes e interrompe o restante quando a sessão muda', async () => {
  let liberar;
  const bloqueio = new Promise(resolve => { liberar = resolve; });
  let chamadas = 0;
  let vigente = true;
  const fila = criarFila({ delayMs: 0, log, operacoes: { async executar(_s, i) {
    chamadas++;
    await bloqueio;
    vigente = false;
    return { tipo: 'ok', ...i };
  } } });
  const obterSessao = async () => {
    if (!vigente) throw new ErroActo('O cliente foi trocado.', 409);
    return sessao();
  };
  const trabalhos = fila.enfileirar({ owner: 'cliente1', operador: 'operador', tipo: 'cancelar', itens: [item, { ...item, seqFluxo: '101' }], obterSessao });
  for (let i = 0; i < 9; i++) fila.enfileirar({ owner: 'cliente2', operador: 'operador', tipo: 'cancelar', itens: [item], obterSessao });
  assert.throws(() => fila.enfileirar({ owner: 'cliente3', operador: 'operador', tipo: 'cancelar', itens: [item], obterSessao }), /10 trabalhos/);
  liberar();
  await fila.ociosa();
  assert.equal(chamadas, 1);
  assert.equal(trabalhos[0].status, 'falhou');
  assert.equal(trabalhos[0].feito, 2);
  assert.equal(trabalhos[0].resultado.ok.length, 1);
  assert.equal(trabalhos[0].resultado.erro.length, 1);
  fila.fechar();
});

test('API isola cliente/operador, rejeita entradas inválidas e não duplica um envio', async t => {
  const acto = fakeActo();
  const { api, login, terminar } = await servidorTeste(t, acto);
  assert.equal((await api('/api/acoes-lote/trabalhos')).status, 401);
  const token = await login();
  const outro = await login('outro');
  assert.equal((await api('/api/acoes-lote/cancelar', token, { itens: [item], envioId: randomUUID() })).status, 400);
  const envio = { itens: [item], envioId: randomUUID() };
  const primeiro = await api('/api/acoes-lote/assumir-avancar', token, envio);
  assert.equal(primeiro.status, 200);
  const id = primeiro.dados.trabalhos[0].id;
  const repetido = await api('/api/acoes-lote/assumir-avancar', token, envio);
  assert.equal(repetido.dados.trabalhos[0].id, id);
  await terminar(token, id);
  assert.equal(acto.chamadas.filter(c => c.caminho.endsWith('AtribuirSolicitacao')).length, 1);
  assert.equal((await api(`/api/acoes-lote/trabalhos/${id}`, outro)).status, 404);
  assert.deepEqual((await api('/api/acoes-lote/trabalhos', outro)).dados.trabalhos, []);
  assert.equal((await api('/api/acoes-lote/assumir-avancar', token, { ...envio, itens: [{ ...item, seqFluxo: '999' }] })).status, 409);
  const semCofre = await api('/api/acoes-lote/rotinas', token);
  assert.equal(semCofre.dados.configurado, false);
  assert.match(semCofre.dados.aviso, /IACTO_LOTE_CHAVE/);
});

test('pendência só aceita ação oferecida, é resolvida na fila e não avança duas vezes', async t => {
  const acto = fakeActo({ acoes: [{ codAcao: 1, nome: 'Devolver' }, { codAcao: 2, nome: 'Encerrar' }] });
  const { api, login, terminar } = await servidorTeste(t, acto);
  const token = await login();
  const enviado = await api('/api/acoes-lote/assumir-avancar', token, { itens: [item], envioId: randomUUID() });
  const trabalhoId = enviado.dados.trabalhos[0].id;
  const origem = await terminar(token, trabalhoId);
  assert.equal(origem.resultado.pendentes.length, 1);
  assert.equal((await api('/api/acoes-lote/resolver-pendente', token, { ...item, trabalhoId, codAcao: '99' })).status, 409);
  const resolver = await api('/api/acoes-lote/resolver-pendente', token, { ...item, trabalhoId, codAcao: '2' });
  assert.equal(resolver.status, 200);
  await terminar(token, resolver.dados.trabalhos[0].id);
  assert.equal((await api('/api/acoes-lote/resolver-pendente', token, { ...item, trabalhoId, codAcao: '2' })).status, 409);
  assert.equal((await api(`/api/acoes-lote/trabalhos/${trabalhoId}`, token)).dados.resultado.pendentes[0].estado, 'resolvido');
  assert.equal(acto.chamadas.filter(c => c.caminho.endsWith('AvancarFormulario')).length, 1);
});

test('rotinas são cifradas, validam credenciais antes de salvar e preservam a senha na edição', async t => {
  const armazenamento = armazenamentoTeste(t);
  const { api, login, terminar } = await servidorTeste(t, fakeActo(), armazenamento);
  const token = await login();
  const dados = { nome: 'Rotina diária', filtros, acao: 'assumir-avancar', motivo: '', ativo: true, intervalMinutes: 60, times: ['08:00'], actoUsuario: 'automacao', actoSenha: 'senha-ficticia' };
  const criada = await api('/api/acoes-lote/rotinas', token, dados);
  assert.equal(criada.status, 200);
  assert.equal(criada.dados.temSenha, true);
  assert.equal(JSON.stringify(criada.dados).includes('senha-ficticia'), false);
  const arquivo = readFileSync(path.join(armazenamento.diretorio, 'rotinas.enc'), 'utf8');
  assert.equal(arquivo.includes('senha-ficticia'), false);
  const id = criada.dados.id;
  assert.equal((await api(`/api/acoes-lote/rotinas/${id}`, token, { ...dados, actoSenha: 'recusada' }, 'PUT')).status, 422);
  assert.equal(armazenamento.ler()[0].credenciais.password, 'senha-ficticia');
  const editada = await api(`/api/acoes-lote/rotinas/${id}`, token, { ...dados, nome: 'Editada', actoSenha: '' }, 'PUT');
  assert.equal(editada.status, 200);
  assert.equal(armazenamento.ler()[0].nome, 'Editada');
  const executar = await api(`/api/acoes-lote/rotinas/${id}/executar-agora`, token, {});
  const trabalho = await terminar(token, executar.dados.trabalhos[0].id);
  assert.equal(trabalho.resumo.ok, 1);
  assert.equal(armazenamento.ler()[0].ultimoResultado.ok.length, 1);
  const outro = await login('outro');
  assert.deepEqual((await api('/api/acoes-lote/rotinas', outro)).dados.rotinas, []);
  assert.equal((await api(`/api/acoes-lote/rotinas/${id}`, outro, undefined, 'DELETE')).status, 404);
  assert.equal((await api(`/api/acoes-lote/rotinas/${id}`, token, undefined, 'DELETE')).status, 200);
  assert.deepEqual(armazenamento.ler(), []);
  const errado = criarArmazenamento({ diretorio: armazenamento.diretorio, chave: '34'.repeat(32) });
  assert.throws(() => errado.ler(), /chave original/);
});

test('agendador não duplica slots, compartilha a fila e registra reinício sem retomar escritas', async t => {
  const armazenamento = armazenamentoTeste(t);
  const acto = fakeActo();
  const operacoes = criarOperacoes(acto);
  const fila = criarFila({ operacoes, delayMs: 0, log });
  const rotinas = criarRotinas({ acto, operacoes, fila, armazenamento, log });
  t.after(() => { rotinas.fechar(); fila.fechar(); });
  const salva = await rotinas.salvar(sessao(), { nome: 'Horário fixo', filtros, acao: 'cancelar', motivo: 'Duplicada', ativo: true,
    intervalMinutes: 0, times: ['14:30'], actoUsuario: 'automacao', actoSenha: 'teste' });
  const quando = Date.parse(salva.proximaExecucao);
  rotinas.tick(quando);
  rotinas.tick(quando);
  await fila.ociosa();
  rotinas.tick(quando);
  await fila.ociosa();
  assert.equal(acto.chamadas.filter(c => c.caminho.endsWith('CancelarSolicitacao')).length, 1);
  assert.equal(rotinas.listar(donoDaSessao(sessao())).rotinas[0].ultimaExecucao.status, 'concluido');
  const registros = armazenamento.ler();
  registros[0].ultimaExecucao.status = 'rodando';
  armazenamento.gravar(registros);
  const reiniciadas = criarRotinas({ acto, operacoes, fila, armazenamento, log });
  reiniciadas.fechar();
  assert.equal(reiniciadas.listar(donoDaSessao(sessao())).rotinas[0].ultimaExecucao.status, 'interrompido');
  assert.equal(proximaExecucao({ intervalMinutes: 0, times: ['08:00'] }, Date.parse('2026-12-17T07:59:00-03:00')), '2026-12-17T11:00:00.000Z');
});
