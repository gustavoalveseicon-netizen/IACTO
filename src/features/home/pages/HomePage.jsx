import { useState } from 'react';
import {
  BarChart3, Bell, ChevronRight, CircleHelp, ClipboardList, Clock3, FileText, Megaphone,
  Plus, SearchCheck, Settings2, ShieldCheck, Sparkles, Zap,
} from 'lucide-react';
import TarefasDaHome from '../components/TarefasDaHome.jsx';
import NovidadesDialog from '../novidades/NovidadesDialog.jsx';
import { VERSOES, formatarData } from '../novidades/versoes.js';
import Assistente from '../../assistente/Assistente.jsx';
import '../styles/home.css';

const quickActions = [
  { label: 'Nova Solicitação', icon: Plus },
  { label: 'Indicadores', icon: BarChart3 },
  { label: 'Documentos', icon: FileText },
  { label: 'Suporte', icon: CircleHelp },
];

function HeroIllustration() {
  return (
    <svg className="hero-illustration" viewBox="0 0 230 120" aria-hidden="true">
      <ellipse cx="117" cy="106" rx="104" ry="9" fill="#a2dcff" />
      <circle cx="106" cy="55" r="44" fill="#c6efff" />
      <path d="M37 94c1-21-9-33-19-38 2 17 7 28 17 33-15-9-17-23-15-31 13 3 19 14 19 28 2-17 10-28 21-33-1 16-6 28-18 36l1 5z" fill="#06c97a" />
      <path d="M33 87h17l-2 15H35z" fill="#079d91" />
      <rect x="69" y="13" width="104" height="76" rx="6" fill="#0879dc" />
      <rect x="76" y="20" width="90" height="62" rx="2" fill="#fff" />
      <path d="M83 31h36M83 36h26" stroke="#d3e2ec" strokeWidth="2" strokeLinecap="round" />
      <path d="M90 73h61M90 73V43" stroke="#c7dce8" strokeWidth="1.5" />
      <rect x="102" y="58" width="8" height="15" rx="1" fill="#03cdb1" />
      <rect x="116" y="49" width="8" height="24" rx="1" fill="#00b879" />
      <rect x="130" y="39" width="8" height="34" rx="1" fill="#058df5" />
      <path d="M69 89h104l13 11H57z" fill="#0879dc" />
      <path d="M57 100h129c0 3-4 5-7 5H64c-4 0-7-2-7-5z" fill="#0756a7" />
      <path d="M102 91h39l3 3h-45z" fill="#80c7db" />
    </svg>
  );
}

function SectionTitle({ icon: Icon, children, action, onAction }) {
  return (
    <div className="section-title">
      <h2><Icon size={17} aria-hidden="true" />{children}</h2>
      {action && <button className="text-action" onClick={onAction}>{action} <ChevronRight size={13} /></button>}
    </div>
  );
}

export default function HomePage({ onNavigate, usuario, podeAbrir = () => true }) {
  const [novidadesAbertas, setNovidadesAbertas] = useState(false);

  const perguntas = [
    { texto: 'Onde faço o QA do fluxo?', detalhe: 'Auditoria do fluxo', icon: ShieldCheck, cor: 'verde' },
    { texto: 'Onde ficam minhas tarefas?', detalhe: 'Quadros e prazos', icon: ClipboardList, cor: 'laranja' },
    { texto: 'Como acesso a Auditoria?', detalhe: 'Qualidade & Configuração', icon: SearchCheck, cor: 'roxo' },
    { texto: 'Onde fica o Painel de Acompanhamento?', detalhe: 'Solicitações', icon: BarChart3, cor: 'azul' },
  ];

  const inicio = (perguntar) => (
    <div className="home-isis-inicio">
      <span className="home-isis-orbe" aria-hidden="true"><Sparkles size={22} /></span>
      <strong>Como posso ajudar hoje?</strong>
      <p>Pergunte onde fica uma tela ou escolha uma sugestão.</p>
      <div className="home-isis-sugestoes">
        {perguntas.map(({ texto, detalhe, icon: Icon, cor }) => (
          <button key={texto} type="button" className={`home-isis-sugestao home-isis-sugestao--${cor}`} onClick={() => perguntar(texto)}>
            <span><Icon size={17} aria-hidden="true" /></span>
            <span><b>{texto}</b><small>{detalhe}</small></span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="home">
      <section className="welcome" aria-labelledby="welcome-title">
        <div className="welcome-copy">
          <span className="eyebrow">BEM-VINDO AO IACTO</span>
          <h1 id="welcome-title">Bem-vindo, <span>{usuario.nome.split(' ')[0]}!</span> <span className="wave" aria-hidden="true">👋</span></h1>
          <p>Encontre seus módulos, acesse documentos, acompanhe novidades e mantenha sua operação organizada.</p>
        </div>
        <HeroIllustration />
        <div className="quick-access">
          <h2><Zap size={17} fill="currentColor" /> Acesso rápido</h2>
          <div className="quick-grid">
            {quickActions.map(({ label, icon: Icon }) => (
              <button key={label} onClick={() => onNavigate(label)}><span><Icon size={16} /></span>{label}</button>
            ))}
          </div>
        </div>
      </section>

      <Assistente embutido usuario={usuario} modulo="Home" onNavegar={onNavigate} inicio={inicio} />

      <div className="dashboard-grid">
        <TarefasDaHome usuario={usuario} podeAbrirAba={podeAbrir('Organização de Tarefas')} aoAbrir={() => onNavigate('Organização de Tarefas')} />

        <section className="panel activity-panel">
          <SectionTitle icon={Clock3} action="Ver todas" onAction={() => onNavigate('Atividades recentes')}>Atividades recentes</SectionTitle>
          <div className="empty-state"><span className="empty-icon"><Clock3 size={20} /></span><div><strong>Nenhuma atividade por aqui</strong><p>As atividades aparecerão quando estiverem disponíveis.</p></div></div>
        </section>

        <section className="panel news-panel">
          <SectionTitle icon={Bell} action="Ver todas" onAction={() => setNovidadesAbertas(true)}>Novidades &amp; Avisos</SectionTitle>
          <button type="button" className="news-empty news-aviso" onClick={() => setNovidadesAbertas(true)} aria-haspopup="dialog">
            <span><Megaphone size={21} /></span>
            <div className="news-aviso-texto">
              <strong>Nova versão disponível!</strong>
              <p>Confira as melhorias e correções da plataforma.</p>
              <small>Publicado em {formatarData(VERSOES[0].publicadoEm)}</small>
            </div>
          </button>
        </section>
      </div>
      <footer className="home-footer"><span>IACTO <span className="footer-dot">•</span> Uma nova experiência para sua rotina</span><span><Settings2 size={13} /> Projeto independente · módulos em desenvolvimento</span></footer>
      {novidadesAbertas && <NovidadesDialog aoFechar={() => setNovidadesAbertas(false)} />}
    </div>
  );
}
