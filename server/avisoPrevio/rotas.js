import { ErroActo } from '../acto.js';
import { criarServicoAviso } from './servico.js';

export function criarRotasAviso() {
  const servico = criarServicoAviso();
  return async function tratar({ req, res, url, lerJson, enviar }) {
    let host;
    try { host = new URL(`http://${req.headers.host}`).hostname; }
    catch { throw new ErroActo('Host inválido.', 400); }
    // Credenciais de teste e estado em memória não são adequados para exposição em rede.
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
      throw new ErroActo('O aviso de teste está disponível apenas localmente.', 403);
    }
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) {
      throw new ErroActo('Origem não autorizada para o aviso local.', 403);
    }
    const rota = url.pathname.slice('/api/aviso-previo/'.length);
    if (req.method === 'GET' && rota === 'estado') return enviar(res, 200, servico.consultar());
    if (req.method === 'POST' && rota === 'autenticar') {
      const { id, senha } = await lerJson(req);
      return enviar(res, 200, { token: servico.autenticar(id, senha, req.socket.remoteAddress) });
    }
    // Consultar o aviso é público localmente; ações e dados administrativos exigem autorização.
    const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
    servico.exigirAdmin(token);
    if (req.method === 'GET' && rota === 'admin') return enviar(res, 200, servico.consultar(true));
    if (req.method === 'POST' && ['contato', 'iniciar', 'estender', 'pausar', 'retomar', 'cancelar',
      'ativar-manutencao', 'encerrar-manutencao'].includes(rota)) {
      return enviar(res, 200, servico.alterar(rota, await lerJson(req)));
    }
    throw new ErroActo('Rota de aviso não encontrada.', 404);
  };
}
