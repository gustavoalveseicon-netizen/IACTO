import { janelaDePaginas } from '../lib/tabelaDetalhes.js';

// Navegação entre páginas (Anterior, janela de números, Próximo). `pagina` vem de paginar/paginarLinhas.
export default function PaginacaoDetalhes({ pagina, onIr, rotulo = 'Paginação' }) {
  return (
    <nav className="io-detalhes-paginacao" aria-label={rotulo}>
      <button type="button" disabled={pagina.pagina <= 1} onClick={() => onIr(pagina.pagina - 1)}>Anterior</button>
      {janelaDePaginas(pagina.pagina, pagina.paginas).map(numero => (
        <button key={numero} type="button" className={numero === pagina.pagina ? 'atual' : ''}
          aria-label={`Página ${numero}`} aria-current={numero === pagina.pagina ? 'page' : undefined} onClick={() => onIr(numero)}>{numero}</button>
      ))}
      <button type="button" disabled={pagina.pagina >= pagina.paginas} onClick={() => onIr(pagina.pagina + 1)}>Próximo</button>
    </nav>
  );
}
