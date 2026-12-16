import { useState } from 'react';
import DialogoModal from '../detalhes/DialogoModal.jsx';

function FormularioExcluir({ info, gravando, erro, onConfirmar, onCancelar }) {
  const [motivo, setMotivo] = useState('');
  const travada = info.subordinadas > 0;
  return (
    <form className="io-detalhes-dialogo-form" noValidate onSubmit={evento => { evento.preventDefault(); onConfirmar(motivo); }}>
      <header className="io-detalhes-dialogo-cabecalho">
        <h2>Excluir estrutura</h2>
        <p>{info.nome}</p>
      </header>
      <div className="io-detalhes-dialogo-corpo">
        <p className="io-detalhes-dialogo-alerta">
          {travada
            ? `Esta estrutura tem ${info.subordinadas} estrutura(s) subordinada(s). Para evitar uma exclusão em cadeia, esta tela só exclui estruturas sem subordinadas: exclua ou mova as subordinadas antes.`
            : 'A estrutura será excluída no ACTO e esta tela não permite desfazer.'}
        </p>
        {info.vinculos && <p className="io-detalhes-dialogo-info">{info.vinculos}</p>}
        <label className="io-detalhes-label" htmlFor="io-detalhes-excluir-motivo">Motivo da exclusão</label>
        <textarea className="io-detalhes-input io-detalhes-descricao" id="io-detalhes-excluir-motivo" maxLength={500} placeholder="Inserir o motivo da exclusão"
          data-foco-inicial={travada ? undefined : ''} disabled={gravando || travada} value={motivo} onChange={evento => setMotivo(evento.target.value)}
          aria-describedby="io-detalhes-excluir-status" />
        <p className="io-detalhes-dialogo-status" id="io-detalhes-excluir-status" role="alert" hidden={!erro}>{erro}</p>
      </div>
      <footer className="io-detalhes-dialogo-acoes">
        <button type="button" className="io-detalhes-botao-cinza" disabled={gravando} data-foco-inicial={travada ? '' : undefined} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="io-detalhes-botao io-detalhes-botao-excluir" disabled={gravando || travada}>{gravando ? 'Gravando…' : 'Excluir estrutura'}</button>
      </footer>
    </form>
  );
}

// Excluir estrutura: motivo obrigatório; travada enquanto houver estruturas subordinadas.
export default function DialogoExcluirEstrutura({ aberto, info, gravando, erro, onConfirmar, onFechar }) {
  return (
    <DialogoModal aberto={aberto && !!info} onFechar={onFechar} bloqueado={gravando} titulo="Excluir estrutura">
      {info && <FormularioExcluir info={info} gravando={gravando} erro={erro} onConfirmar={onConfirmar} onCancelar={onFechar} />}
    </DialogoModal>
  );
}
