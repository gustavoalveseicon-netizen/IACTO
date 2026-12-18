import { ErroApi, request } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

export const apiPainel = (sessao, caminho, opcoes = {}) =>
  request(`/api/painel${caminho}`, { ...opcoes, token: sessao.token });

export async function carregarSolicitacoes(sessao, codigos, { signal, onProgresso = () => {}, consultar = apiPainel } = {}) {
  const lotes = [];
  for (let i = 0; i < codigos.length; i += 3) lotes.push(codigos.slice(i, i + 3));
  if (!lotes.length) throw new ErroApi('Selecione ao menos um serviço.');
  const resultados = new Array(lotes.length);
  const erros = [];
  let proximo = 0;
  let concluidos = 0;
  async function worker() {
    while (proximo < lotes.length) {
      signal?.throwIfAborted();
      const indice = proximo++;
      try {
        const dados = await consultar(sessao, '/consultar', { method: 'POST', timeoutMs: 110000,
          body: { codCatalogos: lotes[indice], todos: codigos }, signal });
        if (!Array.isArray(dados?.solicitacoes) || !Array.isArray(dados?.colunas)) throw new ErroApi('O servidor devolveu um painel inválido.');
        resultados[indice] = dados;
      } catch (e) {
        if (signal?.aborted || e.status === 401) throw e;
        erros.push({ codigos: lotes[indice], motivo: e.message });
      }
      onProgresso({ feitos: ++concluidos, total: lotes.length });
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, lotes.length) }, worker));
  signal?.throwIfAborted();
  const validos = resultados.filter(Boolean);
  if (!validos.length) throw new ErroApi(`Nenhum lote pôde ser consultado. ${erros[0]?.motivo || ''}`);
  const titulos = new Map(validos.flatMap(d => d.colunas).map(c => [c.col, c]));
  return { solicitacoes: validos.flatMap(d => d.solicitacoes), colunas: [...titulos.values()],
    erros, parcial: erros.length > 0 || validos.some(d => d.parcial), atualizadoEm: new Date().toISOString() };
}
