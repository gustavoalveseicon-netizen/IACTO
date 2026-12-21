import { useEffect, useRef, useState } from 'react';
import { FilterX, Search, X } from 'lucide-react';
import { FILTROS_PRAZO, FILTROS_VAZIOS, filtrosAtivos } from '../../lib/consultas.js';
import { PRIORIDADES } from '../../lib/modelo.js';
import '../../styles/filtros.css';

const ATRASO_BUSCA = 250;

// Barra de filtros do quadro: busca (com pequeno atraso), responsável, prioridade e prazo; resume o resultado.
export default function FiltrosQuadro({ ctx, filtros, aoMudar, total, exibidas }) {
  const { participantes } = ctx.quadro;
  const [texto, setTexto] = useState(filtros.busca);
  const enviado = useRef(filtros.busca);
  const atual = useRef({ filtros, aoMudar });
  atual.current = { filtros, aoMudar };

  // A busca digitada só chega à tela depois de uma breve pausa.
  useEffect(() => {
    if (texto === atual.current.filtros.busca) return undefined;
    const espera = setTimeout(() => {
      enviado.current = texto;
      atual.current.aoMudar({ ...atual.current.filtros, busca: texto });
    }, ATRASO_BUSCA);
    return () => clearTimeout(espera);
  }, [texto]);

  // Mudança vinda de fora (ex.: limpar filtros) atualiza o campo.
  useEffect(() => {
    if (filtros.busca !== enviado.current) {
      enviado.current = filtros.busca;
      setTexto(filtros.busca);
    }
  }, [filtros.busca]);

  // Se o responsável filtrado deixou de existir no quadro, volta para "todos".
  const responsavelValido = ['todos', 'sem-responsavel'].includes(filtros.responsavel) || participantes.some((p) => p.id === filtros.responsavel);
  useEffect(() => {
    if (!responsavelValido) aoMudar({ ...filtros, responsavel: FILTROS_VAZIOS.responsavel });
  }, [responsavelValido, filtros, aoMudar]);

  const mudar = (campo) => (evento) => aoMudar({ ...filtros, [campo]: evento.target.value });
  const ativos = filtrosAtivos({ ...filtros, busca: texto });
  const limpar = () => {
    enviado.current = '';
    setTexto('');
    aoMudar(FILTROS_VAZIOS);
  };

  return (
    <section className="ot-filtros" aria-label="Filtros das tarefas">
      <label className="ot-filtros-busca">
        <span className="ot-so-leitor">Buscar tarefas</span>
        <Search size={15} aria-hidden="true" />
        <input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por título ou descrição" autoComplete="off" />
        {texto && <button type="button" className="ot-icone-botao" aria-label="Limpar busca" onClick={() => setTexto('')}><X size={14} /></button>}
      </label>

      <label className="ot-campo ot-filtros-campo">
        <span>Responsável</span>
        <select value={responsavelValido ? filtros.responsavel : 'todos'} onChange={mudar('responsavel')}>
          <option value="todos">Todos</option>
          <option value="sem-responsavel">Sem responsável</option>
          {participantes.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
      </label>
      <label className="ot-campo ot-filtros-campo">
        <span>Prioridade</span>
        <select value={filtros.prioridade} onChange={mudar('prioridade')}>
          <option value="todas">Todas</option>
          {PRIORIDADES.map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
        </select>
      </label>
      <label className="ot-campo ot-filtros-campo">
        <span>Prazo</span>
        <select value={filtros.prazo} onChange={mudar('prazo')}>
          {FILTROS_PRAZO.map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
        </select>
      </label>
      {ctx.quadro.recursos?.etiquetas !== false && <label className="ot-campo ot-filtros-campo">
        <span>Etiqueta</span>
        <select value={filtros.etiqueta} onChange={mudar('etiqueta')}>
          <option value="todas">Todas</option>
          {[...new Set(ctx.quadro.tarefas.flatMap(t => t.etiquetas || []))].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(e => <option key={e} value={e}>{e}</option>)}
        </select>
      </label>}

      <div className="ot-filtros-fim">
        <button type="button" className="ot-btn ot-btn--pequeno" onClick={limpar} disabled={!ativos}>
          <FilterX size={14} aria-hidden="true" /> Limpar filtros{ativos > 0 && <span className="ot-filtros-contagem" aria-label={`${ativos} filtro(s) ativo(s)`}>{ativos}</span>}
        </button>
        <p className="ot-muted ot-filtros-resumo" role="status">Mostrando {exibidas} de {total} {total === 1 ? 'tarefa' : 'tarefas'}</p>
      </div>
    </section>
  );
}
