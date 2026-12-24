import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Link2, LogOut, Minus, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { abasDoUsuario, podeAbrir } from '../../app/autenticacao/acessoAbas.js';
import SessaoActo from '../../shared/components/SessaoActo.jsx';
import PainelIsis from '../Modulos/automacao-documentos/inteligencia-organizacional/isis/PainelIsis.jsx';
import CartaoPergunta from '../Modulos/automacao-documentos/inteligencia-organizacional/isis/CartaoPergunta.jsx';
import EnsinarIsis from '../biblioteca-isis/EnsinarIsis.jsx';
import { montarGuiaIacto } from './conhecimento.js';
import { interpretarAbertura, interpretarMensagem, pedirRota } from './navegacao.js';
import './assistente.css';

const exemplos = ['Onde faço o QA do fluxo?', 'Onde ficam minhas tarefas?', 'Como acesso a Auditoria?'];
const SEM_CONVERSA = { mensagens: [], ocupado: false, escrevendo: '' };

// `embutido`: chat da Ísis fixo dentro da página (Home), com `inicio` como tela de abertura.
// Conectada, a Ísis responde no próprio chat da Home (o painel dela fica oculto, só conversando).
export default function Assistente({ usuario, modulo, painelModulo, onNavegar, onFechar, embutido = false, inicio }) {
  const [mensagens, setMensagens] = useState([{ id: 0, texto: `Olá, ${usuario.nome.split(' ')[0]}! Posso ajudar você a encontrar telas do IACTO. Para outras perguntas, conecte sua conta pessoal à Ísis.`, de: 'assistente' }]);
  const [texto, setTexto] = useState('');
  const [pendente, setPendente] = useState(null);
  const [vista, setVista] = useState('chat');
  const [minimizado, setMinimizado] = useState(false);
  const [solicitacao, setSolicitacao] = useState(null);
  const [conectadoIsis, setConectadoIsis] = useState(false);
  const [conversaIsis, setConversaIsis] = useState(SEM_CONVERSA);
  const controleIsis = useRef(null);
  const sessaoActo = useRef(null);
  const perguntaPendente = useRef('');
  const entrada = useRef(null);
  const contador = useRef(0);
  const lista = useRef(null);
  const fechar = useRef(null);
  const idPergunta = useId();
  const isisNoChat = embutido && conectadoIsis;
  const mensagensIsis = embutido ? conversaIsis.mensagens.filter(m => !(m.tipo === 'nota' && m.texto.startsWith('Conta conectada'))) : [];
  const vazio = mensagens.length === 1 && !mensagensIsis.length && !conversaIsis.ocupado;

  useEffect(() => { fechar.current?.focus(); }, []);
  useEffect(() => { if (vista === 'chat' && !vazio && lista.current) lista.current.scrollTop = lista.current.scrollHeight; }, [mensagens, conversaIsis, vista, vazio]);
  useEffect(() => { if (vista === 'modulo' && !painelModulo) setVista('chat'); }, [vista, painelModulo]);
  useEffect(() => { if (isisNoChat && vista === 'chat') entrada.current?.focus(); }, [isisNoChat, vista]);

  // Ao conectar pela Home, volta para o chat da própria Home, com a pergunta que motivou a conexão.
  const aoMudarConexao = useCallback((conectado) => {
    setConectadoIsis(conectado);
    if (!conectado) return setConversaIsis(atual => ({ ...atual, ocupado: false }));
    if (!embutido) return;
    setVista('chat');
    setPendente(null);
    if (perguntaPendente.current) { setTexto(perguntaPendente.current); perguntaPendente.current = ''; }
  }, [embutido]);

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
    perguntaPendente.current = pergunta;
    setSolicitacao(atual => ({ id: (atual?.id || 0) + 1, pergunta }));
    setVista('isis');
  }

  // "abra o fluxo X em Y": leva para a Implantação IA, que escolhe o cliente e abre o fluxo.
  function abrirFluxo(pergunta, { fluxo, cliente }) {
    adicionar('usuario', pergunta);
    setTexto('');
    setPendente(null);
    const destino = { nome: 'Implantação IA', atual: 'Implantação IA', pai: 'Qualidade & Configuração', aba: 'Qualidade & Configuração' };
    if (!podeAbrir(usuario, destino.aba) || !podeAbrir(usuario, destino.atual)) {
      return adicionar('assistente', 'Sua conta não tem acesso à Implantação IA, onde os fluxos são abertos.');
    }
    pedirRota({ fluxo, cliente, sessao: conectadoIsis ? sessaoActo.current : null });
    adicionar('assistente', `Abrindo o fluxo “${fluxo}”${cliente ? ` de “${cliente}”` : ''} na Implantação IA…`);
    navegarDestino(destino);
  }

  function enviar(valor) {
    const pergunta = valor.trim();
    if (!pergunta) return;
    const abertura = interpretarAbertura(pergunta);
    if (abertura) return abrirFluxo(pergunta, abertura);
    if (isisNoChat) {
      if (conversaIsis.ocupado) return;
      setTexto('');
      controleIsis.current?.enviar(pergunta);
      return;
    }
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

  function novaConversa() {
    setMensagens(atual => atual.slice(0, 1));
    setPendente(null);
    controleIsis.current?.novaConversa();
  }

  const botaoConectar = <button type="button" onClick={() => conectar()}><Link2 size={15} /> {conectadoIsis ? 'Abrir Ísis' : 'Conectar Ísis'}</button>;
  const Caixa = embutido ? 'section' : 'aside';

  return (
    <Caixa className={`assistente${embutido ? ' assistente--home' : ''}${minimizado ? ' assistente--minimizado' : ''}`} aria-label={embutido ? 'Chat da Ísis' : 'Assistente IACTO'} onKeyDown={evento => { if (evento.key === 'Escape') onFechar?.(); }}>
      <header className="assistente-topo">
        <span className="assistente-avatar"><Sparkles size={20} aria-hidden="true" /></span>
        <div>
          <h2>{embutido ? <>Ísis <span className="assistente-selo">IA</span></> : 'Assistente IACTO'}</h2>
          <p>{embutido ? 'Sua assistente no IACTO' : 'Ajuda e navegação em um só lugar'}</p>
        </div>
        <div className="assistente-topo-acoes">
          {embutido ? <>
            <span className={`assistente-status${conectadoIsis ? ' assistente-status--on' : ''}`}>{conectadoIsis ? 'Ísis conectada' : 'Modo local'}</span>
            {!vazio && vista === 'chat' && <button type="button" className="assistente-topo-botao" onClick={novaConversa}><RotateCcw size={14} /> Nova conversa</button>}
            {vista === 'chat' && !isisNoChat && botaoConectar}
            {isisNoChat && vista === 'chat' && <button type="button" className="assistente-topo-botao" onClick={() => controleIsis.current?.sair()}><LogOut size={14} /> Desconectar</button>}
          </> : <>
            <button type="button" aria-label={minimizado ? 'Expandir assistente' : 'Minimizar assistente'} onClick={() => setMinimizado(!minimizado)}><Minus size={16} /></button>
            <button ref={fechar} type="button" aria-label="Fechar assistente" onClick={onFechar}><X size={16} /></button>
          </>}
        </div>
      </header>
      <div className="assistente-conteudo" hidden={minimizado}>
        {!embutido && <div className="assistente-barra">
          {vista !== 'chat' ? <button type="button" onClick={() => setVista('chat')}><ArrowLeft size={15} /> Conversa</button> : <strong><Sparkles size={15} /> Como posso ajudar?</strong>}
          {vista === 'chat' && botaoConectar}
        </div>}
        <div className="assistente-chat" hidden={vista !== 'chat'}>
          <div className="assistente-mensagens" ref={lista} role="log" aria-live="polite" aria-label="Conversa do assistente">
            {embutido && vazio && inicio?.(enviar)}
            {!(embutido && vazio) && mensagens.filter(m => !(isisNoChat && m.id === 0)).map(m => <div key={m.id} className={`assistente-mensagem assistente-mensagem--${m.de}`}>
              {m.de === 'assistente' && <span className="assistente-mini"><Sparkles size={14} aria-hidden="true" /></span>}
              <div className="assistente-balao"><p>{m.texto}</p>
                {m.destino && pendente === m.destino && <div className="assistente-respostas">
                  <button type="button" onClick={() => abrirDestino(m.destino)}>Sim, abrir <ArrowRight size={14} /></button>
                  <button type="button" onClick={() => { setPendente(null); adicionar('assistente', 'Tudo bem, não vou abrir a tela.'); }}>Não, obrigado</button>
                </div>}
                {m.pergunta && <button type="button" className="assistente-conectar" onClick={() => conectar(m.pergunta)}><Link2 size={14} /> {conectadoIsis ? 'Abrir pergunta na Ísis' : 'Conectar Ísis'}</button>}
              </div>
            </div>)}
            {mensagensIsis.map(m => <div key={'isis-' + m.id} className={`assistente-mensagem assistente-mensagem--${m.tipo === 'user' ? 'usuario' : 'assistente'}`}>
              {m.tipo !== 'user' && <span className="assistente-mini"><Sparkles size={14} aria-hidden="true" /></span>}
              <div className={`assistente-balao${m.tipo === 'erro' ? ' assistente-balao--erro' : ''}`}>
                <p>{m.texto}</p>
                {m.perguntas && <CartaoPergunta perguntas={m.perguntas} respondida={m.respondida} ocupado={conversaIsis.ocupado || !isisNoChat}
                  onResponder={resposta => controleIsis.current?.responder(m, resposta)} />}
                {m.destino && <div className="assistente-respostas">
                  <button type="button" onClick={() => controleIsis.current?.destino(m, true)}>Sim, abrir <ArrowRight size={14} /></button>
                  <button type="button" onClick={() => controleIsis.current?.destino(m, false)}>Não, obrigado</button>
                </div>}
                {m.tipo === 'isis' && isisNoChat && <EnsinarIsis onSalvar={explicacao => controleIsis.current?.ensinar(explicacao)} />}
              </div>
            </div>)}
            {embutido && conversaIsis.ocupado && <div className="assistente-mensagem assistente-mensagem--assistente" aria-hidden="true">
              <span className="assistente-mini"><Sparkles size={14} /></span>
              <div className="assistente-balao"><p>{conversaIsis.escrevendo}</p></div>
            </div>}
            {vazio && !embutido && <div className="assistente-exemplos"><strong>Experimente perguntar</strong>
              {exemplos.map(exemplo => <button key={exemplo} type="button" onClick={() => enviar(exemplo)}>{exemplo}</button>)}
            </div>}
          </div>
          {painelModulo && <button className="assistente-modulo" type="button" onClick={() => setVista('modulo')}>Abrir Ísis de {modulo} <ArrowRight size={14} /></button>}
          <form className="assistente-form" onSubmit={evento => { evento.preventDefault(); enviar(texto); }}>
            <label className="assistente-sr" htmlFor={idPergunta}>Mensagem para o assistente</label>
            {embutido && <Sparkles size={16} className="assistente-form-icone" aria-hidden="true" />}
            <input ref={entrada} id={idPergunta} value={texto} onChange={evento => setTexto(evento.target.value)} placeholder={embutido ? 'Pergunte algo à Ísis...' : 'Pergunte algo ao Assistente IACTO...'} maxLength={4000} autoComplete="off" />
            <button type="submit" disabled={!texto.trim() || (isisNoChat && conversaIsis.ocupado)} aria-label="Enviar mensagem"><Send size={17} /></button>
          </form>
          <p className="assistente-nota">{isisNoChat ? 'Sua pergunta e um guia das telas vão para o Copilot corporativo; a tela não é enviada. Não inclua dados sensíveis.'
            : 'Navegação local sem IA. Perguntas avançadas exigem conexão pessoal com a Ísis.'}</p>
        </div>
        {solicitacao && <div className="assistente-isis" hidden={vista !== 'isis'}>
          <SessaoActo titulo="Conectar Ísis" eyebrow="ACESSO PESSOAL" descricao="Entre no ACTO e autorize sua conta corporativa para usar a Ísis." icone={Sparkles} onBack={() => setVista('chat')} rotuloVoltar="Voltar à conversa" exigirCliente={false} compacto>
            {({ session, expirar }) => { sessaoActo.current = session; return <PainelIsis key={solicitacao.id} sessao={session} onExpirou={expirar} onEstadoConexao={aoMudarConexao} modoGeral guiaGeral={montarGuiaIacto(usuario)} perguntaInicial={solicitacao.pergunta}
              controle={embutido ? controleIsis : undefined} onConversa={embutido ? setConversaIsis : undefined}
              areasBiblioteca={{ areas: abasDoUsuario(usuario).map(a => a.label), admin: Boolean(usuario.admin) }}
              podeSugerirDestino={destino => (!destino.aba || podeAbrir(usuario, destino.aba)) && podeAbrir(usuario, destino.atual)} onAbrirDestino={navegarDestino} />; }}
          </SessaoActo>
        </div>}
        {vista === 'modulo' && painelModulo && <div className="assistente-modulo-corpo">
          <painelModulo.Componente {...painelModulo.props} onFechar={() => setVista('chat')} />
        </div>}
      </div>
    </Caixa>
  );
}
