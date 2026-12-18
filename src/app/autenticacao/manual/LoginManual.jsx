import { useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import logo from '../../../assets/logo-acto.svg';
import { iniciais } from '../../../features/organizacao-tarefas/lib/consultas.js';
import { useAutenticacao } from '../AutenticacaoProvider.jsx';
import { USUARIOS_TESTE, exigeSenha } from '../usuariosTeste.js';
import './login.css';

export default function LoginManual({ voltar }) {
  const { entrar } = useAutenticacao();
  const [escolhido, setEscolhido] = useState(USUARIOS_TESTE[0].id);
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');

  function escolher(id) {
    setEscolhido(id);
    setSenha('');
    setErro('');
  }

  function enviar(evento) {
    evento.preventDefault();
    if (!entrar(escolhido, senha)) {
      setErro('Senha incorreta. Tente novamente.');
      setSenha('');
    }
  }

  return (
    <main className="login">
      <form className="login-cartao" onSubmit={enviar} aria-labelledby="login-titulo">
        <button type="button" className="login-voltar" onClick={voltar}><ArrowLeft size={16} aria-hidden="true" /> Voltar</button>
        <img className="login-logo" src={logo} alt="ACTO" />
        <h1 id="login-titulo">Bem-vindo ao IACTO</h1>
        <p className="login-sub">Ambiente de teste. Escolha o usuário para entrar.</p>

        <fieldset className="login-usuarios">
          <legend className="login-so-leitor">Usuário de teste</legend>
          {USUARIOS_TESTE.map((usuario) => (
            <label key={usuario.id} className={escolhido === usuario.id ? 'login-usuario login-usuario--ativo' : 'login-usuario'}>
              <input type="radio" name="usuario-teste" value={usuario.id} checked={escolhido === usuario.id} onChange={() => escolher(usuario.id)} />
              <span className="login-avatar" aria-hidden="true">{iniciais(usuario.nome)}</span>
              <span className="login-usuario-texto"><strong>{usuario.nome}</strong><small>{usuario.papel}</small></span>
            </label>
          ))}
        </fieldset>

        {exigeSenha(escolhido) && (
          <label className="login-senha">Senha
            <input type="password" value={senha} onChange={(evento) => { setSenha(evento.target.value); setErro(''); }} autoComplete="off" placeholder="Digite a senha" aria-invalid={erro ? true : undefined} aria-describedby="login-erro" />
          </label>
        )}
        <p id="login-erro" className="login-erro" role={erro ? 'alert' : undefined}>{erro}</p>

        <button type="submit" className="login-entrar">Entrar <ArrowRight size={17} aria-hidden="true" /></button>
      </form>
    </main>
  );
}
