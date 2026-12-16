// POSIÇÃO · converte "soltei antes/depois deste cartão visível" no índice dentro da etapa que o TAREFA_MOVER espera.
// O índice vale para a lista da etapa SEM a tarefa movida e considera também os cartões escondidos por filtros.

export function indiceNaEtapa(quadro, tarefaId, etapaId, { antesId = null, depoisId = null } = {}) {
  const ids = quadro.tarefas.filter((t) => t.etapaId === etapaId && t.id !== tarefaId).map((t) => t.id);
  if (antesId && ids.includes(antesId)) return ids.indexOf(antesId);
  if (depoisId && ids.includes(depoisId)) return ids.indexOf(depoisId) + 1;
  return ids.length;
}

// Cartões visíveis de uma etapa, na ordem do quadro.
export function tarefasDaEtapa(quadro, tarefas, etapaId) {
  const visiveis = new Set(tarefas.map((t) => t.id));
  return quadro.tarefas.filter((t) => t.etapaId === etapaId && visiveis.has(t.id));
}
