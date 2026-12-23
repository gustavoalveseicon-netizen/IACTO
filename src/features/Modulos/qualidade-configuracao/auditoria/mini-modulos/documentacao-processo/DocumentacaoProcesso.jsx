import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, FileText, Filter, ListChecks, LoaderCircle, LogOut, Search, Workflow, X } from 'lucide-react';
import { ambientes, entrar, selecionarCliente } from '../../../../../../shared/api/acompanhamentoService.js';
import { Painel, Selo, Vazio } from '../../components/blocos.jsx';
import { baixarDocumentacao, baixarMapaProcesso } from './documentacaoPdf.js';
import { carregarDocumentacao, gerarDocumentacao } from './documentacaoService.js';
import { MODOS } from './dados.js';
import './estilos.css';

const FILTROS_VAZIOS = { n1: '', n2: '', busca: '' };
const normalizarTexto = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function itensDoModo(modo, dados) {
  if (modo === 'fluxos') {
    return dados.fluxos.map((fluxo) => {
      const servicos = fluxo.servicos
        .map((vinculo) => dados.servicos.find((servico) => servico.codCatalogo === vinculo.codCatalogo))
        .filter((servico) => servico?.codCatalogo);
      return {
        id: `fluxo-${fluxo.codFluxo}`,
        nome: fluxo.descricao || fluxo.nome || `Fluxo ${fluxo.codFluxo}`,
        codFluxo: fluxo.codFluxo,
        servicos,
        n1: servicos[0]?.n1 || null,
        n2: servicos[0]?.n2 || null,
      };
    }).filter((fluxo) => fluxo.servicos.length);
  }
  return dados.servicos;
}

export default function DocumentacaoProcesso() {
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [ambiente, setAmbiente] = useState('acto');
  const [sessaoPendente, setSessaoPendente] = useState(null);
  const [sessao, setSessao] = useState(null);
  const [dados, setDados] = useState(null);
  const [modo, setModo] = useState('catalogo');
  const [rascunho, setRascunho] = useState(FILTROS_VAZIOS);
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [selecionados, setSelecionados] = useState([]);
  const [erro, setErro] = useState('');
  const [estado, setEstado] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  useEffect(() => {
    if (!sessao) {
      setDados(null);
      return undefined;
    }
    const atual = new AbortController();
    controller.current = atual;
    setOcupado(true);
    setEstado('Carregando serviços e fluxos do cliente…');
    setErro('');
    carregarDocumentacao(sessao, atual.signal)
      .then((resultado) => {
        if (!atual.signal.aborted) setDados(resultado);
      })
      .catch((falha) => {
        if (!atual.signal.aborted) setErro(falha.message);
      })
      .finally(() => {
        if (controller.current === atual) {
          setOcupado(false);
          setEstado('');
        }
      });
    return () => atual.abort();
  }, [sessao]);

  const n1Disponiveis = dados?.categorias || [];
  const n2Disponiveis = useMemo(
    () => (dados?.subcategorias || []).filter((item) => !rascunho.n1 || item.n1Id === rascunho.n1),
    [dados, rascunho.n1],
  );
  const itens = useMemo(() => dados ? itensDoModo(modo, dados) : [], [modo, dados]);
  const visiveis = useMemo(() => {
    const busca = normalizarTexto(rascunho.busca.trim());
    return itens.filter((item) => {
      const correspondeBusca = !busca || normalizarTexto(item.nome).includes(busca) ||
        String(item.codCatalogo || item.codFluxo || '').includes(busca) ||
        (item.servicos || []).some((servico) => normalizarTexto(servico.nome).includes(busca));
      const correspondeN1 = !filtros.n1 || item.n1?.id === filtros.n1 ||
        (item.servicos || []).some((servico) => servico.n1?.id === filtros.n1);
      const correspondeN2 = !filtros.n2 || item.n2?.id === filtros.n2 ||
        (item.servicos || []).some((servico) => servico.n2?.id === filtros.n2);
      return correspondeBusca && correspondeN1 && correspondeN2;
    });
  }, [itens, filtros.n1, filtros.n2, rascunho.busca]);
  const grupos = useMemo(() => {
    if (modo !== 'portal') return [{ id: 'todos', titulo: null, itens: visiveis }];
    return n1Disponiveis.map((categoria) => ({
      id: categoria.id,
      titulo: categoria.nome,
      itens: visiveis.filter((item) => item.n1?.id === categoria.id),
    })).filter((grupo) => grupo.itens.length);
  }, [modo, n1Disponiveis, visiveis]);
  const selecionaveis = useMemo(
    () => visiveis.filter((item) => modo === 'fluxos' || item.codFluxo),
    [modo, visiveis],
  );
  const servicosSelecionados = useMemo(() =>
    (dados?.servicos || []).filter((item) => selecionados.includes(item.codCatalogo)),
  [dados, selecionados]);
  const todosMarcados = selecionaveis.length > 0 && selecionaveis.every((item) =>
    modo === 'fluxos' ? item.servicos.every((servico) => selecionados.includes(servico.codCatalogo)) : selecionados.includes(item.codCatalogo));

  function atualizarSelecao(codigos, marcar) {
    setErro('');
    const proximo = new Set(selecionados);
    for (const codigo of codigos) {
      if (marcar) proximo.add(codigo);
      else proximo.delete(codigo);
    }
    if (proximo.size > 5) {
      setErro('A geração aceita no máximo cinco serviços por vez. Desmarque alguns ou selecione serviços individualmente.');
      return;
    }
    setSelecionados([...proximo]);
  }

  function alternarItem(item) {
    if (modo === 'fluxos') {
      const codigos = item.servicos.map((servico) => servico.codCatalogo);
      const marcar = !codigos.every((codigo) => selecionados.includes(codigo));
      atualizarSelecao(codigos, marcar);
      return;
    }
    atualizarSelecao([item.codCatalogo], !selecionados.includes(item.codCatalogo));
  }

  function alternarTodos() {
    const codigos = selecionaveis.flatMap((item) => modo === 'fluxos'
      ? item.servicos.map((servico) => servico.codCatalogo)
      : [item.codCatalogo]);
    atualizarSelecao([...new Set(codigos)], !todosMarcados);
  }

  function trocarModo(id) {
    setModo(id);
    setSelecionados([]);
    setRascunho(FILTROS_VAZIOS);
    setFiltros(FILTROS_VAZIOS);
    setErro('');
  }

  async function acessar(evento) {
    evento.preventDefault();
    if (ocupado) return;
    const atual = new AbortController();
    controller.current = atual;
    setOcupado(true);
    setErro('');
    try {
      const nova = await entrar(usuario.trim(), senha, ambiente, atual.signal);
      if (atual.signal.aborted) return;
      setSenha('');
      if (!nova.clientes.length) throw new Error('Esta conta não possui clientes disponíveis.');
      if (nova.clientes.length === 1) {
        await escolherCliente(nova, nova.clientes[0], atual.signal);
      } else {
        setSessaoPendente(nova);
      }
    } catch (falha) {
      if (!atual.signal.aborted) setErro(falha.message);
    } finally {
      if (!atual.signal.aborted) setOcupado(false);
    }
  }

  async function escolherCliente(nova, cliente, signal) {
    await selecionarCliente(nova, cliente, signal);
    if (!signal.aborted) {
      setSessao({ ...nova, cliente });
      setSessaoPendente(null);
    }
  }

  async function gerar(tipo) {
    if (!sessao || !servicosSelecionados.length || servicosSelecionados.length > 5 || ocupado) return;
    const janelaPdf = window.open('', '_blank');
    let pdfAberto = false;
    if (janelaPdf) {
      janelaPdf.document.title = 'Gerando PDF do processo';
      janelaPdf.document.body.textContent = 'O relatório está sendo gerado. Esta aba será atualizada automaticamente.';
    }
    const atual = new AbortController();
    controller.current = atual;
    setOcupado(true);
    setErro('');
    setEstado(tipo === 'documentacao' ? 'Coletando as configurações e montando o PDF…' : 'Lendo etapas e direcionamentos do fluxo…');
    try {
      const resultado = await gerarDocumentacao(sessao, tipo, servicosSelecionados.map((servico) => ({
        codCatalogo: servico.codCatalogo,
        codFluxo: servico.codFluxo,
        nome: servico.nome,
      })), atual.signal);
      if (atual.signal.aborted) return;
      if (!Array.isArray(resultado.resultados) || resultado.resultados.length !== servicosSelecionados.length) {
        throw new Error('O servidor não retornou todos os documentos solicitados.');
      }
      const pdf = await import('./documentacaoPdf.js');
      if (tipo === 'documentacao') pdfAberto = pdf.baixarDocumentacao(resultado.resultados, janelaPdf);
      else pdfAberto = pdf.baixarMapaProcesso(resultado.resultados, janelaPdf);
      setEstado(pdfAberto ? 'PDF aberto em uma nova aba.' : 'PDF baixado. Permita pop-ups para abri-lo automaticamente.');
    } catch (falha) {
      if (!atual.signal.aborted) {
        setErro(falha.message);
        setEstado('');
      } else {
        setEstado('Geração cancelada.');
      }
    } finally {
      if (!pdfAberto && janelaPdf && !janelaPdf.closed) janelaPdf.close();
      if (controller.current === atual) controller.current = null;
      setOcupado(false);
    }
  }

  function limparFiltros() {
    setRascunho(FILTROS_VAZIOS);
    setFiltros(FILTROS_VAZIOS);
  }

  return (
    <Painel
      titulo="Documentação e Processo" icone={BookOpen}
      descricao="Consulte a configuração atual do ACTO e gere PDFs de documentação ou do mapa do fluxo."
    >
      {!sessao ? (
        <div className="aud-doc-auth">
          {!sessaoPendente ? (
            <form className="aud-doc-auth-form" onSubmit={acessar}>
              <h3>Acesso ao ACTO</h3>
              <p>Entre e selecione o cliente para consultar o catálogo, os fluxos e suas configurações.</p>
              <label className="aud-campo"><span>Usuário ACTO</span><input required autoComplete="username" value={usuario} onChange={(evento) => setUsuario(evento.target.value)} disabled={ocupado} /></label>
              <label className="aud-campo"><span>Senha ACTO</span><input required type="password" autoComplete="current-password" value={senha} onChange={(evento) => setSenha(evento.target.value)} disabled={ocupado} /></label>
              <label className="aud-campo"><span>Ambiente</span><select value={ambiente} onChange={(evento) => setAmbiente(evento.target.value)} disabled={ocupado}>{ambientes.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
              <button type="submit" className="aud-btn aud-btn--primario" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar no ACTO'}</button>
            </form>
          ) : (
            <div className="aud-doc-auth-form">
              <h3>Escolha o cliente</h3>
              <p>O catálogo e os documentos serão consultados somente para este cliente.</p>
              <div className="aud-doc-clientes">{sessaoPendente.clientes.map((cliente) => (
                <button key={cliente.id ?? cliente.valor} type="button" className="aud-btn" disabled={ocupado} onClick={() => {
                  const atual = new AbortController();
                  controller.current = atual;
                  setOcupado(true);
                  setErro('');
                  escolherCliente(sessaoPendente, cliente, atual.signal)
                    .catch((falha) => { if (!atual.signal.aborted) setErro(falha.message); })
                    .finally(() => { if (!atual.signal.aborted) setOcupado(false); });
                }}>{cliente.nome || cliente.chave || `Cliente ${cliente.id ?? cliente.valor}`}</button>
              ))}</div>
              <button type="button" className="aud-btn" onClick={() => setSessaoPendente(null)}>Usar outra conta</button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="aud-doc-conexao">
            <span>Cliente ativo: <strong>{dados?.cliente || sessao.cliente.nome || sessao.cliente.chave}</strong></span>
            <button type="button" className="aud-btn" disabled={ocupado} onClick={() => {
              controller.current?.abort();
              controller.current = null;
              setSessao(null);
              setSessaoPendente(null);
              setSelecionados([]);
              setErro('');
              setEstado('');
            }}><LogOut size={14} /> Trocar conta/cliente</button>
          </div>
          {dados && (
            <>
              <div className="aud-doc-modo">
                <span id="aud-doc-buscar-por">Buscar por</span>
                <div className="aud-doc-segmentos" role="radiogroup" aria-labelledby="aud-doc-buscar-por">
                  {MODOS.map(({ id, rotulo, nota }) => (
                    <button key={id} type="button" role="radio" aria-checked={modo === id}
                      className={modo === id ? 'aud-doc-segmento aud-doc-segmento--ativo' : 'aud-doc-segmento'}
                      onClick={() => trocarModo(id)}>
                      {rotulo}{nota && <small>({nota})</small>}
                    </button>
                  ))}
                </div>
              </div>

              <div className="aud-doc-corpo">
                <div className="aud-doc-principal">
                  <form className="aud-doc-filtros" onSubmit={(evento) => { evento.preventDefault(); setFiltros(rascunho); }}>
                    <label className="aud-campo">
                      <span>Categoria (N1)</span>
                      <select value={rascunho.n1} onChange={(evento) => setRascunho({ ...rascunho, n1: evento.target.value, n2: '' })}>
                        <option value="">Todas as categorias (N1)</option>
                        {n1Disponiveis.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nome}</option>)}
                      </select>
                    </label>
                    <label className="aud-campo">
                      <span>Subcategoria (N2)</span>
                      <select value={rascunho.n2} disabled={!rascunho.n1} onChange={(evento) => setRascunho({ ...rascunho, n2: evento.target.value })}>
                        <option value="">Todas as subcategorias (N2)</option>
                        {n2Disponiveis.map((subcategoria) => <option key={subcategoria.id} value={subcategoria.id}>{subcategoria.nome}</option>)}
                      </select>
                    </label>
                    <div className="aud-doc-linha-busca">
                      <label className="aud-campo aud-doc-filtro-busca">
                        <span>{modo === 'fluxos' ? 'Fluxo' : 'Serviço'}</span>
                        <span className="aud-doc-busca"><Search size={15} aria-hidden="true" /><input type="search" value={rascunho.busca} placeholder={modo === 'fluxos' ? 'Buscar fluxo ou serviço' : 'Buscar serviço'} onChange={(evento) => setRascunho({ ...rascunho, busca: evento.target.value })} /></span>
                      </label>
                      <div className="aud-doc-filtros-acoes">
                        <button type="button" className="aud-btn" onClick={limparFiltros}>Limpar</button>
                        <button type="submit" className="aud-btn aud-btn--primario"><Filter size={14} /> Filtrar</button>
                      </div>
                    </div>
                  </form>

                  {modo === 'cartas' && <p className="aud-doc-nota aud-doc-nota--curta">A carta é consultada no ACTO somente para os serviços selecionados ao gerar a documentação; essa verificação evita varrer o catálogo inteiro.</p>}

                  <div className="aud-doc-lista-cartao">
                    <header className="aud-doc-lista-topo">
                      <label className="aud-doc-todos"><input type="checkbox" checked={todosMarcados} disabled={!selecionaveis.length || ocupado} onChange={alternarTodos} /> Selecionar todos <small>({selecionaveis.length})</small></label>
                      <span className="aud-doc-contador"><strong>{selecionados.length}</strong> serviço(s)</span>
                      <button type="button" className="aud-btn aud-doc-limpar" disabled={!selecionados.length || ocupado} onClick={() => setSelecionados([])}>Limpar</button>
                    </header>
                    {visiveis.length ? (
                      <div className="aud-doc-lista" role="group" aria-label={modo === 'fluxos' ? 'Fluxos' : 'Serviços'}>
                        {grupos.map((grupo) => (
                          <div key={grupo.id} className="aud-doc-grupo">
                            {grupo.titulo && <h4>{grupo.titulo} <small>{grupo.itens.length}</small></h4>}
                            <ul>
                              {grupo.itens.map((item) => {
                                const codigos = modo === 'fluxos' ? item.servicos.map((servico) => servico.codCatalogo) : [item.codCatalogo];
                                const marcado = codigos.length > 0 && codigos.every((codigo) => selecionados.includes(codigo));
                                const subcategoria = item.n2?.nome;
                                return (
                                  <li key={item.id || `servico-${item.codCatalogo}`}>
                                    <label className={`aud-doc-item${marcado ? ' aud-doc-item--marcado' : ''}`}>
                                      <input type="checkbox" checked={marcado} disabled={ocupado || (modo !== 'fluxos' && !item.codFluxo)} onChange={() => alternarItem(item)} />
                                      <span className="aud-doc-item-texto">
                                        <strong>{item.nome}</strong>
                                        <small>{item.n1?.nome || 'Sem categoria'}{subcategoria ? ` › ${subcategoria}` : ''}</small>
                                      </span>
                                      <span className="aud-doc-item-selos">
                                        {modo === 'fluxos'
                                          ? <Selo tom="info">{item.servicos.length} serviço(s) · fluxo {item.codFluxo}</Selo>
                                          : modo === 'cartas'
                                            ? <Selo tom="neutro">Carta consultada ao gerar</Selo>
                                            : <Selo tom={item.codFluxo ? 'info' : 'neutro'}>{item.codFluxo ? `Fluxo ${item.codFluxo}` : 'Sem fluxo associado'}</Selo>}
                                      </span>
                                    </label>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Vazio icone={Search} titulo={modo === 'fluxos' ? 'Nenhum fluxo encontrado' : 'Nenhum serviço encontrado'}>Ajuste a busca ou altere a categoria e clique em “Filtrar”.</Vazio>
                    )}
                  </div>
                </div>

                <aside className="aud-doc-lateral" aria-label="Gerar documentação">
                  <div className="aud-doc-selecao">
                    <h4><ListChecks size={16} aria-hidden="true" /> Seleção atual</h4>
                    {servicosSelecionados.length ? (
                      <ul>
                        {servicosSelecionados.map((item) => (
                          <li key={item.codCatalogo}><span>{item.nome}</span><button type="button" aria-label={`Remover ${item.nome}`} disabled={ocupado} onClick={() => alternarItem(item)}><X size={13} /></button></li>
                        ))}
                      </ul>
                    ) : <p>Nenhum serviço marcado ainda.</p>}
                    <small className="aud-doc-limite">Limite: 5 serviços por geração.</small>
                  </div>

                  <div className="aud-doc-gerar aud-doc-gerar--pdf">
                    <span className="aud-doc-gerar-icone" aria-hidden="true"><FileText size={20} /></span>
                    <div><strong>Documentação em PDF</strong><p>Etapas, campos, estruturas, ações, integrações e carta disponível.</p></div>
                    <button type="button" className="aud-btn aud-btn--primario" disabled={!selecionados.length || selecionados.length > 5 || ocupado} onClick={() => gerar('documentacao')}>Gerar documentação</button>
                  </div>
                  <div className="aud-doc-gerar aud-doc-gerar--bpmn">
                    <span className="aud-doc-gerar-icone" aria-hidden="true"><Workflow size={20} /></span>
                    <div><strong>Processo em PDF</strong><p>Fluxo visual com ações, desvios e configurações detalhadas por etapa.</p></div>
                    <button type="button" className="aud-btn aud-btn--primario" disabled={!selecionados.length || selecionados.length > 5 || ocupado} onClick={() => gerar('processo')}>Gerar processo</button>
                  </div>
                </aside>
              </div>
              <p className="aud-doc-nota">A leitura é feita ao vivo e não altera o ACTO. Cada botão abre o PDF em uma nova aba; se o navegador bloquear pop-ups, o arquivo será baixado. Configurações não disponíveis são identificadas no documento.</p>
            </>
          )}
        </>
      )}
      {ocupado && <p className="aud-doc-status" role="status"><LoaderCircle size={16} className="aud-doc-spinner" />{estado || 'Processando…'}{estado && <button type="button" className="aud-btn" onClick={() => controller.current?.abort()}>Cancelar</button>}</p>}
      {!ocupado && estado && <p className="aud-doc-status" role="status">{estado}</p>}
      {erro && <p className="aud-doc-erro" role="alert">{erro}{sessao && !dados && <button type="button" className="aud-btn" onClick={() => setSessao({ ...sessao })}>Tentar novamente</button>}</p>}
      {!sessao && !sessaoPendente && <p className="aud-doc-acesso-nota">A sessão é protegida pelo servidor e usada somente para consultar o cliente selecionado.</p>}
      {!dados && sessao && !ocupado && !erro && <p className="aud-doc-status">Nenhum dado carregado.</p>}
    </Painel>
  );
}
