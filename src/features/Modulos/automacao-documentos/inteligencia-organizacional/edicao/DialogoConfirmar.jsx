import DialogoModal from '../detalhes/DialogoModal.jsx';

// Confirmação de ação destrutiva (remover integrante, local ou entidade). `confirmacao` = { titulo, texto, rotuloOk } ou null.
export default function DialogoConfirmar({ confirmacao, onResponder }) {
  return (
    <DialogoModal aberto={!!confirmacao} onFechar={() => onResponder(false)} titulo={confirmacao?.titulo || 'Confirmar'}>
      {confirmacao && (
        <form className="io-detalhes-dialogo-form" onSubmit={evento => { evento.preventDefault(); onResponder(true); }}>
          <header className="io-detalhes-dialogo-cabecalho"><h2>{confirmacao.titulo}</h2></header>
          <div className="io-detalhes-dialogo-corpo"><p className="io-detalhes-dialogo-alerta">{confirmacao.texto}</p></div>
          <footer className="io-detalhes-dialogo-acoes">
            <button type="button" className="io-detalhes-botao-cinza" data-foco-inicial onClick={() => onResponder(false)}>Cancelar</button>
            <button type="submit" className="io-detalhes-botao io-detalhes-botao-excluir">{confirmacao.rotuloOk}</button>
          </footer>
        </form>
      )}
    </DialogoModal>
  );
}
