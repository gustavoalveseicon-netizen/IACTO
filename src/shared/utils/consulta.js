// Regras puras da aba "Acompanhamento de OSs": montam a consulta ao ACTO e
// transformam a resposta em números. Sem DOM e sem rede, para poderem ser testadas.
// As linhas individuais são tratadas separadamente no serviço de acompanhamento.

const SERIE_MAX = 16;
export const TAMANHO_PAGINA = 10;

export function normalizarTexto(texto) {
  return String(texto == null ? '' : texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

// Mesma consulta que a tela "Acompanhar solicitações" do ACTO faz para um serviço:
// OSs em aberto, sem ordenação (a ordenação deixa a resposta muito mais lenta).
export function corpoConsulta(codCatalogo, pagina = 0) {
  const cod = Number(codCatalogo);
  return {
    seqFluxo: 0,
    codStatus: -1,
    atrasado: false,
    todasAtividades: 1,
    catalogoAtivo: 1,
    router: 'root.operacao.acompanhamento',
    solicitacoesTerceiros: 0,
    CodCatalogos: [cod],
    CodCatalogosTodos: [cod],
    filtroEtapas: [],
    tamanhoPagina: TAMANHO_PAGINA,
    paginaAtual: pagina,
    campoFiltro: [{ campo: '', col: '' }],
    Id: 0
  };
}

export function extrairDados(resposta) {
  if (!resposta || typeof resposta !== 'object') throw new Error('O ACTO não devolveu os totais das OSs.');
  if (resposta.result === false) throw new Error(resposta.message || 'O ACTO recusou a consulta.');
  const dados = resposta.data;
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('O ACTO não devolveu os totais das OSs.');
  return dados;
}

const verdadeiro = v => v === true || v === 1 || v === '1' || String(v).toLowerCase() === 'true';
const doServico = (item, cod) => item && (item.codCatalogo == null || Number(item.codCatalogo) === cod);
const inteiro = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : 0);

// Falha ou resposta incompleta nunca vira zero: sem `totalRegistros` numérico é erro.
export function resumirTotais(resposta, codCatalogo) {
  const dados = extrairDados(resposta);
  const cod = Number(codCatalogo);
  const total = dados.totalRegistros;
  if (total === null || total === undefined || total === '' || !Number.isFinite(Number(total))) {
    throw new Error('O ACTO não informou o total de OSs abertas.');
  }
  const abertas = inteiro(total);

  let emAtendimento = 0;
  let pendentes = 0;
  let atrasadas = 0;
  let somaStatus = 0;
  for (const item of Array.isArray(dados.totaisStatus) ? dados.totaisStatus : []) {
    if (!doServico(item, cod)) continue;
    const quantidade = inteiro(item.total);
    somaStatus += quantidade;
    const status = normalizarTexto(item.status);
    if (status === 'em atendimento') emAtendimento += quantidade;
    else if (status === 'pendente') pendentes += quantidade;
    if (verdadeiro(item.atrasado)) atrasadas += quantidade;
  }

  const etapas = (Array.isArray(dados.totaisEtapas) ? dados.totaisEtapas : [])
    .filter(item => doServico(item, cod) && Number.isFinite(Number(item.codEtapa)))
    .map(item => ({ codEtapa: Number(item.codEtapa), quantidade: inteiro(item.quantidade) }));

  return {
    abertas,
    emAtendimento,
    pendentes,
    outros: Math.max(0, abertas - emAtendimento - pendentes),
    atrasadas: Math.min(atrasadas, abertas),
    // Totais por status que não fecham com o total geral indicam resposta parcial.
    conferem: somaStatus === abertas,
    etapas
  };
}

// CarregarCatalogosEtapa: lista de serviços com as etapas de cada um.
// Devolve [{ codEtapa, nome }] na ordem do fluxo.
export function etapasDoServico(resposta, codCatalogo) {
  const lista = resposta && Array.isArray(resposta.data) ? resposta.data : (Array.isArray(resposta) ? resposta : null);
  if (!lista) throw new Error('O ACTO não devolveu as etapas do serviço.');
  const servico = lista.find(item => Number(item && item.codCatalogo) === Number(codCatalogo));
  if (!servico || !Array.isArray(servico.etapa)) return [];
  return servico.etapa
    .filter(e => e && Number.isFinite(Number(e.codEtapa)))
    .map(e => ({ codEtapa: Number(e.codEtapa), nome: String(e.nome || '').trim() || 'Etapa ' + e.codEtapa }));
}

// Une as quantidades por etapa com o nome de cada uma. Etapas do fluxo sem OS
// aparecem com 0; etapas sem nome conhecido aparecem como "Etapa <código>".
export function etapasComQuantidade(totaisEtapas, nomes) {
  const quantidades = new Map();
  for (const e of totaisEtapas) quantidades.set(e.codEtapa, (quantidades.get(e.codEtapa) || 0) + e.quantidade);
  const linhas = nomes.map(n => ({ codEtapa: n.codEtapa, nome: n.nome, quantidade: quantidades.get(n.codEtapa) || 0 }));
  const conhecidas = new Set(nomes.map(n => n.codEtapa));
  for (const [codEtapa, quantidade] of quantidades) {
    if (!conhecidas.has(codEtapa)) linhas.push({ codEtapa, nome: 'Etapa ' + codEtapa, quantidade });
  }
  return linhas;
}

// Quantidade de OSs por etapa em uma leitura: { codEtapa: quantidade }. O ACTO só lista as etapas
// que têm OS; etapa que não aparece tem 0 naquela leitura.
export function quantidadesPorEtapa(lista) {
  const quantidades = {};
  for (const e of lista) quantidades[e.codEtapa] = (quantidades[e.codEtapa] || 0) + e.quantidade;
  return quantidades;
}

export const valorDaEtapa = (ponto, codEtapa) => (ponto.etapas && ponto.etapas[codEtapa]) || 0;

// Quantas etapas cabem no gráfico ao mesmo tempo, além da linha das OSs abertas.
export const MAX_ETAPAS_NO_GRAFICO = 4;

// Liga ou desliga uma etapa do gráfico. Passando do limite, mantém como estava e avisa.
export function alternarEtapa(selecionadas, codEtapa, max = MAX_ETAPAS_NO_GRAFICO) {
  if (selecionadas.includes(codEtapa)) return { selecionadas: selecionadas.filter(c => c !== codEtapa), limite: false };
  if (selecionadas.length >= max) return { selecionadas, limite: true };
  return { selecionadas: [...selecionadas, codEtapa], limite: false };
}

// Série da sessão: um ponto por minuto, com o último valor lido naquele minuto.
export function registrarNaSerie(serie, abertas, agora = new Date(), etapas = {}) {
  const minuto = new Date(agora);
  minuto.setSeconds(0, 0);
  const ultimo = serie[serie.length - 1];
  if (ultimo && ultimo.tempo.getTime() === minuto.getTime()) {
    ultimo.abertas = abertas;
    ultimo.etapas = etapas;
  } else {
    serie.push({ tempo: minuto, abertas, etapas });
    while (serie.length > SERIE_MAX) serie.shift();
  }
  return serie;
}

// Escala do gráfico com valores inteiros e linhas de grade igualmente espaçadas.
export function escalaCurva(valores) {
  const minimo = Math.min(...valores);
  const maximo = Math.max(...valores);
  const folga = Math.max(1, Math.ceil((maximo - minimo) / 4));
  const inicio = Math.max(0, minimo - folga);
  let fim = maximo + folga;
  const marcas = Math.min(4, Math.max(1, fim - inicio));
  fim = inicio + Math.ceil((fim - inicio) / marcas) * marcas;
  return { inicio, fim, marcas };
}

export function variacao(atual, base) {
  if (base === null || base === undefined) return null;
  return atual - base;
}
