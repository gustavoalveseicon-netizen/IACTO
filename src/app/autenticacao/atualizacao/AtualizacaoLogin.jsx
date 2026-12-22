import { Layers3, Laptop, LockKeyholeOpen, Rocket, Settings, ShieldCheck } from 'lucide-react';
import logo from '../../../assets/logo-acto.svg';
import './atualizacao.css';

export default function AtualizacaoLogin({ continuar, erro }) {
  return <main className="atualizacao-login">
    <img className="atualizacao-login-logo" src={logo} alt="ACTO" />
    <section className="atualizacao-login-cartao" aria-labelledby="atualizacao-login-titulo">
      <div className="atualizacao-login-intro">
        <div className="atualizacao-login-ilustracao" aria-hidden="true">
          <Laptop className="atualizacao-login-notebook" strokeWidth={1} />
          <Settings className="atualizacao-login-engrenagem" strokeWidth={1.6} />
          <span />
        </div>
        <div className="atualizacao-login-texto">
          <h1 id="atualizacao-login-titulo">Sistema em Atualização</h1>
          <p>Há um aviso de atualização programada do IACTO para melhorias e novas funcionalidades.</p>
        </div>
      </div>
      <div className="atualizacao-login-informacao">
        <LockKeyholeOpen size={42} aria-hidden="true" />
        <div><h2>Aviso informativo</h2><p>O acesso continua disponível. Esta tela ainda não bloqueia o login.</p></div>
      </div>
      {erro && <p className="atualizacao-login-erro" role="alert">{erro}</p>}
      <div className="atualizacao-login-beneficios">
        <span><Rocket aria-hidden="true" /> Mais performance</span>
        <span><ShieldCheck aria-hidden="true" /> Mais segurança</span>
        <span><Layers3 aria-hidden="true" /> Novas funcionalidades</span>
      </div>
      <button type="button" className="atualizacao-login-continuar" onClick={continuar}>Continuar para o login</button>
    </section>
  </main>;
}
