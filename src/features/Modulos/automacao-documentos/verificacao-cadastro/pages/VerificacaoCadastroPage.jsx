import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, LogOut, UserCheck } from 'lucide-react';
import { ambientes, entrar, ErroApi, sair } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import LocalizarCadastro from '../components/LocalizarCadastro.jsx';
import SelecaoAmbientes from '../components/SelecaoAmbientes.jsx';
import ExecucaoVerificacao from '../components/ExecucaoVerificacao.jsx';
import PainelAcessos from '../components/PainelAcessos.jsx';
import Desligamento from '../desligamento/Desligamento.jsx';
import useConsultas from '../hooks/useConsultas.js';
import { bloqueadosDe } from '../lib/acessos.js';
import { resumirCriterio } from '../lib/validacao.js';
import { listarAcessos } from '../services/verificacaoService.js';
import '../../../monitoracao-saude-ambiente/acompanhamento-os/styles/acompanhamento.css';
import '../styles/verificacao-cadastro.css';
import '../styles/resultado-final.css';

// A conta do operador (usuário/senha) fica só em memória, para consultar cada ambiente escolhido.
// Nada é gravado em armazenamento do navegador, URL ou log; sair da conta ou expirar apaga tudo.
export default function VerificacaoCadastroPage({ onBack }) {
  const [session, setSession] = useState(null);
  const [etapa, setEtapa] = useState('localizar');
  const [criterio, setCriterio] = useState(null);
  const [selecionados, setSelecionados] = useState([]);
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [ambiente, setAmbiente] = useState('acto');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [acessos, setAcessos] = useState({});
  const credenciais = useRef(null);
  const operacao = useRef(null);
  const sondagem = useRef(null);

  const limparTudo = useCallback(() => {
    sondagem.current?.abort();
    credenciais.current = null;
    setSession(null);
    setCriterio(null);
    setSelecionados([]);
    setAcessos({});
    setSenha('');
    setEtapa('localizar');
  }, []);

  const expirar = useCallback(() => {
    operacao.current?.abort();
    limparTudo();
    setCarregando(false);
    setErro('Sessão expirada. Faça login novamente.');
  }, [limparTudo]);

  const consultas = useConsultas({ session, credenciais, onExpirou: expirar });

  useEffect(() => () => { operacao.current?.abort(); sondagem.current?.abort(); credenciais.current = null; }, []);

  // Ao entrar, tenta o login em TODOS os ambientes com a mesma conta e descobre os clientes de cada um.
  const verificarAcessos = useCallback(async (sessaoAtual) => {
    sondagem.current?.abort();
    const controller = new AbortController();
    sondagem.current = controller;
    setAcessos(Object.fromEntries(ambientes.map((item) => [item.key, { estado: 'verificando', clientes: [] }])));
    await Promise.all(ambientes.map(async (item) => {
      const usada = credenciais.current;
      if (!usada) return;
      let acesso;
      try {
        acesso = await listarAcessos(sessaoAtual, { ambiente: item.key, usuario: usada.usuario, senha: usada.senha }, { signal: controller.signal });
      } catch (falha) {
        if (controller.signal.aborted) return;
        if (falha instanceof ErroApi && falha.status === 401) { expirar(); return; }
        acesso = { estado: 'indisponivel', clientes: [], motivo: falha.message };
      }
      if (!controller.signal.aborted) setAcessos((atual) => ({ ...atual, [item.key]: acesso }));
    }));
  }, [expirar]);

  async function fazerLogin(event) {
    event.preventDefault();
    if (!usuario.trim() || !senha || carregando) return;
    operacao.current?.abort();
    const controller = new AbortController();
    operacao.current = controller;
    setCarregando(true);
    setErro('');
    try {
      const novaSessao = await entrar(usuario.trim(), senha, ambiente, controller.signal);
      if (controller.signal.aborted) return;
      credenciais.current = { usuario: usuario.trim(), senha };
      setSession(novaSessao);
      setUsuario('');
      setSenha('');
      verificarAcessos(novaSessao);
    } catch (falha) {
      if (!controller.signal.aborted) setErro(falha.message);
    } finally {
      if (!controller.signal.aborted) setCarregando(false);
    }
  }

  async function encerrarSessao() {
    if (carregando) return;
    const atual = session;
    consultas.limpar();
    limparTudo();
    setErro('');
    try { await sair(atual); } catch (falha) { if (!(falha instanceof ErroApi && falha.status === 401)) setErro(`Não foi possível encerrar a sessão ACTO: ${falha.message}`); }
  }

  function iniciarVerificacao(chaves) {
    setSelecionados(chaves);
    consultas.iniciar(chaves, { tipo: criterio.tipo, valor: criterio.valor }, { incluirEstruturas: criterio.incluirEstruturas, incluirGrupos: criterio.incluirGrupos }, bloqueadosDe(acessos));
    setEtapa('execucao');
  }

  function novaVerificacao() {
    consultas.limpar();
    setCriterio(null);
    setSelecionados([]);
    setEtapa('localizar');
  }

  const resumo = criterio ? resumirCriterio(criterio.tipo, criterio.valor) : '';

  return (
    <div className="aos vc">
      <button className="aos-back" onClick={onBack}><ArrowLeft size={16} /> Voltar para Automação &amp; Documentos</button>
      <header className="aos-heading">
        <span className="aos-heading-icon"><UserCheck size={23} /></span>
        <div><span className="eyebrow">AUTOMAÇÃO &amp; DOCUMENTOS · CONSULTA EM TEMPO REAL</span><h1>Verificação de Cadastro</h1><p>Consulte cadastros em todos os ambientes ACTO, em tempo real. Nada da consulta é gravado.</p></div>
        {session && <button className="aos-secondary aos-logout" onClick={encerrarSessao} disabled={carregando}><LogOut size={15} /> Sair do ACTO</button>}
      </header>

      {erro && <div className="aos-error" role="alert">{erro}</div>}

      {!session ? (
        <form className="aos-login aos-box" onSubmit={fazerLogin}>
          <h2>Entre na sua conta ACTO</h2>
          <p>Acesse com sua conta ACTO para consultar cadastros nos ambientes autorizados. A conta é usada para consultar cada ambiente escolhido e não é salva.</p>
          <label>Usuário<input value={usuario} onChange={(event) => setUsuario(event.target.value)} autoComplete="username" required /></label>
          <label>Senha<input type="password" value={senha} onChange={(event) => setSenha(event.target.value)} autoComplete="current-password" required /></label>
          <label>Ambiente<select value={ambiente} onChange={(event) => setAmbiente(event.target.value)}>{ambientes.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <button className="aos-primary" type="submit" disabled={carregando || !usuario.trim() || !senha}>{carregando ? 'Autenticando...' : 'Entrar'}</button>
          <p className="aos-muted">Autenticar não é buscar um cadastro: falha de login ou falta de permissão nunca é mostrada como “pessoa sem cadastro”.</p>
        </form>
      ) : (
        <div className="vc-corpo">
          {etapa === 'localizar' && <LocalizarCadastro inicial={criterio} aoContinuar={(dados) => { setCriterio(dados); setEtapa('ambientes'); }} aoDesligamento={() => setEtapa('desligamento')} />}
          {etapa === 'ambientes' && criterio && <SelecaoAmbientes resumo={resumo} inicial={selecionados} acessos={acessos} aoVoltar={() => setEtapa('localizar')} aoIniciar={iniciarVerificacao} />}
          {(etapa === 'localizar' || etapa === 'ambientes') && <PainelAcessos acessos={acessos} aoAtualizar={() => verificarAcessos(session)} />}
          {etapa === 'execucao' && criterio && (
            <ExecucaoVerificacao
              resumo={resumo} ambientes={selecionados} estado={consultas.estado} tipo={consultas.tipo} resultadoDe={consultas.resultadoDe} opcoes={criterio}
              aoCancelar={consultas.cancelarPendentes} aoRepetir={consultas.repetir} aoRepetirCliente={(ambiente, clienteId) => consultas.repetir([ambiente], clienteId)}
              aoCredencial={consultas.comCredencial} aoPular={consultas.pular} aoNova={novaVerificacao}
            />
          )}
          {etapa === 'desligamento' && <Desligamento session={session} credenciais={credenciais} acessos={acessos} onExpirou={expirar} aoSair={() => setEtapa('localizar')} />}
        </div>
      )}
    </div>
  );
}
