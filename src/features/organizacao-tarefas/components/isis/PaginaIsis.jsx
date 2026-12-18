import { ArrowRight, CheckCircle2, ClipboardList, TriangleAlert } from 'lucide-react';
import { estaConcluida, hojeISO, situacaoPrazo } from '../../lib/consultas.js';
import { responderIsis } from '../../lib/isis.js';
import ChatIsis from './ChatIsis.jsx';
import '../../styles/isis.css';

const SUGESTOES_QUADRO = ['Quais são minhas demandas?', 'O que está atrasado?', 'O que vence hoje?', 'Resumo do quadro', 'Quem está com mais tarefas?'];

// Página que antecede o Kanban de cada quadro: chat com a Ísis sobre ESTE quadro e um resumo ao lado.
export default function PaginaIsis({ ctx, usuario, aoAbrirKanban, aoAbrirTarefa }) {
  const { quadro } = ctx;
  const hoje = hojeISO();
  const total = quadro.tarefas.length;
  const concluidas = quadro.tarefas.filter((tarefa) => estaConcluida(quadro, tarefa)).length;
  const atrasadas = quadro.tarefas.filter((tarefa) => situacaoPrazo(quadro, tarefa, hoje) === 'atrasada').length;
  const minhas = quadro.tarefas.filter((tarefa) => tarefa.responsaveis.includes(ctx.atorId) && !estaConcluida(quadro, tarefa)).length;
  const percentual = total ? Math.round((concluidas / total) * 100) : 0;

  const responder = (pergunta) => responderIsis(pergunta, { quadros: [quadro], usuario: { ...usuario, id: ctx.atorId, nome: ctx.ator.nome }, hoje });

  return (
    <div className="ot-isis-pagina">
      <ChatIsis
        className="ot-isis-quadro" nome={ctx.ator.nome.split(' ')[0]} titulo="Ísis" subtitulo={`Assistente do quadro “${quadro.nome}”`}
        saudacao={`Oi, ${ctx.ator.nome.split(' ')[0]}! Eu sou a Ísis. Pergunte o que quiser sobre este quadro, por exemplo: “quais são minhas demandas?”.`}
        responder={responder} aoAbrirItem={(item) => aoAbrirTarefa(item.tarefaId)} sugestoes={SUGESTOES_QUADRO}
      />

      <aside className="ot-isis-resumo" aria-label="Resumo do quadro">
        <div className="ot-isis-cartao">
          <h2>Resumo do quadro</h2>
          <dl className="ot-isis-numeros">
            <div><dt><ClipboardList size={14} aria-hidden="true" /> Tarefas</dt><dd>{total}</dd></div>
            <div><dt><CheckCircle2 size={14} aria-hidden="true" /> Concluídas</dt><dd>{concluidas}</dd></div>
            <div><dt><TriangleAlert size={14} aria-hidden="true" /> Atrasadas</dt><dd className={atrasadas ? 'ot-isis-alerta' : ''}>{atrasadas}</dd></div>
            <div><dt>Minhas demandas</dt><dd>{minhas}</dd></div>
          </dl>
          <div className="ot-barra" role="progressbar" aria-label="Progresso do quadro" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentual}><span style={{ width: `${percentual}%` }} /></div>
          <p className="ot-muted">{percentual}% concluído</p>
        </div>

        <div className="ot-isis-cartao">
          <h2>Etapas</h2>
          <ul className="ot-isis-etapas">
            {quadro.etapas.map((etapa) => (
              <li key={etapa.id}><span>{etapa.nome}</span><strong>{quadro.tarefas.filter((tarefa) => tarefa.etapaId === etapa.id).length}</strong></li>
            ))}
          </ul>
        </div>

        <button type="button" className="ot-btn ot-btn--primario ot-isis-kanban" onClick={aoAbrirKanban}>Abrir o Kanban <ArrowRight size={17} /></button>
      </aside>
    </div>
  );
}
