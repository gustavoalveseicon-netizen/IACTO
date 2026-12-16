import { ErroActo } from '../acto.js';

// Proxy restrito do módulo Inteligência Organizacional: somente pares método + caminho
// usados pelas telas. Não existe encaminhamento genérico para o ACTO.
const PERMITIDOS = new Map(Object.entries({
  GET: [
    '/api/Estrutura/PesquisarEstruturasPai',
    '/api/Estrutura/Pesquisar',
    '/api/Estrutura/PesquisarEstruturas',
    '/api/Estrutura/CarregarEstruturaTreeView',
    '/api/Estrutura/PesquisarUsuariosPorEstrutura',
    '/api/Estrutura/PesquisarUsuarios',
    '/api/Estrutura/ObterCatalogoEstrutura',
    '/api/EstruturaContratoEntidade/PesquisarEntidadePorEstrutura',
    '/api/EstruturaLocal/PesquisarLocalPorEstrutura',
    '/api/Local/Pesquisar',
    '/api/Entidade/PesquisarFiltro',
  ],
  POST: [
    '/api/Estrutura/Validar',
    '/api/Estrutura/Renomear',
    '/api/Estrutura/AtualizarGrupoTrabalho',
    '/api/Estrutura/AlterarHabDistrib',
    '/api/Estrutura/InserirUsuarioEstrutura',
    '/api/EstruturaLocal/Inserir',
    '/api/EstruturaLocal/RemoverLocalEstrutura',
    '/api/EstruturaContratoEntidade/Inserir',
    '/api/EstruturaContratoEntidade/RemoverEntidade',
  ],
  PUT: ['/api/Estrutura/Atualizar'],
  DELETE: ['/api/Estrutura/Excluir', '/api/Estrutura/RemoverUsuarioEstrutura'],
}).map(([metodo, caminhos]) => [metodo, new Set(caminhos)]));

const CHAVE_CONSULTA = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const MAX_CHAVES = 40;
const MAX_VALOR = 500;

export function montarPedido({ metodo, caminho, consulta, corpo }) {
  if (typeof metodo !== 'string' || typeof caminho !== 'string' || !PERMITIDOS.get(metodo)?.has(caminho)) {
    throw new ErroActo('Operação não permitida neste módulo.', 403);
  }
  const params = new URLSearchParams();
  if (consulta !== undefined && consulta !== null) {
    if (typeof consulta !== 'object' || Array.isArray(consulta) || Object.keys(consulta).length > MAX_CHAVES) {
      throw new ErroActo('Parâmetros da consulta inválidos.', 400);
    }
    for (const [chave, valor] of Object.entries(consulta)) {
      const escalar = valor === null || ['string', 'number', 'boolean'].includes(typeof valor);
      if (!CHAVE_CONSULTA.test(chave) || !escalar || String(valor ?? '').length > MAX_VALOR) {
        throw new ErroActo('Parâmetros da consulta inválidos.', 400);
      }
      if (valor !== null) params.append(chave, String(valor));
    }
  }
  const texto = params.toString();
  const temCorpo = metodo !== 'GET' && corpo !== undefined && corpo !== null;
  return { caminho: caminho + (texto ? `?${texto}` : ''), metodo, corpo: temCorpo ? corpo : undefined };
}

export async function tratarProxyActo({ req, res, url, sessao, acto, lerJson, enviar }) {
  if (req.method !== 'POST' || url.pathname !== '/api/inteligencia/acto') return false;
  const pedido = montarPedido(await lerJson(req));
  const controller = new AbortController();
  res.once('close', () => { if (!res.writableEnded) controller.abort(); });
  const resposta = await acto.consultar(sessao, pedido.caminho, pedido.metodo, pedido.corpo, controller.signal);
  enviar(res, 200, resposta);
  return true;
}
