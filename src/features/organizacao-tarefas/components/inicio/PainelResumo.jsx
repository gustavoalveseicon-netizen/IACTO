import { CheckCircle2, History } from 'lucide-react';
import { atividadesRecentes, formatarData, tarefasPendentes } from '../../lib/consultas.js';
import { tempoRelativo } from './tempo.js';
import '../../styles/inicio.css';

const ROTULO_PRAZO = { atrasada: 'Atrasada', hoje: 'Vence hoje', proxima: 'Em breve' };

// Dois painéis da tela inicial: tarefas pendentes atribuídas ao usuário e atividades recentes dos quadros.
export default function PainelResumo({ estado, usuario, aoAbrirQuadro, aoAbrirTarefa }) {
  const pendentes = tarefasPendentes(estado, usuario.id);
  const atividades = atividadesRecentes(estado, usuario.id, 12);
  return (
    <div className="ot-resumo">
      <section className="ot-painel" aria-labelledby="ot-pendentes-titulo">
        <h2 id="ot-pendentes-titulo" className="ot-painel-titulo">
          <CheckCircle2 size={17} aria-hidden="true" /> Tarefas pendentes <span className="ot-grupo-contagem">{pendentes.length}</span>
        </h2>
        {pendentes.length === 0 ? (
          <p className="ot-muted ot-resumo-vazio">Nenhuma tarefa pendente atribuída a você.</p>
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

      <section className="ot-painel" aria-labelledby="ot-atividades-titulo">
        <h2 id="ot-atividades-titulo" className="ot-painel-titulo"><History size={17} aria-hidden="true" /> Atividades recentes</h2>
        {atividades.length === 0 ? (
          <p className="ot-muted ot-resumo-vazio">Nenhuma atividade ainda. As mudanças nos seus quadros aparecerão aqui.</p>
        ) : (
          <ul className="ot-resumo-lista">
            {atividades.map((item) => (
              <li key={`${item.quadroId}-${item.id}`}>
                <button type="button" className="ot-resumo-item" onClick={() => aoAbrirQuadro(item.quadroId)}>
                  <span className="ot-resumo-texto">
                    <span>{item.texto}</span>
                    <span className="ot-muted">{item.quadroNome} · {tempoRelativo(item.em)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
