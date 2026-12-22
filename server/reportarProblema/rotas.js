import { ErroActo } from '../acto.js';
import { criarServicoRelatos } from './servico.js';

export function criarRotasRelatos() {
  const servico = criarServicoRelatos();
  return async function tratar({ req, res, url, lerJson, enviar }) {
    let host;
    try { host = new URL(`http://${req.headers.host}`).hostname; }
    catch { throw new ErroActo('Host inválido.', 400); }
    // O login de teste não autentica o servidor; nunca exponha estes dados em rede.
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
      throw new ErroActo('Relatos de teste estão disponíveis apenas localmente.', 403);
    }
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) throw new ErroActo('Origem não autorizada.', 403);
    const rota = url.pathname.slice('/api/reportar-problema/'.length);
    if (rota === 'relatos' && req.method === 'POST') return enviar(res, 201, servico.criar(await lerJson(req, 12 * 1024 * 1024)));
    if (rota === 'relatos' && req.method === 'GET') return enviar(res, 200, { relatos: servico.listar(url.searchParams.get('usuario')) });
    if (rota === 'detalhes' && req.method === 'GET') return enviar(res, 200, servico.detalhes(url.searchParams.get('usuario'), url.searchParams.get('id')));
    if (rota === 'estado' && req.method === 'POST') return enviar(res, 200, servico.alterar(await lerJson(req)));
    throw new ErroActo('Rota de relato não encontrada.', 404);
  };
}
