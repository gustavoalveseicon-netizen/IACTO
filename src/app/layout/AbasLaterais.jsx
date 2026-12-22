import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useRegistroAbas } from './AbasModulo.jsx';
import Assistente from '../../features/assistente/Assistente.jsx';
import ReportarProblema from '../../features/reportar-problema/ReportarProblema.jsx';
import { capturarTela } from '../../features/reportar-problema/captura.js';
import './abas-laterais.css';

const abas = [
  { id: 'reporte', simbolo: '!', titulo: 'Reportar' },
  { id: 'assistente', simbolo: '?', titulo: 'Assistente IACTO' },
];

export default function AbasLaterais({ usuario, modulo, onNavegar }) {
  const [abaAberta, setAbaAberta] = useState(null);
  const [capturando, setCapturando] = useState(false);
  const painelRef = useRef(null);
  const operacao = useRef(0);
  const registro = useRegistroAbas();
  // Módulo com painel próprio (Inteligência Organizacional, por exemplo) abre um painel lateral não modal.
  const painel = abaAberta?.comPainel ? registro?.[abaAberta.id] : null;

  // Se o módulo sai da tela, o painel dele fecha junto.
  useEffect(() => {
    if (abaAberta?.comPainel && !painel) setAbaAberta(null);
  }, [abaAberta, painel]);

  useEffect(() => {
    if (painel) painelRef.current?.focus();
  }, [painel]);

  useEffect(() => () => { operacao.current += 1; }, []);

  async function abrir(aba) {
    const atual = ++operacao.current;
    if (aba.id === 'assistente') {
      setCapturando(false);
      setAbaAberta({ ...aba, comPainel: false });
      return;
    }
    const comPainel = Boolean(registro?.[aba.id]);
    if (aba.id !== 'reporte' || comPainel) {
      setCapturando(false);
      setAbaAberta({ ...aba, comPainel });
      return;
    }
    setCapturando(true);
    let captura = null, erroCaptura = '';
    try { captura = await capturarTela(); }
    catch (erro) { erroCaptura = `Não foi possível capturar a tela: ${erro.message}. Você pode anexar um arquivo.`; }
    if (operacao.current === atual) {
      setCapturando(false);
      setAbaAberta({ ...aba, comPainel: false, captura, erroCaptura, modulo });
    }
  }

  return (
    <>
      <div className="abas-laterais" aria-label="Acessos rápidos de ajuda">
        {abas.map((aba) => (
          <button key={aba.id} type="button" className={`aba-lateral aba-lateral--${aba.id}`} aria-label={aba.titulo} aria-expanded={abaAberta?.id === aba.id} disabled={aba.id === 'reporte' && capturando} onClick={() => abrir(aba)}>
            <span className="aba-lateral-simbolo" aria-hidden="true">{aba.simbolo}</span>
            <span className="aba-lateral-rotulo" aria-hidden="true">{aba.id === 'reporte' && capturando ? 'Capturando…' : aba.titulo}</span>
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
      {abaAberta?.id === 'reporte' && !abaAberta.comPainel && <ReportarProblema usuario={usuario} modulo={abaAberta.modulo} capturaInicial={abaAberta.captura} erroCaptura={abaAberta.erroCaptura} onFechar={() => setAbaAberta(null)} />}
      {abaAberta?.id === 'assistente' && <Assistente usuario={usuario} modulo={modulo} painelModulo={registro?.assistente} onNavegar={onNavegar} onFechar={() => setAbaAberta(null)} />}
    </>
  );
}
