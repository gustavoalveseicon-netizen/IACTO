import { useEffect, useRef } from 'react';
import { ArrowLeft, BookOpenText, ExternalLink } from 'lucide-react';
import './implantacao-ia.css';

const BASE = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/implantacao-ia/app`;

// Implantação IA · o módulo original do IACTO roda num quadro isolado (mesma origem),
// para preservar telas, estilos e atalhos sem conflitar com o restante do IACTO-REACT.
export default function ImplantacaoIaPage({ onBack, admin }) {
  const quadro = useRef(null);

  useEffect(() => {
    const ouvir = (evento) => {
      if (evento.origin !== window.location.origin || evento.source !== quadro.current?.contentWindow) return;
      if (evento.data?.tipo === 'implantacao-ia:voltar') onBack();
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, [onBack]);

  return (
    <div className="impl">
      <div className="impl-barra">
        <button type="button" onClick={onBack}><ArrowLeft size={16} /> Voltar para Qualidade &amp; Configuração</button>
        <span />
        {admin && <a href={`${BASE}/isis-skills.html`} target="_blank" rel="noopener"><BookOpenText size={15} /> Skills da Ísis</a>}
        <a href={`${BASE}/index.html`} target="_blank" rel="noopener"><ExternalLink size={15} /> Abrir em tela cheia</a>
      </div>
      <iframe ref={quadro} src={`${BASE}/index.html`} title="Implantação IA" allow="clipboard-read; clipboard-write; microphone" />
    </div>
  );
}
