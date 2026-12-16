import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcularTotais, contarLinhas, limparCache, limparCacheVinculos, listarEstruturas } from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/services/estruturasService.js';
import { montarIndice } from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/services/vinculosService.js';
import { normalizarEstrutura, filtrar, ordenar, paginar, janelaPaginas } from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/estruturas.js';
import { descreverIndicadores, textoAvisoParcial } from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/estruturas/indicadores.js';
import { montarCaminhos, pesquisar, estruturasDoIntegrante, resumirRegistros, termoValido } from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/vinculos.js';

const sessao = { ambiente: 'acto', token: 't' };
const cliente = { id: 'teste' };

const ESTRUTURAS = [
  { codEstrutura: 1, nome: 'INOVA OZ' },
  { codEstrutura: 2, nome: 'INOVA - PRESIDÊNCIA', codEstruturaPai: 1 },
  { codEstrutura: 3, nome: 'INOVA - DIRETOR TÉCNICO', codEstruturaPai: 2 },
];

// Simula o proxy do ACTO: o cliente envia { metodo, caminho, consulta } e a falha do ACTO chega como 502.
function simular(t, responder) {
  const chamadas = [];
  t.mock.method(globalThis, 'fetch', async (_, opcoes) => {
    const { metodo, caminho, consulta = {} } = JSON.parse(opcoes.body);
    assert.equal(metodo, 'GET');
    chamadas.push(caminho);
    const resposta = responder(caminho, consulta.codEstrutura);
    return resposta instanceof Response ? resposta : Response.json(resposta);
  });
  return chamadas;
}

function simularArvore(t, { locais = 'ok' } = {}) {
  return simular(t, (caminho, codigo) => {
    if (caminho.endsWith('/Pesquisar')) return ESTRUTURAS;
    if (caminho.endsWith('/PesquisarUsuariosPorEstrutura')) {
      return {
        1: [],
        2: [{ codUsuario: 10, nome: 'ANA', sobrenome: 'EXEMPLO DA SILVA', email: 'ana@x.com' }],
        3: [
          { codUsuario: 10, nome: 'Ana', sobrenome: 'Exemplo da Silva', email: 'ana@x.com' },
          { codUsuario: 11, nome: 'ÁLVARO', sobrenome: 'LIMA' },
          { codUsuario: 12 },
        ],
      }[codigo];
    }
    if (caminho.endsWith('/ObterCatalogoEstrutura')) {
      return codigo === '3' ? [{ codServico: 5, nomeServico: 'Credenciamento', nomeEtapa: 'Vistoria do local', tipo: 'EXECUTAR' }] : [];
    }
    if (caminho.endsWith('/PesquisarEntidadePorEstrutura')) return [];
    if (caminho.endsWith('/PesquisarLocalPorEstrutura')) {
      if (locais === 'falha') return new Response('{"error":"erro"}', { status: 502 });
      return codigo === '2' ? [{ codLocal: 7, nomeLocal: 'Unidade Central' }] : [];
    }
    return [];
  });
}

test('lê o código da estrutura superior, ignorando raiz e referência a si mesma', () => {
  assert.equal(normalizarEstrutura({ codEstrutura: 2, nome: 'F', codEstruturaPai: 1 }).codigoPai, '1');
  assert.equal(normalizarEstrutura({ codEstrutura: 1, nome: 'R', codEstruturaPai: 0 }).codigoPai, null);
  assert.equal(normalizarEstrutura({ codEstrutura: 1, nome: 'R', codEstruturaPai: 1 }).codigoPai, null);
  assert.equal(normalizarEstrutura({ codEstrutura: 1, nome: 'R' }).codigoPai, null);
});

test('monta o caminho completo e resiste a ciclos e pais ausentes', () => {
  const lista = [
    { codigo: '1', codigoPai: null, nome: 'RAIZ' },
    { codigo: '2', codigoPai: '1', nome: 'FILHA' },
    { codigo: '3', codigoPai: '2', nome: 'NETA' },
    { codigo: '4', codigoPai: '99', nome: 'ÓRFÃ' },
    { codigo: '5', codigoPai: '6', nome: 'CICLO A' },
    { codigo: '6', codigoPai: '5', nome: 'CICLO B' },
  ];
  const { caminho, hierarquiaInformada, subordinadas } = montarCaminhos(lista);
  assert.equal(hierarquiaInformada, true);
  assert.deepEqual(caminho(lista[2]), ['RAIZ', 'FILHA', 'NETA']);
  assert.deepEqual(caminho(lista[3]), ['ÓRFÃ']);
  assert.deepEqual(caminho(lista[4]), ['CICLO B', 'CICLO A']);
  assert.equal(subordinadas('1'), 1);
  assert.equal(montarCaminhos([{ codigo: '1', codigoPai: null, nome: 'A' }, { codigo: '2', codigoPai: null, nome: 'B' }]).hierarquiaInformada, false);
});

test('resume registros sem repetir, une nome e sobrenome e conta os sem nome', () => {
  const idDe = item => 'k:' + item.codUsuario;
  const { registros, semNome } = resumirRegistros('integrantes', [
    { codUsuario: 1, nome: 'EDSON', sobrenome: 'FRANÇA MARCONDES' },
    { codUsuario: 1, nome: 'EDSON', sobrenome: 'FRANÇA MARCONDES' },
    { codUsuario: 2, nome: 'MARIA SOUZA', sobrenome: 'SOUZA' },
    { codUsuario: 3 },
  ], idDe);
  assert.deepEqual(registros.map(r => r.nome), ['EDSON FRANÇA MARCONDES', 'MARIA SOUZA']);
  assert.equal(semNome, 1);
});

test('filtra sem acento, ordena com vazios no fim e pagina a lista', () => {
  const itens = [
    { nome: 'Gestão', descricao: 'Área', integrantes: 3 },
    { nome: 'Apoio', descricao: null, integrantes: null },
    { nome: 'Zeladoria', descricao: 'Campo', integrantes: 9 },
  ];
  assert.deepEqual(filtrar(itens, 'gestao').map(i => i.nome), ['Gestão']);
  assert.deepEqual(ordenar(itens, 'integrantes', 'desc').map(i => i.nome), ['Zeladoria', 'Gestão', 'Apoio']);
  assert.deepEqual(ordenar(itens, 'descricao', 'asc').map(i => i.nome), ['Gestão', 'Zeladoria', 'Apoio']);
  const pagina = paginar(itens, 9, 2);
  assert.equal(pagina.pagina, 2);
  assert.deepEqual([pagina.de, pagina.ate, pagina.total], [3, 3, 3]);
});

test('janela de paginação mantém primeira e última página e reticências', () => {
  assert.deepEqual(janelaPaginas(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(janelaPaginas(10, 20), [1, '…', 8, 9, 10, 11, 12, '…', 20]);
  assert.deepEqual(janelaPaginas(2, 20), [1, 2, 3, 4, '…', 20]);
});

test('indicadores: falha vira "—" com motivo, nunca zero, e o dado parcial é avisado', () => {
  const total = (extra = {}) => ({
    estruturas: 10, feitas: 10, total: 10, calculando: false,
    totais: {
      integrantes: { valor: 7, indisponivel: false, parcial: false },
      agentesPublicos: { valor: null, indisponivel: true, parcial: true, emailIndisponivel: true },
      servicos: { valor: null, indisponivel: true, parcial: true },
      entidades: { valor: 0, indisponivel: false, parcial: true },
    },
    ...extra,
  });
  const cards = descreverIndicadores(total());
  assert.equal(cards.integrantes.valor, 7);
  assert.equal(cards.entidades.valor, 0);
  assert.equal(cards.entidades.extra, 'parcial');
  assert.equal(cards.agentesPublicos.valor, null);
  assert.match(cards.agentesPublicos.dica, /campo de e-mail/);
  assert.match(cards.servicos.dica, /Consulta de serviços indisponível/);
  assert.equal(descreverIndicadores(null).integrantes.carregando, true);
  assert.equal(descreverIndicadores({ erro: 'x' }).estruturas.extra, 'erro');
  assert.equal(descreverIndicadores(total({ calculando: true, feitas: 4 })).integrantes.extra, 'calculando… 40%');

  assert.match(textoAvisoParcial(total(), false), /Alguns totais do topo estão incompletos/);
  assert.match(textoAvisoParcial(total({ calculando: true, feitas: 4 }), true), /4 de 10 estruturas… Algumas contagens da tabela/);
  assert.equal(textoAvisoParcial(null, false), '');
});

test('lista só as estruturas pai e mostra erro do ACTO em vez de lista vazia', async (t) => {
  limparCache();
  simular(t, () => [{ codEstrutura: 1, nome: 'A' }, { codEstrutura: 1, nome: 'A repetida' }, { codEstrutura: 2, nome: 'B' }]);
  const { itens, origem } = await listarEstruturas(sessao, cliente);
  assert.equal(origem, '/api/Estrutura/PesquisarEstruturasPai');
  assert.deepEqual(itens.map(i => i.codigo), ['1', '2']);

  limparCache();
  t.mock.restoreAll();
  simular(t, () => ({ result: false, message: 'Sem permissão.' }));
  await assert.rejects(() => listarEstruturas(sessao, cliente), { status: 422, message: 'Sem permissão.' });
});

test('indexa a árvore, pesquisa sem acento e lista todos os caminhos do integrante', async (t) => {
  limparCache();
  simularArvore(t);
  const final = await montarIndice(sessao, cliente);
  assert.equal(final.concluido, true);
  assert.equal(final.semNome, 1);
  assert.equal(final.situacao.locais.indisponivel, false);
  const { indice } = final;

  assert.equal(pesquisar(indice, { tipo: 'Integrante', termo: 'a' }), null);
  assert.equal(termoValido(' a '), false);

  const ana = pesquisar(indice, { tipo: 'Integrante', termo: 'ana silva' });
  assert.equal(ana.linhas.length, 2);
  assert.equal(ana.integrantesUnicos, 1);
  assert.equal(ana.estruturas, 2);
  assert.match(ana.linhas.find(l => l.estrutura === 'INOVA - DIRETOR TÉCNICO').relacionados, /Serviços: 1/);

  const { nome, estruturas } = estruturasDoIntegrante(indice, ana.linhas[0].chave);
  assert.equal(nome, 'ANA EXEMPLO DA SILVA');
  assert.deepEqual(estruturas.map(e => e.caminho), [
    ['INOVA OZ', 'INOVA - PRESIDÊNCIA'],
    ['INOVA OZ', 'INOVA - PRESIDÊNCIA', 'INOVA - DIRETOR TÉCNICO'],
  ]);

  assert.equal(pesquisar(indice, { tipo: 'Integrante', termo: 'alvaro' }).linhas.length, 1);
  assert.equal(pesquisar(indice, { tipo: 'Estrutura', termo: 'presidencia' }).linhas[0].relacionados, 'Subordinadas: 1 · Integrantes: 1 · Serviços: 0');
  assert.equal(pesquisar(indice, { tipo: 'Serviço', termo: 'credenc' }).linhas[0].relacionados, 'Etapa: Vistoria do local · Tipo: EXECUTAR');
  assert.equal(pesquisar(indice, { tipo: 'Etapa', termo: 'vistoria' }).linhas[0].registro, 'Vistoria do local');
  assert.equal(pesquisar(indice, { tipo: 'Local', termo: 'unidade' }).linhas[0].estrutura, 'INOVA - PRESIDÊNCIA');
  assert.deepEqual([...new Set(pesquisar(indice, { tipo: 'Todos', termo: 'ana' }).linhas.map(l => l.tipo))], ['Integrante']);
});

test('não repete consultas já feitas para os totais do topo', async (t) => {
  limparCache();
  const chamadas = simularArvore(t);
  await calcularTotais(sessao, cliente, { aoProgresso() {} });
  await montarIndice(sessao, cliente);
  const por = fim => chamadas.filter(c => c.endsWith(fim)).length;
  assert.equal(por('/PesquisarUsuariosPorEstrutura'), 3);
  assert.equal(por('/Pesquisar'), 1);
  assert.equal(por('/PesquisarLocalPorEstrutura'), 3);

  limparCacheVinculos(sessao, cliente);
  await montarIndice(sessao, cliente);
  assert.equal(por('/PesquisarUsuariosPorEstrutura'), 6);
});

test('marca como indisponível a consulta que nunca responde, sem esconder as demais', async (t) => {
  limparCache();
  simularArvore(t, { locais: 'falha' });
  const final = await montarIndice(sessao, cliente);
  assert.equal(final.situacao.locais.indisponivel, true);
  assert.equal(final.situacao.integrantes.indisponivel, false);
  assert.equal(pesquisar(final.indice, { tipo: 'Local', termo: 'unidade' }).linhas.length, 0);
  assert.equal(pesquisar(final.indice, { tipo: 'Integrante', termo: 'ana' }).linhas.length, 2);
});

test('cancelar a indexação interrompe sem devolver índice', async (t) => {
  limparCache();
  simularArvore(t);
  assert.equal(await montarIndice(sessao, cliente, { cancelado: () => true }), null);
});

function simularUsuarios(t, respostas) {
  return simular(t, (caminho, codigo) => {
    if (caminho.endsWith('/Pesquisar')) return [{ codEstrutura: 1 }, { codEstrutura: 2 }];
    if (caminho.endsWith('/PesquisarUsuariosPorEstrutura')) {
      const resposta = respostas[codigo];
      return resposta === null ? new Response('{"error":"erro"}', { status: 502 }) : resposta;
    }
    return [];
  });
}

test('conta somente domínios sp.gov.br, sem repetir integrantes e sem consultas extras', async (t) => {
  limparCache();
  const chamadas = simularUsuarios(t, {
    1: [
      { codUsuario: 1, email: ' Pessoa@OSASCO.SP.GOV.BR ' },
      { codUsuario: 2, email: 'pessoa@sp.gov.br' },
      { codUsuario: 3, email: 'pessoa@sp.gov.br.exemplo.com' },
      { codUsuario: 4, email: 'sp.gov.br@exemplo.com' },
      { codUsuario: 5, email: null },
    ],
    2: [{ codUsuario: 1, email: 'pessoa@osasco.sp.gov.br' }, { codUsuario: 6, Email: 'pessoa@outro.gov.br' }],
  });
  const linhas = [{ codigo: '1' }];
  const [total] = await Promise.all([
    calcularTotais(sessao, cliente, { aoProgresso() {} }),
    contarLinhas(sessao, cliente, linhas, () => {}),
  ]);
  assert.equal(total.totais.integrantes.valor, 6);
  assert.equal(total.totais.agentesPublicos.valor, 2);
  assert.equal(total.totais.agentesPublicos.parcial, false);
  assert.equal(linhas[0].integrantes, 5);
  assert.equal(chamadas.filter(c => c.endsWith('/PesquisarUsuariosPorEstrutura')).length, 2);
});

test('identifica campo de e-mail ausente e falhas como dados incompletos', async (t) => {
  limparCache();
  simularUsuarios(t, { 1: [{ codUsuario: 1, email: 'a@sp.gov.br' }, { codUsuario: 2 }], 2: null });
  let total = await calcularTotais(sessao, cliente, { aoProgresso() {} });
  assert.equal(total.totais.agentesPublicos.valor, 1);
  assert.equal(total.totais.agentesPublicos.parcial, true);

  limparCache();
  t.mock.restoreAll();
  simularUsuarios(t, { 1: [{ codUsuario: 1 }], 2: [] });
  total = await calcularTotais(sessao, cliente, { aoProgresso() {} });
  assert.equal(total.totais.agentesPublicos.valor, null);
  assert.equal(total.totais.agentesPublicos.emailIndisponivel, true);
  assert.equal(total.totais.integrantes.valor, 1);
});

test('401 do ACTO sobe para a tela e não vira contagem zerada', async (t) => {
  limparCache();
  simular(t, (caminho) => (caminho.endsWith('/Pesquisar') ? [{ codEstrutura: 1 }] : new Response('{"error":"expirou"}', { status: 401 })));
  await assert.rejects(() => calcularTotais(sessao, cliente, { aoProgresso() {} }), { status: 401 });
});
