import { request } from '../../../../../../shared/api/acompanhamentoService.js';

export function carregarDocumentacao(sessao, signal) {
  return request('/api/documentacao-processo/catalogo', { token: sessao.token, signal });
}

export function gerarDocumentacao(sessao, tipo, servicos, signal) {
  return request('/api/documentacao-processo/gerar', {
    method: 'POST',
    token: sessao.token,
    body: { tipo, servicos },
    signal,
    timeoutMs: 600000,
  });
}
