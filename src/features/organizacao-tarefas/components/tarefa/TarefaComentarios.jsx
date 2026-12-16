import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Avatar } from '../Avatar.jsx';
import { LIMITES } from '../../lib/modelo.js';
import { participanteDe } from '../../lib/permissoes.js';
import { formatarDataHora } from './formatos.js';

// Comentários: mais recentes primeiro; Ctrl+Enter envia. Cada pessoa exclui o próprio; o proprietário exclui qualquer um.
export default function TarefaComentarios({ ctx, tarefa }) {
  const { quadro, pode, atorId, perfil } = ctx;
  const [texto, setTexto] = useState('');
  const ordenados = [...tarefa.comentarios].reverse();

  function enviar() {
    if (!texto.trim()) return;
    if (ctx.despachar({ tipo: 'COMENTARIO_ADICIONAR', tarefaId: tarefa.id, texto })) setTexto('');
  }

  return (
    <section className="ot-tarefa-secao" aria-labelledby="ot-tarefa-comentarios">
      <h3 id="ot-tarefa-comentarios" className="ot-tarefa-secao-titulo">Comentários ({tarefa.comentarios.length})</h3>
      {pode.editarTarefas ? (
        <div className="ot-comentario-novo">
          <textarea
            className="ot-input" rows={2} value={texto} maxLength={LIMITES.comentario} placeholder="Escreva um comentário… (Ctrl+Enter para enviar)"
            aria-label="Novo comentário" onChange={(evento) => setTexto(evento.target.value)}
            onKeyDown={(evento) => { if (evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey)) { evento.preventDefault(); enviar(); } }}
          />
          <div className="ot-tarefa-acoes"><button type="button" className="ot-btn ot-btn--primario ot-btn--pequeno" disabled={!texto.trim()} onClick={enviar}>Comentar</button></div>
        </div>
      ) : <p className="ot-muted">Seu acesso é somente leitura: você não pode comentar.</p>}
      {ordenados.length > 0 ? (
        <ul className="ot-comentarios" role="list">
          {ordenados.map((comentario) => {
            const autor = participanteDe(quadro, comentario.autorId) || { id: comentario.autorId, nome: comentario.autorNome };
            const podeExcluir = pode.editarTarefas && (comentario.autorId === atorId || perfil === 'proprietario');
            return (
              <li key={comentario.id} className="ot-comentario">
                <Avatar participante={autor} tamanho={28} />
                <div className="ot-comentario-corpo">
                  <p className="ot-comentario-meta"><strong>{comentario.autorNome}</strong> <time dateTime={comentario.em}>{formatarDataHora(comentario.em)}</time></p>
                  <p className="ot-tarefa-texto">{comentario.texto}</p>
                </div>
                {podeExcluir && (
                  <button type="button" className="ot-icone-botao" aria-label={`Excluir comentário de ${comentario.autorNome}`} onClick={() => ctx.despachar({ tipo: 'COMENTARIO_EXCLUIR', tarefaId: tarefa.id, comentarioId: comentario.id })}><Trash2 size={15} /></button>
                )}
              </li>
            );
          })}
        </ul>
      ) : <p className="ot-muted">Nenhum comentário ainda.</p>}
    </section>
  );
}
