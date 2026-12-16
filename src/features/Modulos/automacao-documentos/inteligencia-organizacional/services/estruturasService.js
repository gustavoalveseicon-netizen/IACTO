import { ErroHttp, actoGet } from './actoEstruturas.js';
import { extrairArray, normalizarLista } from '../lib/estruturas.js';
import { resumirRegistros } from '../lib/vinculos.js';

// Lista de estruturas e totais, sempre consultados ao vivo no ACTO pela conta do usuário.

// A lista mostra só as estruturas PAI. Sem alternativa de propósito: se este endpoint falhar,
// a tela mostra o erro em vez de cair na lista completa.
const ENDPOINT_LISTA = '/api/Estrutura/PesquisarEstruturasPai';

// Todas as estruturas do cliente, de todos os níveis. Usado nos totais do topo e na pesquisa de vínculos.
const ENDPOINT_TODAS = '/api/Estrutura/Pesquisar?estrutura=';

// `ids` = campos tentados, em ordem, para tirar repetidos nos totais.
const q = cod => '?codEstrutura=' + encodeURIComponent(cod);
export const TIPOS = {
  integrantes: { caminho: cod => '/api/Estrutura/PesquisarUsuariosPorEstrutura' + q(cod), ids: ['codUsuario', 'idUsuario', 'codPessoa', 'id', 'codigo', 'login', 'email'] },
  servicos: { caminho: cod => '/api/Estrutura/ObterCatalogoEstrutura' + q(cod), ids: ['codServico', 'codCatalogo', 'codFluxo', 'id', 'codigo'] },
  entidades: { caminho: cod => '/api/EstruturaContratoEntidade/PesquisarEntidadePorEstrutura' + q(cod), ids: ['codEntidade', 'codEntidadeNegocio', 'codContratoEntidade', 'id', 'codigo'] }
};

// `locais` fica fora de TIPOS de propósito: os cards do topo não contam locais.
export const DEFINICOES = {
  ...TIPOS,
  locais: { caminho: cod => '/api/EstruturaLocal/PesquisarLocalPorEstrutura' + q(cod), ids: ['codLocal', 'idLocal', 'codEstruturaLocal', 'id', 'codigo'] }
};

const VALIDADE_MS = 10 * 60 * 1000;
const PARALELO = 5;
// Consulta que falha nas N primeiras estruturas sem nenhum acerto é tratada como indisponível no
// ambiente: evita milhares de chamadas que só vão falhar.
export const FALHAS_PARA_DESISTIR = 5;

const cacheLista = new Map();       // escopo → { itens, origem, em }
const cacheTodas = new Map();       // escopo → { itens, em }
const cacheIds = new Map();         // escopo|tipo|codigo → promessa do resultado | null
const cacheTotais = new Map();      // escopo → resultado final de calcularTotais

function escopo(sessao, cliente) {
  return (sessao.ambiente || 'acto') + '|' + (cliente.id || cliente.valor);
}

export function limparCache() {
  cacheLista.clear();
  cacheTodas.clear();
  cacheIds.clear();
  cacheTotais.clear();
}

// Força nova consulta ao ACTO só para a pesquisa de vínculos do cliente ativo.
export function limparCacheVinculos(sessao, cliente) {
  const chave = escopo(sessao, cliente);
  cacheTodas.delete(chave);
  for (const entrada of [...cacheIds.keys()]) {
    if (entrada.startsWith(chave + '|')) cacheIds.delete(entrada);
  }
}

export async function listarEstruturas(sessao, cliente, { forcar = false } = {}) {
  const chave = escopo(sessao, cliente);
  const guardado = cacheLista.get(chave);
  if (!forcar && guardado && Date.now() - guardado.em < VALIDADE_MS) return guardado;
  const itens = normalizarLista(extrairArray(await actoGet(sessao, ENDPOINT_LISTA)));
  const r = { itens, origem: ENDPOINT_LISTA, em: Date.now() };
  cacheLista.set(chave, r);
  return r;
}

export async function listarTodas(sessao, cliente, { forcar = false } = {}) {
  const chave = escopo(sessao, cliente);
  const guardado = cacheTodas.get(chave);
  if (!forcar && guardado && Date.now() - guardado.em < VALIDADE_MS) return guardado.itens;
  const itens = normalizarLista(extrairArray(await actoGet(sessao, ENDPOINT_TODAS)));
  cacheTodas.set(chave, { itens, em: Date.now() });
  return itens;
}

// Identificador de cada item, para não contar a mesma pessoa/serviço duas vezes.
// Item sem nenhum campo de ID conhecido entra pelo conteúdo inteiro.
export function idDoItem(item, campos) {
  if (item == null || typeof item !== 'object') return 'v:' + String(item);
  for (const c of campos) {
    const v = item[c];
    if (v != null && v !== '') return 'k:' + String(v);
  }
  return 'j:' + JSON.stringify(item);
}

// IDs dos itens de um tipo dentro de UMA estrutura. null = não foi possível obter.
// O cache guarda a promessa: a mesma consulta pedida duas vezes ao mesmo tempo vira uma chamada só.
export function coletarIds(sessao, cliente, tipo, codigo) {
  const chave = escopo(sessao, cliente) + '|' + tipo + '|' + codigo;
  if (cacheIds.has(chave)) return cacheIds.get(chave);
  const def = DEFINICOES[tipo];
  const promessa = actoGet(sessao, def.caminho(codigo))
    .then(dados => {
      const itens = extrairArray(dados);
      const resultado = { ids: [...new Set(itens.map(i => idDoItem(i, def.ids)))] };
      Object.assign(resultado, resumirRegistros(tipo, itens, item => idDoItem(item, def.ids)));
      if (tipo === 'integrantes') {
        const agentes = new Set();
        let comEmail = 0, semCampoEmail = 0;
        for (const item of itens) {
          const campo = item && typeof item === 'object'
            ? Object.keys(item).find(c => c.toLowerCase() === 'email')
            : undefined;
          if (campo === undefined) { semCampoEmail++; continue; }
          comEmail++;
          const email = item[campo];
          if (typeof email === 'string' && /^[^@\s]+@(?:[^.@\s]+\.)*sp\.gov\.br$/i.test(email.trim())) {
            agentes.add(idDoItem(item, def.ids));
          }
        }
        resultado.agentes = [...agentes];
        resultado.comEmail = comEmail;
        resultado.semCampoEmail = semCampoEmail;
      }
      return resultado;
    })
    .catch(e => {
      if (e instanceof ErroHttp && e.status === 401) { cacheIds.delete(chave); throw e; }
      return null;
    });
  cacheIds.set(chave, promessa);
  return promessa;
}

export async function emParalelo(tarefas, cancelado = () => false) {
  let indice = 0;
  const trabalhador = async () => {
    while (indice < tarefas.length && !cancelado()) await tarefas[indice++]();
  };
  await Promise.all(Array.from({ length: Math.min(PARALELO, tarefas.length) }, trabalhador));
}

// Conta integrantes e serviços SÓ das linhas visíveis, até 5 em paralelo.
// Devolve true se alguma contagem ficou sem resposta (dado parcial).
export async function contarLinhas(sessao, cliente, linhas, aoAtualizar, cancelado = () => false) {
  const tarefas = linhas.filter(l => l.codigo != null).map(linha => async () => {
    const integ = await coletarIds(sessao, cliente, 'integrantes', linha.codigo);
    if (cancelado()) return;
    const serv = await coletarIds(sessao, cliente, 'servicos', linha.codigo);
    if (cancelado()) return;
    linha.integrantes = integ ? integ.ids.length : null;
    linha.servicos = serv ? serv.ids.length : null;
    aoAtualizar(linha);
  });
  await emParalelo(tarefas, cancelado);
  return linhas.some(l => l.codigo == null || l.integrantes == null || l.servicos == null);
}

// Totais do topo sobre a árvore inteira (pai, filhas, netas…), sem repetir por ID.
// Roda em segundo plano e chama `aoProgresso` a cada estrutura concluída.
// `cancelado()` interrompe (troca de cliente, sair). 401 sobe para a tela.
export async function calcularTotais(sessao, cliente, { aoProgresso, cancelado = () => false } = {}) {
  const chave = escopo(sessao, cliente);
  const guardado = cacheTotais.get(chave);
  if (guardado && Date.now() - guardado.em < VALIDADE_MS) { aoProgresso(guardado); return guardado; }

  const todas = await listarTodas(sessao, cliente);
  const comCodigo = todas.filter(e => e.codigo != null);
  const conjuntos = {}, situacao = {};
  for (const tipo of Object.keys(TIPOS)) {
    conjuntos[tipo] = new Set();
    situacao[tipo] = { ok: 0, falhas: 0, desistiu: false };
  }
  const agentes = new Set();
  let comEmail = 0, semCampoEmail = 0;

  const retrato = feitas => {
    const totais = {};
    for (const tipo of Object.keys(TIPOS)) {
      const s = situacao[tipo];
      const indisponivel = s.desistiu || (feitas === comCodigo.length && s.ok === 0 && s.falhas > 0);
      totais[tipo] = {
        valor: indisponivel ? null : conjuntos[tipo].size,
        indisponivel,
        parcial: s.falhas > 0 || feitas < comCodigo.length
      };
    }
    const integrantes = totais.integrantes;
    const emailIndisponivel = semCampoEmail > 0 && comEmail === 0;
    totais.agentesPublicos = {
      valor: integrantes.indisponivel || emailIndisponivel ? null : agentes.size,
      indisponivel: integrantes.indisponivel || emailIndisponivel,
      parcial: integrantes.parcial || semCampoEmail > 0,
      emailIndisponivel
    };
    return {
      estruturas: todas.length,
      semCodigo: todas.length - comCodigo.length,
      feitas, total: comCodigo.length,
      calculando: feitas < comCodigo.length,
      totais, em: Date.now()
    };
  };

  let feitas = 0;
  aoProgresso(retrato(0));
  const tarefas = comCodigo.map(e => async () => {
    for (const tipo of Object.keys(TIPOS)) {
      const s = situacao[tipo];
      if (s.desistiu || cancelado()) continue;
      const ids = await coletarIds(sessao, cliente, tipo, e.codigo);
      if (cancelado()) return;
      if (ids) {
        s.ok++;
        ids.ids.forEach(id => conjuntos[tipo].add(id));
        if (tipo === 'integrantes') {
          ids.agentes.forEach(id => agentes.add(id));
          comEmail += ids.comEmail;
          semCampoEmail += ids.semCampoEmail;
        }
      }
      else {
        s.falhas++;
        if (s.ok === 0 && s.falhas >= FALHAS_PARA_DESISTIR) s.desistiu = true;
      }
    }
    feitas++;
    if (!cancelado()) aoProgresso(retrato(feitas));
  });
  await emParalelo(tarefas, cancelado);
  if (cancelado()) return null;

  const final = retrato(comCodigo.length);
  cacheTotais.set(chave, final);
  aoProgresso(final);
  return final;
}
