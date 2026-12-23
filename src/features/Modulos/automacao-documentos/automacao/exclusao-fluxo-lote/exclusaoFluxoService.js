import { request } from '../../../../../shared/api/acompanhamentoService.js';

export const listarFluxos = (sessao, busca, signal) =>
  request(`/api/exclusao-fluxo/fluxos?busca=${encodeURIComponent(busca || '')}`, { token: sessao.token, signal, timeoutMs: 120000 });

export const analisarFluxo = (sessao, codFluxo, signal) =>
  request(`/api/exclusao-fluxo/analise?codFluxo=${codFluxo}`, { token: sessao.token, signal, timeoutMs: 180000 });

// Sem `signal`: uma exclusão iniciada não é interrompida pelo navegador, para o resultado sempre ser conferido.
export const excluirFluxo = (sessao, codFluxo, motivo) =>
  request('/api/exclusao-fluxo/excluir', { method: 'POST', token: sessao.token, body: { codFluxo, motivo }, timeoutMs: 300000 });
