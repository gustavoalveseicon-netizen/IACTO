import { useState } from 'react';
import { Plus, Tag, X } from 'lucide-react';

export default function TarefaEtiquetas({ ctx, tarefa }) {
  const [texto, setTexto] = useState(''), [erro, setErro] = useState('');
  const etiquetas = tarefa.etiquetas || [];
  function adicionar() {
    const nome = texto.trim().replace(/\s+/g, ' ');
    if (!nome) { setErro('Informe uma etiqueta.'); return; }
    if (etiquetas.some(e => e.toLocaleLowerCase('pt-BR') === nome.toLocaleLowerCase('pt-BR'))) { setErro('Essa etiqueta já foi adicionada.'); return; }
    if (etiquetas.length >= 20) { setErro('Limite de 20 etiquetas por tarefa.'); return; }
    ctx.despachar({ tipo: 'TAREFA_EDITAR', tarefaId: tarefa.id, dados: { etiquetas: [...etiquetas, nome] } });
    setTexto(''); setErro('');
  }
  return <section className="ot-bloco" aria-label="Etiquetas">
    <h3><Tag size={16} /> Etiquetas</h3>
    <div className="ot-criar-etapas">{etiquetas.map(etiqueta => <span key={etiqueta} className="ot-criar-etapa">{etiqueta}
      {ctx.pode.editarTarefas && <button type="button" aria-label={`Remover etiqueta ${etiqueta}`} onClick={() => ctx.despachar({ tipo: 'TAREFA_EDITAR', tarefaId: tarefa.id, dados: { etiquetas: etiquetas.filter(e => e !== etiqueta) } })}><X size={13} /></button>}
    </span>)}</div>
    {ctx.pode.editarTarefas && <div className="ot-criar-nova-etapa"><input className="ot-input" value={texto} onChange={e => { setTexto(e.target.value); setErro(''); }} maxLength={40} aria-label="Nova etiqueta" placeholder="Nova etiqueta" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionar(); } }} /><button type="button" className="ot-btn" onClick={adicionar}><Plus size={15} /> Adicionar</button></div>}
    {erro && <p className="ot-erro" role="alert">{erro}</p>}
  </section>;
}
