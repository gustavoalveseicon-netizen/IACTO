import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reduzir } from '../src/features/organizacao-tarefas/lib/reducer.js';
import { estadoInicial, USUARIO_LOCAL } from '../src/features/organizacao-tarefas/lib/modelo.js';
import { indiceNaEtapa, tarefasDaEtapa } from '../src/features/organizacao-tarefas/components/kanban/posicao.js';

function quadroComTarefas() {
  const base = { autor: USUARIO_LOCAL.id, autorNome: USUARIO_LOCAL.nome, agora: '2026-01-01T10:00:00.000Z' };
  let estado = reduzir(estadoInicial(), { ...base, tipo: 'QUADRO_CRIAR', dados: { nome: 'Teste' } });
  const quadroId = estado.quadros[0].id;
  const etapaId = estado.quadros[0].etapas[0].id;
  for (const titulo of ['A', 'B', 'C', 'D']) estado = reduzir(estado, { ...base, quadroId, tipo: 'TAREFA_CRIAR', dados: { titulo, etapaId } });
  return { estado, base, quadroId, etapaId };
}

const titulos = (quadro, etapaId) => quadro.tarefas.filter((t) => t.etapaId === etapaId).map((t) => t.titulo).join('');

test('indiceNaEtapa: antes de um cartão, depois de um cartão e fim da etapa', () => {
  const { estado, etapaId } = quadroComTarefas();
  const quadro = estado.quadros[0];
  const [a, b, c, d] = quadro.tarefas.map((t) => t.id);
  assert.equal(indiceNaEtapa(quadro, d, etapaId, { antesId: a }), 0);
  assert.equal(indiceNaEtapa(quadro, a, etapaId, { antesId: c }), 1); // sem o próprio cartão: B, C, D
  assert.equal(indiceNaEtapa(quadro, a, etapaId, { depoisId: b }), 1);
  assert.equal(indiceNaEtapa(quadro, a, etapaId, {}), 3);
});

test('o índice calculado produz a ordem esperada no TAREFA_MOVER, mesmo com cartões filtrados', () => {
  const { estado, base, quadroId, etapaId } = quadroComTarefas();
  const quadro = estado.quadros[0];
  const [a, b, c] = quadro.tarefas.map((t) => t.id);
  // Só A, C e D estão visíveis (B filtrado): soltar A depois de C deve dar B, C, A, D.
  const visiveis = quadro.tarefas.filter((t) => t.id !== b);
  assert.deepEqual(tarefasDaEtapa(quadro, visiveis, etapaId).map((t) => t.titulo), ['A', 'C', 'D']);
  const indice = indiceNaEtapa(quadro, a, etapaId, { depoisId: c });
  const depois = reduzir(estado, { ...base, quadroId, tipo: 'TAREFA_MOVER', tarefaId: a, etapaId, indice });
  assert.equal(titulos(depois.quadros[0], etapaId), 'BCAD');
});
