import { ErroActo, lerNoActo } from '../acto.js';
import { normalizarCatalogoServico } from '../acoesLote/operacoes.js';

export const CAMINHO_CONSULTA = '/api/Solicitacao/PesquisarAcompanhamentoSolicitacoesCatalogo';
export const LIMITE_PAINEL = 9999;
const campoPermitido = chave => !/senha|password|token|secret|hash|credenc/i.test(chave) &&
  !['__proto__', 'prototype', 'constructor'].includes(chave);

export function validarCatalogos(codigos, limite = 1000) {
  if (!Array.isArray(codigos) || !codigos.length || codigos.length > limite ||
      codigos.some(c => !Number.isSafeInteger(c) || c <= 0)) {
    throw new ErroActo(`Selecione de 1 a ${limite} serviços com códigos válidos.`, 400);
  }
  return [...new Set(codigos)];
}

export function corpoPainel(codCatalogos, todos) {
  const lote = validarCatalogos(codCatalogos, 3);
  const selecionados = validarCatalogos(todos);
  if (lote.some(c => !selecionados.includes(c))) throw new ErroActo('Lote fora da seleção de serviços.', 400);
  return { seqFluxo: 0, codStatus: -1, atrasado: false, todasAtividades: 1, catalogoAtivo: 1,
    router: 'root.operacao.acompanhamento', solicitacoesTerceiros: 0,
    CodCatalogos: lote, CodCatalogosTodos: selecionados, filtroEtapas: [],
    tamanhoPagina: LIMITE_PAINEL, paginaAtual: 0, campoFiltro: [{ campo: '', col: '' }], Id: 0 };
}

function limparValor(valor, profundidade = 0) {
  if (valor == null || ['string', 'number', 'boolean'].includes(typeof valor)) return valor;
  if (profundidade >= 4) return '[Objeto extenso]';
  if (Array.isArray(valor)) return valor.slice(0, 100).map(v => limparValor(v, profundidade + 1));
  return Object.fromEntries(Object.entries(valor).filter(([chave]) => campoPermitido(chave))
    .map(([chave, v]) => [chave, limparValor(v, profundidade + 1)]));
}

export function extrairPainel(resposta) {
  if (resposta?.result !== true) throw new ErroActo('O ACTO não confirmou a consulta do painel.');
  const dados = resposta.data;
  const linhas = Array.isArray(dados) ? dados : dados?.solicitacoes;
  if (!Array.isArray(linhas)) throw new ErroActo('O ACTO não devolveu a lista de solicitações.');
  if (dados?.colunas != null && !Array.isArray(dados.colunas)) throw new ErroActo('Colunas do painel em formato inválido.');
  const solicitacoes = linhas.map(os => {
    if (!os || typeof os !== 'object' || Array.isArray(os) ||
        !['string', 'number'].includes(typeof os.seqFluxo) || !String(os.seqFluxo).trim()) {
      throw new ErroActo('O ACTO retornou uma solicitação sem identificação válida.');
    }
    return limparValor(os);
  });
  const informado = dados?.totalRegistros;
  if (informado != null && (!['string', 'number'].includes(typeof informado) || !String(informado).trim() ||
      !Number.isSafeInteger(Number(informado)) || Number(informado) < 0)) {
    throw new ErroActo('O ACTO retornou um total de solicitações inválido.');
  }
  const totalRegistros = informado == null ? null : Number(informado);
  const parcial = solicitacoes.length >= LIMITE_PAINEL || (totalRegistros != null && totalRegistros > solicitacoes.length);
  const colunas = (dados?.colunas || []).filter(c => c && typeof c.col === 'string' && c.col && campoPermitido(c.col))
    .map(c => ({ col: c.col, tit: typeof c.tit === 'string' ? c.tit.replace(/\s*:\s*$/, '').trim() : c.col }));
  return { solicitacoes, colunas, totalRegistros, parcial };
}

export async function consultarPainel(acto, sessao, codCatalogos, todos, signal) {
  const corpo = corpoPainel(codCatalogos, todos);
  const resposta = await lerNoActo(acto, sessao, CAMINHO_CONSULTA, 'POST', corpo, signal);
  return extrairPainel(resposta);
}

export async function servicosPainel(acto, sessao, signal) {
  const resposta = await lerNoActo(acto, sessao, '/api/Catalogo/ObterCatalogoServico', 'GET', undefined, signal);
  if (resposta?.result !== true || !Array.isArray(resposta.data)) throw new ErroActo('O ACTO não devolveu o catálogo de serviços.');
  return { servicos: normalizarCatalogoServico(resposta.data) };
}
