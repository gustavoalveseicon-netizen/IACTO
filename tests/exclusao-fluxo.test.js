import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { ErroActo } from '../server/acto.js';
import { avaliarImpacto, classificarResultado, preverResultado } from '../src/features/Modulos/automacao-documentos/automacao/exclusao-fluxo-lote/analise.js';

// ACTO fictício: `modo` define o que o "servidor" faz ao receber a exclusão.
function actoDeTeste({ modo = 'arquivar', falharOs = false, falharConferencia = false } = {}) {
  const exclusoes = [];
  const fluxos = [{ codFluxo: 3, nome: 'Poda de árvore', servico: 'Poda', ativo: 1, descAtivo: 'Ativo' },
    { codFluxo: 4, nome: 'Fluxo antigo', ativo: 0, descAtivo: 'Inativo' }];
  return {
    exclusoes,
    async entrar(username, password, ambiente) {
      return { ambiente, refreshToken: 'r', bearerToken: 'b', codUsuario: '1', clientes: [{ id: 8, valor: 8 }], clientId: null, preScoped: false };
    },
    async selecionarCliente(sessao, clientId) { sessao.clientId = String(clientId); },
    async consultar(sessao, caminho, metodo, corpo) {
      const url = new URL(caminho, 'http://localhost');
      if (url.pathname === '/api/Fluxo/Excluir') {
        exclusoes.push({ metodo, corpo });
        if (modo === 'recusar') throw new ErroActo('Fluxo possui solicitações em andamento.', 422);
        const alvo = fluxos.find((item) => item.codFluxo === corpo.id);
        if (modo === 'arquivar') Object.assign(alvo, { ativo: 0, descAtivo: 'Inativo' });
        else fluxos.splice(fluxos.indexOf(alvo), 1);
        return { result: true };
      }
      if (url.pathname.startsWith('/api/Fluxo/PesquisarFluxo')) {
        if (falharConferencia && exclusoes.length) throw new ErroActo('Indisponível.');
        const termo = url.searchParams.get('fluxoServico');
        return { result: true, data: fluxos.filter((item) => !termo || item.nome.includes(termo)).map((item) => ({ ...item })) };
      }
      if (url.pathname === '/api/Fluxo/Pesquisar') {
        if (falharConferencia && exclusoes.length) throw new ErroActo('Indisponível.');
        const fluxo = fluxos.find((item) => item.codFluxo === Number(url.searchParams.get('codFluxo')));
        if (!fluxo) throw new ErroActo('Fluxo não encontrado.', 422);
        return { result: true, data: { ...fluxo, etapas: [{ codEtapa: 1, nome: 'Abertura' }] } };
      }
      if (url.pathname === '/api/Fluxo/PesquisarServicosFluxoPrimeiros') {
        return { result: true, data: [{ codFluxo: 3, servicos: [{ codCatalogo: 7, nome: 'Poda' }] }] };
      }
      if (url.pathname === '/api/Catalogo/PesquisarServicoFilho') {
        return { result: true, data: [{ codCatalogo: 9, nome: 'Poda urgente', codFluxo: 3, ativo: 1 }] };
      }
      if (url.pathname === '/api/Solicitacao/PesquisarAcompanhamentoSolicitacoesCatalogo') {
        if (falharOs) throw new ErroActo('Indisponível.');
        return { result: true, data: { totalRegistros: corpo.CodCatalogos[0] === 7 ? 2 : 0, totaisStatus: [], totaisEtapas: [] } };
      }
      return { result: true, data: [] };
    },
  };
}

async function criarCliente(t, opcoes) {
  const acto = actoDeTeste(opcoes);
  const handler = criarApp({ acto });
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { handler.fechar(); await new Promise((resolve) => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'operador', password: 'ficticia', destino: 'acto' }),
  });
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  await fetch(`${base}/api/auth/select-client`, { method: 'POST', headers, body: JSON.stringify({ clientId: 8 }) });
  const chamar = async (rota, corpo) => {
    const resposta = await fetch(`${base}/api/exclusao-fluxo${rota}`, corpo ? { method: 'POST', headers, body: JSON.stringify(corpo) } : { headers });
    return { status: resposta.status, dados: await resposta.json() };
  };
  return { acto, chamar };
}

const motivo = 'Fluxo duplicado no teste';

test('analisa o impacto antes e arquiva enviando o mesmo pedido da tela oficial', async (t) => {
  const { acto, chamar } = await criarCliente(t);
  await chamar('/fluxos');

  const bloqueado = await chamar('/excluir', { codFluxo: 3, motivo });
  assert.equal(bloqueado.status, 409);
  assert.equal(acto.exclusoes.length, 0);

  const { dados: analise } = await chamar('/analise?codFluxo=3');
  assert.deepEqual(analise.servicos.map((s) => [s.codCatalogo, s.osAbertas]), [[7, 2], [9, 0]]);
  assert.equal(analise.inativosNaLista, 1);
  assert.equal(avaliarImpacto(analise).nivel, 'alto');
  assert.equal(preverResultado(analise).tipo, 'arquivar');

  assert.equal((await chamar('/excluir', { codFluxo: 3, motivo: 'curto' })).status, 400);
  const { dados } = await chamar('/excluir', { codFluxo: 3, motivo });
  assert.deepEqual(acto.exclusoes, [{ metodo: 'DELETE', corpo: { id: 3, motivo } }]);
  assert.equal(dados.resultado, 'arquivado');

  // Repetir exige nova análise: nada é excluído duas vezes por engano.
  assert.equal((await chamar('/excluir', { codFluxo: 3, motivo })).status, 409);
  assert.equal(acto.exclusoes.length, 1);
});

for (const [modo, opcoes, esperado] of [
  ['exclusão física', { modo: 'remover' }, 'removido'],
  ['recusa do ACTO', { modo: 'recusar' }, 'recusado'],
  ['conferência indisponível', { falharConferencia: true }, 'incerto'],
]) {
  test(`informa o que aconteceu: ${modo}`, async (t) => {
    const { chamar } = await criarCliente(t, opcoes);
    await chamar('/fluxos');
    await chamar('/analise?codFluxo=3');
    const { dados } = await chamar('/excluir', { codFluxo: 3, motivo });
    assert.equal(dados.resultado, esperado);
    if (esperado === 'recusado') assert.match(dados.texto, /solicitações em andamento/);
  });
}

test('OSs não consultadas nunca viram zero nem impacto baixo', async (t) => {
  const { chamar } = await criarCliente(t, { falharOs: true });
  await chamar('/fluxos');
  const { dados } = await chamar('/analise?codFluxo=3');
  assert.deepEqual(dados.servicos.map((s) => s.osAbertas), [null, null]);
  assert.notEqual(avaliarImpacto(dados).nivel, 'baixo');
  assert.equal(avaliarImpacto({ ...dados, servicos: [], servicosVerificados: false }).nivel, 'desconhecido');
  assert.equal(classificarResultado({ antes: { ativo: true }, depois: { ativo: null } }).resultado, 'incerto');
});
