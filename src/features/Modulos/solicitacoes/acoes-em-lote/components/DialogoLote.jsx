import { useEffect, useId, useRef } from 'react';

export default function DialogoLote({ titulo, onFechar, ocupado, children }) {
  const dialogo = useRef(null);
  const id = useId();
  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    return () => elemento.close();
  }, []);
  return <dialog className="lote-dialogo" ref={dialogo} aria-labelledby={id} onCancel={e => { e.preventDefault(); if (!ocupado) onFechar(); }}>
    <div className="lote-actions"><h2 id={id}>{titulo}</h2><button type="button" disabled={ocupado} onClick={onFechar} aria-label="Fechar diálogo">Fechar</button></div>
    {children}
  </dialog>;
}
