import { useLayoutEffect, useRef } from 'react';
import { LIMITES, limpar } from '../../lib/modelo.js';
import useCampoSincronizado from './useCampoSincronizado.js';

// Título editável (cresce com o texto): salva ao sair do campo ou com Enter; Esc desfaz a edição em andamento.
export default function TarefaTitulo({ ctx, tarefa }) {
  const editavel = ctx.pode.editarTarefas;
  const [titulo, setTitulo] = useCampoSincronizado(tarefa.titulo);
  const campo = useRef(null);

  useLayoutEffect(() => {
    campo.current.style.height = 'auto';
    campo.current.style.height = `${campo.current.scrollHeight + 2}px`;
  }, [titulo]);

  function salvar() {
    const novo = limpar(titulo, LIMITES.titulo);
    if (!novo) {
      setTitulo(tarefa.titulo);
      return;
    }
    if (novo !== tarefa.titulo) ctx.despachar({ tipo: 'TAREFA_EDITAR', tarefaId: tarefa.id, dados: { titulo: novo } });
    setTitulo(novo);
  }

  function aoTeclar(evento) {
    if (evento.key === 'Enter') {
      evento.preventDefault();
      evento.target.blur();
    } else if (evento.key === 'Escape' && titulo !== tarefa.titulo) {
      evento.preventDefault();
      setTitulo(tarefa.titulo);
    }
  }

  return (
    <textarea
      ref={campo} rows={1} className="ot-tarefa-titulo" value={titulo} maxLength={LIMITES.titulo} readOnly={!editavel} aria-label="Título da tarefa"
      onChange={(evento) => setTitulo(evento.target.value.replace(/\n/g, ' '))} onBlur={editavel ? salvar : undefined} onKeyDown={editavel ? aoTeclar : undefined}
    />
  );
}
