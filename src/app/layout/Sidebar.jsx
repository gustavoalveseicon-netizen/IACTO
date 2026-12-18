import { ArrowUpRight, ChevronsLeft, ChevronsRight, FileText, Headset, Inbox, Mail, X } from 'lucide-react';
import { categories, homeItem, tarefasItem } from '../navigation.js';
import logo from '../../assets/logo-acto.svg';

const sidebarIcons = { 'Solicitações': Mail, 'Automação & Documentos': FileText };

export default function Sidebar({ current, onNavigate, collapsed, onToggle, mobileOpen, onClose, basico = false, abas = [homeItem, ...categories, tarefasItem] }) {
  return (
    <>
      {mobileOpen && <button className="sidebar-backdrop" aria-label="Fechar menu" onClick={onClose} />}
      <aside className={`sidebar${collapsed ? ' sidebar--collapsed' : ''}${mobileOpen ? ' sidebar--open' : ''}`} aria-label="Menu lateral">
        <div className="sidebar-brand">
          <img src={logo} alt="ACTO" />
          <button className="icon-button mobile-close" onClick={onClose} aria-label="Fechar menu"><X size={19} /></button>
        </div>
        <div className="sidebar-content">
          <span className="sidebar-label">NAVEGAÇÃO</span>
          <nav aria-label="Navegação principal">
            {abas.map(({ label, icon }) => {
              const Icon = basico && label === 'Solicitações' ? Inbox : sidebarIcons[label] || icon;
              return (
                <button
                  type="button"
                  key={label}
                  className={`nav-item${current === label ? ' nav-item--active' : ''}`}
                  onClick={() => onNavigate(label)}
                  aria-current={current === label ? 'page' : undefined}
                  title={collapsed ? label : undefined}
                >
                  <Icon size={basico ? 18 : 22} strokeWidth={2} aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
          <div className="sidebar-bottom">
            {basico && <div className="sidebar-help">
              <Headset size={25} aria-hidden="true" />
              <strong>Precisa de ajuda?</strong>
              <p>Acesse a central de suporte e encontre orientações rápidas.</p>
              <button type="button" onClick={() => onNavigate('Suporte')}>Central de Ajuda <ArrowUpRight size={14} aria-hidden="true" /></button>
            </div>}
            <button type="button" className="sidebar-toggle icon-button" onClick={onToggle} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}>
              {collapsed ? <ChevronsRight size={17} /> : <ChevronsLeft size={17} />}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
