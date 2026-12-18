import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bell, Download, LogOut, PanelLeftClose, PanelLeftOpen, Play, Printer, Square } from 'lucide-react';
import { useAutenticacao } from '../../../../../app/autenticacao/AutenticacaoProvider.jsx';
import { ambientes, request, sair, selecionarCliente } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import AcessoActo from '../../acoes-em-lote/components/AcessoActo.jsx';
import usePainel from '../hooks/usePainel.js';
import ResultadosPainel from '../components/ResultadosPainel.jsx';
import AlertasPainel from '../components/AlertasPainel.jsx';
import DialogoPainel from '../components/DialogoPainel.jsx';
import { gerarCsvPainel, nomeEtapa, normalizarTexto } from '../lib/resultados.js';
import '../../acoes-em-lote/styles/acoes-lote.css';
import '../styles/painel.css';

export default function PainelAcompanhamentoPage({ onBack }) {
  const { usuario } = useAutenticacao();
  const chave = `iacto.painel.sessao.${usuario.id}`;
  const [sessao, setSessao] = useState(null);
  const [restaurando, setRestaurando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [recolhido, setRecolhido] = useState(false);
  const [clientes, setClientes] = useState(false);
  const [buscaCliente, setBuscaCliente] = useState('');
  const [alertas, setAlertas] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [intervalo, setIntervalo] = useState('5');
  const controller = useRef(null);
  function limparSessao() {
    try { sessionStorage.removeItem(chave); }
    catch (e) { console.warn('Não foi possível limpar a sessão do painel:', e.message); }
  }
  const expirar = useCallback(() => {
    try { sessionStorage.removeItem(chave); }
    catch (e) { console.warn('Não foi possível limpar a sessão expirada do painel:', e.message); }
    setSessao(null); setAlertas(false); setClientes(false); setErro('Sessão ACTO expirada. Entre novamente para continuar.');
  }, [chave]);
  const painel = usePainel(sessao, expirar);
  useEffect(() => {
    const abort = new AbortController();
    controller.current = abort;
    async function restaurar() {
      try {
        const texto = sessionStorage.getItem(chave);
        if (!texto) return;
        const salvo = JSON.parse(texto);
        if (!/^[a-f0-9]{64}$/.test(salvo?.token || '')) throw new Error('Sessão armazenada inválida.');
        const estado = await request('/api/auth/status', { token: salvo.token, signal: abort.signal });
        if (!Array.isArray(estado?.clientes) || !ambientes.some(a => a.key === estado.envKey)) throw new Error('O servidor devolveu uma sessão inválida.');
        const cliente = estado.clientes.find(c => String(c.id ?? c.valor) === String(estado.clientId));
        if (!cliente) throw new Error('O cliente da sessão não está mais disponível.');
        if (!abort.signal.aborted) setSessao({ token: salvo.token, usuario: estado.username, ambiente: estado.envKey,
          clientes: estado.clientes, preEscopado: Boolean(estado.preScoped), cliente });
      } catch (e) {
        if (!abort.signal.aborted) { limparSessao(); setErro(`Não foi possível restaurar a sessão: ${e.message} Entre no ACTO novamente.`); }
      } finally { if (!abort.signal.aborted) setRestaurando(false); }
    }
    restaurar();
    return () => abort.abort();
  }, [chave]);
  function pronto(nova) {
    setErro(''); setBusca(''); setSessao(nova);
    try { sessionStorage.setItem(chave, JSON.stringify({ token: nova.token })); }
    catch (e) { console.warn('Não foi possível guardar a sessão do painel:', e.message); setErro('A sessão funcionará até sair da tela, mas não pôde ser guardada para recarregar a aba.'); }
  }
  async function encerrar() {
    if (ocupado) return;
    painel.interromper(); setOcupado(true); setErro('');
    try { await sair(sessao, controller.current.signal); if (!controller.current.signal.aborted) { limparSessao(); setSessao(null); } }
    catch (e) { if (!controller.current.signal.aborted) { if (e.status === 401) expirar(); else setErro(`Não foi possível encerrar a sessão: ${e.message}`); } }
    finally { if (!controller.current.signal.aborted) setOcupado(false); }
  }
  async function escolherCliente(cliente) {
    if (ocupado) return;
    painel.interromper(); setOcupado(true); setErro('');
    try {
      await selecionarCliente(sessao, cliente, controller.current.signal);
      if (!controller.current.signal.aborted) { pronto({ ...sessao, cliente }); setClientes(false); }
    } catch (e) { if (!controller.current.signal.aborted) { if (e.status === 401) expirar(); else setErro(e.message); } }
    finally { if (!controller.current.signal.aborted) setOcupado(false); }
  }
  const tokens = normalizarTexto(busca).trim().split(/\s+/).filter(Boolean);
  const exibidos = painel.servicos.filter(s => tokens.every(t => normalizarTexto(s.nome).includes(t) ||
    (/^\d+$/.test(t) && String(s.codCatalogo).includes(t))));
  const ordenados = [...exibidos].sort((a, b) => Number(painel.codigos.includes(b.codCatalogo)) - Number(painel.codigos.includes(a.codCatalogo)));
  function marcar(codigo) {
    painel.selecionar(painel.codigos.includes(codigo) ? painel.codigos.filter(c => c !== codigo) : [...painel.codigos, codigo]);
    setBusca('');
  }
  function exportar() {
    const url = URL.createObjectURL(new Blob([gerarCsvPainel(painel.consulta.solicitacoes)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `acompanhamento_${(sessao.cliente.nome || sessao.cliente.chave || 'cliente').replace(/[^a-z0-9]/gi, '_')}_${new Date().toISOString().slice(0, 10)}${painel.consulta.parcial ? '_parcial' : ''}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }
  function alternarTimer() {
    if (painel.ativo) { painel.alternarTimer(); return; }
    const valor = Number(intervalo);
    if (!Number.isInteger(valor) || valor < 1 || valor > 60) { setErro('Defina um intervalo de 1 a 60 minutos.'); return; }
    setErro(''); painel.definirMinutos(valor); painel.alternarTimer();
  }
  const contador = `${String(Math.floor(painel.restante / 60)).padStart(2, '0')}:${String(painel.restante % 60).padStart(2, '0')}`;
  return <div className="painel">
    <button className="painel-back" onClick={onBack}><ArrowLeft size={16} />Voltar para Solicitações</button>
    <header className="painel-hero"><div><span className="eyebrow">PAINEL DE ACOMPANHAMENTO</span>
      <h1>Solicitações <span>em tempo real</span></h1><p>Acompanhe o andamento das solicitações por cliente e serviço, direto no ACTO, ao vivo.</p></div>
      <div className="painel-actions"><button onClick={() => setTutorial(true)}>Tutorial</button>
        {sessao && <button disabled={ocupado} onClick={encerrar}><LogOut size={16} />Sair do ACTO</button>}</div>
    </header>
    {erro && <p className="painel-error" role="alert">{erro}</p>}
    {restaurando ? <p role="status">Verificando sessão…</p> : !sessao ?
      <div className="lote"><AcessoActo onPronto={pronto} descricao="Use sua própria conta ACTO para escolher o cliente e os serviços. Este painel consulta OSs em aberto sem alterá-las." /></div> :
      <>
        <div className="painel-toolbar">
          <button disabled={ocupado} onClick={() => { setBuscaCliente(''); setClientes(true); }}>Cliente: <strong>{sessao.cliente.nome || sessao.cliente.chave || sessao.cliente.id}</strong></button>
          <label>Painel<select aria-label="Tipo de painel" defaultValue="andamento"><option value="andamento">Solicitações em Andamento</option>
            <option disabled>Serviços mais utilizados × Origem (Em breve)</option><option disabled>Serviços com mais OSs em aberto (Em breve)</option><option disabled>Agentes com OSs em aberto × Período (Em breve)</option></select></label>
          <div className="painel-estatisticas">{[['Clientes', sessao.clientes.length], ['Serviços', painel.servicos.length], ['Selecionados', painel.codigos.length], ['OSs', painel.consulta?.solicitacoes.length ?? '—']].map(([nome, valor]) =>
            <div key={nome}><strong>{valor}</strong><span>{nome}</span></div>)}</div>
          <div className="painel-timer"><label>Atualizar a cada<input type="number" min={1} max={60} step={1} aria-label="Intervalo de atualização em minutos" value={intervalo} onChange={e => setIntervalo(e.target.value)} disabled={painel.ativo} /></label><span>min</span>
            <button disabled={!painel.codigos.length || ocupado} onClick={alternarTimer}>{painel.ativo ? <Square size={13} /> : <Play size={13} />}{painel.ativo ? 'Parar' : 'Iniciar'}</button>
            <strong role="timer" aria-label="Tempo para próxima atualização">{contador}</strong>
          </div>
          <div className="painel-actions"><button disabled={!painel.consulta?.solicitacoes.length} onClick={exportar}><Download size={14} />Exportar CSV</button>
            <button disabled={!painel.consulta?.solicitacoes.length} onClick={() => window.print()}><Printer size={14} />Exportar PDF</button>
            <button disabled={ocupado} onClick={() => setAlertas(true)}><Bell size={14} />Alertas</button></div>
        </div>
        {painel.erro && <p className="painel-error" role="alert">{painel.erro}</p>}
        {painel.consulta?.parcial && <div className="painel-warning" role="status"><strong>Leitura parcial.</strong> As contagens, gráficos e exportações incluem somente os registros recebidos.
          {painel.consulta.erros.map((e, i) => <p key={i}>Serviços {e.codigos.join(', ')}: {e.motivo}</p>)}
          {!painel.consulta.erros.length && <p>Um ou mais lotes atingiram o limite de 9.999 registros ou o ACTO informou mais OSs do que retornou.</p>}
        </div>}
        <div className={`painel-layout${recolhido ? ' painel-layout--recolhido' : ''}`}>
          <aside className="painel-box painel-servicos">
            <div className="painel-actions"><h2>Serviços <small>{painel.servicos.length}</small></h2><button aria-label={recolhido ? 'Expandir serviços' : 'Recolher serviços'} onClick={() => setRecolhido(v => !v)}>{recolhido ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}</button></div>
            {!recolhido && <>
              <div className="painel-actions"><button disabled={painel.carregando || ocupado} onClick={() => painel.selecionar([...new Set([...painel.codigos, ...exibidos.map(s => s.codCatalogo)])])}>Todos</button>
                <button disabled={ocupado} onClick={() => painel.selecionar(painel.codigos.filter(c => !exibidos.some(s => s.codCatalogo === c)))}>Nenhum</button></div>
              <label>Buscar serviço<input type="search" placeholder="Nome ou código…" value={busca} onChange={e => setBusca(e.target.value)} disabled={painel.carregando || ocupado} /></label>
              <button className="painel-primary painel-buscar" disabled={!painel.codigos.length || painel.ocupado || ocupado || painel.carregando} onClick={painel.buscar}>
                {painel.ocupado ? `Buscando… ${painel.progresso?.feitos ?? 0}/${painel.progresso?.total ?? 0}` : 'Buscar solicitações'}</button>
              <p className="painel-muted">{painel.codigos.length} selecionado(s) de {painel.servicos.length}</p>
              {painel.carregando ? <p role="status">Carregando serviços…</p> : !painel.servicos.length ? <><p>Nenhum serviço disponível.</p><button onClick={painel.repetir}>Tentar novamente</button></> :
                <div className="painel-lista-servicos">{ordenados.map(s => <label className={`painel-check${painel.codigos.includes(s.codCatalogo) ? ' selecionado' : ''}`} key={s.codCatalogo}>
                  <input type="checkbox" checked={painel.codigos.includes(s.codCatalogo)} disabled={ocupado} onChange={() => marcar(s.codCatalogo)} /><span>{s.nome}<small>#{s.codCatalogo}</small></span></label>)}
                  {exibidos.length === 0 && <p>Nenhum serviço encontrado. Ajuste a busca.</p>}</div>}
            </>}
    {tutorial && <DialogoPainel titulo="Tutorial — Painel de Acompanhamento" onClose={() => setTutorial(false)}>
            <p>O painel acompanha OSs abertas por cliente e serviço, permite exportar os resultados e automatizar alertas.</p>
            <ol>
              <li>Entre no ambiente ACTO e escolha o cliente que será acompanhado.</li>
              <li>O tipo disponível é Solicitações em Andamento; os demais permanecem em breve.</li>
              <li>Marque um ou mais serviços na lista lateral e clique em Buscar solicitações.</li>
              <li>Use os gráficos, os filtros de texto/etapa/solicitante e as colunas configuráveis para refinar a lista por serviço.</li>
              <li>Defina de 1 a 60 minutos e clique em Iniciar para atualizar automaticamente. Parar interrompe o temporizador.</li>
              <li>Exporte CSV (toda a consulta) ou PDF (visualização filtrada). Em Alertas, configure e-mails para OSs paradas na etapa; é necessário cofre e SMTP no servidor.</li>
            </ol><button className="painel-primary" onClick={() => setTutorial(false)}>Entendi</button>
    </DialogoPainel>}
          </aside>
          <div className="painel-conteudo" aria-busy={painel.ocupado}>
            <p className="painel-muted" role="status">{painel.ocupado ? 'Consulta em andamento…' : painel.consulta ? `Atualizado: ${new Date(painel.consulta.atualizadoEm).toLocaleString('pt-BR')}${painel.ativo ? ' · Atualização automática ativa' : ' · Atualização automática parada'}` : 'Selecione um ou mais serviços e clique em Buscar solicitações.'}</p>
            {painel.consulta ? <ResultadosPainel consulta={painel.consulta} ambiente={sessao.ambiente} /> :
              <section className="painel-box painel-vazio"><h2>Solicitações em andamento</h2><p>Os gráficos e a lista agrupada por serviço aparecerão após a consulta.</p></section>}
          </div>
        </div>
        {clientes && <DialogoPainel titulo="Selecionar cliente" ocupado={ocupado} onClose={() => setClientes(false)}>
          {erro && <p className="painel-error" role="alert">{erro}</p>}
          <label>Buscar cliente<input type="search" value={buscaCliente} onChange={e => setBuscaCliente(e.target.value)} /></label>
          <div className="painel-clientes">{sessao.clientes.filter(c => normalizarTexto(c.nome || c.chave).includes(normalizarTexto(buscaCliente))).map(c =>
            <button key={c.id ?? c.valor} disabled={ocupado} onClick={() => escolherCliente(c)}>{c.nome || c.chave || `Cliente ${c.id ?? c.valor}`}</button>)}</div>
        </DialogoPainel>}
        {alertas && <AlertasPainel sessao={sessao} servicos={painel.servicos} codigos={painel.codigos}
          etapas={[...new Set((painel.consulta?.solicitacoes || []).map(nomeEtapa))]} onClose={() => setAlertas(false)} onExpired={expirar} />}
      </>}
  </div>;
}
