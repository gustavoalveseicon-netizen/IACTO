import { LIMITES, limparLongo } from '../../lib/modelo.js';
import useCampoSincronizado from './useCampoSincronizado.js';

// Descrição: textarea com Salvar/Cancelar (Ctrl+Enter também salva). Para quem só lê, aparece como texto.
export default function TarefaDescricao({ ctx, tarefa }) {
  const [texto, setTexto] = useCampoSincronizado(tarefa.descricao);
  const alterada = limparLongo(texto, LIMITES.descricao) !== tarefa.descricao;

  function salvar() {
    if (!alterada) return;
    const novo = limparLongo(texto, LIMITES.descricao);
    if (ctx.despachar({ tipo: 'TAREFA_EDITAR', tarefaId: tarefa.id, dados: { descricao: novo } })) setTexto(novo);
  }

  function aoTeclar(evento) {
    if (evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey)) {
      evento.preventDefault();
      salvar();
    } else if (evento.key === 'Escape' && alterada) {
      evento.preventDefault();
      setTexto(tarefa.descricao);
    }
  }

  return (
    <section className="ot-tarefa-secao" aria-labelledby="ot-tarefa-descricao">
      <h3 id="ot-tarefa-descricao" className="ot-tarefa-secao-titulo">Descrição</h3>
      {ctx.pode.editarTarefas ? (
        <>
          <textarea
            className="ot-input ot-tarefa-descricao" value={texto} maxLength={LIMITES.descricao} rows={4} placeholder="Acrescente uma descrição mais detalhada…"
            aria-labelledby="ot-tarefa-descricao" onChange={(evento) => setTexto(evento.target.value)} onKeyDown={aoTeclar}
          />
          {alterada && (
            <div className="ot-tarefa-acoes">
              <button type="button" className="ot-btn ot-btn--primario ot-btn--pequeno" onClick={salvar}>Salvar</button>
              <button type="button" className="ot-btn ot-btn--pequeno" onClick={() => setTexto(tarefa.descricao)}>Cancelar</button>
            </div>
          )}
        </>
      ) : (
        <p className="ot-tarefa-texto">{tarefa.descricao || <span className="ot-muted">Sem descrição.</span>}</p>
      )}
    </section>
  );
}
