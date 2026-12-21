import { formatarData, ordenarTarefas } from '../../lib/consultas.js';
import '../../styles/timeline.css';

// Como as tarefas só têm prazo, a linha do tempo mostra vencimentos, não durações.
export default function VisaoTimeline({ ctx, tarefas, aoAbrirTarefa }) {
  const ordenadas = ordenarTarefas(ctx.quadro, tarefas, 'prazo', 'asc');
  return <section className="ot-timeline" aria-label="Linha do tempo por prazo">
    <h2>Timeline de prazos</h2>
    <p className="ot-muted">As tarefas são agrupadas pelo vencimento; tarefas sem prazo aparecem ao final.</p>
    {!ordenadas.length ? <p className="ot-muted">Nenhuma tarefa para exibir.</p> :
      <ol>{ordenadas.map(tarefa => <li key={tarefa.id}>
        <span className="ot-timeline-data">{tarefa.prazo ? formatarData(tarefa.prazo) : 'Sem prazo'}</span>
        <button type="button" className="ot-timeline-tarefa" onClick={() => aoAbrirTarefa(tarefa.id)}>
          <strong>{tarefa.titulo}</strong><span>{ctx.quadro.etapas.find(e => e.id === tarefa.etapaId)?.nome || 'Etapa não encontrada'}</span>
        </button>
      </li>)}</ol>}
  </section>;
}
