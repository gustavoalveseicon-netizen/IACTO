import { ErroApi, request } from '../../../../../shared/api/acompanhamentoService.js';

const ROTA = '/api/inteligencia/relatos';

export function lerArquivoComoDataUrl(arquivo) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result));
    leitor.onerror = () => reject(new ErroApi(`Não foi possível ler ${arquivo.name}.`));
    leitor.readAsDataURL(arquivo);
  });
}

// `anexos`: [{ nome, dados }] com `dados` em data URL. O servidor revalida tudo e oculta dados sensíveis.
export function enviarRelato(sessao, { tipo = 'problema', prioridade, titulo, descricao, contexto, cliente, anexos = [], navegador = {} }, { signal } = {}) {
  return request(ROTA, {
    method: 'POST', token: sessao.token, signal, timeoutMs: 90000,
    body: {
      tipo,
      prioridade,
      titulo: titulo || undefined,
      descricao,
      usuario: sessao.usuario || undefined,
      contexto: { tela: contexto?.tela, estrutura: contexto?.estrutura || undefined, clienteId: cliente?.id ?? cliente?.valor },
      url: navegador.url,
      viewport: navegador.viewport,
      userAgent: navegador.userAgent,
      anexos: anexos.map(({ nome, dados }) => ({ nome, dados })),
    },
  });
}

export async function listarMeusRelatos(sessao, { signal } = {}) {
  const dados = await request(ROTA, { token: sessao.token, signal });
  return Array.isArray(dados?.relatos) ? dados.relatos : [];
}
