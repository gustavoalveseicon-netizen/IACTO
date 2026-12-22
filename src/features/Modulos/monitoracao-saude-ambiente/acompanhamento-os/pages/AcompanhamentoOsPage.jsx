import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ClipboardCheck, LogOut, Search } from 'lucide-react';
import { ambientes, entrar, ErroApi, listarServicos, sair, selecionarCliente } from '../../../../../shared/api/acompanhamentoService.js';
import { filtrarServicos } from '../../../../../shared/utils/servicos.js';
import PainelAcompanhamento from '../components/PainelAcompanhamento.jsx';
import PainelDuplicadas from '../../../automacao-documentos/automacao/verificacao-os-duplicada/PainelDuplicadas.jsx';
import '../styles/acompanhamento.css';

export default function AcompanhamentoOsPage({ onBack, modoDuplicadas = false }) {
  const [session, setSession] = useState(null);
  const [cliente, setCliente] = useState(null);
  const [servico, setServico] = useState(null);
  const [servicos, setServicos] = useState([]);
  const [codigosSelecionados, setCodigosSelecionados] = useState([]);
  const [busca, setBusca] = useState('');
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [ambiente, setAmbiente] = useState('acto');
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(false);
  const [listaCarregando, setListaCarregando] = useState(false);
  const [repeticao, setRepeticao] = useState(0);
  const [aba, setAba] = useState('acompanhamento');
  const operacao = useRef(null);

  useEffect(() => () => operacao.current?.abort(), []);

  const expirar = useCallback(() => {
    operacao.current?.abort();
    setSession(null);
    setCliente(null);
    setServico(null);
    setServicos([]);
    setCodigosSelecionados([]);
    setSenha('');
    setCarregando(false);
    setListaCarregando(false);
    setErro('Sessão expirada. Faça login novamente.');
  }, []);

  useEffect(() => {
    if (!session || !cliente) return undefined;
    const controller = new AbortController();
    setServicos([]);
    setCodigosSelecionados([]);
    setBusca('');
    setListaCarregando(true);
    setErro('');
    listarServicos(session, controller.signal).then((itens) => {
      if (!controller.signal.aborted) setServicos(itens);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error instanceof ErroApi && error.status === 401) return expirar();
      setErro(`Não foi possível carregar os serviços: ${error.message}`);
    }).finally(() => {
      if (!controller.signal.aborted) setListaCarregando(false);
    });
    return () => controller.abort();
  }, [session, cliente, repeticao, expirar]);

  async function escolherCliente(proximaSessao, escolhido, controller) {
    setCliente(null);
    setServico(null);
    await selecionarCliente(proximaSessao, escolhido, controller.signal);
    if (!controller.signal.aborted) setCliente(escolhido);
  }

  async function fazerLogin(event) {
    event.preventDefault();
    if (!usuario.trim() || !senha || carregando) return;
    operacao.current?.abort();
    const controller = new AbortController();
    operacao.current = controller;
    setCarregando(true);
    setErro('');
    let autenticou = false;
    try {
      const novaSessao = await entrar(usuario.trim(), senha, ambiente, controller.signal);
      if (controller.signal.aborted) return;
      autenticou = true;
      setSenha('');
      setSession(novaSessao);
      if (novaSessao.clientes.length === 1 || (novaSessao.preEscopado && novaSessao.clientes.length)) {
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
    operacao.current?.abort();
    const controller = new AbortController();
    operacao.current = controller;
    setCarregando(true);
    setErro('');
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
    operacao.current?.abort();
    const controller = new AbortController();
    operacao.current = controller;
    setCarregando(true);
    try {
      await sair(session, controller.signal);
      if (!controller.signal.aborted) {
        setSession(null);
        setCliente(null);
        setServico(null);
        setServicos([]);
        setErro('');
      }
    } catch (error) {
      if (!controller.signal.aborted) setErro(`Não foi possível encerrar a sessão ACTO: ${error.message}`);
    } finally {
      if (!controller.signal.aborted) setCarregando(false);
    }
  }

  const filtrados = filtrarServicos(servicos, busca);
  const servicosSelecionados = servicos.filter(item => codigosSelecionados.includes(Number(item.codCatalogo)));

  function alternarServico(codigo) {
    const cod = Number(codigo);
    setCodigosSelecionados(atual => atual.includes(cod) ? atual.filter(item => item !== cod) : [...atual, cod]);
  }

  function confirmarServicos() {
    if (!servicosSelecionados.length) return;
    const codCatalogos = [...new Set(servicosSelecionados.map(item => Number(item.codCatalogo)))];
    setServico({
      codCatalogo: codCatalogos[0],
      codCatalogos,
      nome: servicosSelecionados.map(item => item.nome || `Serviço ${item.codCatalogo}`).join(' · '),
    });
  }

  return (
    <div className="aos">
      <button className="aos-back" onClick={onBack}><ArrowLeft size={16} /> {modoDuplicadas ? 'Voltar para Automação' : 'Voltar para a categoria'}</button>
      <header className="aos-heading">
        <span className="aos-heading-icon"><ClipboardCheck size={23} /></span>
        <div><span className="eyebrow">{modoDuplicadas ? 'AUTOMAÇÃO & DOCUMENTOS' : 'MONITORAÇÃO & SAÚDE DO AMBIENTE'}</span><h1>{modoDuplicadas ? 'Verificação de OS duplicada' : 'Acompanhamento de OSs'}</h1><p>{modoDuplicadas ? 'Compare as OSs do serviço pelos campos escolhidos no grid.' : 'Consulte os totais do serviço em tempo real, diretamente do ACTO.'}</p></div>
        {session && <button className="aos-secondary aos-logout" onClick={encerrarSessao} disabled={carregando}><LogOut size={15} /> Sair do ACTO</button>}
      </header>

      {erro && <div className="aos-error" role="alert">{erro}</div>}

      {!session ? (
        <form className="aos-login aos-box" onSubmit={fazerLogin}>
          <h2>Entre na sua conta ACTO</h2>
          <p>Use suas credenciais ACTO para escolher o cliente e o serviço. A consulta é somente de leitura.</p>
          <label>Usuário<input value={usuario} onChange={(event) => setUsuario(event.target.value)} autoComplete="username" required /></label>
          <label>Senha<input type="password" value={senha} onChange={(event) => setSenha(event.target.value)} autoComplete="current-password" required /></label>
          <label>Ambiente<select value={ambiente} onChange={(event) => setAmbiente(event.target.value)}>{ambientes.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
          <button className="aos-primary" type="submit" disabled={carregando || !usuario.trim() || !senha}>{carregando ? 'Autenticando...' : 'Entrar'}</button>
          <p className="aos-muted">O servidor do IACTO React deve estar em execução.</p>
        </form>
      ) : !cliente ? (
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
      ) : !servico ? (
        <section className="aos-box aos-selection">
          <div className="aos-selection-heading"><div><h2>{modoDuplicadas ? 'Selecione os serviços' : 'Selecione o serviço'}</h2><p>{cliente.chave || 'Cliente'} · Pesquise pelo nome, pasta ou código.</p>{modoDuplicadas && <p>Marque um ou mais serviços para consultá-los juntos, como no ACTO.</p>}</div>{session.clientes.length > 1 && <button className="aos-secondary" onClick={() => { setCliente(null); setErro(''); }}>Trocar cliente</button>}</div>
          <label className="aos-search"><Search size={17} /><input type="search" value={busca} onChange={(event) => setBusca(event.target.value)} aria-label="Pesquisar serviço" placeholder="Serviço, pasta ou código..." disabled={listaCarregando || Boolean(erro)} /></label>
          {listaCarregando ? <p role="status">Carregando serviços...</p> : erro ? <button className="aos-secondary" onClick={() => setRepeticao((value) => value + 1)}>Tentar novamente</button> : (
            <>
              <p className="aos-count" role="status">{filtrados.length} serviço(s) encontrado(s)</p>
              {modoDuplicadas && <div className="aos-service-actions">
                <p role="status">{servicosSelecionados.length} serviço(s) selecionado(s){servicosSelecionados.length > 0 && `: ${servicosSelecionados.map(item => item.nome || item.codCatalogo).join(' · ')}`}</p>
                <button type="button" className="aos-secondary" disabled={!filtrados.length} onClick={() => setCodigosSelecionados(atual => [...new Set([...atual, ...filtrados.map(item => Number(item.codCatalogo))])])}>Selecionar serviços exibidos</button>
                <button type="button" className="aos-secondary" disabled={!codigosSelecionados.length} onClick={() => setCodigosSelecionados([])}>Limpar seleção</button>
                <button type="button" className="aos-primary" disabled={!servicosSelecionados.length} onClick={confirmarServicos}>Continuar com os serviços selecionados</button>
              </div>}
              {filtrados.length ? <div className="aos-list">{filtrados.map((item, index) => modoDuplicadas ? (
                <label className="aos-service-option" key={`${item.codCatalogo}-${index}`}>
                  <input type="checkbox" checked={codigosSelecionados.includes(Number(item.codCatalogo))} onChange={() => alternarServico(item.codCatalogo)} />
                  <span><strong>{item.nome || `Serviço ${item.codCatalogo}`}</strong><small>{item.grupo ? `${item.grupo} · ` : ''}cód. {item.codCatalogo}</small></span>
                </label>
              ) : <button key={`${item.codCatalogo}-${index}`} onClick={() => { setServico(item); setAba('acompanhamento'); }}><span><strong>{item.nome || `Serviço ${item.codCatalogo}`}</strong><small>{item.grupo ? `${item.grupo} · ` : ''}cód. {item.codCatalogo}</small></span><span aria-hidden="true">›</span></button>)}</div> : <p>Nenhum serviço encontrado.</p>}
            </>
          )}
        </section>
      ) : (
        <>
          <div className="aos-service"><div><h2>{servico.nome || `Serviço ${servico.codCatalogo}`}</h2><p>{cliente.chave} {servico.grupo ? `· ${servico.grupo}` : ''} · cód. {servico.codCatalogos ? servico.codCatalogos.join(', ') : servico.codCatalogo}</p></div><button className="aos-secondary" onClick={() => { setServico(null); setErro(''); }}>{modoDuplicadas ? 'Trocar serviços' : 'Trocar serviço'}</button></div>
          {!modoDuplicadas && <div className="aos-tabs" role="group" aria-label="Telas do acompanhamento">
            <button type="button" aria-pressed={aba === 'acompanhamento'} onClick={() => setAba('acompanhamento')}>Acompanhamento de OSs</button>
            <button type="button" aria-pressed={aba === 'monitoracao'} onClick={() => setAba('monitoracao')}>Saúde geral do ambiente</button>
          </div>}
          {modoDuplicadas ? <PainelDuplicadas key={servico.codCatalogos.join(',')} session={session} servico={servico} onExpired={expirar} /> : aba === 'acompanhamento' ? <PainelAcompanhamento session={session} servico={servico} onExpired={expirar} /> : <section className="aos-box aos-pending"><h2>Serviço em desenvolvimento</h2><p>A monitoração da saúde geral do ambiente ainda está sendo preparada.</p></section>}
        </>
      )}
    </div>
  );
}
