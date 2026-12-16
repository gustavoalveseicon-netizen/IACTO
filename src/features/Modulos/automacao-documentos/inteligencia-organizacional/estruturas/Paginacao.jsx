import { janelaPaginas } from '../lib/estruturas.js';

export default function Paginacao({ pagina, paginas, onIr, rotulo = 'Paginação' }) {
  const botao = (texto, destino, { atual = false, desabilitado = false } = {}) => (
    <button key={texto + destino} type="button" className={atual ? 'io-atual' : undefined} disabled={desabilitado || atual}
      aria-current={atual ? 'page' : undefined} onClick={() => onIr(destino)}>{texto}</button>
  );
  return (
    <nav className="io-paginacao" aria-label={rotulo}>
      {botao('Anterior', pagina - 1, { desabilitado: pagina <= 1 })}
      {janelaPaginas(pagina, paginas).map((n, i) => (n === '…'
        ? <span key={'r' + i} aria-hidden="true">…</span>
        : botao(String(n), n, { atual: n === pagina })))}
      {botao('Próximo', pagina + 1, { desabilitado: pagina >= paginas })}
    </nav>
  );
}
