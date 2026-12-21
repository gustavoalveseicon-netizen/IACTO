import { useMemo, useState } from 'react';
import { Archive, CalendarDays, CheckCircle2, Grid2X2, Layers, List, Plus, Search, Star, TriangleAlert, Users } from 'lucide-react';
import IconeQuadro from '../quadro/IconeQuadro.jsx';
import { estaConcluida, quadrosDoUsuario, situacaoPrazo } from '../../lib/consultas.js';
import { PRIORIDADES } from '../../lib/modelo.js';
import { dataCurta } from './tempo.js';
import '../../styles/visao-quadros.css';

const normalizar = texto => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function CartaoQuadro({ quadro, usuario, despachar, aoAbrir }) {
  const total = quadro.tarefas.length;
  const concluidas = quadro.tarefas.filter(t => estaConcluida(quadro, t)).length;
  const percentual = total ? Math.round((concluidas / total) * 100) : 0;
  const favorito = (quadro.favoritos || []).includes(usuario.id);
  const dono = quadro.criadoPor === usuario.id;
  return <li className="ot-vq-item" style={{ '--ot-cor-quadro': quadro.cor }}>
    <article className="ot-vq-cartao">
      <button type="button" className="ot-vq-abrir" onClick={() => aoAbrir(quadro.id)}>
        <span className="ot-vq-cabeca"><span className="ot-vq-icone"><IconeQuadro icone={quadro.icone} size={20} /></span><strong>{quadro.nome}</strong></span>
        <span className="ot-vq-descricao">{quadro.descricao || 'Sem descrição.'}</span>
        <span className="ot-vq-progresso"><span className="ot-barra"><span style={{ width: `${percentual}%` }} /></span><strong>{percentual}%</strong></span>
        <span className="ot-vq-meta"><span><List size={14} /> {total} {total === 1 ? 'tarefa' : 'tarefas'}</span><span><Users size={14} /> {quadro.participantes.length}</span><span><CalendarDays size={14} /> Atualizado {dataCurta(quadro.atualizadoEm)}</span></span>
      </button>
      <button type="button" className={`ot-vq-favorito${favorito ? ' ot-vq-favorito--ativo' : ''}`} aria-label={`${favorito ? 'Remover dos favoritos' : 'Favoritar'} ${quadro.nome}`}
        aria-pressed={favorito} onClick={() => despachar({ tipo: 'QUADRO_FAVORITAR', quadroId: quadro.id })}><Star size={18} fill={favorito ? 'currentColor' : 'none'} /></button>
      {dono && <button type="button" className="ot-vq-arquivar" onClick={() => despachar({ tipo: 'QUADRO_ARQUIVAR', quadroId: quadro.id, valor: !quadro.arquivado })}>
        <Archive size={14} /> {quadro.arquivado ? 'Restaurar' : 'Arquivar'}
      </button>}
    </article>
  </li>;
}

export default function ListaQuadros({ estado, usuario, despachar, aoAbrirQuadro, aoCriarQuadro }) {
  const [aba, setAba] = useState('meus'), [busca, setBusca] = useState(''), [tipo, setTipo] = useState('todos');
  const [responsavel, setResponsavel] = useState('todos'), [prioridade, setPrioridade] = useState('todas'), [visual, setVisual] = useState('grade');
  const meus = quadrosDoUsuario(estado, usuario.id);
  const ativos = meus.filter(q => !q.arquivado);
  const tarefas = ativos.flatMap(q => q.tarefas.map(t => ({ quadro: q, tarefa: t })));
  const pessoas = useMemo(() => {
    const mapa = new Map();
    meus.forEach(q => q.participantes.forEach(p => { if (!mapa.has(p.id)) mapa.set(p.id, p.nome); }));
    return [...mapa].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  }, [estado, usuario.id]);
  const abas = [
    { id: 'meus', nome: 'Meus Quadros', icone: Grid2X2, itens: ativos },
    { id: 'compartilhados', nome: 'Compartilhados', icone: Users, itens: ativos.filter(q => q.tipo === 'compartilhado') },
    { id: 'favoritos', nome: 'Favoritos', icone: Star, itens: ativos.filter(q => (q.favoritos || []).includes(usuario.id)) },
    { id: 'arquivados', nome: 'Arquivados', icone: Archive, itens: meus.filter(q => q.arquivado) },
  ];
  const termo = normalizar(busca.trim());
  const visiveis = abas.find(a => a.id === aba).itens.filter(q => {
    if (termo && !normalizar(`${q.nome} ${q.descricao}`).includes(termo)) return false;
    if (tipo !== 'todos' && q.tipo !== tipo) return false;
    if ((responsavel !== 'todos' || prioridade !== 'todas') && !q.tarefas.some(t =>
      (responsavel === 'todos' || t.responsaveis.includes(responsavel)) && (prioridade === 'todas' || t.prioridade === prioridade))) return false;
    return true;
  });
  const indicadores = [
    { rotulo: 'Quadros ativos', valor: ativos.length, icone: Layers, cor: 'azul' },
    { rotulo: 'Tarefas em aberto', valor: tarefas.filter(({ quadro, tarefa }) => !estaConcluida(quadro, tarefa)).length, icone: CheckCircle2, cor: 'verde' },
    { rotulo: 'Com prazo próximo', valor: tarefas.filter(({ quadro, tarefa }) => ['hoje', 'proxima'].includes(situacaoPrazo(quadro, tarefa))).length, icone: CalendarDays, cor: 'laranja' },
    { rotulo: 'Em atraso', valor: tarefas.filter(({ quadro, tarefa }) => situacaoPrazo(quadro, tarefa) === 'atrasada').length, icone: TriangleAlert, cor: 'vermelho' },
    { rotulo: 'Participantes', valor: new Set(ativos.flatMap(q => q.participantes.map(p => p.id))).size, icone: Users, cor: 'roxo' },
  ];
  return <section id="ot-meus-quadros" className="ot-vq" aria-label="Quadros">
    <div className="ot-vq-indicadores">{indicadores.map(({ rotulo, valor, icone: Icone, cor }) => <div key={rotulo} className={`ot-vq-indicador ot-vq-indicador--${cor}`}><span><Icone size={21} /></span><div><strong>{valor}</strong><small>{rotulo}</small></div></div>)}</div>
    <div className="ot-vq-navegacao"><div className="ot-vq-abas" aria-label="Categorias de quadros">
      {abas.map(({ id, nome, icone: Icone, itens }) => <button key={id} type="button" className={aba === id ? 'ot-vq-aba ot-vq-aba--ativa' : 'ot-vq-aba'} aria-pressed={aba === id} onClick={() => setAba(id)}><Icone size={16} /> {nome} <span>{itens.length}</span></button>)}
    </div><div className="ot-vq-visual" aria-label="Visualização dos quadros">
      <button type="button" aria-label="Ver em grade" aria-pressed={visual === 'grade'} onClick={() => setVisual('grade')}><Grid2X2 size={16} /></button>
      <button type="button" aria-label="Ver em lista" aria-pressed={visual === 'lista'} onClick={() => setVisual('lista')}><List size={16} /></button>
    </div></div>
    <div className="ot-vq-filtros">
      <label><span className="ot-sr-only">Tipo de quadro</span><select value={tipo} onChange={e => setTipo(e.target.value)}><option value="todos">Todos os quadros</option><option value="pessoal">Pessoais</option><option value="compartilhado">Compartilhados</option></select></label>
      <label><span className="ot-sr-only">Responsável</span><select value={responsavel} onChange={e => setResponsavel(e.target.value)}><option value="todos">Responsável: Todos</option>{pessoas.map(([id, nome]) => <option value={id} key={id}>{nome}</option>)}</select></label>
      <label><span className="ot-sr-only">Prioridade</span><select value={prioridade} onChange={e => setPrioridade(e.target.value)}><option value="todas">Prioridade: Todas</option>{PRIORIDADES.map(p => <option key={p.id} value={p.id}>{p.rotulo}</option>)}</select></label>
      <label className="ot-vq-busca"><Search size={16} /><span className="ot-sr-only">Buscar quadros</span><input type="search" placeholder="Buscar quadros..." value={busca} onChange={e => setBusca(e.target.value)} /></label>
    </div>
    {!visiveis.length && <p className="ot-vq-vazio">Nenhum quadro encontrado nesta categoria.</p>}
    <ul className={`ot-vq-grade${visual === 'lista' ? ' ot-vq-grade--lista' : ''}`}>
      {visiveis.map(quadro => <CartaoQuadro key={quadro.id} quadro={quadro} usuario={usuario} despachar={despachar} aoAbrir={aoAbrirQuadro} />)}
      {aba !== 'arquivados' && <li><button type="button" className="ot-vq-novo" onClick={aoCriarQuadro}><Plus size={26} /><strong>Novo quadro</strong><span>Crie um quadro do zero ou use um modelo pronto.</span></button></li>}
    </ul>
  </section>;
}
