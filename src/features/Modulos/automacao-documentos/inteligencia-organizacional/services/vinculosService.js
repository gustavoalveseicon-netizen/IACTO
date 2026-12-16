import { listarTodas, coletarIds, emParalelo, FALHAS_PARA_DESISTIR } from './estruturasService.js';
import { criarIndice, definirDados } from '../lib/vinculos.js';

// Consultas por estrutura que alimentam a pesquisa de vínculos. Reaproveitam o cache
// das consultas dos totais do topo: o que já foi buscado não é pedido de novo ao ACTO.
export const TIPOS_INDEXADOS = ['integrantes', 'servicos', 'entidades', 'locais'];

// Monta o índice de toda a árvore do cliente, até 5 estruturas por vez.
// `aoProgresso(retrato)` é chamado a cada estrutura concluída; `cancelado()` interrompe
// (troca de cliente, saída). 401 sobe para a tela.
export async function montarIndice(sessao, cliente, { aoProgresso = () => {}, cancelado = () => false } = {}) {
  const estruturas = await listarTodas(sessao, cliente);
  if (cancelado()) return null;
  const indice = criarIndice(estruturas);
  const comCodigo = estruturas.filter(e => e.codigo != null);
  const situacao = Object.fromEntries(TIPOS_INDEXADOS.map(tipo => [tipo, { ok: 0, falhas: 0, desistiu: false }]));
  let semNome = 0;
  let feitas = 0;

  const retrato = () => ({
    indice, feitas, total: comCodigo.length, semNome,
    concluido: feitas >= comCodigo.length,
    situacao: Object.fromEntries(TIPOS_INDEXADOS.map(tipo => {
      const s = situacao[tipo];
      const indisponivel = s.desistiu || (feitas >= comCodigo.length && s.ok === 0 && s.falhas > 0);
      return [tipo, { indisponivel, falhas: s.falhas }];
    }))
  });

  aoProgresso(retrato());
  const tarefas = comCodigo.map(estrutura => async () => {
    for (const tipo of TIPOS_INDEXADOS) {
      const s = situacao[tipo];
      if (s.desistiu) continue;
      const resultado = await coletarIds(sessao, cliente, tipo, estrutura.codigo);
      if (cancelado()) return;
      if (resultado) {
        s.ok++;
        semNome += resultado.semNome;
        definirDados(indice, estrutura.codigo, tipo, resultado.registros);
      } else {
        s.falhas++;
        definirDados(indice, estrutura.codigo, tipo, null);
        if (s.ok === 0 && s.falhas >= FALHAS_PARA_DESISTIR) s.desistiu = true;
      }
    }
    feitas++;
    aoProgresso(retrato());
  });
  await emParalelo(tarefas, cancelado);
  return cancelado() ? null : retrato();
}
