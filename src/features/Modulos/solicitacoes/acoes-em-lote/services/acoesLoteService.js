import { request } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

const BASE = '/api/acoes-lote';
export function apiLote(sessao, caminho, { method = 'GET', body, signal, timeoutMs } = {}) {
  return request(`${BASE}${caminho}`, { token: sessao.token, method, body, signal, timeoutMs });
}

export const filtrosIniciais = { codCatalogos: [], dataDe: '', dataAte: '', etapa: '', horasParadas: null, executorAtual: '', status: -1 };
export const chaveOs = item => `${item.codCatalogo}:${item.seqFluxo}`;
export const trabalhoAtivo = t => t.status === 'na-fila' || t.status === 'rodando';
