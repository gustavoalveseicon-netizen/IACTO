import { useState } from 'react';
import { EyeOff, Headset, LockKeyhole } from 'lucide-react';
import logo from '../../../assets/logo-acto.svg';
import './entrada.css';

export default function EntradaLogin({ abrirManual }) {
  const [aviso, setAviso] = useState(false);

  return <main className="entrada-login">
    <div className="entrada-login-conteudo">
      <section className="entrada-login-cartao" aria-labelledby="entrada-login-titulo">
        <div className="entrada-login-marca">
          <div className="entrada-login-logo">
            <img src={logo} alt="ACTO" />
            <span aria-hidden="true" className="entrada-login-logo-destaque" />
          </div>
          <span className="entrada-login-brilho" aria-hidden="true" />
          <p>Sistema de Implantação e<br />Gestão Automatizada</p>
        </div>
        <div className="entrada-login-acesso">
          <div className="entrada-login-cadeado" aria-hidden="true"><LockKeyhole size={42} strokeWidth={1.8} /></div>
          <p className="entrada-login-descricao">Entre com seus dados para acessar o ACTO AI.</p>
          <h1 id="entrada-login-titulo">Bem-vindo</h1>
          <div className="entrada-login-opcoes">
            <button type="button" className="entrada-login-microsoft" onClick={() => setAviso(true)}>
              <span className="entrada-login-microsoft-logo" aria-hidden="true"><i /><i /><i /><i /></span>
              Entrar com a Microsoft
            </button>
            <p className="entrada-login-aviso" role="status">{aviso && 'Microsoft ID em desenvolvimento. Entre pelo login a mão.'}</p>
            <div className="entrada-login-divisor" aria-hidden="true"><span />ou<span /></div>
            <button type="button" className="entrada-login-manual" onClick={abrirManual}><EyeOff size={23} aria-hidden="true" />Login a mão</button>
          </div>
        </div>
      </section>
      <footer className="entrada-login-rodape">
        <span>ACTO AI — Sistema de Implantação e Gestão Automatizada</span>
        <button type="button" disabled title="Suporte em desenvolvimento"><Headset size={16} aria-hidden="true" /> Suporte</button>
      </footer>
    </div>
  </main>;
}
