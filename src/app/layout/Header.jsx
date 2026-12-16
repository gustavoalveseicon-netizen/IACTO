import { Menu, ShieldCheck, UserRound } from 'lucide-react';
import BotaoTema from '../tema/BotaoTema.jsx';

export default function Header({ onMenu, onNavigate, onSair, usuario, mostrarTema = false }) {
  return (
    <header className="topbar">
      <button className="icon-button mobile-menu" onClick={onMenu} aria-label="Abrir menu"><Menu size={21} /></button>
      <span className="preview-label"><span /> Prévia da nova Home</span>
      <div className="topbar-actions">
        {mostrarTema && <BotaoTema />}
        <span className="profile"><span className="profile-icon"><UserRound size={15} /></span><span>{usuario?.nome || 'Visitante'}</span></span>
        <button className="header-button header-button--primary" aria-label="Administração" onClick={() => onNavigate('Administração')}><ShieldCheck size={15} /> <span>Administração</span></button>
        <button className="header-button" onClick={() => onNavigate('Minha senha')}>Minha senha</button>
        <button className="header-button" onClick={onSair}>Sair</button>
      </div>
    </header>
  );
}
