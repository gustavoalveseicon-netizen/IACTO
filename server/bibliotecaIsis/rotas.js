// /api/biblioteca-isis/*: usa a mesma sessão ACTO das demais rotas.
import { ErroActo } from '../acto.js';
import { MAX_ARQUIVO } from './extrair.js';

export function criarRotasBiblioteca({ biblioteca }) {
  return async ({ req, res, url, sessao, lerJson, enviar }) => {
    const rota = url.pathname.slice('/api/biblioteca-isis'.length) || '/';
    if (req.method === 'GET' && rota === '/') return enviar(res, 200, biblioteca.resumo());
    if (req.method === 'POST' && rota === '/documentos') {
      const { nome, base64 } = await lerJson(req, Math.ceil(MAX_ARQUIVO * 4 / 3) + 4096);
      if (typeof base64 !== 'string') throw new ErroActo('Arquivo não recebido.', 400);
      return enviar(res, 200, await biblioteca.adicionarDocumento(nome, Buffer.from(base64, 'base64'), sessao.username));
    }
    if (req.method === 'POST' && rota === '/correcoes') {
      return enviar(res, 200, biblioteca.corrigir(await lerJson(req), sessao.username));
    }
    if (req.method === 'POST' && rota === '/remover') {
      const { colecao, id } = await lerJson(req);
      biblioteca.remover(colecao, id);
      return enviar(res, 200, { ok: true });
    }
    if (req.method === 'POST' && rota === '/conversa') {
      const { pergunta, areas, admin } = await lerJson(req);
      if (typeof pergunta !== 'string' || !pergunta.trim() || pergunta.length > 4000) throw new ErroActo('Informe a pergunta.', 400);
      return enviar(res, 200, { texto: biblioteca.paraResposta(pergunta, { areas, admin }) });
    }
    throw new ErroActo('Rota da biblioteca não encontrada.', 404);
  };
}
