import { useEffect, useRef } from 'react';
import { ArrowDown, X } from 'lucide-react';
import ResultadoFinal from './ResultadoFinal.jsx';

// Popup mostrado quando a última consulta termina. Fecha com Esc, com o X ou clicando fora.
export default function PopupResultado({ resumo, resultado, aoFechar, aoVerNaPagina }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  return (
    <dialog ref={ref} className="vc-popup" aria-labelledby="vc-popup-titulo" onClose={aoFechar} onClick={(evento) => { if (evento.target === ref.current) ref.current.close(); }}>
      <div className="vc-popup-cabeca">
        <div>
          <span className="eyebrow">CONSULTA CONCLUÍDA</span>
          <h2 id="vc-popup-titulo">Resultado da verificação</h2>
        </div>
        <button type="button" className="vc-popup-x" aria-label="Fechar" onClick={() => ref.current.close()}><X size={18} /></button>
      </div>
      <div className="vc-popup-corpo"><ResultadoFinal resumo={resumo} resultado={resultado} /></div>
      <div className="vc-popup-rodape">
        <button type="button" className="aos-secondary" onClick={() => { ref.current.close(); aoVerNaPagina(); }}><ArrowDown size={15} /> Ver no final da página</button>
        <button type="button" className="aos-primary" onClick={() => ref.current.close()}>Fechar</button>
      </div>
    </dialog>
  );
}
