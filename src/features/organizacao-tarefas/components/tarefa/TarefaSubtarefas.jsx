import { Trash2 } from 'lucide-react';
import BarraProgresso from './BarraProgresso.jsx';
import NovoItem from './NovoItem.jsx';

// Subtarefas: marcar, excluir, acrescentar e acompanhar o progresso.
export default function TarefaSubtarefas({ ctx, tarefa }) {
  const editavel = ctx.pode.editarTarefas;
  const feitos = tarefa.subtarefas.filter((s) => s.feita).length;
  const agir = (acao) => ctx.despachar({ tarefaId: tarefa.id, ...acao });

  return (
    <section className="ot-tarefa-secao" aria-labelledby="ot-tarefa-subtarefas">
      <h3 id="ot-tarefa-subtarefas" className="ot-tarefa-secao-titulo">Subtarefas</h3>
      <BarraProgresso feitos={feitos} total={tarefa.subtarefas.length} rotulo="Progresso das subtarefas" />
      {tarefa.subtarefas.length > 0 ? (
        <ul className="ot-tarefa-itens" role="list">
          {tarefa.subtarefas.map((item) => (
            <li key={item.id} className="ot-tarefa-item">
              <label className={item.feita ? 'ot-tarefa-item-texto ot-tarefa-item-texto--feito' : 'ot-tarefa-item-texto'}>
                <input type="checkbox" checked={item.feita} disabled={!editavel} onChange={() => agir({ tipo: 'SUBTAREFA_ALTERNAR', itemId: item.id })} />
                <span>{item.titulo}</span>
              </label>
              {editavel && (
                <button type="button" className="ot-icone-botao" aria-label={`Excluir a subtarefa “${item.titulo}”`} onClick={() => agir({ tipo: 'SUBTAREFA_EXCLUIR', itemId: item.id })}><Trash2 size={15} /></button>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="ot-muted">Nenhuma subtarefa.</p>}
      {editavel && <NovoItem rotulo="Nova subtarefa" placeholder="Nova subtarefa" aoAdicionar={(titulo) => agir({ tipo: 'SUBTAREFA_ADICIONAR', titulo })} />}
    </section>
  );
}
