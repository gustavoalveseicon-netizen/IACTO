import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { criarApp } from '../server/app.js';
import { criarFuncaoVercel } from '../Vercel/funcao.js';

async function servidor(t, app, bodyParsing = false) {
  const handler = criarFuncaoVercel(app);
  const server = createServer(async (req, res) => {
    if (bodyParsing && req.method === 'POST') {
      const partes = [];
      for await (const parte of req) partes.push(parte);
      req.body = JSON.parse(Buffer.concat(partes).toString());
    }
    await handler(req, res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('Vercel encaminha API para a Function sem backend externo', async () => {
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.rewrites[0].source, '/api/:path*');
  assert.equal(config.rewrites[0].destination, '/api/index?__iacto_path=:path*');
  assert.equal(config.functions['api/index.js'].maxDuration, 300);
  assert.equal(config.rewrites[1].destination, '/index.html');
});

test('login e seleção funcionam na mesma instância, não entre instâncias', async t => {
  const acto = {
    async entrar() { return { clientes: [{ id: 8 }], preScoped: false, clientId: null }; },
    async selecionarCliente(sessao, id) { sessao.clientId = id; },
  };
  const base = await servidor(t, criarApp({ acto }), true);
  const outra = await servidor(t, criarApp({ acto }), true);
  const post = (url, dados, token) => fetch(`${url}/api/index?__iacto_path=${dados.rota}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(dados.corpo),
  });
  const login = await post(base, { rota: 'auth/login', corpo: { username: 'teste', password: 'ficticia', destino: 'acto' } });
  assert.equal(login.status, 200);
  const { token } = await login.json();
  assert.equal((await post(base, { rota: 'auth/select-client', corpo: { clientId: 8 } }, token)).status, 200);
  const status = url => fetch(`${url}/api/index?__iacto_path=auth/status`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal((await (await status(base)).json()).clientId, 8);
  assert.equal((await status(outra)).status, 401);
});

test('rotas que exigem persistência ou fila falham explicitamente', async t => {
  const base = await servidor(t, () => { throw new Error('Rota bloqueada não deve alcançar o app'); });
  for (const caminho of ['acoes-lote/assumir-avancar', 'acoes-lote/rotinas', 'painel/alertas', 'inteligencia/relatos', 'aviso-previo/estado', 'reportar-problema/relatos']) {
    const r = await fetch(`${base}/api/index?__iacto_path=${caminho}`);
    assert.equal(r.status, 503);
    assert.match((await r.json()).error, /Indisponível/);
  }
});
