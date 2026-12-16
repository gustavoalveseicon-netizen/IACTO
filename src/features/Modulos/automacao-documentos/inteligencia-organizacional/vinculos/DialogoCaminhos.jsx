import { useEffect, useRef } from 'react';
import { Network, X } from 'lucide-react';
import { estruturasDoIntegrante } from '../lib/vinculos.js';
import { notasCaminhos } from './textos.js';

// "Saber mais": todas as estruturas em que o integrante aparece, com o caminho completo.
export default function DialogoCaminhos({ retrato, chave, aoFechar }) {
  const ref = useRef(null);
  const { nome, estruturas } = estruturasDoIntegrante(retrato.indice, chave);
  const nota = notasCaminhos(retrato);

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  return (
    <dialog ref={ref} className="io-modal io-vinculos-modal" aria-labelledby="io-vinculos-modal-titulo"
      onClose={aoFechar} onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <header className="io-modal-cabecalho">
        <h3 id="io-vinculos-modal-titulo"><Network size={16} aria-hidden="true" /> <span>{nome || 'Integrante'}</span></h3>
        <button type="button" className="io-modal-fechar" aria-label="Fechar" onClick={() => ref.current?.close()}><X size={16} aria-hidden="true" /></button>
      </header>
      <div className="io-vinculos-modal-corpo">
        <p className="io-vinculos-modal-resumo">
          {estruturas.length === 1
            ? 'Aparece em 1 estrutura. Caminho completo:'
            : `Aparece em ${estruturas.length.toLocaleString('pt-BR')} estruturas. Caminhos completos:`}
        </p>
        {nota && <p className="io-vinculos-modal-nota">{nota}</p>}
        <ul className="io-vinculos-caminhos">
          {estruturas.map(estrutura => (
            <li key={estrutura.codigo} aria-label={'Caminho completo: ' + estrutura.caminho.join(' > ')}>
              {estrutura.caminho.map((passo, posicao) => (
                <span key={posicao} className="io-vinculos-passo">
                  {posicao > 0 && <span className="io-vinculos-separador" aria-hidden="true">›</span>}
                  <span className="io-vinculos-no">{passo}</span>
                </span>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
