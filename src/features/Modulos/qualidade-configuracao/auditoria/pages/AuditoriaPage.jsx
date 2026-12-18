import { useState } from 'react';
import { ArrowLeft, CircleHelp, ClipboardCheck, KeyRound, LogOut, Settings, Users } from 'lucide-react';
import { MINI_MODULOS } from '../mini-modulos/index.js';
import ConfiguracaoAuditoria from '../mini-modulos/configuracao/ConfiguracaoAuditoria.jsx';
import TutorialAuditoria from '../mini-modulos/tutorial/TutorialAuditoria.jsx';
import { ProvedorAvisoDev, BotaoDev } from '../components/AvisoDev.jsx';
import TelaEntrada from '../components/TelaEntrada.jsx';
import '../styles/auditoria.css';

// Módulo "Auditoria" (visual): tela de entrada, faixa de apresentação, cartões das ferramentas e o painel de cada uma.
// Nada aqui lê ou grava no ACTO: ações que fariam isso mostram o aviso "Serviço em desenvolvimento" (components/AvisoDev.jsx).
// Cada ferramenta é um mini-módulo com pasta própria em ../mini-modulos (registro em mini-modulos/index.js).
export default function AuditoriaPage({ onBack, onAbrirQa }) {
  const [entrou, setEntrou] = useState(false);
  const [ativoId, setAtivoId] = useState(MINI_MODULOS[0].id);
  const [tutorial, setTutorial] = useState(false);
  const [configuracao, setConfiguracao] = useState(false);
  const ativo = MINI_MODULOS.find((item) => item.id === ativoId) || MINI_MODULOS[0];
  const Conteudo = ativo.componente;

  return (
    <ProvedorAvisoDev>
      <div className="aud">
        <div className="aud-barra">
          <button type="button" className="aud-voltar" onClick={onBack}><ArrowLeft size={16} /> Voltar para Qualidade &amp; Configuração</button>
          <span className="aud-barra-titulo"><ClipboardCheck size={17} aria-hidden="true" /> Auditoria</span>
          <button type="button" className="aud-btn" onClick={onAbrirQa}>QA do fluxo + Ísis QA</button>
          {entrou && (
            <div className="aud-barra-acoes">
              <button type="button" className="aud-icone-botao" aria-label="Configuração" title="Configuração" onClick={() => setConfiguracao(true)}><Settings size={18} /></button>
              <BotaoDev acao="Trocar cliente" className="aud-btn"><Users size={15} /> Trocar cliente</BotaoDev>
              <button type="button" className="aud-btn" onClick={() => setTutorial(true)}><CircleHelp size={15} /> Tutorial</button>
              <button type="button" className="aud-btn" onClick={() => setEntrou(false)}><LogOut size={15} /> Sair</button>
            </div>
          )}
        </div>

        {!entrou ? (
          <TelaEntrada aoEntrar={() => setEntrou(true)} />
        ) : (
          <>
            <header className="aud-hero">
              <div>
                <span className="aud-hero-eyebrow">AUDITORIA</span>
                <h1>Qualidade e configuração <span>dos serviços</span></h1>
                <p>Audite fluxos, formulários, cópias de campo e o catálogo do cliente ativo — direto no ACTO, ao vivo.</p>
              </div>
              <span className="aud-hero-arte" aria-hidden="true"><ClipboardCheck size={74} strokeWidth={1.3} /></span>
            </header>

            <div className="aud-alerta" role="status">
              <KeyRound size={20} aria-hidden="true" />
              <div>
                <strong>A varredura automática está sem credenciais.</strong>
                <p>Nos horários configurados a auditoria roda sem ninguém logado, então precisa de um usuário ACTO guardado. Cadastre um em <button type="button" className="aud-link" onClick={() => setConfiguracao(true)}>Credenciais da varredura</button> — sem isso, só a auditoria manual funciona.</p>
              </div>
            </div>

            <nav className="aud-ferramentas" aria-label="Ferramentas de auditoria">
              {MINI_MODULOS.map(({ id, rotulo, descricao, icone: Icone, cor }) => (
                <button key={id} type="button" className={`aud-ferramenta aud-ferramenta--${cor}${id === ativo.id ? ' aud-ferramenta--ativa' : ''}`} aria-pressed={id === ativo.id} onClick={() => id === 'qa-fluxo' ? onAbrirQa() : setAtivoId(id)}>
                  <span className="aud-ferramenta-icone" aria-hidden="true"><Icone size={20} /></span>
                  <span className="aud-ferramenta-texto"><strong>{rotulo}</strong><small>{descricao}</small></span>
                </button>
              ))}
            </nav>

            <main className="aud-conteudo" aria-label={ativo.rotulo}><Conteudo /></main>
          </>
        )}

        {tutorial && <TutorialAuditoria aoFechar={() => setTutorial(false)} />}
        {configuracao && <ConfiguracaoAuditoria aoFechar={() => setConfiguracao(false)} />}
      </div>
    </ProvedorAvisoDev>
  );
}
