import { formatarDataHora } from './formatos.js';

// Histórico da tarefa: eventos do quadro ligados a ela, do mais recente para o mais antigo.
export default function TarefaHistorico({ ctx, tarefa }) {
  const eventos = ctx.quadro.historico.filter((item) => item.tarefaId === tarefa.id);
  return (
    <details className="ot-tarefa-secao ot-tarefa-historico">
      <summary className="ot-tarefa-secao-titulo">Histórico da tarefa ({eventos.length})</summary>
      {eventos.length > 0 ? (
        <ul className="ot-historico-lista" role="list">
          {eventos.map((item) => (
            <li key={item.id}>
              <span>{item.texto}</span>
              <time className="ot-muted" dateTime={item.em}>{formatarDataHora(item.em)}</time>
            </li>
          ))}
        </ul>
      ) : <p className="ot-muted">Nenhum evento registrado.</p>}
    </details>
  );
}
