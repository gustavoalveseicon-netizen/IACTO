import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Construction } from 'lucide-react';
import Sidebar from './layout/Sidebar.jsx';
import Header from './layout/Header.jsx';
import AbasLaterais from './layout/AbasLaterais.jsx';
import { monitoringCategory } from './navigation.js';
import HomePage from '../features/home/pages/HomePage.jsx';
import MonitoracaoSaudePage from '../features/Modulos/monitoracao-saude-ambiente/pages/MonitoracaoSaudePage.jsx';
import AcompanhamentoOsPage from '../features/Modulos/monitoracao-saude-ambiente/acompanhamento-os/pages/AcompanhamentoOsPage.jsx';
import SolicitacoesPage from '../features/Modulos/solicitacoes/pages/SolicitacoesPage.jsx';
import AcoesLotePage from '../features/Modulos/solicitacoes/acoes-em-lote/pages/AcoesLotePage.jsx';
import PainelAcompanhamentoPage from '../features/Modulos/solicitacoes/painel-acompanhamento/pages/PainelAcompanhamentoPage.jsx';
import QualidadeConfiguracaoPage from '../features/Modulos/qualidade-configuracao/pages/QualidadeConfiguracaoPage.jsx';
import AutomacaoDocumentosPage from '../features/Modulos/automacao-documentos/pages/AutomacaoDocumentosPage.jsx';
import AutomacaoPage from '../features/Modulos/automacao-documentos/automacao/pages/AutomacaoPage.jsx';
import ExclusaoFluxoLotePage from '../features/Modulos/automacao-documentos/automacao/exclusao-fluxo-lote/ExclusaoFluxoLotePage.jsx';
import ImplantacaoIaPage from '../features/Modulos/qualidade-configuracao/implantacao-ia/ImplantacaoIaPage.jsx';
import InteligenciaOrganizacionalPage from '../features/Modulos/automacao-documentos/inteligencia-organizacional/pages/InteligenciaOrganizacionalPage.jsx';
import VerificacaoCadastroPage from '../features/Modulos/automacao-documentos/verificacao-cadastro/pages/VerificacaoCadastroPage.jsx';
import OrganizacaoTarefasPage from '../features/organizacao-tarefas/pages/OrganizacaoTarefasPage.jsx';
import AdministracaoPage from '../features/administracao/pages/AdministracaoPage.jsx';
import ContaPage from '../features/conta/pages/ContaPage.jsx';
import AuditoriaPage from '../features/Modulos/qualidade-configuracao/auditoria/pages/AuditoriaPage.jsx';
import { AbasModuloProvider } from './layout/abasModulo.jsx';
import { useTema } from './tema/TemaProvider.jsx';
import { paginaTemTema, temaAplicadoNaPagina } from './tema/paginasComTema.js';
import { VISUAL_BASICO, VISUAL_ESCURO_CLASSICO } from './tema/visuais.js';
import { useAutenticacao } from './autenticacao/AutenticacaoProvider.jsx';
import TelaLogin from './autenticacao/TelaLogin.jsx';
import { abasDoUsuario, paginaInicialDoUsuario, podeAbrir } from './autenticacao/acessoAbas.js';
import { adicionarNavegacaoAoHistorico, inicializarHistorico, lerNavegacaoDoHistorico, obterNavegacaoInicial } from './navigationHistory.js';
import AvisoGlobal from '../features/aviso-previo/AvisoGlobal.jsx';

const categoryPages = {
  'Solicitações': SolicitacoesPage,
  'Qualidade & Configuração': QualidadeConfiguracaoPage,
  [monitoringCategory]: MonitoracaoSaudePage,
  'Automação & Documentos': AutomacaoDocumentosPage,
};
const QaFluxoPage = lazy(() => import('../features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/pages/QaFluxoPage.jsx'));
const automationCategory = 'Automação & Documentos';
const paginasComFundoInicial = new Set(['Home', 'Qualidade & Configuração', automationCategory]);

export default function App() {
  const [navegacaoInicial] = useState(() => obterNavegacaoInicial(window.history, window.location.href));
  const [current, setCurrent] = useState(navegacaoInicial.current);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [parentCategory, setParentCategory] = useState(navegacaoInicial.parentCategory);
  const [foco, setFoco] = useState(false); // quadro aberto em tela cheia: esconde menu lateral e barra superior
  const CategoryPage = categoryPages[current];
  const { tema, visual } = useTema();
  const basico = visual === VISUAL_BASICO || visual === VISUAL_ESCURO_CLASSICO;
  const { usuario, sair } = useAutenticacao();
  const usuarioRef = useRef(usuario);

  useEffect(() => {
    usuarioRef.current = usuario;
  }, [usuario]);

  useEffect(() => {
    inicializarHistorico(window.history, { current, parentCategory }, window.location.href);
    const aoVoltarNoHistorico = (evento) => {
      const navigation = lerNavegacaoDoHistorico(evento.state);
      if (!navigation) return;
      const autorizada = podeAbrir(usuarioRef.current, navigation.current);
      const destino = autorizada ? navigation : paginaInicialDoUsuario(usuarioRef.current);
      if (!autorizada) inicializarHistorico(window.history, destino, window.location.href);
      setCurrent(destino.current);
      setParentCategory(destino.parentCategory);
      setMobileOpen(false);
      window.scrollTo({ top: 0 });
    };

    window.addEventListener('popstate', aoVoltarNoHistorico);
    return () => window.removeEventListener('popstate', aoVoltarNoHistorico);
  }, []);

  useEffect(() => {
    if (!usuario || podeAbrir(usuario, current)) return;
    const destino = paginaInicialDoUsuario(usuario);
    setCurrent(destino.current);
    setParentCategory(destino.parentCategory);
    inicializarHistorico(window.history, destino, window.location.href);
  }, [usuario, current]);

  function navigate(label, parent = null) {
    if (!podeAbrir(usuario, label)) return false;
    adicionarNavegacaoAoHistorico(window.history, { current: label, parentCategory: parent }, window.location.href);
    setCurrent(label);
    setParentCategory(parent);
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
    return true;
  }

  // Sair volta ao login e deixa a próxima pessoa começar da Home, sem favoritos nem tela da pessoa anterior.
  function sairDaConta() {
    setCurrent('Home');
    setParentCategory(null);
    setFavorites([]);
    setMobileOpen(false);
    sair();
  }

  if (!usuario) return <TelaLogin />;

  const cabecalho = <Header onMenu={() => setMobileOpen(true)} onNavigate={navigate} onSair={sairDaConta} usuario={usuario} mostrarTema={!basico && paginaTemTema(current)} mostrarLogo={!basico} />;

  return (
    <AbasModuloProvider>
    <AvisoGlobal pagina={`${current}:${parentCategory || ''}`} />
    <div className={`app${basico ? ' app--basico' : ''}${collapsed ? ' app--collapsed' : ''}${current === 'Implantação IA' || (foco && current === 'Organização de Tarefas') ? ' app--foco' : ''}${paginasComFundoInicial.has(current) ? ' app--fundo-inicial' : ' app--fundo-paginas'}`} data-tema={temaAplicadoNaPagina(tema, current)}>
      <AbasLaterais usuario={usuario} modulo={current} onNavegar={navigate} />
      {!basico && cabecalho}
      <Sidebar basico={basico} abas={abasDoUsuario(usuario)} current={parentCategory === 'Auditoria' ? 'Qualidade & Configuração' : current === 'Automação' || parentCategory === 'Automação' ? automationCategory : parentCategory || current} onNavigate={navigate} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="workspace">
        {basico && cabecalho}
        <main className={`main-content${current === 'Home' ? ' main-content--home' : ''}`}>
          {current === 'Home' ? <HomePage onNavigate={navigate} favorites={favorites} onSaveFavorites={setFavorites} usuario={usuario} podeAbrir={(label) => podeAbrir(usuario, label)} /> : CategoryPage ? (
            <CategoryPage onOpenModule={(label) => navigate(label, current)} modulosPermitidos={usuario.modulos} />
          ) : current === 'Ações em Lote' ? (
            <AcoesLotePage onBack={() => navigate('Solicitações')} />
          ) : current === 'Painel de Acompanhamento' ? (
            <PainelAcompanhamentoPage onBack={() => navigate('Solicitações')} />
          ) : current === 'Acompanhamento de OSs' ? (
            <AcompanhamentoOsPage onBack={() => navigate(monitoringCategory)} />
          ) : current === 'Automação' ? (
            <AutomacaoPage onBack={() => navigate(automationCategory)} onOpenTool={(label) => navigate(label, 'Automação')} />
          ) : current === 'Verificação de OS duplicada' ? (
            <AcompanhamentoOsPage modoDuplicadas onBack={() => navigate('Automação', automationCategory)} />
          ) : current === 'Exclusão de Fluxo em lote' ? (
            <ExclusaoFluxoLotePage onBack={() => navigate('Automação', automationCategory)} />
          ) : current === 'Auditoria' ? (
            <AuditoriaPage onBack={() => navigate('Qualidade & Configuração')} onAbrirQa={() => navigate('QA do fluxo', 'Auditoria')} />
          ) : current === 'Implantação IA' ? (
            <ImplantacaoIaPage admin={Boolean(usuario.admin)} onBack={() => navigate('Qualidade & Configuração')} />
          ) : current === 'QA do fluxo' ? (
            <Suspense fallback={<p role="status">Carregando QA do fluxo…</p>}><QaFluxoPage onBack={() => navigate('Auditoria', 'Qualidade & Configuração')} /></Suspense>
          ) : current === 'Organização de Tarefas' ? (
            <OrganizacaoTarefasPage usuario={usuario} aoMudarFoco={setFoco} />
          ) : current === 'Administração' ? (
            <AdministracaoPage />
          ) : current === 'Configuração da conta' ? (
            <ContaPage usuario={usuario} onSair={sairDaConta} />
          ) : current === 'Verificação de Cadastro' ? (
            <VerificacaoCadastroPage onBack={() => navigate(automationCategory)} />
          ) : current === 'Inteligência Organizacional' ? (
            <InteligenciaOrganizacionalPage onBack={() => navigate(automationCategory)} />
          ) : (
            <section className="development" aria-labelledby="development-title">
              <div className="development-icon"><Construction size={30} /></div>
              <span className="eyebrow">IACTO · {current}</span>
              <h1 id="development-title">Serviço em desenvolvimento</h1>
              <p>A área <strong>{current}</strong> ainda está sendo preparada para o novo IACTO.</p>
              <button className="back-button" onClick={() => navigate(parentCategory || 'Home')}><ArrowLeft size={17} /> {parentCategory === 'Automação' ? 'Voltar para Automação' : parentCategory ? 'Voltar para a categoria' : 'Voltar para a Home'}</button>
            </section>
          )}
        </main>
      </div>
    </div>
    </AbasModuloProvider>
  );
}
