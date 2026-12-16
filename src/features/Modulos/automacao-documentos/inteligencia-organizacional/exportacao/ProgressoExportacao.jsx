import { useEffect, useRef } from 'react';
import { Check, CircleX, Download, Settings, TriangleAlert } from 'lucide-react';

const ICONES = { rodando: Settings, concluido: Check, 'com-avisos': TriangleAlert, 'com-erro': CircleX };

// "Mapeando dados" e, depois, a revisão: avisos, contagens por estrutura e o download.
export default function ProgressoExportacao({ exec, onInterromper, onVoltar, onBaixar, onFechar }) {
  const tituloRef = useRef(null);
  const listaRef = useRef(null);
  const Icone = ICONES[exec.estado];
  const rodando = exec.fase === 'executando';

  useEffect(() => { tituloRef.current?.focus(); }, []);
  useEffect(() => {
    const lista = listaRef.current;
    if (lista && rodando) lista.scrollTop = lista.scrollHeight;
  }, [exec.registro, rodando]);

  return (
    <div>
      <div className="io-exp-carregando">
        <span className={`io-exp-engrenagem ${exec.estado}`} aria-hidden="true"><Icone size={28} /></span>
        <div>
          <strong ref={tituloRef} tabIndex={-1}>{exec.titulo}</strong>
          <span className="io-exp-atual" role="status" aria-live="polite">{exec.atual}</span>
        </div>
      </div>
      <progress className="io-exp-barra" max="100" value={exec.valor} aria-label="Andamento da exportação" />
      <p className="io-exp-percentual">{exec.percentualTexto}</p>
      <ul className="io-exp-registro" ref={listaRef} aria-label="Estruturas mapeadas e avisos">
        {exec.registro.map(item => <li key={item.id} className={item.classe || undefined}>{item.texto}</li>)}
      </ul>
      <div className="io-exp-acoes">
        {rodando ? (
          <button type="button" className="aos-secondary" onClick={onInterromper}>Cancelar</button>
        ) : (
          <>
            <button type="button" className="aos-secondary" onClick={onVoltar}>Voltar à seleção</button>
            {exec.podeBaixar && (
              <button type="button" className="aos-primary" onClick={onBaixar}>
                <Download size={15} aria-hidden="true" /> {exec.textoBaixar}
              </button>
            )}
            <button type="button" className="aos-secondary" onClick={onFechar}>Fechar</button>
          </>
        )}
      </div>
    </div>
  );
}
