import { useState } from 'react';
import { Plus } from 'lucide-react';
import { LIMITES } from '../../lib/modelo.js';

// Campo + botão para acrescentar um item (subtarefa, item de checklist, nova checklist). Enter adiciona.
export default function NovoItem({ rotulo, placeholder, botao = 'Adicionar', aoAdicionar }) {
  const [texto, setTexto] = useState('');

  function enviar(evento) {
    evento.preventDefault();
    if (!texto.trim()) return;
    aoAdicionar(texto);
    setTexto('');
  }

  return (
    <form className="ot-novo-item" onSubmit={enviar}>
      <input className="ot-input" value={texto} maxLength={LIMITES.item} placeholder={placeholder} aria-label={rotulo} onChange={(evento) => setTexto(evento.target.value)} />
      <button type="submit" className="ot-btn ot-btn--pequeno" disabled={!texto.trim()}><Plus size={14} aria-hidden="true" /> {botao}</button>
    </form>
  );
}
