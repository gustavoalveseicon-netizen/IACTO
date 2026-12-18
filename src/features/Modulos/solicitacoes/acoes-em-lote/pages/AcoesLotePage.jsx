import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Layers, LogOut } from 'lucide-react';
import { ErroApi, sair } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import AcessoActo from '../components/AcessoActo.jsx';
import FiltrosLote from '../components/FiltrosLote.jsx';
import ResultadoLote from '../components/ResultadoLote.jsx';
import DialogoLote from '../components/DialogoLote.jsx';
import EditorRotina from '../components/EditorRotina.jsx';
import { apiLote, filtrosIniciais, chaveOs, trabalhoAtivo } from '../services/acoesLoteService.js';
import '../styles/acoes-lote.css';

export default function AcoesLotePage({ onBack }) {
  const [sessao, setSessao] = useState(null);
  const [filtros, setFiltros] = useState(filtrosIniciais);
  const [servicos, setServicos] = useState([]);
  const [busca, setBusca] = useState('');
  const [consulta, setConsulta] = useState(null);
  const [selecionadas, setSelecionadas] = useState(new Set());
  const [pagina, setPagina] = useState(0);
  const [trabalhos, setTrabalhos] = useState([]);
  const [rotinas, setRotinas] = useState({ configurado: false, aviso: '', rotinas: [] });
  const [detalheId, setDetalheId] = useState(null);
  const [detalhe, setDetalhe] = useState(null);
  const [erro, setErro] = useState('');
  const [erroPainel, setErroPainel] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [carregandoServicos, setCarregandoServicos] = useState(false);
  const [versao, setVersao] = useState(0);
  const [confirmacao, setConfirmacao] = useState(null);
  const [motivo, setMotivo] = useState('');
  const [editor, setEditor] = useState(null);
  const controller = useRef(null);
  const atualizar = () => setVersao(v => v + 1);
  const expirar = useCallback(() => {
    setSessao(null); setConsulta(null); setSelecionadas(new Set()); setTrabalhos([]); setDetalhe(null); setDetalheId(null);
    setConfirmacao(null); setEditor(null); setErro('Sessão expirada. Faça login no ACTO novamente. Confira os trabalhos antes de repetir um envio.');
  }, []);
  useEffect(() => {
    controller.current = new AbortController();
    return () => controller.current.abort();
  }, []);

  useEffect(() => {
    if (!sessao) return undefined;
    const abort = new AbortController();
    setServicos([]);
    setCarregandoServicos(true);
    apiLote(sessao, '/servicos', { signal: abort.signal }).then(d => {
      if (!Array.isArray(d?.servicos)) throw new ErroApi('O servidor não devolveu os serviços.');
      if (!abort.signal.aborted) setServicos(d.servicos);
    }).catch(e => {
      if (abort.signal.aborted) return;
      if (e.status === 401) expirar(); else setErro(`Não foi possível carregar serviços: ${e.message}`);
    }).finally(() => { if (!abort.signal.aborted) setCarregandoServicos(false); });
    return () => abort.abort();
  }, [sessao, expirar]);

  useEffect(() => {
    if (!sessao) return undefined;
    const abort = new AbortController();
    let timer;
    let primeira = true;
    async function carregar() {
      try {
        if (primeira || !document.hidden) {
          primeira = false;
          const [fila, lista, selecionado] = await Promise.all([
            apiLote(sessao, '/trabalhos', { signal: abort.signal }), apiLote(sessao, '/rotinas', { signal: abort.signal }),
            detalheId ? apiLote(sessao, `/trabalhos/${detalheId}`, { signal: abort.signal }) : Promise.resolve(null),
          ]);
          if (!Array.isArray(fila?.trabalhos) || !Array.isArray(lista?.rotinas)) throw new ErroApi('O servidor devolveu um painel inválido.');
          if (!abort.signal.aborted) { setTrabalhos(fila.trabalhos); setRotinas(lista); setDetalhe(selecionado); setErroPainel(''); }
        }
      } catch (e) {
        if (abort.signal.aborted) return;
        if (e.status === 401) expirar();
        else if (e.status === 404 && detalheId) {
          setDetalheId(null); setDetalhe(null);
          setErro(`O detalhe saiu do histórico: ${e.message}`);
        } else setErroPainel(`Não foi possível atualizar a fila/rotinas: ${e.message}`);
      } finally {
        if (!abort.signal.aborted) timer = setTimeout(carregar, 3000);
      }
    }
    const aoMostrar = () => { if (!document.hidden) setVersao(v => v + 1); };
    document.addEventListener('visibilitychange', aoMostrar);
    carregar();
    return () => { abort.abort(); clearTimeout(timer); document.removeEventListener('visibilitychange', aoMostrar); };
  }, [sessao, detalheId, versao, expirar]);

  async function executar(tarefa) {
    if (ocupado) return;
    setOcupado(true); setErro('');
    try { await tarefa(controller.current.signal); }
    catch (e) {
      if (!controller.current.signal.aborted) {
        if (e.status === 401) expirar(); else setErro(e.message);
      }
    } finally { if (!controller.current.signal.aborted) setOcupado(false); }
  }
  function perguntar(dados) {
    setErro(''); setMotivo('');
    setConfirmacao({ ...dados, envioId: crypto.randomUUID() });
  }
  function mudarFiltros(novos) {
    setFiltros(novos); setConsulta(null); setSelecionadas(new Set()); setPagina(0);
  }
  function consultar() {
    executar(async signal => {
      setConsulta(null); setSelecionadas(new Set()); setPagina(0); setAviso('');
      const dados = await apiLote(sessao, '/consultar', { method: 'POST', body: filtros, signal, timeoutMs: 650000 });
      if (!Array.isArray(dados?.linhas)) throw new ErroApi('O servidor não devolveu as OSs consultadas.');
      if (!signal.aborted) setConsulta(dados);
    });
  }
  function marcar(item) {
    const nova = new Set(selecionadas);
    const chave = chaveOs(item);
    if (nova.has(chave)) nova.delete(chave); else nova.add(chave);
    setSelecionadas(nova);
  }
  const linhas = consulta?.linhas || [];
  const exibidas = linhas.slice(pagina * 25, (pagina + 1) * 25);
  const itens = linhas.filter(i => selecionadas.has(chaveOs(i)));
  function marcarPagina() {
    const nova = new Set(selecionadas);
    const remover = exibidas.every(i => nova.has(chaveOs(i)));
    for (const item of exibidas) if (remover) nova.delete(chaveOs(item)); else nova.add(chaveOs(item));
    setSelecionadas(nova);
  }
  function recebido(dados) {
    if (!dados?.enfileirado || !Array.isArray(dados.trabalhos) || !dados.trabalhos.length) throw new ErroApi('O servidor não confirmou o envio. Confira a fila antes de repetir.');
    setAviso(`Envio aceito em ${dados.trabalhos.length} trabalho(s). Acompanhe o resultado na fila; ainda não significa que as OSs foram alteradas.`);
    setDetalheId(dados.trabalhos[0].id);
    setConfirmacao(null);
    atualizar();
  }
  function confirmar(evento) {
    evento.preventDefault();
    const escolha = confirmacao;
    executar(async signal => {
      if (escolha.tipo === 'lote') {
        const dados = await apiLote(sessao, `/${escolha.acao}`, { method: 'POST', body: { envioId: escolha.envioId, itens: escolha.itens.map(i => ({ seqFluxo: i.seqFluxo, codCatalogo: i.codCatalogo })), motivo }, signal });
        recebido(dados); setSelecionadas(new Set());
      } else if (escolha.tipo === 'resolver') {
        recebido(await apiLote(sessao, '/resolver-pendente', { method: 'POST', body: escolha.body, signal }));
      } else if (escolha.tipo === 'executar-rotina') {
        recebido(await apiLote(sessao, `/rotinas/${escolha.rotina.id}/executar-agora`, { method: 'POST', body: {}, signal }));
      } else {
        await apiLote(sessao, `/rotinas/${escolha.rotina.id}`, { method: 'DELETE', signal });
        setConfirmacao(null); atualizar();
      }
    });
  }
  function resolver(p, codAcao, origem) {
    perguntar({ tipo: 'resolver', titulo: `Avançar OS ${p.seqFluxo}`, descricao: `A OS já foi assumida. A ação escolhida é "${p.opcoes.find(a => a.codAcao === codAcao)?.nome}". A etapa será relida antes de avançar.`,
      body: { ...origem, seqFluxo: p.seqFluxo, codCatalogo: p.codCatalogo, codAcao } });
  }
  return <div className="lote">
    <button className="lote-back" onClick={onBack}><ArrowLeft size={16} />Voltar para Solicitações</button>
    <header className="lote-heading"><Layers size={30} /><div><span className="eyebrow">SOLICITAÇÕES</span><h1>Ações em Lote</h1><p>Consulte, assuma e avance ou cancele várias OSs com segurança.</p></div>
      {sessao && <button disabled={ocupado} onClick={() => executar(async signal => { await sair(sessao, signal); expirar(); setErro(''); })}><LogOut size={16} />Sair do ACTO</button>}
    </header>
    {erro && !confirmacao && !editor && <p className="lote-error" role="alert">{erro}</p>}
    {aviso && <p className="lote-info" role="status">{aviso}</p>}
    {!sessao ? <AcessoActo onPronto={nova => { setSessao(nova); setFiltros(filtrosIniciais); setErro(''); setAviso(''); }} /> : <>
      <p className="lote-muted">Conta: {sessao.usuario} · {sessao.ambiente} · Cliente: {sessao.cliente.nome || sessao.cliente.chave || sessao.cliente.id || sessao.cliente.valor}</p>
      <section className="lote-box"><h2>Consulta de OSs</h2>
        {carregandoServicos && <p role="status">Carregando serviços…</p>}
        <FiltrosLote filtros={filtros} onChange={mudarFiltros} servicos={servicos} busca={busca} onBusca={setBusca} ocupado={ocupado || carregandoServicos} />
        <div className="lote-actions"><button className="lote-primary" disabled={ocupado || !filtros.codCatalogos.length} onClick={consultar}>{ocupado ? 'Aguarde…' : 'Consultar OSs'}</button>
          <button disabled={ocupado || !rotinas.configurado || !filtros.codCatalogos.length} onClick={() => { setErro(''); setEditor({}); }}>Salvar como rotina</button></div>
      </section>
      {consulta && <section className="lote-box"><h2>OSs encontradas</h2><p>{linhas.length} após os filtros · {consulta.totalRegistros} no ACTO · {selecionadas.size} selecionadas</p>
        {(consulta.truncado || consulta.mudou) && <p className="lote-warning">Consulta parcial: {consulta.truncado ? 'atingido o limite de 20 páginas (4000 OSs). ' : ''}{consulta.mudou ? 'O total ou as OSs mudaram durante a leitura. ' : ''}Revise e refine os filtros antes de executar.</p>}
        <div className="lote-actions"><button disabled={ocupado || !exibidas.length} onClick={marcarPagina}>Marcar/desmarcar esta página</button><button disabled={ocupado || !selecionadas.size} onClick={() => setSelecionadas(new Set())}>Limpar seleção</button>
          <button disabled={ocupado || !linhas.length || linhas.length > 1000} onClick={() => setSelecionadas(new Set(linhas.map(chaveOs)))}>Selecionar todas as OSs</button>
          <button disabled={ocupado || !itens.length || itens.length > 1000} onClick={() => perguntar({ tipo: 'lote', acao: 'assumir-avancar', titulo: 'Assumir e avançar OSs', itens })}>Assumir e avançar</button>
          <button className="lote-danger" disabled={ocupado || !itens.length || itens.length > 1000} onClick={() => perguntar({ tipo: 'lote', acao: 'cancelar', titulo: 'Cancelar OSs', itens })}>Cancelar OSs</button></div>
        <p className="lote-muted">Até 1000 OSs por envio, divididas em trabalhos de 100. Apenas a página exibida é marcada pelo botão.</p>
        <div className="lote-table-scroll"><table><thead><tr><th>Selecionar</th><th>OS</th><th>Serviço</th><th>Etapa</th><th>Executor</th><th>Status</th><th>Criada em</th></tr></thead>
          <tbody>{exibidas.map(i => <tr key={chaveOs(i)}><td><input type="checkbox" aria-label={`Selecionar OS ${i.seqFluxo}`} checked={selecionadas.has(chaveOs(i))} disabled={ocupado} onChange={() => marcar(i)} /></td><td>{i.seqFluxo}</td><td>{i.servico}</td><td>{i.etapa}</td><td>{i.executorAtual}</td><td>{i.status}</td><td>{i.dataCriacaoFmt}</td></tr>)}</tbody></table></div>
        {!linhas.length && <p>Nenhuma OS corresponde aos filtros.</p>}
        <div className="lote-actions"><button disabled={!pagina} onClick={() => setPagina(p => p - 1)}>Anterior</button><span>Página {pagina + 1} de {Math.max(1, Math.ceil(linhas.length / 25))}</span><button disabled={(pagina + 1) * 25 >= linhas.length} onClick={() => setPagina(p => p + 1)}>Próxima</button></div>
      </section>}
      <section className="lote-box"><div className="lote-actions"><h2>Fila de trabalhos</h2><button onClick={atualizar} disabled={ocupado}>Atualizar painel</button></div>
        <p className="lote-warning">Uma execução de escrita por vez, compartilhada com as rotinas. Trabalhos em execução não podem ser interrompidos. Reiniciar o servidor perde a fila manual; confira as OSs antes de reenviar.</p>
        {erroPainel && <p className="lote-error" role="alert">{erroPainel}</p>}
        {!trabalhos.length && <p>Nenhum trabalho neste cliente.</p>}
        {trabalhos.map(t => <div className="lote-trabalho" key={t.id}><div><strong>{t.rotulo}</strong><p>{t.status} · {t.feito}/{t.total} · parte {t.parte}/{t.partes}</p><small>{t.resumo.ok} concluídas · {t.resumo.erro} erros · {t.resumo.pendentes} pendências</small></div>
          <progress max={Math.max(1, t.total)} value={t.feito} aria-label={`Progresso ${t.rotulo}`} />
          <button onClick={() => { setDetalhe(null); setDetalheId(t.id); }}>Ver resultado</button>
          {t.status === 'na-fila' && <button disabled={ocupado} onClick={() => executar(async signal => { await apiLote(sessao, `/trabalhos/${t.id}/cancelar`, { method: 'POST', body: {}, signal }); atualizar(); })}>Retirar da fila</button>}
        </div>)}
        {detalhe && <div className="lote-detalhe"><h3>{detalhe.rotulo} · {detalhe.status}</h3>{detalhe.erro && <p className="lote-error">{detalhe.erro}</p>}
          {detalhe.feito < detalhe.total && !trabalhoAtivo(detalhe) && <p className="lote-warning">{detalhe.total - detalhe.feito} OSs não foram processadas. Nenhuma será retomada automaticamente.</p>}
          {detalhe.truncado && <p className="lote-warning">A rotina usou uma consulta parcial ou limitada a 200 OSs.</p>}
          <ResultadoLote resultado={detalhe.resultado} ocupado={ocupado || trabalhoAtivo(detalhe)}
            onResolver={(p, a) => resolver(p, a, { trabalhoId: detalhe.id })} /></div>}
      </section>
      <section className="lote-box"><h2>Rotinas programadas</h2><p>Horários de Brasília (UTC−3). Executam com o servidor ligado, mesmo sem alguém conectado.</p>
        {rotinas.aviso && <p className="lote-warning">{rotinas.aviso}</p>}
        {rotinas.configurado && !rotinas.rotinas.length && <p>Nenhuma rotina cadastrada neste cliente.</p>}
        {rotinas.rotinas.map(r => <article className="lote-rotina" key={r.id}><h3>{r.nome}</h3>
          <p>{r.ativo ? 'Ativa' : 'Pausada'} · {r.acao} · Conta ACTO: {r.actoUsuario}</p>
          <p>{r.intervalMinutes ? `A cada ${r.intervalMinutes} min. ` : ''}{r.times.join(', ')} · Próxima: {r.proximaExecucao ? new Date(r.proximaExecucao).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'Não agendada'}</p>
          {r.ultimaExecucao && <p>Última execução: {r.ultimaExecucao.status} · {r.ultimaExecucao.erro}</p>}
          <div className="lote-actions">
            <button disabled={ocupado} onClick={() => { setErro(''); setEditor(r); }}>Editar</button>
            <button disabled={ocupado} onClick={() => executar(async signal => { await apiLote(sessao, `/rotinas/${r.id}/ativo`, { method: 'POST', body: { ativo: !r.ativo }, signal }); atualizar(); })}>{r.ativo ? 'Pausar' : 'Ativar'}</button>
            <button disabled={ocupado} onClick={() => perguntar({ tipo: 'executar-rotina', rotina: r, titulo: 'Executar rotina agora', descricao: `Executar "${r.nome}" no cliente ${r.clientId}, com a conta ${r.actoUsuario}, usando os filtros salvos e a ação ${r.acao}.` })}>Executar agora</button>
            <button disabled={ocupado} onClick={() => perguntar({ tipo: 'excluir-rotina', rotina: r, titulo: 'Excluir rotina', descricao: `Excluir "${r.nome}" e suas credenciais cifradas do servidor. Isso não desfaz alterações anteriores no ACTO.` })}>Excluir</button>
          </div>
          {r.ultimoResultado && <details><summary>Último resultado</summary>{r.ultimoResultado.truncado && <p className="lote-warning">Resultado parcial ou limitado a 200 OSs.</p>}
            <ResultadoLote resultado={r.ultimoResultado} ocupado={ocupado} onResolver={(p, a) => resolver(p, a, { rotinaId: r.id })} /></details>}
        </article>)}
      </section>
    </>}
    {confirmacao && <DialogoLote titulo={confirmacao.titulo} onFechar={() => setConfirmacao(null)} ocupado={ocupado}>
      <form className="lote-form" onSubmit={confirmar}>
        {confirmacao.itens ? <><p>Confirme a alteração real de <strong>{confirmacao.itens.length} OS(s)</strong> no cliente <strong>{sessao.cliente.nome || sessao.cliente.chave || sessao.cliente.id || sessao.cliente.valor}</strong>.</p>
          <p>OSs: {confirmacao.itens.map(i => i.seqFluxo).join(', ')}</p>
          <p>{confirmacao.acao === 'cancelar' ? 'O cancelamento pode ser irreversível.' : `Serão assumidas para a conta ${sessao.usuario}. Etapas ambíguas ficarão pendentes de decisão.`}</p></> : <p>{confirmacao.descricao}</p>}
        {confirmacao.acao === 'cancelar' && <label>Motivo do cancelamento<textarea required maxLength={500} value={motivo} disabled={ocupado} onChange={e => setMotivo(e.target.value)} /></label>}
        {erro && <p className="lote-error" role="alert">{erro}</p>}
        <p className="lote-warning">Sem repetição automática de escritas. Se o envio falhar, confira a fila antes de tentar novamente.</p>
        <button className="lote-primary" disabled={ocupado}>{ocupado ? 'Enviando…' : 'Confirmar'}</button>
      </form>
    </DialogoLote>}
    {editor && <EditorRotina inicial={editor.id ? editor : null} filtros={filtros} sessao={sessao} servicos={servicos} ocupado={ocupado} erro={erro} onFechar={() => setEditor(null)}
      onSalvar={(dados, id) => executar(async signal => {
        await apiLote(sessao, id ? `/rotinas/${id}` : '/rotinas', { method: id ? 'PUT' : 'POST', body: dados, signal });
        setEditor(null); setAviso('Rotina validada e salva com credenciais cifradas.'); atualizar();
      })} />}
  </div>;
}
