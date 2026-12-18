import { useMemo, useState } from 'react';
import { BookOpen, FileText, Filter, ListChecks, Search, Workflow, X } from 'lucide-react';
import { Painel, Selo, Vazio } from '../../components/blocos.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { CATEGORIAS, MODOS, SERVICOS } from './dados.js';
import './estilos.css';

const FILTROS_VAZIOS = { n1: '', n2: '', busca: '' };
const semAcento = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const nomeCategoria = (id) => CATEGORIAS.find((categoria) => categoria.id === id)?.nome || '';

// Itens da lista conforme o "Buscar por": serviços ou, em "Lista de Fluxos", um item por fluxo.
function itensDoModo(modo) {
  if (modo === 'fluxos') {
    const porFluxo = new Map();
    SERVICOS.forEach((servico) => {
      const atual = porFluxo.get(servico.fluxo);
      if (atual) atual.servicos += 1;
      else porFluxo.set(servico.fluxo, { id: servico.fluxo, nome: servico.fluxo, n1: servico.n1, n2: servico.n2, etapas: servico.etapas, servicos: 1 });
    });
    return [...porFluxo.values()];
  }
  return SERVICOS.filter((servico) => modo !== 'cartas' || servico.carta);
}

export default function DocumentacaoProcesso() {
  const [modo, setModo] = useState('catalogo');
  const [rascunho, setRascunho] = useState(FILTROS_VAZIOS);
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [selecionados, setSelecionados] = useState([]);

  const itens = useMemo(() => itensDoModo(modo), [modo]);
  const visiveis = useMemo(() => itens.filter((item) => (!filtros.n1 || item.n1 === filtros.n1) && (!filtros.n2 || item.n2 === filtros.n2) && semAcento(item.nome).includes(semAcento(filtros.busca.trim()))), [itens, filtros]);
  const grupos = useMemo(() => {
    if (modo !== 'portal') return [{ id: 'todos', titulo: null, itens: visiveis }];
    return CATEGORIAS.map((categoria) => ({ id: categoria.id, titulo: categoria.nome, itens: visiveis.filter((item) => item.n1 === categoria.id) })).filter((grupo) => grupo.itens.length);
  }, [modo, visiveis]);
  const subcategorias = CATEGORIAS.find((categoria) => categoria.id === rascunho.n1)?.subs || [];
  const todosMarcados = visiveis.length > 0 && visiveis.every((item) => selecionados.includes(item.id));
  const escolhidos = itens.filter((item) => selecionados.includes(item.id));
  const unidade = modo === 'fluxos' ? 'fluxo' : 'serviço';

  const trocarModo = (id) => { setModo(id); setSelecionados([]); setRascunho(FILTROS_VAZIOS); setFiltros(FILTROS_VAZIOS); };
  const alternar = (id) => setSelecionados((atual) => (atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id]));
  const alternarTodos = () => setSelecionados((atual) => (todosMarcados ? atual.filter((id) => !visiveis.some((item) => item.id === id)) : [...new Set([...atual, ...visiveis.map((item) => item.id)])]));
  const limparFiltros = () => { setRascunho(FILTROS_VAZIOS); setFiltros(FILTROS_VAZIOS); };
  const aplicar = (evento) => { evento.preventDefault(); setFiltros(rascunho); };

  return (
    <Painel
      titulo="Documentação e Processo" icone={BookOpen}
      descricao="Escolha os serviços e gere o PDF com a documentação completa do processo ou o mapa do fluxo em BPMN."
    >
      <div className="aud-doc">
        <div className="aud-doc-modo">
          <span id="aud-doc-buscar-por">Buscar por</span>
          <div className="aud-doc-segmentos" role="radiogroup" aria-labelledby="aud-doc-buscar-por">
            {MODOS.map(({ id, rotulo, nota }) => (
              <button key={id} type="button" role="radio" aria-checked={modo === id} className={modo === id ? 'aud-doc-segmento aud-doc-segmento--ativo' : 'aud-doc-segmento'} onClick={() => trocarModo(id)}>
                {rotulo}{nota && <small>({nota})</small>}
              </button>
            ))}
          </div>
        </div>

        <div className="aud-doc-corpo">
          <div className="aud-doc-principal">
            <form className="aud-doc-filtros" onSubmit={aplicar}>
              <label className="aud-campo">
                <span>Categoria (N1)</span>
                <select value={rascunho.n1} onChange={(evento) => setRascunho({ ...rascunho, n1: evento.target.value, n2: '' })}>
                  <option value="">Categoria (N1)...</option>
                  {CATEGORIAS.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nome}</option>)}
                </select>
              </label>
              <label className="aud-campo">
                <span>Subcategoria (N2)</span>
                <select value={rascunho.n2} disabled={!rascunho.n1} onChange={(evento) => setRascunho({ ...rascunho, n2: evento.target.value })}>
                  <option value="">Todas as subcategorias (N2)</option>
                  {subcategorias.map((sub) => <option key={sub} value={sub}>{sub}</option>)}
                </select>
              </label>
              <div className="aud-doc-linha-busca">
                <label className="aud-campo aud-doc-filtro-busca">
                  <span>{modo === 'fluxos' ? 'Fluxo' : 'Serviço'}</span>
                  <span className="aud-doc-busca"><Search size={15} aria-hidden="true" /><input type="search" value={rascunho.busca} placeholder={modo === 'fluxos' ? 'Buscar fluxo' : 'Buscar serviço'} onChange={(evento) => setRascunho({ ...rascunho, busca: evento.target.value })} /></span>
                </label>
                <div className="aud-doc-filtros-acoes">
                  <button type="button" className="aud-btn" onClick={limparFiltros}>Limpar</button>
                  <button type="submit" className="aud-btn aud-btn--primario"><Filter size={14} /> Filtrar serviços</button>
                </div>
              </div>
            </form>

            <div className="aud-doc-lista-cartao">
              <header className="aud-doc-lista-topo">
                <label className="aud-doc-todos"><input type="checkbox" checked={todosMarcados} disabled={!visiveis.length} onChange={alternarTodos} /> Selecionar todos <small>({visiveis.length})</small></label>
                <span className="aud-doc-contador"><strong>{selecionados.length}</strong> selecionado(s)</span>
                <button type="button" className="aud-btn aud-doc-limpar" disabled={!selecionados.length} onClick={() => setSelecionados([])}>Limpar</button>
              </header>
              {visiveis.length ? (
                <div className="aud-doc-lista" role="group" aria-label={modo === 'fluxos' ? 'Fluxos' : 'Serviços'}>
                  {grupos.map((grupo) => (
                    <div key={grupo.id} className="aud-doc-grupo">
                      {grupo.titulo && <h4>{grupo.titulo} <small>{grupo.itens.length}</small></h4>}
                      <ul>
                        {grupo.itens.map((item) => {
                          const marcado = selecionados.includes(item.id);
                          return (
                            <li key={item.id}>
                              <label className={`aud-doc-item${marcado ? ' aud-doc-item--marcado' : ''}`}>
                                <input type="checkbox" checked={marcado} onChange={() => alternar(item.id)} />
                                <span className="aud-doc-item-texto">
                                  <strong>{item.nome}</strong>
                                  <small>{nomeCategoria(item.n1)} › {item.n2}</small>
                                </span>
                                <span className="aud-doc-item-selos">
                                  {modo === 'fluxos' ? <Selo tom="info">{item.servicos} serviço{item.servicos > 1 ? 's' : ''}</Selo> : <Selo tom={item.carta ? 'ok' : 'neutro'}>{item.carta ? 'Com carta' : 'Sem carta'}</Selo>}
                                  <Selo tom="roxo">{item.etapas} etapas</Selo>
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
                <Vazio icone={Search} titulo={`Nenhum ${unidade} encontrado`}>Ajuste a categoria ou a busca e clique em “Filtrar serviços”.</Vazio>
              )}
            </div>
          </div>

          <aside className="aud-doc-lateral" aria-label="Gerar documentação">
            <div className="aud-doc-selecao">
              <h4><ListChecks size={16} aria-hidden="true" /> Seleção atual</h4>
              {escolhidos.length ? (
                <ul>
                  {escolhidos.slice(0, 5).map((item) => (
                    <li key={item.id}><span>{item.nome}</span><button type="button" aria-label={`Remover ${item.nome}`} onClick={() => alternar(item.id)}><X size={13} /></button></li>
                  ))}
                  {escolhidos.length > 5 && <li className="aud-doc-selecao-mais">+ {escolhidos.length - 5} outro(s)</li>}
                </ul>
              ) : <p>Nenhum {unidade} marcado ainda.</p>}
            </div>

            <div className="aud-doc-gerar aud-doc-gerar--pdf">
              <span className="aud-doc-gerar-icone" aria-hidden="true"><FileText size={20} /></span>
              <div><strong>Documentação em PDF</strong><p>Baixa o PDF com a documentação completa do processo.</p></div>
              <BotaoDev acao="Gerar documentação (PDF)" className="aud-btn aud-btn--primario">Gerar</BotaoDev>
            </div>
            <div className="aud-doc-gerar aud-doc-gerar--bpmn">
              <span className="aud-doc-gerar-icone" aria-hidden="true"><Workflow size={20} /></span>
              <div><strong>Mapa do processo (BPMN)</strong><p>Mapa do fluxo em BPMN, com as fases em colunas.</p></div>
              <BotaoDev acao="Gerar Processo (BPMN)" className="aud-btn aud-btn--primario">Gerar Processo</BotaoDev>
            </div>
          </aside>
        </div>

        <p className="aud-doc-nota">Selecione os serviços desejados e clique em “Gerar” para baixar o PDF com a documentação completa do processo, ou em “Gerar Processo” para o mapa do fluxo em BPMN (fases em colunas).</p>
      </div>
    </Painel>
  );
}
