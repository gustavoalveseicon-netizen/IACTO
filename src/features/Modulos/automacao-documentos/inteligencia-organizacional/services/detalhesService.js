import { ErroHttp, actoGet } from './actoEstruturas.js';
import { DEFINICOES } from './estruturasService.js';
import { extrairArray } from '../lib/estruturas.js';
import { LEITORES, lerArvore } from '../lib/detalhesActo.js';

// Tela 2 · consultas ao ACTO pela sessão do próprio usuário. Só leitura (GET).
// Não usa a carga da Tela 1. Falha vira erro explícito: nunca uma lista vazia.

const TENTATIVAS = 2;               // repetições após a primeira, só para falha transitória
const ARVORE = '/api/Estrutura/CarregarEstruturaTreeView?codEstrutura=';

export const CONSULTAS = ['integrantes', 'servicos', 'locais', 'entidades'];

const configuracao = { esperaBase: 500 };
export function configurarRepeticao({ esperaBase }) { configuracao.esperaBase = esperaBase; }

// A estrutura não tem mais árvore no ACTO (por exemplo, depois de excluída). Diferente de uma falha de leitura.
export class ArvoreInexistente extends Error {
  constructor() { super('o ACTO não devolveu a árvore desta estrutura'); }
}

const esperar = ms => new Promise(resolver => setTimeout(resolver, ms));

// Rede, tempo esgotado, 429 e 5xx valem uma nova tentativa; 401 e demais 4xx (inclusive a recusa 422) não.
function transitoria(erro) {
  if (erro && erro.name === 'AbortError') return false;
  if (erro instanceof ErroHttp) return erro.status == null || erro.status >= 500 || erro.status === 429 || erro.status === 408;
  return true;
}

async function comRepeticao(acao) {
  for (let tentativa = 0; ; tentativa++) {
    try {
      return await acao();
    } catch (erro) {
      if (!transitoria(erro) || tentativa >= TENTATIVAS) throw erro;
      await esperar(configuracao.esperaBase * 2 ** tentativa);
    }
  }
}

// Resposta de erro entregue como 200 não vira "lista vazia".
function itensDe(dados) {
  const itens = extrairArray(dados);
  if (!itens.length && dados && typeof dados === 'object' && !Array.isArray(dados)
    && (typeof dados.error === 'string' || typeof dados.erro === 'string')) {
    throw new Error(dados.error || dados.erro);
  }
  return itens;
}

// Árvore da estrutura aberta (ela e todas as subordinadas), com descrição e grupo de trabalho.
export async function carregarArvore(sessao, codigo) {
  const dados = await comRepeticao(async () => {
    const resposta = await actoGet(sessao, ARVORE + encodeURIComponent(codigo));
    itensDe(resposta);
    return resposta;
  });
  const arvore = lerArvore(dados, codigo);
  if (!arvore) throw new ArvoreInexistente();
  return arvore;
}

// Uma consulta de UM tipo em UMA estrutura. A promessa fica guardada: pedir de novo a mesma
// estrutura (voltar a clicar nela) não repete a chamada; falha sai do cache para poder tentar de novo.
const cache = new Map();

export function carregarVinculos(sessao, codigo, consulta, { forcar = false } = {}) {
  const chave = consulta + '|' + codigo;
  if (forcar) cache.delete(chave);
  if (cache.has(chave)) return cache.get(chave);
  const promessa = comRepeticao(async () => {
    const itens = itensDe(await actoGet(sessao, DEFINICOES[consulta].caminho(codigo)));
    return LEITORES[consulta](itens);
  });
  cache.set(chave, promessa);
  promessa.catch(() => { if (cache.get(chave) === promessa) cache.delete(chave); });
  return promessa;
}

export function limparCacheDetalhes() {
  cache.clear();
}
