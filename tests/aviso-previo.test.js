import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { criarServicoAviso } from '../server/avisoPrevio/servico.js';

test('aviso em memória sincroniza prazo, pausa, extensão e cancelamento', () => {
  let tempo = 1000000;
  const servico = criarServicoAviso({ agora: () => tempo });
  let estado = servico.consultar(true);
  const instancia = estado.instancia;
  assert.throws(() => servico.alterar('iniciar', { instancia, revisao: estado.revisao }), /Configure o contato/);
  assert.throws(() => servico.alterar('contato', { instancia, revisao: 0, texto: 'Contato', url: 'http://example.test' }), /HTTPS/);
  assert.throws(() => servico.alterar('contato', { instancia: 'outra', revisao: 0 }), /alterado/);
  estado = servico.alterar('contato', { instancia, revisao: 0, texto: 'Falar com a equipe', url: 'https://example.test/teams' });
  estado = servico.alterar('iniciar', { instancia, revisao: estado.revisao });
  assert.equal(estado.aviso.prazo - tempo, 600000);
  const id = estado.aviso.id;
  assert.throws(() => servico.alterar('cancelar', { instancia, id, revisao: 0 }), /alterado/);
  tempo += 10000;
  estado = servico.alterar('pausar', { instancia, revisao: estado.revisao, id });
  assert.equal(estado.aviso.restanteMs, 590000);
  tempo += 300000;
  estado = servico.alterar('estender', { instancia, revisao: estado.revisao, id, minutos: 5 });
  assert.equal(estado.aviso.restanteMs, 890000);
  estado = servico.alterar('retomar', { instancia, revisao: estado.revisao, id });
  assert.equal(estado.aviso.prazo, tempo + 890000);
  estado = servico.alterar('ativar-manutencao', { instancia, revisao: estado.revisao });
  assert.ok(estado.manutencao);
  estado = servico.alterar('cancelar', { instancia, revisao: estado.revisao, id });
  assert.equal(estado.aviso.status, 'cancelada');
  assert.equal(estado.manutencao, null, 'cancelar o aviso também encerra a tela de atualização no login');
  assert.equal(servico.consultar().contato, null);
  estado = servico.alterar('iniciar', { instancia, revisao: estado.revisao });
  tempo = estado.aviso.prazo;
  assert.equal(servico.consultar().aviso.status, 'encerrada');
  assert.throws(() => servico.alterar('pausar', { instancia, revisao: estado.revisao, id: estado.aviso.id }), /alterado/);
  assert.equal(criarServicoAviso().consultar(true).aviso, null);
});

test('aviso visual de login é manual, independente da contagem e temporário', () => {
  let tempo = 1000000;
  const servico = criarServicoAviso({ agora: () => tempo });
  let estado = servico.consultar();
  assert.equal(estado.manutencao, null);
  estado = servico.alterar('ativar-manutencao', { instancia: estado.instancia, revisao: estado.revisao });
  const id = estado.manutencao.id;
  assert.equal(servico.consultar().manutencao.id, id);
  assert.throws(() => servico.alterar('ativar-manutencao', { instancia: estado.instancia, revisao: estado.revisao }), /já está ativo/);
  assert.throws(() => servico.alterar('encerrar-manutencao', { instancia: estado.instancia, revisao: estado.revisao, idManutencao: 'outro' }), /não está mais ativo/);
  tempo += 86400000;
  assert.equal(servico.consultar().manutencao.id, id);
  estado = servico.alterar('encerrar-manutencao', { instancia: estado.instancia, revisao: estado.revisao, idManutencao: id });
  assert.equal(estado.manutencao, null);
  assert.equal(criarServicoAviso().consultar().manutencao, null);
});

test('rotas locais exigem administrador de teste e rejeitam origens externas', async t => {
  const app = criarApp();
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.fechar(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}/api/aviso-previo`;
  const post = (rota, corpo, token, origin) => fetch(`${base}/${rota}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(origin && { Origin: origin }) },
    body: JSON.stringify(corpo),
  });
  assert.equal((await post('iniciar', { revisao: 0 })).status, 401);
  assert.equal((await post('ativar-manutencao', { revisao: 0 })).status, 401);
  assert.equal((await post('autenticar', { id: 'douglas', senha: '' })).status, 401);
  assert.equal((await post('autenticar', { id: 'gustavo-berreto', senha: 'errada' })).status, 401);
  assert.equal((await post('autenticar', { id: 'gustavo-berreto', senha: '4321' }, null, 'https://example.test')).status, 403);
  const resposta = await post('autenticar', { id: 'gustavo-berreto', senha: '4321' });
  assert.equal(resposta.status, 200);
  const { token } = await resposta.json();
  const estado = await (await fetch(`${base}/estado`)).json();
  const contato = await post('contato', { instancia: estado.instancia, revisao: 0, texto: 'Equipe', url: 'https://example.test/' }, token);
  assert.equal(contato.status, 200);
  const iniciado = await post('iniciar', { instancia: estado.instancia, revisao: (await contato.json()).revisao }, token);
  assert.equal(iniciado.status, 200);
  const publico = await fetch(`${base}/estado`);
  assert.equal(publico.headers.get('cache-control'), 'no-store');
  assert.equal((await publico.json()).aviso.status, 'ativa');
  const atual = await (await fetch(`${base}/estado`)).json();
  const ativado = await post('ativar-manutencao', { instancia: atual.instancia, revisao: atual.revisao }, token);
  assert.equal(ativado.status, 200);
  assert.ok((await (await fetch(`${base}/estado`)).json()).manutencao.id);
});
