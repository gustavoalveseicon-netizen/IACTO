import { request } from '../../shared/api/acompanhamentoService.js';

const BASE = '/api/reportar-problema';

export async function enviarRelato(dados, signal) {
  const resposta = await request(`${BASE}/relatos`, { method: 'POST', body: dados, signal, timeoutMs: 90000 });
  if (!resposta?.id) throw new Error('O servidor não confirmou o número do relato.');
  return resposta;
}

export async function listarRelatos(usuarioId, signal) {
  const resposta = await request(`${BASE}/relatos?${new URLSearchParams({ usuario: usuarioId })}`, { signal });
  if (!Array.isArray(resposta?.relatos)) throw new Error('O servidor retornou uma lista de relatos inválida.');
  return resposta.relatos;
}

export function detalhesRelato(usuarioId, id, signal) {
  return request(`${BASE}/detalhes?${new URLSearchParams({ usuario: usuarioId, id })}`, { signal });
}

export function alterarRelato(dados, signal) {
  return request(`${BASE}/estado`, { method: 'POST', body: dados, signal });
}
