import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { montarPedido } from '../server/inteligencia/proxyActo.js';
import { criarActo } from '../server/acto.js';

test('proxy restrito aceita só pares método + caminho conhecidos e valida parâmetros', () => {
  assert.deepEqual(montarPedido({ metodo: 'GET', caminho: '/api/Estrutura/Pesquisar', consulta: { estrutura: '' } }),
    { caminho: '/api/Estrutura/Pesquisar?estrutura=', metodo: 'GET', corpo: undefined });
  assert.equal(montarPedido({ metodo: 'DELETE', caminho: '/api/Estrutura/Excluir', corpo: { id: 1, motivo: 'x' } }).corpo.id, 1);
  assert.equal(montarPedido({ metodo: 'GET', caminho: '/api/Estrutura/Pesquisar', consulta: { a: 'x y', b: null } }).caminho, '/api/Estrutura/Pesquisar?a=x+y');
  const recusas = [
    { metodo: 'DELETE', caminho: '/api/Estrutura/Pesquisar' },
    { metodo: 'GET', caminho: '/api/Estrutura/Excluir' },
    { metodo: 'GET', caminho: '/api/Admin/Usuarios' },
    { metodo: 'GET', caminho: '/api/Estrutura/Pesquisar/../Excluir' },
    { metodo: 'get', caminho: '/api/Estrutura/Pesquisar' },
    { metodo: 'GET', caminho: 'https://exemplo.com/api/Estrutura/Pesquisar' },
    { metodo: 'GET' },
  ];
  for (const pedido of recusas) assert.throws(() => montarPedido(pedido), error => error.status === 403, JSON.stringify(pedido));
  for (const consulta of [[1], 'x', { 'a b': 1 }, { a: { b: 1 } }, { a: 'x'.repeat(501) }, Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`c${i}`, 1]))]) {
    assert.throws(() => montarPedido({ metodo: 'GET', caminho: '/api/Estrutura/Pesquisar', consulta }), error => error.status === 400);
  }
});

test('rota do proxy exige sessão, encaminha ao ACTO e diferencia recusa de falha incerta', async (t) => {
  const chamadas = [];
  const acto = {
    async entrar() { return { clientes: [{ id: 8 }], preScoped: true, clientId: 8 }; },
    async consultar(_sessao, caminho, metodo, corpo) { chamadas.push({ caminho, metodo, corpo }); return { result: true, data: [{ codEstrutura: 1 }] }; },
  };
  const server = createServer(criarApp({ acto }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  assert.equal((await fetch(`${base}/api/inteligencia/acto`, post({ metodo: 'GET', caminho: '/api/Estrutura/Pesquisar' }))).status, 401);
  const { token } = await (await fetch(`${base}/api/auth/login`, post({ username: 'teste', password: 'teste', destino: 'acto' }))).json();
  const resposta = await fetch(`${base}/api/inteligencia/acto`, post({ metodo: 'GET', caminho: '/api/Estrutura/Pesquisar', consulta: { estrutura: '' } }, token));
  assert.deepEqual(await resposta.json(), { result: true, data: [{ codEstrutura: 1 }] });
  assert.deepEqual(chamadas[0], { caminho: '/api/Estrutura/Pesquisar?estrutura=', metodo: 'GET', corpo: undefined });
  const escrita = await fetch(`${base}/api/inteligencia/acto`, post({ metodo: 'POST', caminho: '/api/Estrutura/Renomear', corpo: { codEstrutura: 1, nome: 'A', descricao: '' } }, token));
  assert.equal(escrita.status, 200);
  assert.deepEqual(chamadas[1].corpo, { codEstrutura: 1, nome: 'A', descricao: '' });
  const negada = await fetch(`${base}/api/inteligencia/acto`, post({ metodo: 'DELETE', caminho: '/api/Admin/Usuarios' }, token));
  assert.equal(negada.status, 403);
  assert.equal(chamadas.length, 2);
});

test('cliente ACTO separa recusa explícita (422) de falha do servidor (502)', async () => {
  const sessao = { ambiente: 'acto', clientId: '8', bearerToken: 'x' };
  const com = (status, corpo) => criarActo(async () => new Response(JSON.stringify(corpo), { status }));
  await assert.rejects(com(400, { message: 'Nome já existe' }).consultar(sessao, '/api/Estrutura/Renomear', 'POST', {}), error => error.status === 422 && /Nome já existe/.test(error.message));
  await assert.rejects(com(500, { message: 'segredo interno' }).consultar(sessao, '/api/Estrutura/Renomear', 'POST', {}), error => error.status === 502 && !/segredo/.test(error.message));
  await assert.rejects(com(200, { result: false, message: 'Recusado' }).consultar(sessao, '/api/Estrutura/Renomear', 'POST', {}), error => error.status === 422);
  await assert.rejects(com(401, {}).consultar(sessao, '/api/Estrutura/Pesquisar'), error => error.status === 401);
});
