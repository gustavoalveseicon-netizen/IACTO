import { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Link2, LogOut, Send, Square } from 'lucide-react';
import { MODELO_PADRAO, enderecoAutorizacao, extrairPerguntas, lerResposta, limitarCaracteres, limitarTurnos, montarSistema } from '../lib/isis.js';
import CartaoPergunta from './CartaoPergunta.jsx';
import { coletarContexto } from '../lib/contextoIsis.js';
import { conversar, consultarAutorizacao, consultarStatus, desconectar, iniciarConexao, listarModelos } from '../services/isisService.js';
import { montarSistemaGeral } from '../../../../assistente/conhecimento.js';
import { interpretarMensagem } from '../../../../assistente/navegacao.js';
import { avisarMudanca, requisitarBiblioteca } from '../../../../biblioteca-isis/bibliotecaService.js';
import EnsinarIsis from '../../../../biblioteca-isis/EnsinarIsis.jsx';
import '../styles/isis.css';

// Corpo do painel lateral da Ísis (o painel das abas já tem cabeçalho e botão de fechar). Conexão pela conta GitHub
// Enterprise da Eicon de cada pessoa (device flow), modelo escolhido na conta e conversa em streaming com o contexto da tela.
// Aqui ela só orienta e explica: não executa ações no módulo.

const CHAVE_MODELO = 'siga.copilotEicon.modelo';
const MAX_BOLHAS = 60;
const MAX_CARACTERES_PEDIDO = 500000;
const FRASE_VAZIA = 'Pergunte sobre o que está na tela — por exemplo, o que significa um número, como achar um integrante ou como exportar a lista. Ctrl+Enter envia.';
const SEM_CONEXAO = { codigo: '', endereco: '', status: '', erro: '' };
const SESSAO_EXPIROU = 'Sua sessão ACTO expirou. Entre novamente para usar a Ísis.';

// A conversa sobrevive a fechar e reabrir o painel (o componente desmonta), mas só na memória do navegador e só
// enquanto a sessão e o cliente forem os mesmos.
const memorias = {
  modulo: { chave: null, mensagens: [], turnos: [] },
  geral: { chave: null, mensagens: [], turnos: [] },
};
let sequencia = 0;

function memoriaDe(chave, modoGeral) {
  const memoria = modoGeral ? memorias.geral : memorias.modulo;
  if (memoria.chave !== chave) Object.assign(memoria, { chave, mensagens: [], turnos: [] });
  return memoria;
}

function lerModeloSalvo() {
  try { return localStorage.getItem(CHAVE_MODELO) || MODELO_PADRAO; } catch { return MODELO_PADRAO; }
}

function hostDe(endereco) {
  try { return new URL(endereco).host; } catch { return 'eicon.ghe.com'; }
}

export default function PainelIsis({ sessao, cliente, contexto, onExpirou, modoGeral = false, guiaGeral = '', perguntaInicial = '', onEstadoConexao, podeSugerirDestino, onAbrirDestino, areasBiblioteca, onConversa, controle }) {
  const mem = memoriaDe(`${sessao.token}|${cliente?.id ?? cliente?.valor ?? ''}`, modoGeral);
  const [fase, setFase] = useState('verificando');
  const [login, setLogin] = useState('');
  const [host, setHost] = useState('eicon.ghe.com');
  const [modelos, setModelos] = useState([]);
  const [modelo, setModelo] = useState(lerModeloSalvo);
  const [mensagens, setMensagens] = useState(mem.mensagens);
  const [rascunho, setRascunho] = useState(perguntaInicial);
  const [ocupado, setOcupado] = useState(false);
  const [parcial, setParcial] = useState('');
  const [anuncio, setAnuncio] = useState('');
  const [conexao, setConexao] = useState(SEM_CONEXAO);

  const ativo = useRef(true);
  const geral = useRef(null);
  const pedido = useRef(null);
  const timer = useRef(null);
  const geracao = useRef(0);
  const campo = useRef(null);
  const botaoConectar = useRef(null);
  const lista = useRef(null);
  const expirou = useRef(onExpirou);
  expirou.current = onExpirou;

  const trocarMensagens = (funcao) => {
    mem.mensagens = funcao(mem.mensagens).slice(-MAX_BOLHAS);
    if (ativo.current) setMensagens(mem.mensagens);
  };
  const adicionar = (quem, texto, tipo = 'isis', destino = null, perguntas = null) => trocarMensagens((atual) => [...atual, { id: ++sequencia, quem, texto, tipo, destino, perguntas }]);
  const pararPoll = () => { clearTimeout(timer.current); timer.current = null; };

  // Fechar o painel desmonta o componente: o código de autorização e a resposta em andamento deixam de valer.
  useEffect(() => {
    ativo.current = true;
    const controlador = new AbortController();
    geral.current = controlador;
    return () => {
      ativo.current = false;
      controlador.abort();
      pedido.current?.abort();
      clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    const controlador = new AbortController();
    (async () => {
      const r = await consultarStatus(sessao, controlador.signal);
      if (controlador.signal.aborted) return;
      if (r.status === 401) expirou.current?.();
      if (r.ok && r.d.conectado) {
        setLogin(r.d.login || '');
        setHost(hostDe(r.d.host));
        setFase('conectado');
        carregarModelos();
        return;
      }
      if (r.ok) setHost(hostDe(r.d.host));
      setFase('desconectado');
      if (!r.ok) setConexao({ ...SEM_CONEXAO, erro: r.status === 401 ? SESSAO_EXPIROU : r.d?.error || 'Não consegui verificar sua conexão.' });
    })();
    return () => controlador.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao.token]);

  useEffect(() => {
    if (fase === 'conectado') campo.current?.focus();
    else if (fase === 'desconectado') botaoConectar.current?.focus();
  }, [fase]);

  useEffect(() => {
    onEstadoConexao?.(fase === 'conectado');
    return () => onEstadoConexao?.(false);
  }, [fase, onEstadoConexao]);

  useEffect(() => {
    if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
  }, [mensagens, parcial, ocupado]);

  async function carregarModelos() {
    const r = await listarModelos(sessao, geral.current.signal);
    if (!ativo.current || r.d?.cancelado) return;
    if (r.status === 409) return voltarDesconectado();
    // Sem a lista o chat ainda funciona com o modelo salvo.
    const itens = r.ok && Array.isArray(r.d.modelos) ? r.d.modelos : [];
    setModelos(itens);
    if (itens.length) {
      setModelo((atual) => (itens.some((m) => m.id === atual) ? atual : itens.some((m) => m.id === MODELO_PADRAO) ? MODELO_PADRAO : itens[0].id));
    }
  }

  function voltarDesconectado() {
    setFase('desconectado');
    setLogin('');
    setModelos([]);
  }

  function trocarModelo(evento) {
    setModelo(evento.target.value);
    try { localStorage.setItem(CHAVE_MODELO, evento.target.value); } catch { /* modo privado */ }
  }

  async function conectar() {
    pararPoll();
    const minha = ++geracao.current;
    setConexao({ ...SEM_CONEXAO, status: 'Pedindo o código ao GitHub da Eicon…' });
    const r = await iniciarConexao(sessao, geral.current.signal);
    if (!ativo.current || minha !== geracao.current || r.d?.cancelado) return;
    if (!r.ok) {
      if (r.status === 401) expirou.current?.();
      setConexao({ ...SEM_CONEXAO, erro: r.status === 401 ? SESSAO_EXPIROU : r.d.error || 'Não consegui iniciar a conexão.' });
      return;
    }
    const endereco = enderecoAutorizacao(r.d.verification_uri, host);
    setHost(hostDe(endereco));
    setConexao({ codigo: String(r.d.user_code || ''), endereco, status: 'Esperando você autorizar…', erro: '' });
    // noopener: sem ele a aba aberta recebe window.opener e poderia navegar esta tela.
    window.open(endereco, '_blank', 'noopener,noreferrer');
    aguardar(Math.max(Number(r.d.interval) || 5, 5), Date.now() + Math.min(Number(r.d.expires_in) || 900, 900) * 1000, minha);
  }

  function aguardar(intervalo, ate, minha) {
    pararPoll();
    timer.current = setTimeout(async () => {
      timer.current = null;
      if (!ativo.current || minha !== geracao.current) return;
      if (Date.now() > ate) {
        setConexao({ ...SEM_CONEXAO, erro: 'O código expirou. Clique em “Conectar minha conta” para gerar outro.' });
        return;
      }
      const r = await consultarAutorizacao(sessao, geral.current.signal);
      if (!ativo.current || minha !== geracao.current || r.d?.cancelado) return;
      if (r.ok && r.d.ok) {
        setLogin(r.d.login || '');
        setConexao(SEM_CONEXAO);
        mem.turnos = [];
        trocarMensagens(() => []);
        adicionar('Ísis', `Conta conectada${r.d.login ? ` como @${r.d.login}` : ''}.`, 'nota');
        setFase('conectado');
        carregarModelos();
        return;
      }
      // "slow_down" do GitHub não é enfeite: continuar no mesmo ritmo faz o servidor recusar o resto das consultas.
      if (r.ok && r.d.pending) return aguardar(r.d.slowDown ? intervalo + 5 : intervalo, ate, minha);
      if (r.status === 401) expirou.current?.();
      setConexao({ ...SEM_CONEXAO, erro: r.status === 401 ? SESSAO_EXPIROU : r.d?.error || 'A autorização falhou. Tente de novo.' });
    }, intervalo * 1000);
  }

  async function copiarCodigo() {
    try {
      await navigator.clipboard.writeText(conexao.codigo);
      setConexao((atual) => ({ ...atual, status: 'Código copiado.' }));
    } catch {
      setConexao((atual) => ({ ...atual, status: 'Não consegui copiar — digite o código à mão.' }));
    }
  }

  async function sair() {
    if (!window.confirm('Desconectar sua conta do GitHub da Eicon? A conversa atual será apagada.')) return;
    const r = await desconectar(sessao, geral.current.signal);
    if (!ativo.current) return;
    if (!r.ok) {
      if (r.status === 401) expirou.current?.();
      adicionar('Ísis', r.status === 401 ? SESSAO_EXPIROU : r.d?.error || 'Não consegui desconectar agora. Tente de novo.', 'erro');
      return;
    }
    geracao.current++;
    pedido.current?.abort();
    mem.turnos = [];
    trocarMensagens(() => []);
    voltarDesconectado();
  }

  async function enviar(valor = rascunho) {
    const texto = valor.trim();
    if (!texto || ocupado) return;
    // resposta de um quadro não apaga o que a pessoa está digitando
    const limparRascunho = () => { if (valor === rascunho) setRascunho(''); };
    if (fase !== 'conectado') return adicionar('Ísis', 'Conecte sua conta do GitHub da Eicon primeiro.', 'erro');
    const sugestao = modoGeral ? [...mem.mensagens].reverse().find(mensagem => mensagem.destino) : null;
    const respostaSugestao = sugestao ? interpretarMensagem(texto, sugestao.destino) : null;
    if (respostaSugestao?.tipo === 'confirmar' || respostaSugestao?.tipo === 'cancelar') {
      limparRascunho();
      adicionar('Você', texto, 'user');
      responderDestino(sugestao, respostaSugestao.tipo === 'confirmar');
      return;
    }
    if (modoGeral && !guiaGeral) return adicionar('Ísis', 'O guia do IACTO não está disponível. Tente novamente.', 'erro');
    if (sugestao) trocarMensagens(atual => atual.map(mensagem => mensagem.destino ? { ...mensagem, destino: null } : mensagem));
    const interpretacao = modoGeral ? interpretarMensagem(texto) : null;
    const destino = interpretacao?.tipo === 'navegacao' && podeSugerirDestino?.(interpretacao.destino) ? interpretacao.destino : null;
    const dadosTela = modoGeral ? null : coletarContexto({ contexto, usuario: sessao.usuario });
    if (!modoGeral && !dadosTela) return adicionar('Ísis', 'Abra a lista de estruturas ou o detalhe de uma estrutura para conversar com a Ísis.', 'erro');

    limparRascunho();
    setOcupado(true);
    setParcial('');
    setAnuncio('Pedido enviado, aguardando a Ísis.');
    adicionar('Você', texto, 'user');
    mem.turnos = limitarTurnos([...mem.turnos, { role: 'user', content: texto }]);
    const controlador = new AbortController();
    pedido.current = controlador;
    // A biblioteca é um reforço: se falhar, a pergunta segue só com o guia ou a tela.
    const pergunta = mem.turnos.filter((t) => t.role === 'user').slice(-2).map((t) => t.content).join('\n').slice(-4000);
    const biblioteca = await requisitarBiblioteca(sessao, '/conversa', { signal: controlador.signal,
      corpo: { pergunta, ...(areasBiblioteca || { areas: ['Automação & Documentos'] }) } }).then((d) => d.texto, () => '');
    const sistema = modoGeral ? montarSistemaGeral(guiaGeral, biblioteca) : montarSistema(dadosTela, biblioteca);
    const turnos = limitarCaracteres(mem.turnos, MAX_CARACTERES_PEDIDO - sistema.length);
    try {
      const r = await conversar(sessao, { model: modelo, messages: [{ role: 'system', content: sistema }, ...turnos] }, {
        sinal: controlador.signal,
        aoTexto: (acumulado) => { if (ativo.current) setParcial(acumulado); },
      });
      // O turno que falhou não pode ficar: seria reenviado na próxima tentativa.
      if (!r.ok) {
        mem.turnos.pop();
        if (r.d?.cancelado) return adicionar('Ísis', 'Resposta cancelada.', 'nota');
        if (r.status === 401) { expirou.current?.(); return adicionar('Ísis', SESSAO_EXPIROU, 'erro'); }
        if (r.status === 409 && ativo.current) voltarDesconectado();
        return adicionar('Ísis', r.d?.error || 'Falha ao falar com a Ísis.', 'erro');
      }
      const extraida = extrairPerguntas(r.d.text);
      const resposta = lerResposta(extraida.texto);
      const perguntas = extraida.perguntas.length ? extraida.perguntas : null;
      if (!resposta && !perguntas) {
        mem.turnos.pop();
        return adicionar('Ísis', 'A Ísis respondeu sem conteúdo. Reformule o pedido e tente de novo.', 'erro');
      }
      mem.turnos.push({ role: 'assistant', content: r.d.text });
      adicionar('Ísis', resposta + (r.d.cortado ? '\n\n(A resposta foi cortada no limite do modelo.)' : ''), 'isis', destino, perguntas);
    } finally {
      if (pedido.current === controlador) pedido.current = null;
      if (ativo.current) { setOcupado(false); setParcial(''); setAnuncio(''); }
    }
  }

  function teclar(evento) {
    if (evento.key === 'Enter' && (evento.ctrlKey || evento.metaKey)) {
      evento.preventDefault();
      enviar();
    }
  }

  function responderPergunta(mensagem, resposta) {
    if (ocupado) return;
    trocarMensagens(atual => atual.map(item => item.id === mensagem.id ? { ...item, respondida: resposta } : item));
    enviar(resposta);
  }

  function responderDestino(mensagem, aceitar) {
    trocarMensagens(atual => atual.map(item => item.id === mensagem.id ? { ...item, destino: null } : item));
    if (!aceitar) return adicionar('Ísis', 'Tudo bem, não vou abrir a tela.', 'nota');
    const abriu = onAbrirDestino?.(mensagem.destino);
    adicionar('Ísis', abriu ? `Pronto, abri ${mensagem.destino.nome}.` : `Não foi possível abrir ${mensagem.destino.nome}. Verifique suas permissões.`, abriu ? 'nota' : 'erro');
  }

  const aguardandoCodigo = Boolean(conexao.codigo);
  const vazio = {
    verificando: 'Verificando sua conexão com o GitHub da Eicon…',
    desconectado: 'Conecte sua conta do GitHub da Eicon acima para começar.',
    conectado: modoGeral ? 'Faça sua pergunta e envie quando estiver pronto.' : FRASE_VAZIA,
  }[fase];
  // Resposta em texto simples aparece enquanto chega; formato JSON só vira texto no fim, então mostra o tamanho.
  const escrevendo = !parcial ? 'pensando…' : /^\s*[{`]/.test(parcial) ? `escrevendo… ${parcial.length.toLocaleString('pt-BR')} caracteres` : parcial;

  // Quando outra tela mostra a conversa (chat da Home), ela lê daqui e age por `controle`.
  useEffect(() => {
    onConversa?.({ mensagens, ocupado, escrevendo });
  }, [onConversa, mensagens, ocupado, escrevendo]);
  useEffect(() => {
    if (!controle) return;
    controle.current = {
      enviar,
      responder: responderPergunta,
      destino: responderDestino,
      sair,
      novaConversa: () => { pedido.current?.abort(); mem.turnos = []; trocarMensagens(() => []); },
      ensinar: async (explicacao) => {
        await requisitarBiblioteca(sessao, '/correcoes', { corpo: { explicacao } });
        avisarMudanca();
      },
    };
  });

  return (
    <div className="io-isis">
      <p className="io-isis-vivo" role="status" aria-live="polite">{anuncio}</p>

      {fase === 'desconectado' && (
        <section className="io-isis-conexao" aria-label="Conexão com o GitHub da Eicon">
          <p>A Ísis usa o Copilot da sua conta do GitHub da Eicon. Você recebe um código para autorizar no GitHub; a conexão vale enquanto sua sessão ACTO estiver aberta.</p>
          {aguardandoCodigo && (
            <>
              <p className="io-isis-codigo" aria-label="Código de autorização">{conexao.codigo}</p>
              <div className="io-isis-linha">
                <button type="button" className="aos-secondary" onClick={copiarCodigo}><Copy size={14} aria-hidden="true" />Copiar código</button>
                <a className="io-isis-link" href={conexao.endereco} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} aria-hidden="true" />Abrir página do GitHub</a>
              </div>
            </>
          )}
          {conexao.status && <p className="io-isis-status" role="status">{conexao.status}</p>}
          {conexao.erro && <p className="io-isis-erro-conexao" role="alert">{conexao.erro}</p>}
          <div className="io-isis-linha">
            <button ref={botaoConectar} type="button" className="aos-primary" onClick={conectar}>
              <Link2 size={14} aria-hidden="true" />{aguardandoCodigo ? 'Gerar outro código' : 'Conectar minha conta'}
            </button>
          </div>
        </section>
      )}

      <div ref={lista} className="io-isis-msgs" role="log" aria-live="polite" aria-label="Conversa com a Ísis" tabIndex={0}>
        {!mensagens.length && !ocupado && <p className="io-isis-vazio">{vazio}</p>}
        {mensagens.map((m) => (
          <div key={m.id} className={`io-isis-msg io-isis-msg--${m.tipo}`}>
            <span className="io-isis-quem">{m.quem}</span>
            <div className="io-isis-bolha">{m.texto}
              {m.perguntas && <CartaoPergunta perguntas={m.perguntas} respondida={m.respondida} ocupado={ocupado}
                onResponder={(resposta) => responderPergunta(m, resposta)} />}
              {m.tipo === 'isis' && <EnsinarIsis onSalvar={async (explicacao) => {
                await requisitarBiblioteca(sessao, '/correcoes', { corpo: { explicacao } });
                avisarMudanca();
              }} />}
              {m.destino && <div className="io-isis-destino">
                <p>Quer que eu leve você até lá?</p>
                <div className="io-isis-linha">
                  <button type="button" className="aos-secondary" onClick={() => responderDestino(m, true)}>Sim, abrir</button>
                  <button type="button" className="aos-secondary" onClick={() => responderDestino(m, false)}>Não, obrigado</button>
                </div>
              </div>}
            </div>
          </div>
        ))}
        {ocupado && (
          <div className="io-isis-msg io-isis-msg--nota" aria-hidden="true">
            <span className="io-isis-quem">Ísis</span>
            <div className="io-isis-bolha">{escrevendo}</div>
          </div>
        )}
      </div>

      {fase === 'conectado' && (
        <div className="io-isis-rodape">
          <div className="io-isis-conta">
            <span>Conectada como <strong>{login ? `@${login}` : 'sua conta'}</strong> · {host}</span>
            <button type="button" className="io-isis-sair" onClick={sair}><LogOut size={12} aria-hidden="true" />Desconectar</button>
          </div>
          <label className="io-isis-modelo">
            <span>Modelo</span>
            <select value={modelo} onChange={trocarModelo} disabled={ocupado}>
              {modelos.length ? modelos.map((m) => <option key={m.id} value={m.id}>{`${m.nome} · saída ${Math.round((m.saida || 0) / 1000)}k`}</option>) : <option value={modelo}>{modelo}</option>}
            </select>
          </label>
          <div className="io-isis-caixa">
            <textarea ref={campo} value={rascunho} maxLength={4000} aria-label="Pergunte à Ísis" placeholder={modoGeral ? 'Escreva sua pergunta para a Ísis' : 'Pergunte sobre o que está na tela'}
              onChange={(evento) => setRascunho(evento.target.value)} onKeyDown={teclar} />
          </div>
          <div className="io-isis-acoes">
            <span className="io-isis-dica">{modoGeral ? 'A pergunta, um guia de funcionalidades e trechos da biblioteca da Ísis são enviados ao Copilot corporativo. Não inclua dados sensíveis; a tela não é enviada.' : 'Ctrl+Enter envia. A tela é enviada sem CPF, e-mails e senhas.'}</span>
            <div className="io-isis-botoes">
              {ocupado && <button type="button" className="aos-secondary" onClick={() => pedido.current?.abort()}><Square size={13} aria-hidden="true" />Parar</button>}
              <button type="button" className="aos-primary" onClick={() => enviar()} disabled={ocupado || !rascunho.trim()}><Send size={14} aria-hidden="true" />Enviar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
