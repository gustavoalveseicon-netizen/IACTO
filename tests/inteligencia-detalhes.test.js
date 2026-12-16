import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/';
const { ErroHttp } = await import(BASE + 'services/actoEstruturas.js');
const { acharNo, caminhoAte, contarNos, idsAntecessores, idsComFilhos, idsVisiveis, reconciliarArvore, todosIds } = await import(BASE + 'lib/arvoreDetalhes.js');
const { filtrarLinhas, janelaDePaginas, ordenarLinhas, paginarLinhas, textoRodape } = await import(BASE + 'lib/tabelaDetalhes.js');
const { lerArvore, lerIntegrantes, lerServicos, lerEntidades, lerLocais, contarServicos, lerLocaisDisponiveis, lerEntidadesDisponiveis, codigoNumerico } = await import(BASE + 'lib/detalhesActo.js');
const { carregarArvore, carregarVinculos, limparCacheDetalhes, configurarRepeticao, ArvoreInexistente } = await import(BASE + 'services/detalhesService.js');
const { validarDadosEstrutura, validarMotivo, lerUsuariosDisponiveis, filtrarCatalogo, iguais, resultadoDaGravacao } = await import(BASE + 'lib/edicaoEstrutura.js');
const { LIMITE_SELECAO, chaveLinha, pesquisarIntegrantes, novoItem, localizarIntegrante, aplicarLeitura, resumirAlteracoes } = await import(BASE + 'lib/selecaoLote.js');
const { criarIndice, definirDados, resumirRegistros } = await import(BASE + 'lib/vinculos.js');

configurarRepeticao({ esperaBase: 0 });
const sessao = { ambiente: 'acto', token: 't' };

// Formatos das respostas reais do ACTO (conferidos no HAR da Osasco), com dados fictícios.
const no = (id, label, children = [], extra = {}) => ({ id, parentId: 0, label, description: label, children, habDistribuicao: 0, grupoTrabalho: 0, ...extra });
const TREEVIEW = {
  result: true, message: '', data: [no(10, 'INOVA OZ', [
    no(14, 'INOVA - CONSELHO', []),
    no(12, 'INOVA - PRESIDÊNCIA', [
      no(13, 'INOVA - DIRETOR TÉCNICO', [no(15, 'INOVA - ASSISTENTE', [], { grupoTrabalho: 1 })]),
      no(11, 'INOVA - ASSESSORIA', [], { habDistribuicao: 1 })
    ])
  ], { description: 'Raiz da árvore' })]
};

test('lerArvore monta a árvore, ordena irmãs por código e lê descrição e grupo de trabalho', () => {
  const raiz = lerArvore(TREEVIEW, '10');
  assert.equal(raiz.nome, 'INOVA OZ');
  assert.equal(raiz.descricao, 'Raiz da árvore');
  assert.deepEqual(raiz.filhos.map(f => f.id), ['12', '14']);
  assert.deepEqual(raiz.filhos[0].filhos.map(f => f.id), ['11', '13']);
  assert.equal(contarNos(raiz), 6);
  assert.equal(acharNo(raiz, '15').grupoTrabalho, true);
  assert.equal(acharNo(raiz, '15').habDistribuicao, false);
  assert.equal(acharNo(raiz, '11').habDistribuicao, true);
});

test('lerArvore: árvore que não contém o código, vazia, duplicada e malformada', () => {
  assert.equal(lerArvore(TREEVIEW, '999'), null);
  assert.equal(lerArvore({ result: true, data: [] }, '10'), null);
  assert.equal(lerArvore(null, '10'), null);
  const duplicada = { data: [no(1, 'A', [no(2, 'B'), no(2, 'B repetida'), { id: '', label: 'sem id' }, null, no(3, 'C', null)])] };
  const raiz = lerArvore(duplicada, '1');
  assert.deepEqual(raiz.filhos.map(f => f.nome), ['B', 'C']);
  const varias = { data: [no(1, 'UM'), no(2, 'DOIS', [no(3, 'TRÊS')])] };
  assert.equal(lerArvore(varias, '3').nome, 'DOIS');
  assert.equal(lerArvore({ data: [{ id: 7, label: '' }] }, '7').nome, '(sem nome)');
});

test('árvore: contagem, caminho, antecessores, pesquisa e ids com subordinadas', () => {
  const raiz = lerArvore(TREEVIEW, '10');
  assert.deepEqual(caminhoAte(raiz, '15'), ['INOVA OZ', 'INOVA - PRESIDÊNCIA', 'INOVA - DIRETOR TÉCNICO', 'INOVA - ASSISTENTE']);
  assert.deepEqual(idsAntecessores(raiz, '15'), ['10', '12', '13']);
  assert.equal(idsAntecessores(raiz, 'nada'), null);
  assert.deepEqual(idsComFilhos(raiz), ['10', '12', '13']);
  assert.equal(idsVisiveis(raiz, ''), null);
  assert.deepEqual([...idsVisiveis(raiz, 'assistente')].sort(), ['10', '12', '13', '15']);
  assert.equal(idsVisiveis(raiz, 'zzz').size, 0);
  assert.ok(idsVisiveis(raiz, 'PRESIDENCIA').has('12'));
  assert.equal(acharNo(null, '10'), null);
});

test('reconciliarArvore mantém o aberto e o selecionado; excluída vai para a superior e depois para a raiz', () => {
  const raiz = lerArvore(TREEVIEW, '10');
  const mantido = reconciliarArvore(raiz, { expandidos: new Set(['10', 'sumiu']), selecionado: '15' });
  assert.equal(mantido.selecionado, '15');
  assert.deepEqual([...mantido.expandidos].sort(), ['10', '12', '13'], 'descarta ids que sumiram e abre o caminho até a selecionada');
  const excluida = reconciliarArvore(raiz, { expandidos: new Set(), selecionado: 'excluida', reserva: '12', expandir: ['12'] });
  assert.equal(excluida.selecionado, '12');
  assert.ok(excluida.expandidos.has('12') && excluida.expandidos.has('10'));
  assert.equal(reconciliarArvore(raiz, { expandidos: new Set(), selecionado: 'x', reserva: '0' }).selecionado, '10');
  assert.equal(reconciliarArvore(raiz, { expandidos: new Set(), selecionado: '15', id: '11' }).selecionado, '11', 'id explícito tem prioridade');
});

test('lerIntegrantes lê nome, sobrenome e os dois marcadores reais do ACTO', () => {
  const itens = [
    { codUsuario: 1, nome: 'ANA', sobrenome: 'LIMA', perfilComercial: 1, flgPerfComercial: 0, atribuivelGestor: 0 },
    { codUsuario: 2, nome: 'BRUNO', sobrenome: 'DIAS', perfilComercial: 0, atribuivelGestor: 1 },
    { codUsuario: 2, nome: 'BRUNO', sobrenome: 'DIAS' },
    { codUsuario: 3, nome: '', sobrenome: '' },
    { codUsuario: 4, nome: 'CARLA', sobrenome: '', flgPerfComercial: 1 },
    null
  ];
  const { linhas, semNome, recebidos } = lerIntegrantes(itens);
  assert.equal(recebidos, 6);
  assert.equal(semNome, 1);
  assert.deepEqual(linhas.map(l => [l.nome, l.sobrenome, l.perfilComercial, l.atribuivelGestor]), [
    ['ANA', 'LIMA', true, false], ['BRUNO', 'DIAS', false, true], ['CARLA', '', true, false]
  ]);
});

test('lerServicos: uma linha por etapa, tipo sem a barra final, serviços únicos e sem nome', () => {
  const itens = [
    { codCatalogo: 5, catalogo: 'Credenciamento', codEtapa: 1, etapa: 'VISTORIA DO LOCAL', tipo: 2, tipoDesc: 'EXECUTAR / ' },
    { codCatalogo: 5, catalogo: 'Credenciamento', codEtapa: 2, etapa: 'VISTORIA DE INSTALAÇÃO', tipo: 1, tipoDesc: 'ADMINISTRAR / EXECUTAR / ' },
    { codCatalogo: 5, catalogo: 'Credenciamento', codEtapa: 2, etapa: 'VISTORIA DE INSTALAÇÃO', tipo: 1, tipoDesc: 'ADMINISTRAR / EXECUTAR / ' },
    { codCatalogo: 6, catalogo: 'Outro serviço', tipoDesc: 'EXECUTAR' },
    { codCatalogo: 7, catalogo: '' }
  ];
  const { linhas, semNome } = lerServicos(itens);
  assert.equal(semNome, 1);
  assert.deepEqual(linhas.map(l => [l.servico, l.etapa, l.tipo]), [
    ['Credenciamento', 'VISTORIA DO LOCAL', 'EXECUTAR'],
    ['Credenciamento', 'VISTORIA DE INSTALAÇÃO', 'ADMINISTRAR / EXECUTAR'],
    ['Outro serviço', '', 'EXECUTAR']
  ]);
  assert.equal(contarServicos(linhas), 2);
});

test('lerEntidades usa razão social e, sem ela, o nome fantasia; lerLocais compõe o endereço', () => {
  const entidades = lerEntidades([
    { codContratoEntidade: 7, razaoSocial: 'PREFEITURA', nomeFantasia: 'PM', cnpj: '00.000', email: 'a@b.c' },
    { codContratoEntidade: 8, razaoSocial: '', nomeFantasia: 'SÓ FANTASIA' },
    { codContratoEntidade: 9, razaoSocial: '', nomeFantasia: '' }
  ]);
  assert.equal(entidades.semNome, 1);
  assert.deepEqual(entidades.linhas.map(l => [l.razaoSocial, l.nomeFantasia, l.cnpj, l.email]), [
    ['PREFEITURA', 'PM', '00.000', 'a@b.c'], ['SÓ FANTASIA', '', '', '']
  ]);
  const locais = lerLocais([
    { codLocal: 1, nome: 'Sede', endereco: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Osasco', estado: 'SP' },
    { codLocal: 2, nome: 'Anexo' }, { codLocal: 3 }
  ]);
  assert.equal(locais.semNome, 1);
  assert.deepEqual(locais.linhas.map(l => [l.nome, l.endereco, l.cidade]), [['Sede', 'Rua A, 10, Centro', 'Osasco / SP'], ['Anexo', '', '']]);
});

// Simula o proxy do módulo: o corpo enviado é { metodo, caminho, consulta?, corpo? }.
function simular(resposta) {
  const chamadas = [];
  globalThis.fetch = async (_, opcoes) => {
    const pedido = JSON.parse(opcoes.body);
    const codigo = pedido.consulta && pedido.consulta.codEstrutura;
    chamadas.push(pedido.caminho.split('/').pop() + ':' + codigo);
    const saida = await resposta(pedido.caminho.split('/').pop(), codigo);
    return saida instanceof Response ? saida : Response.json(saida);
  };
  return chamadas;
}
const erroHttp = (status, error) => new Response(JSON.stringify({ error }), { status });

test('carregarArvore: chamada única, árvore da estrutura pedida e erros explícitos', async () => {
  const chamadas = simular(() => TREEVIEW);
  const raiz = await carregarArvore(sessao, '10');
  assert.equal(raiz.nome, 'INOVA OZ');
  assert.deepEqual(chamadas, ['CarregarEstruturaTreeView:10']);

  simular(() => ({ result: true, data: [] }));
  await assert.rejects(carregarArvore(sessao, '10'), e => e instanceof ArvoreInexistente && /não devolveu a árvore/.test(e.message));
  simular(() => ({ result: false, message: 'Sem permissão' }));
  await assert.rejects(carregarArvore(sessao, '10'), /Sem permissão/);
  simular(() => ({ error: 'ACTO fora do ar' }));
  await assert.rejects(carregarArvore(sessao, '10'), /ACTO fora do ar/);
  simular(() => erroHttp(401, 'sessão expirada'));
  await assert.rejects(carregarArvore(sessao, '10'), e => e instanceof ErroHttp && e.status === 401);
});

test('carregarVinculos: cache por estrutura, falha não é guardada e 4xx não repete', async () => {
  limparCacheDetalhes();
  const integrantes = { result: true, data: [{ codUsuario: 1, nome: 'ANA', sobrenome: 'LIMA' }] };
  let chamadas = simular(() => integrantes);
  const a = await carregarVinculos(sessao, '10', 'integrantes');
  const b = await carregarVinculos(sessao, '10', 'integrantes');
  assert.equal(a, b);
  assert.equal(a.linhas.length, 1);
  assert.deepEqual(chamadas, ['PesquisarUsuariosPorEstrutura:10']);
  await carregarVinculos(sessao, '11', 'integrantes');
  assert.equal(chamadas.length, 2);
  await carregarVinculos(sessao, '10', 'integrantes', { forcar: true });
  assert.equal(chamadas.length, 3, 'forcar ignora o cache');

  chamadas = simular(() => erroHttp(400, 'parâmetro inválido'));
  await assert.rejects(carregarVinculos(sessao, '20', 'locais'), /parâmetro inválido/);
  assert.equal(chamadas.length, 1);
  chamadas = simular(() => ({ result: true, data: [{ codLocal: 1, nome: 'Sede' }] }));
  assert.equal((await carregarVinculos(sessao, '20', 'locais')).linhas[0].nome, 'Sede');
  assert.equal(chamadas.length, 1);
});

test('carregarVinculos repete falha transitória até 2 vezes e depois desiste com o erro real', async () => {
  limparCacheDetalhes();
  let n = 0;
  simular(() => (++n < 3 ? erroHttp(503, 'indisponível') : { result: true, data: [{ codContratoEntidade: 1, razaoSocial: 'X' }] }));
  assert.equal((await carregarVinculos(sessao, '30', 'entidades')).linhas[0].razaoSocial, 'X');
  assert.equal(n, 3);
  limparCacheDetalhes();
  n = 0;
  simular(() => { n++; return erroHttp(500, 'erro interno'); });
  await assert.rejects(carregarVinculos(sessao, '31', 'servicos'), /erro interno/);
  assert.equal(n, 3);
  limparCacheDetalhes();
  n = 0;
  simular(() => { n++; return erroHttp(422, 'O ACTO recusou a consulta'); });
  await assert.rejects(carregarVinculos(sessao, '35', 'servicos'), /recusou/);
  assert.equal(n, 1, 'recusa (422) não é repetida');
  limparCacheDetalhes();
  n = 0;
  globalThis.fetch = async () => { n++; throw new TypeError('fetch failed'); };
  await assert.rejects(carregarVinculos(sessao, '36', 'locais'), /conectar/);
  assert.equal(n, 3, 'falha de rede é repetida');
  limparCacheDetalhes();
  simular(() => erroHttp(401, 'sessão expirada'));
  await assert.rejects(carregarVinculos(sessao, '32', 'integrantes'), e => e instanceof ErroHttp && e.status === 401);
  limparCacheDetalhes();
  simular(() => ({ result: true, data: [] }));
  assert.deepEqual((await carregarVinculos(sessao, '33', 'locais')).linhas, []);
  limparCacheDetalhes();
  simular(() => ({ error: 'falha no ACTO' }));
  await assert.rejects(carregarVinculos(sessao, '34', 'locais'), /falha no ACTO/);
});

const LINHAS = [
  { nome: 'ÁLVARO', sobrenome: 'LIMA' }, { nome: 'BEATRIZ', sobrenome: 'ALVES' },
  { nome: 'CARLA', sobrenome: 'SOUZA' }, { nome: 'DANIEL', sobrenome: 'ABREU' },
  { nome: 'ELISA', sobrenome: 'MOTA' }, { nome: 'FÁBIO', sobrenome: 'PINTO' }, { nome: 'GUSTAVO', sobrenome: 'REIS' }
];

test('filtro, ordenação e paginação das tabelas', () => {
  assert.equal(filtrarLinhas(LINHAS, 'alvaro', ['nome']).length, 1);
  assert.deepEqual(filtrarLinhas(LINHAS, 'al', ['nome', 'sobrenome']).map(l => l.nome), ['ÁLVARO', 'BEATRIZ']);
  assert.equal(filtrarLinhas(LINHAS, '', ['nome']), LINHAS);
  assert.deepEqual(ordenarLinhas(LINHAS, 'sobrenome', 'asc').map(l => l.sobrenome).slice(0, 2), ['ABREU', 'ALVES']);
  assert.deepEqual(ordenarLinhas(LINHAS, 'nome', 'desc').map(l => l.nome).slice(0, 2), ['GUSTAVO', 'FÁBIO']);
  assert.equal(ordenarLinhas(LINHAS, 'nome', 'asc')[0].nome, 'ÁLVARO');
  assert.notEqual(ordenarLinhas(LINHAS, 'nome', 'desc'), LINHAS);
  assert.equal(LINHAS[0].nome, 'ÁLVARO');

  const p2 = paginarLinhas(LINHAS, 2, 5);
  assert.deepEqual({ total: p2.total, paginas: p2.paginas, de: p2.de, ate: p2.ate, n: p2.itens.length }, { total: 7, paginas: 2, de: 6, ate: 7, n: 2 });
  assert.equal(paginarLinhas(LINHAS, 99, 5).pagina, 2);
  assert.equal(paginarLinhas(LINHAS, -3, 5).pagina, 1);
  const vazia = paginarLinhas([], 1, 5);
  assert.deepEqual({ paginas: vazia.paginas, de: vazia.de, ate: vazia.ate }, { paginas: 1, de: 0, ate: 0 });
});

test('textos do rodapé e janela de páginas', () => {
  assert.equal(textoRodape(paginarLinhas(LINHAS, 1, 5)), 'Mostrando de 1 até 5 de 7 registros');
  assert.equal(textoRodape(paginarLinhas(LINHAS.slice(0, 1), 1, 5)), 'Mostrando de 1 até 1 de 1 registro');
  assert.equal(textoRodape(paginarLinhas([], 1, 5)), 'Nenhum registro');
  assert.deepEqual(janelaDePaginas(1, 2), [1, 2]);
  assert.deepEqual(janelaDePaginas(1, 20), [1, 2, 3, 4, 5]);
  assert.deepEqual(janelaDePaginas(10, 20), [8, 9, 10, 11, 12]);
  assert.deepEqual(janelaDePaginas(20, 20), [16, 17, 18, 19, 20]);
});

test('árvore: paiId (raiz = 0), todosIds e ArvoreInexistente', async () => {
  const bruta = { id: 10, parentId: 0, label: 'RAIZ', description: '', habDistribuicao: 0, grupoTrabalho: 0, children: [
    { id: 12, parentId: 10, label: 'FILHA', description: 'd', habDistribuicao: 1, grupoTrabalho: 1, children: [{ id: 13, parentId: 12, label: 'NETA', description: '', children: [] }] }
  ] };
  const raiz = lerArvore({ result: true, data: [bruta] }, '10');
  assert.equal(raiz.paiId, '0');
  assert.equal(acharNo(raiz, '12').paiId, '10');
  assert.equal(acharNo(raiz, '13').paiId, '12');
  assert.deepEqual([...todosIds(raiz)].sort(), ['10', '12', '13']);
  limparCacheDetalhes();
  globalThis.fetch = async () => Response.json({ result: true, data: [] });
  await assert.rejects(carregarArvore(sessao, '10'), e => e instanceof ArvoreInexistente && /não devolveu a árvore/.test(e.message));
});

test('leitura para editar: código numérico dos integrantes/locais/entidades e catálogos de vínculo', () => {
  assert.equal(codigoNumerico('12'), 12);
  assert.deepEqual([0, -3, 1.2, 'x', '', null, true, undefined].map(codigoNumerico), Array(8).fill(null));
  const integrantes = lerIntegrantes([{ codUsuario: 5, nome: 'ANA', sobrenome: 'LIMA' }, { nome: 'SEM', sobrenome: 'CODIGO' }]).linhas;
  assert.deepEqual(integrantes.map(l => l.codUsuario), [5, null]);
  assert.deepEqual(integrantes.map(l => l.editavel), [true, false]);
  assert.deepEqual(lerLocais([{ codLocal: 1, codEstrutura: 10, nome: 'A' }, { codLocal: 2, nome: 'sem estrutura' }, { nome: 'sem código', codEstrutura: 10 }]).linhas.map(l => l.editavel), [true, false, false]);
  assert.deepEqual(lerEntidades([{ codContratoEntidade: 1, codEstrutura: 10, razaoSocial: 'A' }, { codContratoEntidade: 2, razaoSocial: 'sem estrutura' }]).linhas.map(l => l.editavel), [true, false]);
  assert.deepEqual(lerLocaisDisponiveis([
    { codLocal: 1, nome: 'Sede', endereco: 'Rua A', nomeFantasia: 'PM' }, { codLocal: 1, nome: 'Repetido' }, { codLocal: 0, nome: 'Sem código' }, { codLocal: 2, nome: '' }, null
  ]), [{ codigo: 1, titulo: 'Sede', detalhe: 'Rua A', complemento: 'PM' }]);
  assert.deepEqual(lerEntidadesDisponiveis([
    { codContratoEntidade: 7, razaoSocial: 'PREFEITURA', nomeFantasia: 'PM', cnpj: '00.000' }, { codContratoEntidade: 8, razaoSocial: '', nomeFantasia: 'SÓ FANTASIA' }, { codContratoEntidade: 'x', razaoSocial: 'Inválida' }
  ]), [{ codigo: 7, titulo: 'PREFEITURA', detalhe: '00.000', complemento: 'PM' }, { codigo: 8, titulo: 'SÓ FANTASIA', detalhe: '', complemento: '' }]);
});

test('regras de edição: nome até 50 e descrição até 100, ambos obrigatórios; motivo obrigatório; sugestões sem CPF e sem quem já é integrante', () => {
  assert.equal(validarDadosEstrutura({ nome: ' A ', descricao: ' B ' }).nome, 'A');
  assert.equal(validarDadosEstrutura({ nome: 'A', descricao: 'B' }).valido, true);
  assert.deepEqual(Object.keys(validarDadosEstrutura({ nome: '  ', descricao: '' }).erros), ['nome', 'descricao']);
  assert.equal(validarDadosEstrutura({ nome: 'x'.repeat(50), descricao: 'y'.repeat(100) }).valido, true);
  assert.deepEqual(Object.keys(validarDadosEstrutura({ nome: 'x'.repeat(51), descricao: 'y'.repeat(101) }).erros), ['nome', 'descricao']);
  assert.equal(validarMotivo('   ').erro, 'Informe o motivo da exclusão.');
  assert.equal(validarMotivo(' erro de cadastro ').motivo, 'erro de cadastro');
  const sugestoes = lerUsuariosDisponiveis([
    { codUsuario: 1, nome: 'ANA', sobrenome: 'LIMA', cpf: '12345678909', email: 'ana.lima@exemplo.gov.br' }, { codUsuario: 2, nome: 'BRUNO', sobrenome: 'DIAS', cpf: '98765432100', email: 'não é e-mail' },
    { codUsuario: 2, nome: 'BRUNO', sobrenome: 'DIAS' }, { codUsuario: 3, nome: 'JÁ', sobrenome: 'VINCULADO' }, { codUsuario: 0, nome: 'SEM' }, { codUsuario: 4, nome: '', sobrenome: '' }
  ], new Set([3]));
  assert.deepEqual(sugestoes, [
    { codUsuario: 1, nome: 'ANA LIMA', titulo: 'ANA LIMA — ana.lima@exemplo.gov.br' }, { codUsuario: 2, nome: 'BRUNO DIAS', titulo: 'BRUNO DIAS' }]);
  assert.equal(JSON.stringify(sugestoes).includes('123') || JSON.stringify(sugestoes).includes('987'), false, 'nenhum dígito de CPF aparece, nem em parte');
  assert.equal(iguais('  Ação ', 'AÇÃO'), true);
  const catalogo = Array.from({ length: 150 }, (_, i) => ({ codigo: i + 1, titulo: `Local ${i + 1}`, detalhe: 'Rua', complemento: '' }));
  const lista = filtrarCatalogo(catalogo, new Set([1, 2]), '');
  assert.deepEqual({ itens: lista.itens.length, total: lista.total, livres: lista.livres }, { itens: 100, total: 148, livres: 148 });
  assert.equal(filtrarCatalogo(catalogo, new Set(), 'local 15').total, 2);
  assert.equal(filtrarCatalogo(catalogo, new Set([15]), 'local 15').itens.some(i => i.codigo === 15), false);
});

test('resultado da gravação só afirma sucesso quando a releitura confirma e diz "incerto" quando não dá para saber', () => {
  const base = { sucesso: 'Feito.', falha: 'salvar' };
  assert.deepEqual(resultadoDaGravacao({ ...base, escreveu: true, confirmado: true }), { tipo: 'ok', mensagem: 'Feito.' });
  assert.equal(resultadoDaGravacao({ ...base, escreveu: true, confirmado: null }).tipo, 'ok', 'sem confirmação negativa, vale a resposta do ACTO');
  const naoMostra = resultadoDaGravacao({ ...base, escreveu: true, confirmado: false });
  assert.equal(naoMostra.tipo, 'aviso');
  assert.match(naoMostra.mensagem, /não a mostra/);
  const semLeitura = resultadoDaGravacao({ ...base, escreveu: true, erroLeitura: new Error('rede'), confirmado: null });
  assert.equal(semLeitura.tipo, 'aviso');
  assert.match(semLeitura.mensagem, /Feito\. Não foi possível reler/);
  const recusa = resultadoDaGravacao({ ...base, erro: new Error('Sem permissão.'), incerto: false, confirmado: false });
  assert.deepEqual(recusa, { tipo: 'erro', mensagem: 'Não foi possível salvar: Sem permissão.' });
  assert.equal(resultadoDaGravacao({ ...base, erro: new Error('x'), incerto: false, confirmado: null }).tipo, 'erro');
  const incertoNaoAplicado = resultadoDaGravacao({ ...base, erro: new Error('HTTP 502'), incerto: true, confirmado: false });
  assert.deepEqual(incertoNaoAplicado, { tipo: 'erro', mensagem: 'Não foi possível salvar: HTTP 502. A leitura seguinte confirma que nada mudou.' });
  const incertoAplicado = resultadoDaGravacao({ ...base, erro: new Error('HTTP 502'), incerto: true, confirmado: true });
  assert.equal(incertoAplicado.tipo, 'aviso');
  assert.match(incertoAplicado.mensagem, /mostra a alteração aplicada/);
  const incerto = resultadoDaGravacao({ ...base, erro: new Error('HTTP 502'), incerto: true, confirmado: null, erroLeitura: new Error('x') });
  assert.equal(incerto.tipo, 'aviso');
  assert.match(incerto.mensagem, /Não foi possível confirmar se a alteração foi aplicada.*Também não foi possível reler/);
  assert.deepEqual(resultadoDaGravacao({ ...base, erro: new Error('Nome já existe'), validacao: true }), { tipo: 'erro', mensagem: 'Nome já existe.' });
});

// ───────── Ações em lote (seleção e conferência) ─────────

const registros = itens => resumirRegistros('integrantes', itens, item => 'k:' + item.codUsuario).registros;

function montarIndice() {
  const indice = criarIndice([
    { codigo: '10', codigoPai: null, nome: 'Secretaria Saúde' },
    { codigo: '11', codigoPai: '10', nome: 'Diretoria' },
    { codigo: null, codigoPai: null, nome: 'Sem código' }
  ]);
  definirDados(indice, '10', 'integrantes', registros([{ codUsuario: 100, nome: 'José Álvaro' }, { codUsuario: 101, nome: 'Maria' }]));
  definirDados(indice, '11', 'integrantes', registros([{ codUsuario: 100, nome: 'Jose Alvaro' }]));
  return indice;
}

test('o limite do lote é de 30 integrantes e a pesquisa exige o mínimo de caracteres', () => {
  assert.equal(LIMITE_SELECAO, 30);
  const indice = montarIndice();
  assert.equal(pesquisarIntegrantes(indice, ''), null);
  assert.equal(pesquisarIntegrantes(indice, ' a '), null);
  assert.ok(Array.isArray(pesquisarIntegrantes(indice, 'ma')));
});

test('pesquisa por nome sem acento nem maiúsculas e devolve uma linha por integrante em cada estrutura', () => {
  const linhas = pesquisarIntegrantes(montarIndice(), 'JOSE alvaro');
  assert.deepEqual(linhas.map(l => [l.nome, l.estrutura, l.id, l.chave, l.codigoEstrutura]), [
    ['Jose Alvaro', 'Diretoria', '11|k:100', 'k:100', '11'],
    ['José Álvaro', 'Secretaria Saúde', '10|k:100', 'k:100', '10']
  ]);
  assert.deepEqual(linhas[0].caminho, ['Secretaria Saúde', 'Diretoria']);
});

test('pesquisa também pelo nome da estrutura e combina os termos (nome + estrutura)', () => {
  const indice = montarIndice();
  assert.deepEqual(pesquisarIntegrantes(indice, 'diretoria').map(l => l.nome), ['Jose Alvaro']);
  assert.deepEqual(pesquisarIntegrantes(indice, 'maria saude').map(l => l.nome), ['Maria']);
  assert.deepEqual(pesquisarIntegrantes(indice, 'maria diretoria'), []);
  assert.deepEqual(pesquisarIntegrantes(indice, 'zzz'), []);
});

test('ignora estrutura sem código, estrutura sem integrantes lidos e registro sem chave', () => {
  const indice = montarIndice();
  definirDados(indice, '11', 'integrantes', null);
  assert.deepEqual(pesquisarIntegrantes(indice, 'alvaro').map(l => l.estrutura), ['Secretaria Saúde']);
  definirDados(indice, '10', 'integrantes', [{ id: 'x', nome: 'Sem Chave', nomeN: 'sem chave' }]);
  assert.deepEqual(pesquisarIntegrantes(indice, 'sem chave'), []);
  assert.equal(chaveLinha('10', 'k:100'), '10|k:100');
});

const linha = (id = '10|k:7') => ({ id, chave: 'k:7', nome: 'ANA', codigoEstrutura: '10', estrutura: 'ORIGEM', caminho: ['ORIGEM'] });

test('novoItem começa carregando, sem marcações e sem alterar a linha original', () => {
  const original = linha();
  const item = novoItem(original);
  assert.equal(item.estado, 'carregando');
  assert.deepEqual([item.perfil, item.gestor, item.excluir, item.perfilAtual, item.gestorAtual, item.codUsuario], [false, false, false, false, false, null]);
  assert.equal(original.estado, undefined);
});

test('localizarIntegrante só aceita quem tem código numérico do ACTO na leitura atual', () => {
  const linhas = [{ id: 'k:7', codUsuario: 7, perfilComercial: true, atribuivelGestor: false }, { id: 'k:8', codUsuario: null }];
  assert.deepEqual(localizarIntegrante(linhas, 'k:7'), { estado: 'pronto', codUsuario: 7, perfil: true, gestor: false });
  assert.equal(localizarIntegrante(linhas, 'k:9').estado, 'ausente');
  assert.equal(localizarIntegrante(linhas, 'k:8').estado, 'sem-codigo');
  assert.equal(localizarIntegrante(linhas, 'n:fulano').estado, 'sem-codigo');
  assert.equal(localizarIntegrante(linhas, undefined).estado, 'sem-codigo');
});

test('aplicarLeitura preenche o estado atual e, na releitura, respeita o que a pessoa já marcou', () => {
  const item = novoItem(linha());
  aplicarLeitura(item, { estado: 'pronto', codUsuario: 7, perfil: true, gestor: false });
  assert.deepEqual([item.estado, item.codUsuario, item.perfil, item.perfilAtual, item.gestor, item.gestorAtual], ['pronto', 7, true, true, false, false]);
  item.gestor = true;
  aplicarLeitura(item, { estado: 'pronto', codUsuario: 7, perfil: false, gestor: false });
  assert.deepEqual([item.perfil, item.perfilAtual, item.gestor, item.gestorAtual], [false, false, true, false], 'sem marcação própria acompanha o ACTO; a marcada é mantida');
  aplicarLeitura(item, { estado: 'ausente' });
  assert.equal(item.estado, 'ausente');
});

test('resumirAlteracoes conta só o que mudou e dá prioridade à exclusão', () => {
  const pronto = (extra = {}) => ({ ...novoItem(linha()), estado: 'pronto', codUsuario: 7, ...extra });
  const itens = [
    pronto(),
    pronto({ perfil: true }),
    pronto({ perfil: true, gestor: true }),
    pronto({ perfilAtual: true, perfil: false }),
    pronto({ excluir: true, perfil: true, gestor: true }),
    { ...novoItem(linha()), estado: 'ausente' },
    novoItem(linha())
  ];
  assert.deepEqual(resumirAlteracoes(itens), { prontos: 5, perfil: 3, gestor: 1, excluir: 1, naoLidos: 1, carregando: 1 });
});
