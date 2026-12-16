import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscarEtapas, buscarTotais, entrar, listarServicos, selecionarCliente } from '../src/features/Modulos/monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

function responder(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

test('autentica e seleciona cliente pelo servidor próprio', async (t) => {
  const anterior = globalThis.fetch;
  const chamadas = [];
  t.after(() => { globalThis.fetch = anterior; });
  globalThis.fetch = async (url, options) => {
    chamadas.push({ url, options });
    return url.endsWith('/login')
      ? responder({ token: 'token-teste', username: 'usuário', envKey: 'acto', clientes: [{ id: 8, valor: 10 }], preScoped: false })
      : responder({ ok: true });
  };
  const sessao = await entrar('usuário', 'senha-teste', 'acto');
  await selecionarCliente(sessao, sessao.clientes[0]);
  assert.deepEqual(JSON.parse(chamadas[0].options.body), { username: 'usuário', password: 'senha-teste', destino: 'acto' });
  assert.equal(chamadas[1].url, '/api/auth/select-client');
  assert.deepEqual(JSON.parse(chamadas[1].options.body), { clientId: 8 });
  assert.equal(chamadas[1].options.headers.Authorization, 'Bearer token-teste');
  await selecionarCliente({ ...sessao, preEscopado: true }, sessao.clientes[0]);
  assert.equal(chamadas.length, 2);
});

test('consulta catálogo, etapas e totais pelo servidor próprio', async (t) => {
  const anterior = globalThis.fetch;
  const chamadas = [];
  t.after(() => { globalThis.fetch = anterior; });
  globalThis.fetch = async (url, options) => {
    chamadas.push({ url, options });
    if (url.endsWith('/servicos')) return responder({ data: { menu: [
      { id: 1, tipo: 0, label: 'Serviços' },
      { tipo: 1, parentId: 1, label: 'Teste', codCatalogo: 42 },
    ] } });
    if (url.endsWith('/etapas')) return responder({ data: [{ codCatalogo: 42, etapa: [{ codEtapa: 7, nome: 'Análise' }] }] });
    return responder({ data: { totalRegistros: 3, totaisStatus: [
      { status: 'Pendente', total: 1, codCatalogo: 42 },
      { status: 'Em atendimento', total: 2, codCatalogo: 42 },
    ], totaisEtapas: [{ codCatalogo: 42, codEtapa: 7, quantidade: 3 }], solicitacoes: [{ seqFluxo: 23, status: 'Pendente' }] } });
  };
  const sessao = { token: 'token-teste', ambiente: 'acto' };
  assert.equal((await listarServicos(sessao))[0].nome, 'Teste');
  assert.deepEqual(await buscarEtapas(sessao, 42), [{ codEtapa: 7, nome: 'Análise' }]);
  const totais = await buscarTotais(sessao, 42, undefined, 1);
  assert.equal(totais.abertas, 3);
  assert.equal(totais.emAtendimento, 2);
  assert.equal(totais.pendentes, 1);
  assert.deepEqual(totais.solicitacoes, [{ seqFluxo: 23, status: 'Pendente' }]);
  assert.deepEqual(JSON.parse(chamadas[2].options.body), { codCatalogo: 42, pagina: 1 });
});

test('falha ou resposta incompleta não se transforma em zero', async (t) => {
  const anterior = globalThis.fetch;
  t.after(() => { globalThis.fetch = anterior; });
  const sessao = { token: 'token-teste', ambiente: 'acto' };
  globalThis.fetch = async () => responder({ data: { totalRegistros: 3 } });
  await assert.rejects(buscarTotais(sessao, 42), /não informou os totais por status e etapa/);
  globalThis.fetch = async () => responder({ data: {} });
  await assert.rejects(buscarTotais(sessao, 42), /não informou o total/);
  globalThis.fetch = async () => responder({ data: { totalRegistros: 0 } });
  assert.equal((await buscarTotais(sessao, 42)).solicitacoes, null);
  globalThis.fetch = async () => responder({ error: 'Sessão expirada' }, 401);
  await assert.rejects(buscarTotais(sessao, 42), (error) => error.status === 401);
});
