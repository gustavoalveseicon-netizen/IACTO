import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

// Janela modal acessível (usa <dialog>): fecha com Esc, com o botão X ou clicando fora; devolve o foco ao fechar.
// Uso: <DialogoBase titulo="..." aoFechar={...} largura="lg">conteúdo</DialogoBase>   (largura: sm | md | lg)
export default function DialogoBase({ titulo, subtitulo, aoFechar, largura = 'md', rodape, children, className = '', icone: Icone }) {
  const ref = useRef(null);
  const idTitulo = useId();

  // Ao desmontar, o próprio <dialog> sai da página (e fecha junto); chamar close() aqui dispararia `onClose` sem o usuário fechar.
  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  return (
    <dialog
      ref={ref} className={`ot-dialogo ot-dialogo--${largura} ${className}`.trim()} aria-labelledby={idTitulo}
      onClose={aoFechar} onClick={(evento) => { if (evento.target === ref.current) ref.current.close(); }}
    >
      <div className="ot-dialogo-cabeca">
        {Icone && <span className="ot-dialogo-icone" aria-hidden="true"><Icone size={25} /></span>}
        <div>
          <h2 id={idTitulo}>{titulo}</h2>
          {subtitulo && <p className="ot-muted">{subtitulo}</p>}
        </div>
        <button type="button" className="ot-icone-botao" aria-label="Fechar" onClick={() => ref.current.close()}><X size={18} /></button>
      </div>
      <div className="ot-dialogo-corpo">{children}</div>
      {rodape && <div className="ot-dialogo-rodape">{rodape}</div>}
    </dialog>
  );
}
