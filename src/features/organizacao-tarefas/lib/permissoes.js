// PERMISSÕES · quem pode fazer o quê em um quadro. Funções puras.
//   Proprietário → controle total (quadro, etapas, participantes, exclusão)
//   Editor       → cria e edita tarefas (mover, comentar, anexar...)
//   Visualizador → somente leitura
import { rotuloPerfil } from './modelo.js';

export function participanteDe(quadro, usuarioId) {
  return quadro?.participantes?.find((participante) => participante.id === usuarioId) || null;
}

// Perfil de quem está agindo. `perfilForcado` existe só para testes/demonstração.
export function perfilDe(quadro, usuarioId, perfilForcado = null) {
  return perfilForcado || participanteDe(quadro, usuarioId)?.perfil || null;
}

export function permissoesDoPerfil(perfil) {
  const proprietario = perfil === 'proprietario';
  const editor = proprietario || perfil === 'editor';
  return {
    ver: Boolean(perfil),
    editarTarefas: editor,
    editarQuadro: proprietario,
    gerenciarEtapas: proprietario,
    gerenciarParticipantes: proprietario,
    excluirQuadro: proprietario,
  };
}

export function permissoes(quadro, usuarioId, perfilForcado = null) {
  const acesso = permissoesDoPerfil(perfilDe(quadro, usuarioId, perfilForcado));
  return quadro?.arquivado ? { ...acesso, editarTarefas: false, editarQuadro: false, gerenciarEtapas: false, gerenciarParticipantes: false, excluirQuadro: false } : acesso;
}

// Qual permissão cada ação exige. Ações desconhecidas são recusadas.
const EXIGE = {
  QUADRO_EDITAR: 'editarQuadro', QUADRO_TIPO: 'editarQuadro', QUADRO_EXCLUIR: 'excluirQuadro',
  ETAPA_ADICIONAR: 'gerenciarEtapas', ETAPA_RENOMEAR: 'gerenciarEtapas', ETAPA_EXCLUIR: 'gerenciarEtapas',
  PARTICIPANTE_ADICIONAR: 'gerenciarParticipantes', PARTICIPANTE_PERFIL: 'gerenciarParticipantes', PARTICIPANTE_REMOVER: 'gerenciarParticipantes',
  TAREFA_CRIAR: 'editarTarefas', TAREFA_EDITAR: 'editarTarefas', TAREFA_MOVER: 'editarTarefas', TAREFA_EXCLUIR: 'editarTarefas',
  SUBTAREFA_ADICIONAR: 'editarTarefas', SUBTAREFA_ALTERNAR: 'editarTarefas', SUBTAREFA_EXCLUIR: 'editarTarefas',
  CHECKLIST_ADICIONAR: 'editarTarefas', CHECKLIST_EXCLUIR: 'editarTarefas',
  CHECKLIST_ITEM_ADICIONAR: 'editarTarefas', CHECKLIST_ITEM_ALTERNAR: 'editarTarefas', CHECKLIST_ITEM_EXCLUIR: 'editarTarefas',
  COMENTARIO_ADICIONAR: 'editarTarefas', COMENTARIO_EXCLUIR: 'editarTarefas',
  ANEXO_ADICIONAR: 'editarTarefas', ANEXO_EXCLUIR: 'editarTarefas',
};

export function acaoPermitida(tipo, quadro, usuarioId, perfilForcado = null) {
  if (tipo === 'QUADRO_ARQUIVAR') return quadro?.criadoPor === usuarioId && participanteDe(quadro, usuarioId)?.perfil === 'proprietario';
  const exigida = EXIGE[tipo];
  return Boolean(exigida) && permissoes(quadro, usuarioId, perfilForcado)[exigida];
}

export const descreverPerfil = rotuloPerfil;
