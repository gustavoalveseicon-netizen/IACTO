import { tratarProxyActo } from './proxyActo.js';
import { tratarIsis } from './isis.js';
import { tratarRelatos } from './relatos.js';

// Ponto único das rotas /api/inteligencia/*. Cada tratador devolve true quando atendeu a requisição.
// `ctx`: { req, res, url, token, sessao, acto, lerJson, enviar }
export async function tratarInteligencia(ctx) {
  for (const tratador of [tratarProxyActo, tratarIsis, tratarRelatos]) {
    if (await tratador(ctx)) return true;
  }
  return false;
}
