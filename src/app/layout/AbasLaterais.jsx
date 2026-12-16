import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useRegistroAbas } from './abasModulo.jsx';
import './abas-laterais.css';

const abas = [
  { id: 'reporte', simbolo: '!', titulo: 'Reportar problema', mensagem: 'O envio de relatos ainda está em desenvolvimento.' },
  { id: 'assistente', simbolo: '?', titulo: 'Assistente IACTO', mensagem: 'O assistente ainda está em desenvolvimento.' },
];

export default function AbasLaterais() {
  const [abaAberta, setAbaAberta] = useState(null);
  const dialogRef = useRef(null);
  const painelRef = useRef(null);
  const registro = useRegistroAbas();
  // Módulo com painel próprio (Inteligência Organizacional, por exemplo) abre um painel lateral não modal.
  const painel = abaAberta?.comPainel ? registro?.[abaAberta.id] : null;

  useEffect(() => {
    if (abaAberta && !abaAberta.comPainel) dialogRef.current?.showModal();
  }, [abaAberta]);

  // Se o módulo sai da tela, o painel dele fecha junto.
  useEffect(() => {
    if (abaAberta?.comPainel && !painel) setAbaAberta(null);
  }, [abaAberta, painel]);

  useEffect(() => {
    if (painel) painelRef.current?.focus();
  }, [painel]);

  function abrir(aba) {
    setAbaAberta({ ...aba, comPainel: Boolean(registro?.[aba.id]) });
  }

  return (
    <>
      <div className="abas-laterais" aria-label="Acessos rápidos de ajuda">
        {abas.map((aba) => (
          <button key={aba.id} type="button" className={`aba-lateral aba-lateral--${aba.id}`} aria-label={aba.titulo} aria-expanded={abaAberta?.id === aba.id && Boolean(painel)} onClick={() => abrir(aba)}>
            <span className="aba-lateral-simbolo" aria-hidden="true">{aba.simbolo}</span>
            <span className="aba-lateral-rotulo" aria-hidden="true">{aba.titulo}</span>
          </button>
        ))}
      </div>
      {painel && (
        <aside ref={painelRef} className="aba-painel" aria-labelledby="aba-painel-titulo" tabIndex={-1}
          onKeyDown={(event) => { if (event.key === 'Escape') setAbaAberta(null); }}>
          <header className="aba-dialogo-cabecalho">
            <h2 id="aba-painel-titulo">{abaAberta.titulo} · {registro.modulo}</h2>
            <button type="button" className="icon-button" aria-label="Fechar" onClick={() => setAbaAberta(null)}><X size={18} /></button>
          </header>
          <div className="aba-painel-corpo">
            <painel.Componente {...painel.props} onFechar={() => setAbaAberta(null)} />
          </div>
        </aside>
      )}
      {abaAberta && !abaAberta.comPainel && (
        <dialog ref={dialogRef} className="aba-dialogo" aria-labelledby="aba-dialogo-titulo" onClose={() => setAbaAberta(null)}>
          <header className="aba-dialogo-cabecalho">
            <h2 id="aba-dialogo-titulo">{abaAberta.titulo}</h2>
            <button type="button" className="icon-button" aria-label="Fechar" onClick={() => dialogRef.current.close()}><X size={18} /></button>
          </header>
          <p>{abaAberta.mensagem}</p>
          <button type="button" className="back-button" onClick={() => dialogRef.current.close()}>Entendi</button>
        </dialog>
      )}
    </>
  );
}
