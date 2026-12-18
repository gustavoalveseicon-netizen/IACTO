import { ClipboardCheck, UserRound } from 'lucide-react';
import { formatarData, tarefasPendentes } from '../../lib/consultas.js';
import '../../styles/inicio.css';

const ROTULO_PRAZO = { atrasada: 'Atrasada', hoje: 'Vence hoje', proxima: 'Em breve' };

// "Tarefas atribuídas a mim": tarefas abertas em que o usuário é responsável (ou o estado vazio ilustrado).
export default function TarefasAtribuidas({ estado, usuario, aoAbrirTarefa, compacto = false }) {
  const pendentes = tarefasPendentes(estado, usuario.id);
  return (
    <section className={`ot-painel ot-painel--atribuidas${compacto ? ' ot-painel--compacto' : ''}`} aria-labelledby="ot-atribuidas-titulo">
      <h2 id="ot-atribuidas-titulo" className="ot-atribuidas-titulo">
        <ClipboardCheck size={compacto ? 24 : 34} aria-hidden="true" /> Tarefas atribuídas a mim <span className="ot-grupo-contagem ot-contagem-grande">{pendentes.length}</span>
      </h2>
      {pendentes.length === 0 ? (
        <div className="ot-atribuidas-vazio">
          <span className="ot-atribuidas-arte" aria-hidden="true">
            <ClipboardCheck size={compacto ? 40 : 64} strokeWidth={1.4} />
            <span><UserRound size={compacto ? 15 : 22} /></span>
          </span>
          <strong>Você ainda não tem tarefas atribuídas.</strong>
        </div>
      ) : (
        <ul className="ot-resumo-lista">
          {pendentes.map(({ quadro, tarefa, situacao }) => (
            <li key={`${quadro.id}-${tarefa.id}`}>
              <button type="button" className="ot-resumo-item" onClick={() => aoAbrirTarefa(quadro.id, tarefa.id)}>
                <span className="ot-resumo-texto">
                  <strong>{tarefa.titulo}</strong>
                  <span className="ot-muted">{quadro.nome}</span>
                </span>
                {tarefa.prazo ? (
                  <span className={`ot-chip ot-prazo--${situacao}`}>{ROTULO_PRAZO[situacao] ? `${ROTULO_PRAZO[situacao]} · ` : ''}{formatarData(tarefa.prazo)}</span>
                ) : (
                  <span className="ot-chip">Sem prazo</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
