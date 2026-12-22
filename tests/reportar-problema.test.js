import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { criarServicoRelatos } from '../server/reportarProblema/servico.js';

const usuarioId = 'gustavo-berreto';
const relato = { usuarioId, modulo: 'Home', titulo: 'Erro', descricao: 'O botão não funciona.', anexos: [] };

test('relatos mantêm captura e anexos temporariamente, com tratativa para arquivar', () => {
  const servico = criarServicoRelatos();
  const captura = 'data:image/jpeg;base64,/9j/2Q==';
  const criado = servico.criar({ ...relato, captura, anexos: [{ nome: 'teste.txt', dados: 'data:text/plain;base64,dGVzdGU=' }] });
  assert.equal(criado.id, 'REP-0001');
  const item = servico.detalhes(usuarioId, criado.id);
  assert.equal(item.tipo, 'problema');
  assert.equal(item.prioridade, null);
  assert.equal(item.usuario, 'Gustavo Barreto');
  assert.equal(item.captura, captura);
  assert.equal(item.anexos[0].nome, 'teste.txt');
  assert.equal(servico.listar(usuarioId)[0].quantidadeAnexos, 1);
  assert.throws(() => servico.listar('douglas'), /não autorizado/);
  assert.throws(() => servico.alterar({ usuarioId, id: criado.id, estado: 'arquivado', tratativa: '' }), /tratativa/);
  servico.alterar({ usuarioId, id: criado.id, estado: 'arquivado', tratativa: 'Corrigido.' });
  assert.equal(servico.detalhes(usuarioId, criado.id).estado, 'arquivado');
  servico.alterar({ usuarioId, id: criado.id, estado: 'aberto' });
  assert.equal(servico.detalhes(usuarioId, criado.id).tratativa, 'Corrigido.');
  assert.deepEqual(criarServicoRelatos().listar(usuarioId), []);
});

test('rejeita relatos inválidos e não armazena dados quando há erro', () => {
  const servico = criarServicoRelatos();
  assert.throws(() => servico.criar({ ...relato, usuarioId: 'inexistente' }), /não autorizado/);
  assert.throws(() => servico.criar({ ...relato, descricao: ' ' }), /Descreva/);
  assert.throws(() => servico.criar({ ...relato, tipo: 'outro' }), /Tipo de relato inválido/);
  assert.throws(() => servico.criar({ ...relato, prioridade: null }), /Prioridade inválida/);
  assert.throws(() => servico.criar({ ...relato, prioridade: 'critica' }), /Prioridade inválida/);
  assert.throws(() => servico.criar({ ...relato, captura: 'data:image/jpeg;base64,SGVsbG8=' }), /captura/i);
  assert.throws(() => servico.criar({ ...relato, anexos: [{ nome: 'script.exe', dados: 'data:application/octet-stream;base64,YQ==' }] }), /não aceito/);
  assert.deepEqual(servico.listar(usuarioId), []);
});

test('aceita os quatro graus de prioridade', () => {
  const servico = criarServicoRelatos();
  for (const prioridade of ['baixa', 'media', 'alta', 'urgente']) {
    const { id } = servico.criar({ ...relato, prioridade });
    assert.equal(servico.detalhes(usuarioId, id).prioridade, prioridade);
  }
});

test('limite de relatos em memória impede novos registros sem apagar os anteriores', () => {
  const servico = criarServicoRelatos();
  for (let i = 0; i < 50; i += 1) servico.criar(relato);
  assert.throws(() => servico.criar(relato), /Limite de relatos/);
  assert.equal(servico.listar(usuarioId).length, 50);
});

test('rotas aceitam apenas origem local e rejeitam usuários não administradores na listagem', async t => {
  const app = criarApp();
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.fechar(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/api/reportar-problema`;
  const post = (rota, corpo, origin) => fetch(`${base}/${rota}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin && { Origin: origin }) }, body: JSON.stringify(corpo),
  });
  assert.equal((await post('relatos', relato, 'https://example.test')).status, 403);
  assert.equal((await fetch(`${base}/relatos?usuario=douglas`)).status, 403);
  const resposta = await post('relatos', { ...relato, tipo: 'melhoria', prioridade: 'urgente' });
  assert.equal(resposta.status, 201);
  const { id } = await resposta.json();
  const listado = (await (await fetch(`${base}/relatos?usuario=${usuarioId}`)).json()).relatos[0];
  assert.equal(listado.id, id);
  assert.equal(listado.tipo, 'melhoria');
  assert.equal(listado.prioridade, 'urgente');
  assert.equal((await post('estado', { usuarioId, id, estado: 'arquivado', tratativa: 'Analisado' })).status, 200);
  const detalhes = await fetch(`${base}/detalhes?usuario=${usuarioId}&id=${id}`);
  assert.equal(detalhes.headers.get('cache-control'), 'no-store');
  const detalhe = await detalhes.json();
  assert.equal(detalhe.estado, 'arquivado');
  assert.equal(detalhe.tipo, 'melhoria');
  assert.equal(detalhe.prioridade, 'urgente');
});
