import { useEffect, useRef } from 'react';

export default function DialogoPainel({ titulo, onClose, ocupado = false, children }) {
  const ref = useRef(null);
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog className="painel-modal" ref={ref} aria-label={titulo} onCancel={e => { e.preventDefault(); if (!ocupado) onClose(); }}>
    <div className="painel-actions"><h2>{titulo}</h2><button disabled={ocupado} onClick={onClose}>Fechar</button></div>
    {children}
  </dialog>;
}
