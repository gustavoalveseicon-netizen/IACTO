import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import BarraProgresso from './BarraProgresso.jsx';
import NovoItem from './NovoItem.jsx';

function Checklist({ ctx, tarefa, checklist }) {
  const editavel = ctx.pode.editarTarefas;
  const [confirmando, setConfirmando] = useState(false);
  const feitos = checklist.itens.filter((i) => i.feito).length;
  const agir = (acao) => ctx.despachar({ tarefaId: tarefa.id, checklistId: checklist.id, ...acao });

  return (
    <section className="ot-checklist" aria-label={`Checklist ${checklist.titulo}`}>
      <div className="ot-checklist-cabeca">
        <h4 className="ot-checklist-titulo">{checklist.titulo}</h4>
        {editavel && (confirmando ? (
          <span className="ot-checklist-confirmar">
            <span>Excluir?</span>
            <button type="button" className="ot-btn ot-btn--perigo ot-btn--pequeno" onClick={() => agir({ tipo: 'CHECKLIST_EXCLUIR' })}>Excluir</button>
            <button type="button" className="ot-btn ot-btn--pequeno" onClick={() => setConfirmando(false)}>Cancelar</button>
          </span>
        ) : (
          <button
            type="button" className="ot-icone-botao" aria-label={`Excluir a checklist “${checklist.titulo}”`}
            onClick={() => (checklist.itens.length ? setConfirmando(true) : agir({ tipo: 'CHECKLIST_EXCLUIR' }))}
          ><Trash2 size={15} /></button>
        ))}
      </div>
      <BarraProgresso feitos={feitos} total={checklist.itens.length} rotulo={`Progresso da checklist ${checklist.titulo}`} />
      {checklist.itens.length > 0 ? (
        <ul className="ot-tarefa-itens" role="list">
          {checklist.itens.map((item) => (
            <li key={item.id} className="ot-tarefa-item">
              <label className={item.feito ? 'ot-tarefa-item-texto ot-tarefa-item-texto--feito' : 'ot-tarefa-item-texto'}>
                <input type="checkbox" checked={item.feito} disabled={!editavel} onChange={() => agir({ tipo: 'CHECKLIST_ITEM_ALTERNAR', itemId: item.id })} />
                <span>{item.texto}</span>
              </label>
              {editavel && (
                <button type="button" className="ot-icone-botao" aria-label={`Excluir o item “${item.texto}”`} onClick={() => agir({ tipo: 'CHECKLIST_ITEM_EXCLUIR', itemId: item.id })}><Trash2 size={15} /></button>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="ot-muted">Nenhum item.</p>}
      {editavel && <NovoItem rotulo={`Novo item em ${checklist.titulo}`} placeholder="Novo item" aoAdicionar={(texto) => agir({ tipo: 'CHECKLIST_ITEM_ADICIONAR', texto })} />}
    </section>
  );
}

// Checklists da tarefa: várias, cada uma com seus itens e progresso.
export default function TarefaChecklists({ ctx, tarefa }) {
  const editavel = ctx.pode.editarTarefas;
  return (
    <section className="ot-tarefa-secao" aria-labelledby="ot-tarefa-checklists">
      <h3 id="ot-tarefa-checklists" className="ot-tarefa-secao-titulo">Checklists</h3>
      {tarefa.checklists.map((checklist) => <Checklist key={checklist.id} ctx={ctx} tarefa={tarefa} checklist={checklist} />)}
      {tarefa.checklists.length === 0 && <p className="ot-muted">Nenhuma checklist.</p>}
      {editavel && <NovoItem rotulo="Título da nova checklist" placeholder="Título da nova checklist" botao="Criar checklist" aoAdicionar={(titulo) => ctx.despachar({ tipo: 'CHECKLIST_ADICIONAR', tarefaId: tarefa.id, titulo })} />}
    </section>
  );
}
