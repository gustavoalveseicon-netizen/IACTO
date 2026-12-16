import { useState } from 'react';
import DialogoModal from '../detalhes/DialogoModal.jsx';
import { MAX_DESCRICAO, MAX_NOME } from '../lib/edicaoEstrutura.js';

function FormularioNova({ pai, gravando, erro, onSalvar, onCancelar }) {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  return (
    <form className="io-detalhes-dialogo-form" noValidate onSubmit={evento => { evento.preventDefault(); onSalvar({ nome, descricao }); }}>
      <header className="io-detalhes-dialogo-cabecalho">
        <h2>Nova estrutura</h2>
        <p>Será criada dentro de: {pai}</p>
      </header>
      <div className="io-detalhes-dialogo-corpo">
        <label className="io-detalhes-label" htmlFor="io-detalhes-nova-nome">Nome Estrutura</label>
        <input className="io-detalhes-input" id="io-detalhes-nova-nome" maxLength={MAX_NOME} autoComplete="off" data-foco-inicial
          disabled={gravando} value={nome} onChange={evento => setNome(evento.target.value)} aria-describedby="io-detalhes-nova-status" />
        <label className="io-detalhes-label" htmlFor="io-detalhes-nova-descricao">Descrição Estrutura</label>
        <textarea className="io-detalhes-input io-detalhes-descricao" id="io-detalhes-nova-descricao" maxLength={MAX_DESCRICAO}
          disabled={gravando} value={descricao} onChange={evento => setDescricao(evento.target.value)} aria-describedby="io-detalhes-nova-status" />
        <p className="io-detalhes-dialogo-status" id="io-detalhes-nova-status" role="alert" hidden={!erro}>{erro}</p>
      </div>
      <footer className="io-detalhes-dialogo-acoes">
        <button type="button" className="io-detalhes-botao-cinza" disabled={gravando} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="io-detalhes-botao" disabled={gravando}>{gravando ? 'Gravando…' : 'Criar estrutura'}</button>
      </footer>
    </form>
  );
}

// Nova estrutura (filha da selecionada). O nome é validado no ACTO antes de gravar.
export default function DialogoNovaEstrutura({ aberto, pai, gravando, erro, onSalvar, onFechar }) {
  return (
    <DialogoModal aberto={aberto} onFechar={onFechar} bloqueado={gravando} titulo="Nova estrutura">
      <FormularioNova pai={pai} gravando={gravando} erro={erro} onSalvar={onSalvar} onCancelar={onFechar} />
    </DialogoModal>
  );
}
