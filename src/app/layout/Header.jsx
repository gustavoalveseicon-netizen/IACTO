import { Menu, Settings2, ShieldCheck, UserRound } from 'lucide-react';
import BotaoTema from '../tema/BotaoTema.jsx';
import logo from '../../assets/logo-acto.svg';

export default function Header({ onMenu, onNavigate, onSair, usuario, mostrarTema = false, mostrarLogo = true }) {
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label="Abrir menu"><Menu size={21} /></button>
      {mostrarLogo && <img className="topbar-logo" src={logo} alt="ACTO" />}
      <div className="topbar-actions">
        {mostrarTema && <BotaoTema />}
        <button type="button" className="profile profile--botao" onClick={() => onNavigate('Configuração da conta')} title="Configuração da conta" aria-label={`Configuração da conta de ${usuario?.nome || 'Visitante'}`}>
          <span className="profile-icon"><UserRound size={20} /></span>
          <span>{usuario?.nome || 'Visitante'}</span>
          <Settings2 size={20} className="profile-engrenagem" aria-hidden="true" />
        </button>
        {usuario?.admin && <button className="header-button header-button--primary" aria-label="Administração" onClick={() => onNavigate('Administração')}><ShieldCheck size={22} /> <span>Administração</span></button>}
        <button className="header-button" onClick={onSair}>Sair</button>
      </div>
    </header>
  );
}
