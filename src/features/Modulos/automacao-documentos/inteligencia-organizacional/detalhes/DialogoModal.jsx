import { useEffect, useRef } from 'react';

// <dialog> modal controlado: `aberto` decide se está aberto. Enquanto `bloqueado` (gravação em andamento),
// Esc e clique no fundo não fecham. O conteúdo só existe enquanto aberto, então cada abertura começa do zero.
// O elemento com data-foco-inicial recebe o foco ao abrir.
export default function DialogoModal({ aberto, onFechar, bloqueado = false, titulo, largo = false, className = '', children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (aberto && !dialogo.open) {
      dialogo.showModal();
      dialogo.querySelector('[data-foco-inicial]')?.focus();
    } else if (!aberto && dialogo.open) {
      dialogo.close();
    }
  }, [aberto]);

  return (
    <dialog ref={ref} className={`io-detalhes-dialogo${largo ? ' io-detalhes-dialogo-largo' : ''} ${className}`.trim()} aria-label={titulo}
      onCancel={evento => { evento.preventDefault(); if (!bloqueado) onFechar(); }}
      onClick={evento => { if (evento.target === ref.current && !bloqueado) onFechar(); }}>
      {aberto ? children : null}
    </dialog>
  );
}
