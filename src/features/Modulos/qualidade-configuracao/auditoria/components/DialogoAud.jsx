import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// Janela modal da Auditoria (usa <dialog>): fecha com Esc, com o X ou clicando fora.
// Uso: <DialogoAud titulo="..." subtitulo="..." aoFechar={...} largura="lg" rodape={<>botões</>}>conteúdo</DialogoAud>   (largura: sm | md | lg | xl)
export default function DialogoAud({ titulo, subtitulo, icone: Icone, aoFechar, largura = 'md', rodape, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  return (
    <dialog ref={ref} className={`aud-dialogo aud-dialogo--${largura}`} aria-label={titulo} onClose={aoFechar} onClick={(evento) => { if (evento.target === ref.current) ref.current.close(); }}>
      <header className="aud-dialogo-cabeca">
        {Icone && <span className="aud-dialogo-icone" aria-hidden="true"><Icone size={20} /></span>}
        <div>
          <h2>{titulo}</h2>
          {subtitulo && <p>{subtitulo}</p>}
        </div>
        <button type="button" className="aud-icone-botao" aria-label="Fechar" onClick={() => ref.current.close()}><X size={18} /></button>
      </header>
      <div className="aud-dialogo-corpo">{children}</div>
      {rodape && <footer className="aud-dialogo-rodape">{rodape}</footer>}
    </dialog>
  );
}
