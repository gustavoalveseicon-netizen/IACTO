import { test } from 'node:test';
import assert from 'node:assert/strict';

const base = '../src/features/Modulos/automacao-documentos/inteligencia-organizacional';
const { ErroHttp } = await import(`${base}/services/actoEstruturas.js`);
const { mapearExportacao, carregarArvoreExportacao, lerJsTree, lerTreeView } = await import(`${base}/services/exportacaoService.js`);
const { limparCache } = await import(`${base}/services/estruturasService.js`);
const { normalizarLista } = await import(`${base}/lib/estruturas.js`);
const { resumirRegistros } = await import(`${base}/lib/vinculos.js`);
const { criarArvore, subarvore, montarPlano, celulaCsv, nomeDeArquivo } = await import(`${base}/lib/exportacao.js`);

const sessao = { ambiente: 'acto', token: 'teste' };
const cliente = { id: 'teste' };

const normalizar = brutos => normalizarLista(brutos);
const ARVORE = normalizar([
  { codEstrutura: 1, nome: 'INOVA OZ' },
  { codEstrutura: 2, nome: 'INOVA - PRESIDÊNCIA', codEstruturaPai: 1 },
  { codEstrutura: 3, nome: 'INOVA - DIRETOR TÉCNICO', codEstruturaPai: 2 },
  { codEstrutura: 4, nome: 'INOVA - CONSELHO FISCAL', codEstruturaPai: 1 },
  { codEstrutura: 9, nome: 'IPMO' }
]);

// Lê o CSV de volta com um leitor de verdade (aspas e quebras dentro de células).
async function lerCsv(blob) {
  const texto = (await blob.text()).replace(/^\uFEFF/, '');
  const linhas = [];
  let linha = [], celula = '', aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { celula += '"'; i++; }
      else if (c === '"') aspas = false;
      else celula += c;
    } else if (c === '"') aspas = true;
    else if (c === ';') { linha.push(celula); celula = ''; }
    else if (c === '\r' && texto[i + 1] === '\n') { linha.push(celula); linhas.push(linha); linha = []; celula = ''; i++; }
    else celula += c;
  }
  assert.equal(celula, '');
  assert.equal(linha.length, 0);
  return linhas;
}

function plano(selecao, estruturas = ARVORE) {
  return montarPlano(criarArvore(estruturas), selecao);
}
const todosTipos = ['Estrutura', 'Integrante', 'Serviço', 'Etapa', 'Entidade', 'Local'];

// Simula o proxy do módulo: o corpo traz { metodo, caminho, consulta }.
function simular(resposta) {
  const chamadas = [];
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(String(url), '/api/inteligencia/acto');
    const pedido = JSON.parse(opcoes.body);
    assert.equal(pedido.metodo, 'GET');
    const consulta = pedido.caminho.split('/').pop();
    const codigo = pedido.consulta?.codEstrutura ?? null;
    chamadas.push({ consulta, codigo });
    const saida = await resposta(consulta, codigo);
    if (saida instanceof Response) return saida;
    return Response.json(saida);
  };
  return chamadas;
}
const falha = (status, mensagem) => new Response(JSON.stringify({ error: mensagem }), { status });

// Formatos das respostas reais do ACTO, com dados fictícios.
const catalogo = (codCatalogo, nome, etapa, tipoDesc) => ({ codCatalogo, catalogo: nome, codFluxo: codCatalogo, codEtapa: 1, etapa, codEstrutura: 3, tipo: 2, tipoDesc });
const entidade = (codContratoEntidade, razaoSocial, nomeFantasia) => ({ codContratoEntidade, codCliente: 1, codEstrutura: 2, razaoSocial, cnpj: '00', email: '', nomeFantasia });
const usuario = (codUsuario, nome, sobrenome) => ({ codUsuario, nome, sobrenome, email: 'x@y.z', cpf: '000' });

test('a subárvore traz a estrutura e todas as subordinadas na ordem da árvore', () => {
  const arvore = criarArvore(ARVORE);
  assert.deepEqual(subarvore(arvore, ARVORE[0]).map(e => e.codigo), ['1', '2', '3', '4']);
  assert.deepEqual(subarvore(arvore, ARVORE[4]).map(e => e.codigo), ['9']);
  assert.equal(arvore.hierarquiaInformada, true);
});

test('o plano tem uma linha por estrutura, resiste a ciclos e une tipos de seleções sobrepostas', () => {
  const p = plano([{ estrutura: ARVORE[0], tipos: ['Estrutura'] }, { estrutura: ARVORE[4], tipos: ['Integrante'] }]);
  assert.deepEqual(p.nos.map(n => n.estrutura.codigo), ['1', '2', '3', '4', '9']);
  assert.deepEqual(p.nos[2].caminho, ['INOVA OZ', 'INOVA - PRESIDÊNCIA', 'INOVA - DIRETOR TÉCNICO']);
  assert.equal(p.niveis, 3);
  assert.deepEqual(p.raizes.map(r => r.nos), [4, 1]);

  const ciclo = normalizar([
    { codEstrutura: 1, nome: 'A', codEstruturaPai: 2 },
    { codEstrutura: 2, nome: 'B', codEstruturaPai: 1 }
  ]);
  assert.equal(plano([{ estrutura: ciclo[0], tipos: ['Estrutura'] }], ciclo).nos.length, 2);

  const sobreposto = plano([{ estrutura: ARVORE[0], tipos: ['Estrutura'] }, { estrutura: ARVORE[1], tipos: ['Integrante'] }]);
  assert.equal(sobreposto.nos.length, 4);
  assert.deepEqual([...sobreposto.nos[1].tipos].sort(), ['Estrutura', 'Integrante']);
  assert.deepEqual([...sobreposto.nos[2].tipos].sort(), ['Estrutura', 'Integrante']);
  assert.deepEqual([...sobreposto.nos[3].tipos], ['Estrutura']);

  const fora = plano([{ estrutura: { codigo: '77', nome: 'FORA', codigoPai: null }, tipos: ['Estrutura'] }]);
  assert.equal(fora.nos.length, 1);
  assert.match(fora.avisos[0], /não consta na árvore completa/);
});

test('célula de CSV: aspas, quebras e proteção contra fórmula do Excel', () => {
  assert.equal(celulaCsv('a;b'), '"a;b"');
  assert.equal(celulaCsv('diz "oi"'), '"diz ""oi"""');
  assert.equal(celulaCsv('linha1\nlinha2'), '"linha1\nlinha2"');
  assert.equal(celulaCsv('=SOMA(A1)'), "'=SOMA(A1)");
  assert.equal(celulaCsv('@usuario'), "'@usuario");
  assert.equal(celulaCsv(null), '');
  assert.equal(celulaCsv('—'), '—');
  assert.equal(nomeDeArquivo('INOVA: OZ/1', { parcial: true, parte: 2, partes: 3 }), 'INOVA- OZ-1-parcial-parte-2.csv');
  assert.equal(nomeDeArquivo('', {}), 'estruturas-organizacionais.csv');
});

const TIPOS_COLUNA = ['Integrante', 'Serviço', 'Etapa', 'Entidade', 'Local'];
// Interpreta uma linha do CSV: caminho nas colunas Estrutura 1…N, as cinco colunas de dados lado a
// lado e o código da estrutura no final.
function interpretar(linha, niveis) {
  assert.equal(linha.length, niveis + 6);
  return {
    caminho: linha.slice(0, niveis).filter(Boolean),
    dados: Object.fromEntries(TIPOS_COLUNA.map((tipo, i) => [tipo, linha[niveis + i]])),
    codigoEstrutura: linha[niveis + 5]
  };
}
const cabecalhoEsperado = niveis => [
  ...Array.from({ length: niveis }, (_, i) => `Estrutura ${i + 1}`),
  'Integrantes', 'Serviços', 'Etapas', 'Entidades', 'Locais', 'Código da estrutura'
];

test('exporta uma linha por estrutura com os dados lado a lado, linhas extras só quando preciso', async () => {
  const chamadas = simular(async (consulta, codigo) => {
    await new Promise(r => setTimeout(r, Math.random() * 15)); // respostas fora de ordem
    if (consulta === 'PesquisarUsuariosPorEstrutura') {
      return codigo === '3' ? [usuario(10, 'ANA', 'SILVA'), usuario(11, 'BRUNO', ''), usuario(12, 'CARLA', 'DIAS')] : [];
    }
    if (consulta === 'ObterCatalogoEstrutura') {
      return codigo === '3' ? [
        catalogo(5, 'Credenciamento', 'VISTORIA DO LOCAL', 'EXECUTAR / '),
        catalogo(5, 'Credenciamento', 'VISTORIA DE INSTALAÇÃO', 'ADMINISTRAR / EXECUTAR / ')
      ] : [];
    }
    if (consulta === 'PesquisarEntidadePorEstrutura') {
      if (codigo === '2') return [entidade(7, 'Entidade "X"; Y', 'X')];
      return codigo === '3' ? [entidade(8, '', 'SÓ FANTASIA')] : [];
    }
    if (consulta === 'PesquisarLocalPorEstrutura') return codigo === '4' ? [{ codLocal: 8, nomeLocal: '=Local' }] : [];
    return [];
  });
  const eventos = [];
  const resultado = await mapearExportacao(sessao,
    plano([{ estrutura: ARVORE[0], tipos: todosTipos }]), { aoEvento: e => eventos.push(e) });
  assert.equal(resultado.avisos, 0);
  assert.deepEqual(resultado.semDados, []);
  assert.equal(resultado.partes.length, 1);
  const bytes = new Uint8Array(await resultado.partes[0].blob.arrayBuffer());
  assert.deepEqual([...bytes.slice(0, 3)], [0xEF, 0xBB, 0xBF], 'CSV com BOM UTF-8');
  assert.equal(resultado.partes[0].blob.type, 'text/csv;charset=utf-8');
  const linhas = await lerCsv(resultado.partes[0].blob);
  assert.equal(linhas.length, resultado.linhas + 1);
  assert.deepEqual(linhas[0], cabecalhoEsperado(3));
  const itens = linhas.slice(1).map(l => interpretar(l, 3));

  // INOVA OZ não tem nenhum dado: uma linha só, só com o caminho.
  assert.deepEqual(itens[0].caminho, ['INOVA OZ']);
  assert.ok(Object.values(itens[0].dados).every(v => v === ''));
  // PRESIDÊNCIA: só uma entidade (razaoSocial).
  assert.deepEqual(itens[1].caminho, ['INOVA OZ', 'INOVA - PRESIDÊNCIA']);
  assert.deepEqual(itens[1].dados, { Integrante: '', 'Serviço': '', Etapa: '', Entidade: 'Entidade "X"; Y', Local: '' });
  // DIRETOR TÉCNICO: 3 integrantes, 1 serviço, 2 etapas e 1 entidade lado a lado → 3 linhas (o maior tipo).
  const diretor = itens.slice(2, 5);
  assert.ok(diretor.every(i => i.caminho.join('|') === 'INOVA OZ|INOVA - PRESIDÊNCIA|INOVA - DIRETOR TÉCNICO'), 'caminho repetido');
  assert.deepEqual(diretor.map(i => i.dados), [
    { Integrante: 'ANA SILVA', 'Serviço': 'Credenciamento', Etapa: 'VISTORIA DO LOCAL · Serviço: Credenciamento · Tipo: EXECUTAR', Entidade: 'SÓ FANTASIA', Local: '' },
    { Integrante: 'BRUNO', 'Serviço': '', Etapa: 'VISTORIA DE INSTALAÇÃO · Serviço: Credenciamento · Tipo: ADMINISTRAR / EXECUTAR', Entidade: '', Local: '' },
    { Integrante: 'CARLA DIAS', 'Serviço': '', Etapa: '', Entidade: '', Local: '' }
  ]);
  // CONSELHO FISCAL: um local; o Excel não pode executar "=Local".
  assert.equal(itens.length, 6);
  assert.deepEqual(itens[5].dados.Local, "'=Local");
  assert.deepEqual(itens.map(i => i.codigoEstrutura), ['1', '2', '3', '3', '3', '4']);
  assert.deepEqual(resultado.contagens, { Estrutura: 4, Integrante: 3, 'Serviço': 1, Etapa: 2, Entidade: 2, Local: 1 });
  assert.equal(resultado.linhas, 6);
  // 4 estruturas × (integrantes, serviços, entidades, locais) = 16 consultas, nenhuma repetida.
  assert.equal(chamadas.length, 16);
  assert.ok(eventos.some(e => e.tipo === 'raiz' && e.nome === 'INOVA OZ' && e.contagens.Integrante === 3));
  assert.deepEqual(eventos.slice(-2).map(e => e.tipo), ['verificando', 'gerando']);
});

test('só consulta o que foi marcado e só mostra estrutura sem dados se Estruturas estiver marcado', async () => {
  const chamadas = simular(async () => [usuario(1, 'ANA', '')]);
  const resultado = await mapearExportacao(sessao, plano([
    { estrutura: ARVORE[0], tipos: ['Estrutura'] },
    { estrutura: ARVORE[4], tipos: ['Integrante'] }
  ]));
  assert.deepEqual(chamadas, [{ consulta: 'PesquisarUsuariosPorEstrutura', codigo: '9' }]);
  const linhas = await lerCsv(resultado.partes[0].blob);
  assert.equal(linhas.length, 1 + 4 + 1);
  assert.deepEqual(linhas.slice(1).map(l => interpretar(l, 3).dados.Integrante), ['', '', '', '', 'ANA']);

  // Sem o check Estruturas, só aparecem as estruturas que têm algum dado.
  simular(async (consulta, codigo) => (codigo === '3' ? [usuario(1, 'ANA', '')] : []));
  const so = await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Integrante'] }]));
  const linhasSo = await lerCsv(so.partes[0].blob);
  assert.equal(linhasSo.length, 2);
  assert.deepEqual(interpretar(linhasSo[1], 3).caminho, ['INOVA OZ', 'INOVA - PRESIDÊNCIA', 'INOVA - DIRETOR TÉCNICO']);
});

test('falha numa consulta vira aviso com o motivo, tenta de novo e não esconde os demais dados', async () => {
  let tentativas = 0;
  simular(async (consulta, codigo) => {
    if (consulta === 'PesquisarUsuariosPorEstrutura' && codigo === '2') {
      tentativas++;
      return falha(502, 'Falha interna do ACTO');
    }
    return consulta === 'PesquisarUsuariosPorEstrutura' ? [usuario(Number(codigo), 'PESSOA ' + codigo, '')] : [];
  });
  const mensagens = [];
  const resumos = [];
  const resultado = await mapearExportacao(sessao,
    plano([{ estrutura: ARVORE[0], tipos: ['Integrante'] }]),
    { esperaBase: 0, aoEvento: e => { if (e.tipo === 'aviso') mensagens.push(e.mensagem); if (e.tipo === 'raiz') resumos.push(e); } });
  assert.equal(tentativas, 3);
  assert.equal(resultado.avisos, 1);
  assert.deepEqual(resumos[0].semResposta, ['Integrante']);
  assert.equal(resumos[0].avisos, 1);
  assert.match(mensagens[0], /INOVA - PRESIDÊNCIA · Integrantes: Falha interna do ACTO/);
  const linhas = await lerCsv(resultado.partes[0].blob);
  assert.deepEqual(linhas.slice(1).map(l => interpretar(l, 3).dados.Integrante), ['PESSOA 1', 'PESSOA 3', 'PESSOA 4']);
});

test('falha de rede (sem status) é repetida; recusa 4xx do ACTO (422) não é', async () => {
  let rede = 0;
  globalThis.fetch = async () => { rede++; throw new TypeError('fetch failed'); };
  const mensagens = [];
  const so = await mapearExportacao(sessao, plano([{ estrutura: ARVORE[4], tipos: ['Integrante'] }]),
    { esperaBase: 0, aoEvento: e => e.tipo === 'aviso' && mensagens.push(e.mensagem) });
  assert.equal(rede, 3);
  assert.equal(so.avisos, 1);
  assert.match(mensagens[0], /Não foi possível conectar ao servidor/);

  let recusas = 0;
  simular(async () => { recusas++; return falha(422, 'O ACTO recusou'); });
  await mapearExportacao(sessao, plano([{ estrutura: ARVORE[4], tipos: ['Integrante'] }]), { esperaBase: 0 });
  assert.equal(recusas, 1);
});

test('erro 4xx não é repetido e consulta que nunca responde é ignorada nas demais estruturas', async () => {
  const muitas = normalizar(Array.from({ length: 12 }, (_, i) => ({ codEstrutura: i + 1, nome: 'E' + (i + 1), codEstruturaPai: i ? 1 : undefined })));
  const chamadas = simular(async consulta => (consulta === 'PesquisarLocalPorEstrutura'
    ? falha(422, 'não encontrado') : [usuario(1, 'ANA', '')]));
  const mensagens = [];
  const resultado = await mapearExportacao(sessao,
    plano([{ estrutura: muitas[0], tipos: ['Integrante', 'Local'] }], muitas),
    { esperaBase: 0, aoEvento: e => e.tipo === 'aviso' && mensagens.push(e.mensagem) });
  const locais = chamadas.filter(c => c.consulta === 'PesquisarLocalPorEstrutura').length;
  assert.ok(locais < 12, 'deveria desistir antes de consultar as 12 estruturas');
  assert.ok(locais >= 5);
  assert.ok(mensagens.some(m => /sem nenhuma resposta nas 5 primeiras estruturas/.test(m)));
  assert.ok(mensagens.some(m => /não foram consultadas porque a consulta está indisponível/.test(m)));
  assert.equal(resultado.contagens.Integrante, 12);
});

test('401 interrompe e sobe para a tela; cancelar não gera arquivo', async () => {
  simular(async () => falha(401, 'sessão expirada'));
  await assert.rejects(
    mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Integrante'] }]), { esperaBase: 0 }),
    erro => erro instanceof ErroHttp && erro.status === 401
  );
  simular(async () => []);
  assert.equal(await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Integrante'] }]), { cancelado: () => true }), null);

  const controller = new AbortController();
  controller.abort();
  assert.equal(await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Integrante'] }]), { signal: controller.signal }), null);
});

test('o andamento conta consultas e informa as que estão em andamento', async () => {
  simular(async () => { await new Promise(r => setTimeout(r, 5)); return []; });
  const eventos = [];
  await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Integrante', 'Serviço', 'Entidade'] }]),
    { aoEvento: e => e.tipo === 'progresso' && eventos.push(e) });
  const ultimo = eventos.at(-1);
  assert.equal(ultimo.consultasTotal, ultimo.total * 3);
  assert.equal(ultimo.consultas, ultimo.consultasTotal);
  assert.equal(ultimo.emAndamento, 0);
  assert.ok(eventos.some(e => e.emAndamento > 0 && e.consultas < e.consultasTotal));
  // Cada consulta concluída move o andamento, mesmo sem terminar a estrutura inteira.
  assert.ok(eventos.some(e => e.consultas > 0 && e.feitas < e.total));
});

test('avisa quando o ACTO não informa etapas, registros sem nome e quando nada é encontrado', async () => {
  simular(async consulta => (consulta === 'ObterCatalogoEstrutura'
    ? [{ codCatalogo: 1, catalogo: 'Só serviço' }, { codCatalogo: 2 }] : []));
  const mensagens = [];
  const resultado = await mapearExportacao(sessao,
    plano([{ estrutura: ARVORE[4], tipos: ['Serviço', 'Etapa'] }]), { aoEvento: e => e.tipo === 'aviso' && mensagens.push(e.mensagem) });
  assert.ok(mensagens.some(m => /1 registro\(s\) de Serviços e Etapas sem nome/.test(m)));
  assert.ok(mensagens.some(m => /não informou etapas/.test(m)));
  assert.equal(resultado.contagens['Serviço'], 1);
  // O ACTO devolveu serviços: o aviso próprio cobre a falta de etapas, sem duplicar em semDados.
  assert.deepEqual(resultado.semDados, []);

  simular(async () => []);
  const vazio = await mapearExportacao(sessao, plano([{ estrutura: ARVORE[4], tipos: ['Integrante'] }]));
  assert.equal(vazio.partes.length, 0);
  assert.equal(vazio.linhas, 0);
  assert.deepEqual(vazio.semDados, ['Integrante']);
});

test('tipo marcado que o ACTO responde vazio em todas as estruturas vai para semDados; falha não', async () => {
  simular(async (consulta, codigo) => {
    if (consulta === 'PesquisarUsuariosPorEstrutura') return [usuario(Number(codigo), 'PESSOA ' + codigo, '')];
    if (consulta === 'ObterCatalogoEstrutura') return [catalogo(1, 'Serviço', 'ETAPA', 'EXECUTAR / ')];
    return [];
  });
  const completo = await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: todosTipos }]));
  assert.deepEqual(completo.semDados, ['Entidade', 'Local']);
  assert.equal(completo.avisos, 0);
  // As cinco colunas de dados continuam no cabeçalho, mesmo vazias.
  const linhas = await lerCsv(completo.partes[0].blob);
  assert.deepEqual(linhas[0], cabecalhoEsperado(3));
  assert.ok(linhas.slice(1).every(l => !l[6] && !l[7]));
  // Integrante, serviço e etapa saem lado a lado na mesma linha.
  assert.ok(linhas.slice(1).every(l => l[3] && l[4] && l[5]));

  // Um tipo só: as outras colunas ficam no cabeçalho e o tipo escolhido não é "sem dados".
  const so = await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Integrante'] }]));
  assert.deepEqual(so.semDados, []);
  assert.deepEqual((await lerCsv(so.partes[0].blob))[0], cabecalhoEsperado(3));

  // Consulta que falhou é aviso (planilha parcial), nunca "sem dados".
  simular(async consulta => (consulta === 'PesquisarLocalPorEstrutura' ? falha(422, 'fora do ar') : []));
  const comFalha = await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Local'] }]), { esperaBase: 0 });
  assert.ok(comFalha.avisos > 0);
  assert.deepEqual(comFalha.semDados, []);

  // Só a estrutura: nunca é "sem dados" e sai uma linha por estrutura.
  const hierarquia = await mapearExportacao(sessao, plano([{ estrutura: ARVORE[0], tipos: ['Estrutura'] }]));
  assert.deepEqual(hierarquia.semDados, []);
  assert.equal(hierarquia.linhas, 4);
});

test('lê os campos reais do ACTO: serviço em catalogo, etapa, tipoDesc sem a barra final e entidade em razaoSocial', () => {
  const idDe = item => 'k:' + (item.codCatalogo ?? item.codContratoEntidade);
  const servicos = resumirRegistros('servicos', [
    catalogo(6903, 'Cadastro de carta de serviço', 'REDAÇÃO', 'ADMINISTRAR / EXECUTAR / '),
    catalogo(6903, 'Cadastro de carta de serviço', 'CADASTRO', 'EXECUTAR / '),
    catalogo(6903, 'Cadastro de carta de serviço', 'CADASTRO', 'EXECUTAR / '),
    catalogo(6833, 'Cadastro de unidade organizacional', 'CADASTRO', 'EXECUTAR')
  ], idDe);
  assert.equal(servicos.semNome, 0);
  assert.deepEqual(servicos.registros.map(r => [r.nome, r.etapa, r.tipo]), [
    ['Cadastro de carta de serviço', 'REDAÇÃO', 'ADMINISTRAR / EXECUTAR'],
    ['Cadastro de carta de serviço', 'CADASTRO', 'EXECUTAR'],
    ['Cadastro de unidade organizacional', 'CADASTRO', 'EXECUTAR']
  ]);
  const entidades = resumirRegistros('entidades', [
    entidade(1581, 'PREFEITURA DE OSASCO', 'PM OSASCO'),
    entidade(1582, '', 'SÓ FANTASIA'),
    entidade(1583, '', '')
  ], idDe);
  assert.deepEqual(entidades.registros.map(r => r.nome), ['PREFEITURA DE OSASCO', 'SÓ FANTASIA']);
  assert.equal(entidades.semNome, 1);
  assert.deepEqual(resumirRegistros('integrantes', [usuario(1, 'MARIA ALICE', 'ANTONIO')], () => 'k:1').registros.map(r => r.nome), ['MARIA ALICE ANTONIO']);
});

// ── Hierarquia ──
// Formato do endpoint Estrutura/PesquisarEstruturas (jsTree).
const no = (cod, pai, texto) => ({ id: `${cod}.${pai}`, parent: pai ? `${pai}.0` : '#', text: texto, li_attr: { raiz: '', codestrutura: String(cod), codestruturapai: String(pai), descricao: texto } });
const JSTREE = [ // em ordem decrescente de código, como o ACTO devolve
  no(12894, 12893, 'INOVA - DIRETOR TÉCNICO'), no(12893, 12891, 'INOVA - PRESIDÊNCIA'), no(12892, 12891, 'INOVA - ACIONISTA'),
  no(12700, 12691, 'IPMO - DIRETORIA'), no(12891, 0, 'INOVA OZ'), no(12691, 0, 'IPMO - INSTITUTO')
];

test('monta a hierarquia pelo endpoint real, com as irmãs em ordem crescente de código', async () => {
  limparCache();
  const chamadas = simular(async consulta => (consulta === 'PesquisarEstruturas' ? JSTREE : []));
  const arvore = await carregarArvoreExportacao(sessao, cliente, [{ codigo: '12891' }, { codigo: '12691' }]);
  assert.equal(arvore.origem, 'jstree');
  assert.deepEqual(chamadas, [{ consulta: 'PesquisarEstruturas', codigo: '12891' }]);
  assert.equal(arvore.estruturas.length, 6);
  assert.equal(arvore.estruturas.find(e => e.codigo === '12891').codigoPai, null);
  const a = criarArvore(arvore.estruturas);
  assert.equal(a.hierarquiaInformada, true);
  const inova = arvore.estruturas.find(e => e.codigo === '12891');
  assert.deepEqual(subarvore(a, inova).map(e => e.nome), ['INOVA OZ', 'INOVA - ACIONISTA', 'INOVA - PRESIDÊNCIA', 'INOVA - DIRETOR TÉCNICO']);
  assert.deepEqual(a.caminho(arvore.estruturas.find(e => e.codigo === '12894')), ['INOVA OZ', 'INOVA - PRESIDÊNCIA', 'INOVA - DIRETOR TÉCNICO']);
});

test('lê a árvore aninhada e ignora nós sem código, repetidos e ciclos', () => {
  const lista = lerTreeView([{ id: 1, parentId: 0, label: 'RAIZ', children: [
    { id: 2, parentId: 1, label: 'FILHA', children: [{ id: 3, parentId: 2, label: 'NETA', children: [] }] },
    { label: 'SEM CÓDIGO' }, { id: 2, label: 'REPETIDA' }
  ] }]);
  assert.deepEqual(lista.map(e => [e.codigo, e.codigoPai, e.nome]), [['1', null, 'RAIZ'], ['2', '1', 'FILHA'], ['3', '2', 'NETA']]);
  assert.deepEqual(lerJsTree([null, { text: 'sem li_attr' }, no(5, 0, 'A'), no(5, 0, 'A repetida')]).map(e => e.codigo), ['5']);
});

test('raiz que a lista não trouxe vem da árvore aninhada; sem nenhuma fonte, cai na lista plana', async () => {
  limparCache();
  const chamadas = simular(async (consulta, codigo) => {
    if (consulta === 'PesquisarEstruturas') return JSTREE.filter(n => n.li_attr.codestrutura !== '12691' && n.li_attr.codestrutura !== '12700');
    if (consulta === 'CarregarEstruturaTreeView' && codigo === '12691') return [{ id: 12691, parentId: 0, label: 'IPMO - INSTITUTO', children: [{ id: 12700, parentId: 12691, label: 'IPMO - DIRETORIA', children: [] }] }];
    return [];
  });
  const mista = await carregarArvoreExportacao(sessao, cliente, [{ codigo: '12891' }, { codigo: '12691' }]);
  assert.equal(mista.origem, 'jstree');
  assert.deepEqual(chamadas.map(c => c.consulta), ['PesquisarEstruturas', 'CarregarEstruturaTreeView']);
  assert.equal(criarArvore(mista.estruturas).caminho(mista.estruturas.find(e => e.codigo === '12700')).join(' › '), 'IPMO - INSTITUTO › IPMO - DIRETORIA');

  // As duas fontes de hierarquia falham: usa a lista plana dos totais (sem hierarquia) e registra o motivo.
  limparCache();
  simular(async consulta => (consulta === 'Pesquisar'
    ? [{ codEstrutura: 12891, nome: 'INOVA OZ' }, { codEstrutura: 12691, nome: 'IPMO' }]
    : falha(502, 'fora do ar')));
  const plana = await carregarArvoreExportacao(sessao, cliente, [{ codigo: '12891' }, { codigo: '12691' }]);
  assert.equal(plana.origem, 'plana');
  assert.equal(criarArvore(plana.estruturas).hierarquiaInformada, false);
  assert.ok(plana.avisos.some(a => /PesquisarEstruturas: fora do ar/.test(a)));
});

test('sem nenhuma fonte a árvore falha com o motivo, e 401 sobe para a tela', async () => {
  limparCache();
  simular(async () => falha(502, 'fora do ar'));
  await assert.rejects(carregarArvoreExportacao(sessao, cliente, [{ codigo: '1' }]), /fora do ar/);
  limparCache();
  simular(async () => falha(401, 'sessão expirada'));
  await assert.rejects(carregarArvoreExportacao(sessao, cliente, [{ codigo: '1' }]), erro => erro instanceof ErroHttp && erro.status === 401);
  assert.deepEqual((await carregarArvoreExportacao(sessao, cliente, [])).estruturas, []);
});

test('suporta mais de 40 mil registros e divide em partes quando passa do limite', async () => {
  const total = 500;
  const grande = normalizar(Array.from({ length: total }, (_, i) => ({ codEstrutura: i + 1, nome: 'ESTRUTURA ' + (i + 1), codEstruturaPai: i ? 1 : undefined })));
  simular(async (consulta, codigo) => (consulta === 'PesquisarUsuariosPorEstrutura'
    ? Array.from({ length: 100 }, (_, n) => usuario(Number(codigo) * 1000 + n, `PESSOA ${codigo}-${n}`, '')) : []));

  const resultado = await mapearExportacao(sessao, plano([{ estrutura: grande[0], tipos: ['Estrutura', 'Integrante'] }], grande));
  assert.equal(resultado.avisos, 0);
  assert.equal(resultado.contagens.Integrante, 50000);
  assert.equal(resultado.contagens.Estrutura, 500);
  // Uma linha por estrutura: os 100 integrantes de cada uma ocupam 100 linhas (a primeira é a da estrutura).
  assert.equal(resultado.linhas, 50000);
  const linhas = await lerCsv(resultado.partes[0].blob);
  assert.equal(linhas.length, 50001);
  assert.deepEqual(linhas[0], cabecalhoEsperado(2));
  const integrantes = linhas.slice(1).map(l => interpretar(l, 2).dados.Integrante);
  assert.equal(new Set(integrantes).size, 50000);

  const dividido = await mapearExportacao(sessao,
    plano([{ estrutura: grande[0], tipos: ['Integrante'] }], grande), { limiteLinhas: 20000 });
  assert.deepEqual(dividido.partes.map(p => p.linhas), [20000, 20000, 10000]);
  for (const parte of dividido.partes) {
    const lidas = await lerCsv(parte.blob);
    assert.equal(lidas.length, parte.linhas + 1);
    assert.equal(lidas[0][0], 'Estrutura 1');
  }
});
