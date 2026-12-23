import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Link2, Minus, Send, Sparkles, X } from 'lucide-react';
import { abasDoUsuario, podeAbrir } from '../../app/autenticacao/acessoAbas.js';
import SessaoActo from '../../shared/components/SessaoActo.jsx';
import PainelIsis from '../Modulos/automacao-documentos/inteligencia-organizacional/isis/PainelIsis.jsx';
import { montarGuiaIacto } from './conhecimento.js';
import { interpretarMensagem } from './navegacao.js';
import './assistente.css';

const exemplos = ['Onde faço o QA do fluxo?', 'Onde ficam minhas tarefas?', 'Como acesso a Auditoria?'];

export default function Assistente({ usuario, modulo, painelModulo, onNavegar, onFechar }) {
  const [mensagens, setMensagens] = useState([{ id: 0, texto: `Olá, ${usuario.nome.split(' ')[0]}! Posso ajudar você a encontrar telas do IACTO. Para outras perguntas, conecte sua conta pessoal à Ísis.`, de: 'assistente' }]);
  const [texto, setTexto] = useState('');
  const [pendente, setPendente] = useState(null);
  const [vista, setVista] = useState('chat');
  const [minimizado, setMinimizado] = useState(false);
  const [solicitacao, setSolicitacao] = useState(null);
  const [conectadoIsis, setConectadoIsis] = useState(false);
  const contador = useRef(0);
  const lista = useRef(null);
  const fechar = useRef(null);

  useEffect(() => { fechar.current?.focus(); }, []);
  useEffect(() => { if (vista === 'chat' && lista.current) lista.current.scrollTop = lista.current.scrollHeight; }, [mensagens, vista]);
  useEffect(() => { if (vista === 'modulo' && !painelModulo) setVista('chat'); }, [vista, painelModulo]);

  function adicionar(de, conteudo, extra = {}) {
    setMensagens(atual => [...atual, { id: ++contador.current, de, texto: conteudo, ...extra }]);
  }

  function navegarDestino(destino) {
    return (!destino.aba || podeAbrir(usuario, destino.aba))
      && podeAbrir(usuario, destino.atual)
      && onNavegar(destino.atual, destino.pai || null);
  }

  function abrirDestino(destino) {
    setPendente(null);
    if (!navegarDestino(destino)) {
      adicionar('assistente', `Sua conta não tem acesso a ${destino.nome}.`);
      return;
    }
    adicionar('assistente', `Pronto, abri ${destino.nome}.`);
  }

  function conectar(pergunta = '') {
    setSolicitacao(atual => ({ id: (atual?.id || 0) + 1, pergunta }));
    setVista('isis');
  }

  function enviar(valor) {
    const pergunta = valor.trim();
    if (!pergunta) return;
    adicionar('usuario', pergunta);
    setTexto('');
    const resultado = interpretarMensagem(pergunta, pendente);
    if (resultado.tipo === 'confirmar') return abrirDestino(resultado.destino);
    setPendente(null);
    if (resultado.tipo === 'cancelar') return adicionar('assistente', 'Tudo bem, não vou abrir a tela.');
    if (resultado.tipo === 'saudacao') return adicionar('assistente', 'Posso orientar você até algumas telas do IACTO. Pergunte, por exemplo: “Onde faço o QA do fluxo?”');
    if (resultado.tipo === 'navegacao') {
      const destino = { ...resultado.destino };
      if (destino.aba && !podeAbrir(usuario, destino.aba)) return adicionar('assistente', `Sua conta não tem acesso a ${destino.nome}.`);
      setPendente(destino);
      return adicionar('assistente', `${destino.nome} fica em ${destino.caminho}. Quer que eu leve você até lá?`, { destino });
    }
    adicionar('assistente', conectadoIsis
      ? 'Essa pergunta precisa da Ísis. Abra a pergunta para revisar e enviar.'
      : 'Não consigo responder essa pergunta no modo local. Conecte a Ísis para fazer uma pergunta avançada.', { pergunta });
  }

  return (
    <aside className={`assistente${minimizado ? ' assistente--minimizado' : ''}`} aria-label="Assistente IACTO" onKeyDown={evento => { if (evento.key === 'Escape') onFechar(); }}>
      <header className="assistente-topo">
        <span className="assistente-avatar"><Sparkles size={20} aria-hidden="true" /></span>
        <div><h2>Assistente IACTO</h2><p>Ajuda e navegação em um só lugar</p></div>
        <div className="assistente-topo-acoes">
          <button type="button" aria-label={minimizado ? 'Expandir assistente' : 'Minimizar assistente'} onClick={() => setMinimizado(!minimizado)}><Minus size={16} /></button>
          <button ref={fechar} type="button" aria-label="Fechar assistente" onClick={onFechar}><X size={16} /></button>
        </div>
      </header>
      <div className="assistente-conteudo" hidden={minimizado}>
        <div className="assistente-barra">
          {vista !== 'chat' ? <button type="button" onClick={() => setVista('chat')}><ArrowLeft size={15} /> Conversa</button> : <strong><Sparkles size={15} /> Como posso ajudar?</strong>}
          {vista === 'chat' && <button type="button" onClick={() => conectar()}><Link2 size={15} /> {conectadoIsis ? 'Abrir Ísis' : 'Conectar Ísis'}</button>}
        </div>
        <div className="assistente-chat" hidden={vista !== 'chat'}>
          <div className="assistente-mensagens" ref={lista} role="log" aria-live="polite" aria-label="Conversa do assistente">
            {mensagens.map(m => <div key={m.id} className={`assistente-mensagem assistente-mensagem--${m.de}`}>
              {m.de === 'assistente' && <span className="assistente-mini"><Sparkles size={14} aria-hidden="true" /></span>}
              <div className="assistente-balao"><p>{m.texto}</p>
                {m.destino && pendente === m.destino && <div className="assistente-respostas">
                  <button type="button" onClick={() => abrirDestino(m.destino)}>Sim, abrir <ArrowRight size={14} /></button>
                  <button type="button" onClick={() => { setPendente(null); adicionar('assistente', 'Tudo bem, não vou abrir a tela.'); }}>Não, obrigado</button>
                </div>}
                {m.pergunta && <button type="button" className="assistente-conectar" onClick={() => conectar(m.pergunta)}><Link2 size={14} /> {conectadoIsis ? 'Abrir pergunta na Ísis' : 'Conectar Ísis'}</button>}
              </div>
            </div>)}
            {mensagens.length === 1 && <div className="assistente-exemplos"><strong>Experimente perguntar</strong>
              {exemplos.map(exemplo => <button key={exemplo} type="button" onClick={() => enviar(exemplo)}>{exemplo}</button>)}
            </div>}
          </div>
          {painelModulo && <button className="assistente-modulo" type="button" onClick={() => setVista('modulo')}>Abrir Ísis de {modulo} <ArrowRight size={14} /></button>}
          <form className="assistente-form" onSubmit={evento => { evento.preventDefault(); enviar(texto); }}>
            <label className="assistente-sr" htmlFor="assistente-pergunta">Mensagem para o assistente</label>
            <input id="assistente-pergunta" value={texto} onChange={evento => setTexto(evento.target.value)} placeholder="Pergunte algo ao Assistente IACTO..." maxLength={4000} autoComplete="off" />
            <button type="submit" disabled={!texto.trim()} aria-label="Enviar mensagem"><Send size={17} /></button>
          </form>
          <p className="assistente-nota">Navegação local sem IA. Perguntas avançadas exigem conexão pessoal com a Ísis.</p>
        </div>
        {solicitacao && <div className="assistente-isis" hidden={vista !== 'isis'}>
          <SessaoActo titulo="Conectar Ísis" eyebrow="ACESSO PESSOAL" descricao="Entre no ACTO e autorize sua conta corporativa para usar a Ísis." icone={Sparkles} onBack={() => setVista('chat')} rotuloVoltar="Voltar à conversa" exigirCliente={false} compacto>
            {({ session, expirar }) => <PainelIsis key={solicitacao.id} sessao={session} onExpirou={expirar} onEstadoConexao={setConectadoIsis} modoGeral guiaGeral={montarGuiaIacto(usuario)} perguntaInicial={solicitacao.pergunta}
              areasBiblioteca={{ areas: abasDoUsuario(usuario).map(a => a.label), admin: Boolean(usuario.admin) }}
              podeSugerirDestino={destino => (!destino.aba || podeAbrir(usuario, destino.aba)) && podeAbrir(usuario, destino.atual)} onAbrirDestino={navegarDestino} />}
          </SessaoActo>
        </div>}
        {vista === 'modulo' && painelModulo && <div className="assistente-modulo-corpo">
          <painelModulo.Componente {...painelModulo.props} onFechar={() => setVista('chat')} />
        </div>}
      </div>
    </aside>
  );
}
