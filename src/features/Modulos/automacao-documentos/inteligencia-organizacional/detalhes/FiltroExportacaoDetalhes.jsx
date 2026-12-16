import DialogoModal from './DialogoModal.jsx';

const TIPOS = ['Integrantes', 'Local', 'Serviço', 'Entidade'];

// "Filtro de exportação" da árvore: só visual, como na tela original (a exportação em Excel das estruturas fica na lista).
export default function FiltroExportacaoDetalhes({ aberto, onFechar }) {
  return (
    <DialogoModal aberto={aberto} onFechar={onFechar} largo titulo="Filtro de exportação">
      <div className="io-detalhes-dialogo-form">
        <header className="io-detalhes-dialogo-cabecalho">
          <span className="io-detalhes-filtro-selo">INTELIGÊNCIA ORGANIZACIONAL</span>
          <h2>Filtro de exportação</h2>
          <p>Selecione os dados e os níveis da estrutura que deseja incluir no Excel.</p>
        </header>
        <div className="io-detalhes-dialogo-corpo">
          <div className="io-detalhes-filtro-secoes">
            <section className="io-detalhes-filtro-secao">
              <h3>Dados para exportar</h3>
              <div className="io-detalhes-filtro-tipos">
                {TIPOS.map(tipo => (
                  <label key={tipo} className="io-detalhes-filtro-opcao"><input type="checkbox" disabled /><span>{tipo}</span><strong>—</strong></label>
                ))}
              </div>
            </section>
            <section className="io-detalhes-filtro-secao">
              <h3>Níveis da estrutura</h3>
              <p>As linhas mantêm os níveis superiores necessários para preservar o caminho, como no arquivo de referência.</p>
              <p className="io-detalhes-vazio">Os níveis da estrutura aparecerão aqui quando a exportação estiver disponível.</p>
            </section>
          </div>
          <p className="io-detalhes-filtro-status" role="status">Somente visual: a exportação em Excel ainda não está disponível nesta tela. Use Exportar na lista de estruturas.</p>
        </div>
        <footer className="io-detalhes-dialogo-acoes">
          <button type="button" className="io-detalhes-botao-cinza" data-foco-inicial onClick={onFechar}>Fechar</button>
          <button type="button" className="io-detalhes-botao" disabled>Exportar Excel</button>
        </footer>
      </div>
    </DialogoModal>
  );
}
