import { ChevronRight, ClipboardCheck } from 'lucide-react';
import useOrganizacaoTarefas from '../../organizacao-tarefas/hooks/useOrganizacaoTarefas.js';
import { formatarData, tarefasPendentes } from '../../organizacao-tarefas/lib/consultas.js';

const LIMITE = 3;
const ROTULO_PRAZO = { atrasada: 'Atrasada', hoje: 'Vence hoje', proxima: 'Em breve' };

// Painel da Home "Tarefas atribuídas a mim": as próximas tarefas abertas do usuário (dados da Organização de Tarefas).
// `aoAbrir` leva à aba Organização de Tarefas; sem permissão para a aba, as linhas ficam só informativas.
export default function TarefasDaHome({ usuario, aoAbrir, podeAbrirAba }) {
  const { estado } = useOrganizacaoTarefas(usuario);
  const pendentes = tarefasPendentes(estado, usuario.id);
  const mostradas = pendentes.slice(0, LIMITE);

  return (
    <section className="panel tasks-panel" aria-labelledby="home-tarefas-titulo">
      <div className="section-title">
        <h2 id="home-tarefas-titulo"><ClipboardCheck size={17} aria-hidden="true" />Tarefas atribuídas a mim <span className="tasks-count">{pendentes.length}</span></h2>
        {podeAbrirAba && <button className="text-action" onClick={aoAbrir}>Ver todas <ChevronRight size={13} /></button>}
      </div>
      {mostradas.length === 0 ? (
        <div className="empty-state"><span className="empty-icon"><ClipboardCheck size={20} /></span><div><strong>Você ainda não tem tarefas atribuídas</strong><p>As tarefas que atribuírem a você aparecerão aqui.</p></div></div>
      ) : (
        <ul className="tasks-list">
          {mostradas.map(({ quadro, tarefa, situacao }) => (
            <li key={`${quadro.id}-${tarefa.id}`}>
              <button type="button" className="category-shortcut tasks-item" onClick={aoAbrir} disabled={!podeAbrirAba}>
                <span className="tasks-texto"><strong>{tarefa.titulo}</strong><small>{quadro.nome}</small></span>
                <span className={`tasks-prazo tasks-prazo--${situacao}`}>{tarefa.prazo ? `${ROTULO_PRAZO[situacao] ? `${ROTULO_PRAZO[situacao]} · ` : ''}${formatarData(tarefa.prazo)}` : 'Sem prazo'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
