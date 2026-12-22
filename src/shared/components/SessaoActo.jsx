import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, LogOut } from 'lucide-react';
import { ambientes, entrar, ErroApi, sair, selecionarCliente } from '../api/acompanhamentoService.js';
import '../../features/Modulos/monitoracao-saude-ambiente/acompanhamento-os/styles/acompanhamento.css';

// Entrada comum dos módulos que usam a conta ACTO do usuário: login, escolha do cliente e sessão.
// Depois do cliente definido, `children({ session, cliente, expirar, trocarCliente })` desenha o módulo.
export default function SessaoActo({ titulo, eyebrow, descricao, icone: Icone, onBack, rotuloVoltar = 'Voltar', exigirCliente = true, compacto = false, children }) {
  const [session, setSession] = useState(null);
  const [cliente, setCliente] = useState(null);
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [ambiente, setAmbiente] = useState('acto');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const operacao = useRef(null);

  useEffect(() => () => operacao.current?.abort(), []);

  const expirar = useCallback(() => {
    operacao.current?.abort();
    setSession(null);
    setCliente(null);
    setSenha('');
    setCarregando(false);
    setErro('Sessão expirada. Faça login novamente.');
  }, []);

  async function escolherCliente(proximaSessao, escolhido, controller) {
    setCliente(null);
    await selecionarCliente(proximaSessao, escolhido, controller.signal);
    if (!controller.signal.aborted) setCliente(escolhido);
  }

  function iniciarOperacao() {
    operacao.current?.abort();
    const controller = new AbortController();
    operacao.current = controller;
    setCarregando(true);
    setErro('');
    return controller;
  }

  async function fazerLogin(event) {
    event.preventDefault();
    if (!usuario.trim() || !senha || carregando) return;
    const controller = iniciarOperacao();
    let autenticou = false;
    try {
      const novaSessao = await entrar(usuario.trim(), senha, ambiente, controller.signal);
      if (controller.signal.aborted) return;
      autenticou = true;
      setSenha('');
      setSession(novaSessao);
      if (exigirCliente && (novaSessao.clientes.length === 1 || (novaSessao.preEscopado && novaSessao.clientes.length))) {
        await escolherCliente(novaSessao, novaSessao.clientes[0], controller);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        if (autenticou && error instanceof ErroApi && error.status === 401) expirar();
        else setErro(error.message);
      }
    } finally {
      if (!controller.signal.aborted) setCarregando(false);
    }
  }

  async function mudarCliente(escolhido) {
    if (carregando) return;
    const controller = iniciarOperacao();
    try {
      await escolherCliente(session, escolhido, controller);
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ErroApi && error.status === 401) expirar();
        else setErro(`Não foi possível selecionar o cliente: ${error.message}`);
      }
    } finally {
      if (!controller.signal.aborted) setCarregando(false);
    }
  }

  async function encerrarSessao() {
    if (carregando) return;
    const controller = iniciarOperacao();
    try {
      await sair(session, controller.signal);
      if (!controller.signal.aborted) {
        setSession(null);
        setCliente(null);
        setErro('');
      }
    } catch (error) {
      if (!controller.signal.aborted) setErro(`Não foi possível encerrar a sessão ACTO: ${error.message}`);
    } finally {
      if (!controller.signal.aborted) setCarregando(false);
    }
  }

  const podeTrocar = Boolean(session && session.clientes.length > 1);

  return (
    <div className={`aos${compacto ? ' aos--compacto' : ''}`}>
      {compacto ? (session && <details className="aos-conta-compacta">
        <summary>Conta ACTO</summary>
        <div><span>{session.usuario}</span><button className="aos-secondary" onClick={encerrarSessao} disabled={carregando}><LogOut size={15} /> Sair do ACTO</button></div>
      </details>) : <>
        <button className="aos-back" onClick={onBack}><ArrowLeft size={16} /> {rotuloVoltar}</button>
        <header className="aos-heading">
          <span className="aos-heading-icon"><Icone size={23} /></span>
          <div><span className="eyebrow">{eyebrow}</span><h1>{titulo}</h1><p>{descricao}</p></div>
          {session && (
            <div className="aos-logout" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {cliente && <span className="io-cliente" title="Cliente ativo">{cliente.chave || 'Cliente'}</span>}
              {podeTrocar && cliente && <button className="aos-secondary" onClick={() => { setCliente(null); setErro(''); }} disabled={carregando}>Trocar cliente</button>}
              <button className="aos-secondary" onClick={encerrarSessao} disabled={carregando}><LogOut size={15} /> Sair do ACTO</button>
            </div>
          )}
        </header>
      </>}

      {erro && <div className="aos-error" role="alert">{erro}</div>}

      {!session ? (
        <form className="aos-login aos-box" onSubmit={fazerLogin}>
          <h2>Entre na sua conta ACTO</h2>
          <p>{exigirCliente ? 'Use suas credenciais ACTO para escolher o cliente. As consultas usam a sua conta e respeitam as suas permissões.' : 'Use sua conta ACTO pessoal para conectar a Ísis. Não é necessário escolher um cliente aqui.'}</p>
          <label>Usuário<input value={usuario} onChange={(event) => setUsuario(event.target.value)} autoComplete="username" required /></label>
          <label>Senha<input type="password" value={senha} onChange={(event) => setSenha(event.target.value)} autoComplete="current-password" required /></label>
          <label>Ambiente<select value={ambiente} onChange={(event) => setAmbiente(event.target.value)}>{ambientes.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <button className="aos-primary" type="submit" disabled={carregando || !usuario.trim() || !senha}>{carregando ? 'Autenticando...' : 'Entrar'}</button>
          <p className="aos-muted">O servidor do IACTO React deve estar em execução.</p>
        </form>
      ) : exigirCliente && !cliente ? (
        <section className="aos-box aos-selection">
          <h2>Selecione o cliente</h2>
          <p>Conta ACTO: {session.usuario}</p>
          {!session.clientes.length ? <p>Nenhum cliente foi retornado para esta conta neste ambiente.</p> : (
            <div className="aos-list">
              {session.clientes.map((item, index) => <button key={`${item.id || item.valor}-${index}`} disabled={carregando} onClick={() => mudarCliente(item)}><span><strong>{item.chave || 'Cliente'}</strong><small>Cód. {item.valor ?? item.id}</small></span><span aria-hidden="true">›</span></button>)}
            </div>
          )}
          {carregando && <p role="status">Autenticando cliente...</p>}
        </section>
      ) : children({ session, cliente, expirar })}
    </div>
  );
}
