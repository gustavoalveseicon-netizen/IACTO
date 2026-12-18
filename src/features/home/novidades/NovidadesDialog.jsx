import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { VERSOES, formatarData } from './versoes.js';
import './novidades.css';

// Popup "Novidades e atualizações": lista de versões à esquerda e detalhes da versão escolhida à direita
// (em telas estreitas os detalhes ficam abaixo da lista). Fecha com o X, Esc ou clicando fora; o foco volta ao aviso.
export default function NovidadesDialog({ aoFechar, versaoInicial = VERSOES[0].versao }) {
  const ref = useRef(null);
  const [escolhida, setEscolhida] = useState(versaoInicial);
  const versao = VERSOES.find((item) => item.versao === escolhida) || VERSOES[0];

  useEffect(() => {
    const dialogo = ref.current;
    if (dialogo && !dialogo.open) dialogo.showModal();
  }, []);

  return (
    <dialog ref={ref} className="novidades-dialogo" aria-labelledby="novidades-titulo" onClose={aoFechar} onClick={(evento) => { if (evento.target === ref.current) ref.current.close(); }}>
      <div className="novidades-cabeca">
        <div>
          <h2 id="novidades-titulo">Novidades e atualizações</h2>
          <p>Selecione uma versão para ver os detalhes.</p>
        </div>
        <button type="button" className="icon-button" aria-label="Fechar" onClick={() => ref.current.close()}><X size={19} /></button>
      </div>

      <div className="novidades-corpo">
        <ul className="novidades-lista" aria-label="Versões">
          {VERSOES.map((item) => (
            <li key={item.versao}>
              <button type="button" className={`novidades-versao${item.versao === versao.versao ? ' novidades-versao--ativa' : ''}`} aria-pressed={item.versao === versao.versao} onClick={() => setEscolhida(item.versao)}>
                <strong>{item.versao}</strong>
                <span>{item.titulo}</span>
                <small>{formatarData(item.publicadoEm)}</small>
              </button>
            </li>
          ))}
        </ul>

        <article className="novidades-detalhe" aria-live="polite">
          <span className="novidades-selo">Versão {versao.versao}</span>
          <h3>{versao.titulo}</h3>
          <p className="novidades-data">Publicado em {formatarData(versao.publicadoEm)}</p>
          <p>{versao.resumo}</p>
          <ul>{versao.itens.map((texto) => <li key={texto}>{texto}</li>)}</ul>
          {versao.ilustrativo && <p className="novidades-nota">Conteúdo ilustrativo do protótipo.</p>}
        </article>
      </div>
    </dialog>
  );
}
