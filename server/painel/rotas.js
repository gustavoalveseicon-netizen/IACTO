import { ErroActo } from '../acto.js';
import { donoDaSessao } from '../acoesLote/rotinas.js';
import { consultarPainel, servicosPainel } from './consulta.js';
import { criarAlertas } from './alertas.js';

export function criarPainel({ acto, ...opcoes } = {}) {
  const alertas = criarAlertas({ acto, ...opcoes });
  async function tratar({ req, res, url, sessao, lerJson, enviar }) {
    if (!sessao.clientId) throw new ErroActo('Selecione um cliente para acessar o painel.', 400);
    const owner = donoDaSessao(sessao);
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    if (req.method === 'GET' && url.pathname === '/api/painel/servicos') {
      return enviar(res, 200, await servicosPainel(acto, sessao, controller.signal));
    }
    if (req.method === 'POST' && url.pathname === '/api/painel/consultar') {
      const { codCatalogos, todos } = await lerJson(req);
      return enviar(res, 200, await consultarPainel(acto, sessao, codCatalogos, todos, controller.signal));
    }
    if (url.pathname === '/api/painel/alertas') {
      if (req.method === 'GET') return enviar(res, 200, alertas.listar(owner));
      if (req.method === 'POST') return enviar(res, 201, await alertas.salvar(sessao, await lerJson(req)));
    }
    const match = /^\/api\/painel\/alertas\/([a-f0-9-]{36})(?:\/(ativo|testar))?$/.exec(url.pathname);
    if (match) {
      const [, id, acao] = match;
      if (req.method === 'PUT' && !acao) return enviar(res, 200, await alertas.salvar(sessao, await lerJson(req), id));
      if (req.method === 'DELETE' && !acao) { alertas.excluir(owner, id); return enviar(res, 200, { ok: true }); }
      if (req.method === 'POST' && acao === 'ativo') {
        const { ativo } = await lerJson(req);
        return enviar(res, 200, alertas.definirAtivo(owner, id, ativo));
      }
      if (req.method === 'POST' && acao === 'testar') return enviar(res, 200, await alertas.executar(owner, id));
    }
    throw new ErroActo('Rota do painel não encontrada.', 404);
  }
  return { tratar, fechar: alertas.fechar };
}
