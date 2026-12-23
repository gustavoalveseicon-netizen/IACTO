import { useState } from 'react';
import './biblioteca.css';

// Ensina algo à Ísis direto da conversa; vale para as próximas respostas.
export default function EnsinarIsis({ onSalvar }) {
  const [aberto, setAberto] = useState(false), [texto, setTexto] = useState(''), [estado, setEstado] = useState('');
  async function salvar(evento) {
    evento.preventDefault();
    setEstado('salvando');
    try { await onSalvar(texto.trim()); setEstado('salvo'); }
    catch (e) { setEstado(e.message); }
  }
  if (estado === 'salvo') return <p className="biblioteca-ensinado" role="status">Aprendido. A Ísis vai considerar isso nas próximas respostas.</p>;
  if (!aberto) return <button type="button" className="biblioteca-ensinar" onClick={() => setAberto(true)}>Corrigir ou ensinar a Ísis</button>;
  return <form className="biblioteca-ensino" onSubmit={salvar}>
    <textarea aria-label="O que a Ísis deve saber" placeholder="Ex.: na integração PRUC, pessoa usa valor fixo 1." value={texto}
      maxLength={600} rows={3} required autoFocus onChange={e => setTexto(e.target.value)} />
    {estado && estado !== 'salvando' && <p role="alert">{estado}</p>}
    <div>
      <button type="button" onClick={() => setAberto(false)}>Cancelar</button>
      <button type="submit" disabled={estado === 'salvando' || !texto.trim()}>Salvar</button>
    </div>
  </form>;
}
