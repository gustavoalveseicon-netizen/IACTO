import { AlignLeft, CalendarDays, ListChecks, MessageSquare, MoreHorizontal, Paperclip } from 'lucide-react';
import { PilhaAvatares } from '../Avatar.jsx';
import { formatarData, progressoTarefa, situacaoPrazo } from '../../lib/consultas.js';
import { rotuloPrioridade } from '../../lib/modelo.js';
import { participanteDe } from '../../lib/permissoes.js';
import MenuFlutuante from './MenuFlutuante.jsx';
import '../../styles/kanban.css';

const ROTULO_SITUACAO = { atrasada: 'atrasada', hoje: 'vence hoje', proxima: 'vence em breve', concluida: 'concluída' };

// Cartão de uma tarefa no Kanban: resumo clicável (abre a tarefa), arrastável e com menu "Mover" para teclado/toque.
export default function CartaoTarefa({
  ctx, tarefa, etapaAtualId, anteriorId, proximoId, emArrasto, marcador, aoAbrir, aoIniciarArrasto, aoFimArrasto, aoMoverEtapa, aoMoverVizinho,
}) {
  const { quadro, pode } = ctx;
  const situacao = situacaoPrazo(quadro, tarefa);
  const progresso = progressoTarefa(tarefa);
  const responsaveis = tarefa.responsaveis.map((id) => participanteDe(quadro, id)).filter(Boolean);
  const concluida = situacao === 'concluida';

  const itensMenu = [
    { titulo: 'Posição na etapa' },
    { rotulo: 'Mover para cima', desabilitado: !anteriorId, aoEscolher: () => aoMoverVizinho(-1) },
    { rotulo: 'Mover para baixo', desabilitado: !proximoId, aoEscolher: () => aoMoverVizinho(1) },
    { titulo: 'Mover para…' },
    ...quadro.etapas.map((etapa) => ({
      rotulo: etapa.nome, atual: etapa.id === etapaAtualId, desabilitado: etapa.id === etapaAtualId,
      dica: etapa.id === etapaAtualId ? 'Etapa atual' : undefined, aoEscolher: () => aoMoverEtapa(etapa.id),
    })),
  ];

  function aoTeclar(evento) {
    if (evento.target !== evento.currentTarget) return;
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault();
      aoAbrir();
    }
  }

  return (
    <li
      className={`ot-cartao${emArrasto ? ' ot-cartao--arrastando' : ''}${marcador ? ` ot-cartao--${marcador}` : ''}${concluida ? ' ot-cartao--concluido' : ''}`}
      data-cartao-id={tarefa.id} draggable={pode.editarTarefas}
      onDragStart={pode.editarTarefas ? (evento) => aoIniciarArrasto(evento, tarefa.id) : undefined} onDragEnd={aoFimArrasto}
    >
      <div className="ot-cartao-corpo" role="button" tabIndex={0} onClick={aoAbrir} onKeyDown={aoTeclar}>
        <span className="ot-cartao-titulo">{tarefa.titulo}</span>
        {tarefa.descricao && <span className="ot-cartao-descricao">{tarefa.descricao}</span>}
        <span className="ot-cartao-chips">
          {quadro.recursos?.etiquetas !== false && (tarefa.etiquetas || []).map(etiqueta => <span className="ot-chip ot-cartao-etiqueta" key={etiqueta}>{etiqueta}</span>)}
          <span className={`ot-chip ot-prioridade--${tarefa.prioridade}`} title={`Prioridade ${rotuloPrioridade(tarefa.prioridade).toLowerCase()}`}>{rotuloPrioridade(tarefa.prioridade)}</span>
          {tarefa.prazo && (
            <span
              className={`ot-chip ot-prazo--${situacao}`}
              title={`Prazo: ${formatarData(tarefa.prazo)}${ROTULO_SITUACAO[situacao] ? ` (${ROTULO_SITUACAO[situacao]})` : ''}`}
              aria-label={`Prazo ${formatarData(tarefa.prazo)}${ROTULO_SITUACAO[situacao] ? `, ${ROTULO_SITUACAO[situacao]}` : ''}`}
            >
              <CalendarDays size={11} aria-hidden="true" /> {formatarData(tarefa.prazo)}
            </span>
          )}
        </span>
        {(tarefa.descricao || progresso.total > 0 || tarefa.comentarios.length > 0 || tarefa.anexos.length > 0 || responsaveis.length > 0) && (
          <span className="ot-cartao-rodape">
            <span className="ot-cartao-indicadores">
              {tarefa.descricao && <span className="ot-indicador" title="Tem descrição" aria-label="Tem descrição"><AlignLeft size={13} aria-hidden="true" /></span>}
              {progresso.total > 0 && (
                <span className={`ot-indicador${progresso.feitos === progresso.total ? ' ot-indicador--completo' : ''}`} title="Subtarefas e checklists concluídos" aria-label={`${progresso.feitos} de ${progresso.total} itens concluídos`}>
                  <ListChecks size={13} aria-hidden="true" /> {progresso.feitos}/{progresso.total}
                </span>
              )}
              {tarefa.comentarios.length > 0 && <span className="ot-indicador" title="Comentários" aria-label={`${tarefa.comentarios.length} comentários`}><MessageSquare size={13} aria-hidden="true" /> {tarefa.comentarios.length}</span>}
              {tarefa.anexos.length > 0 && <span className="ot-indicador" title="Anexos" aria-label={`${tarefa.anexos.length} anexos`}><Paperclip size={13} aria-hidden="true" /> {tarefa.anexos.length}</span>}
            </span>
            {responsaveis.length > 0 && <PilhaAvatares participantes={responsaveis} max={3} tamanho={24} />}
          </span>
        )}
      </div>
      {pode.editarTarefas && <MenuFlutuante rotulo={`Mover o cartão “${tarefa.titulo}”`} icone={MoreHorizontal} itens={itensMenu} classe="ot-cartao-menu" />}
    </li>
  );
}
