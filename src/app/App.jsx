import { useState } from 'react';
import { ArrowLeft, Construction } from 'lucide-react';
import Sidebar from './layout/Sidebar.jsx';
import Header from './layout/Header.jsx';
import AbasLaterais from './layout/AbasLaterais.jsx';
import { monitoringCategory } from './navigation.js';
import HomePage from '../features/home/pages/HomePage.jsx';
import MonitoracaoSaudePage from '../features/Modulos/monitoracao-saude-ambiente/pages/MonitoracaoSaudePage.jsx';
import AcompanhamentoOsPage from '../features/Modulos/monitoracao-saude-ambiente/acompanhamento-os/pages/AcompanhamentoOsPage.jsx';
import SolicitacoesPage from '../features/Modulos/solicitacoes/pages/SolicitacoesPage.jsx';
import QualidadeConfiguracaoPage from '../features/Modulos/qualidade-configuracao/pages/QualidadeConfiguracaoPage.jsx';
import AutomacaoDocumentosPage from '../features/Modulos/automacao-documentos/pages/AutomacaoDocumentosPage.jsx';
import AutomacaoPage from '../features/Modulos/automacao-documentos/automacao/pages/AutomacaoPage.jsx';
import InteligenciaOrganizacionalPage from '../features/Modulos/automacao-documentos/inteligencia-organizacional/pages/InteligenciaOrganizacionalPage.jsx';
import VerificacaoCadastroPage from '../features/Modulos/automacao-documentos/verificacao-cadastro/pages/VerificacaoCadastroPage.jsx';
import OrganizacaoTarefasPage from '../features/organizacao-tarefas/pages/OrganizacaoTarefasPage.jsx';
import ReferenciaPage from '../features/Modulos/referencia/pages/ReferenciaPage.jsx';
import { AbasModuloProvider } from './layout/abasModulo.jsx';
import { useTema } from './tema/TemaProvider.jsx';
import { paginaTemTema, temaAplicadoNaPagina } from './tema/paginasComTema.js';
import { useAutenticacao } from './autenticacao/AutenticacaoProvider.jsx';
import TelaLogin from './autenticacao/TelaLogin.jsx';
import { abasDoUsuario, podeAbrir } from './autenticacao/acessoAbas.js';

const categoryPages = {
  'Solicitações': SolicitacoesPage,
  'Qualidade & Configuração': QualidadeConfiguracaoPage,
  [monitoringCategory]: MonitoracaoSaudePage,
  'Automação & Documentos': AutomacaoDocumentosPage,
  'Referência': ReferenciaPage,
};
const automationCategory = 'Automação & Documentos';

export default function App() {
  const [current, setCurrent] = useState('Home');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [favorites, setFavorites] = useState([]);
  const [parentCategory, setParentCategory] = useState(null);
  const CategoryPage = categoryPages[current];
  const { tema } = useTema();
  const { usuario, sair } = useAutenticacao();

  function navigate(label, parent = null) {
    if (!podeAbrir(usuario, label)) return;
    setCurrent(label);
    setParentCategory(parent);
    setMobileOpen(false);
    window.scrollTo({ top: 0 });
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

  return (
    <AbasModuloProvider>
    <div className={`app${collapsed ? ' app--collapsed' : ''}`} data-tema={temaAplicadoNaPagina(tema, current)}>
      <AbasLaterais />
      <Sidebar abas={abasDoUsuario(usuario)} current={current === 'Automação' || parentCategory === 'Automação' ? automationCategory : parentCategory || current} onNavigate={navigate} collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="workspace">
        <Header onMenu={() => setMobileOpen(true)} onNavigate={navigate} onSair={sairDaConta} usuario={usuario} mostrarTema={paginaTemTema(current)} />
        <main className={`main-content${current === 'Home' ? ' main-content--home' : ''}`}>
          {current === 'Home' ? <HomePage onNavigate={navigate} favorites={favorites} onSaveFavorites={setFavorites} podeAbrir={(label) => podeAbrir(usuario, label)} /> : CategoryPage ? (
            <CategoryPage onOpenModule={(label) => navigate(label, current)} />
          ) : current === 'Acompanhamento de OSs' ? (
            <AcompanhamentoOsPage onBack={() => navigate(monitoringCategory)} />
          ) : current === 'Automação' ? (
            <AutomacaoPage onBack={() => navigate(automationCategory)} onOpenTool={(label) => navigate(label, 'Automação')} />
          ) : current === 'Verificação de OS duplicada' ? (
            <AcompanhamentoOsPage modoDuplicadas onBack={() => navigate('Automação', automationCategory)} />
          ) : current === 'Organização de Tarefas' ? (
            <OrganizacaoTarefasPage usuario={usuario} />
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
