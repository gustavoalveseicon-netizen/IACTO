import { useMemo, useState } from 'react';
import { ArrowRightLeft, Columns3, History, LayoutDashboard, MessageSquare, Paperclip, ShieldCheck, SquarePen, UserPlus } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import { hojeISO } from '../../lib/consultas.js';
import { diaLocal, horaLocal, rotuloDia } from './tempo.js';
import '../../styles/historico.css';

const TIPOS = {
  tarefa: { rotulo: 'Tarefas', icone: SquarePen },
  movimento: { rotulo: 'Movimentações', icone: ArrowRightLeft },
  atribuicao: { rotulo: 'Atribuições', icone: UserPlus },
  comentario: { rotulo: 'Comentários', icone: MessageSquare },
  anexo: { rotulo: 'Anexos', icone: Paperclip },
  acesso: { rotulo: 'Acessos', icone: ShieldCheck },
  etapa: { rotulo: 'Etapas', icone: Columns3 },
  quadro: { rotulo: 'Quadro', icone: LayoutDashboard },
};
const PASSO = 50;

// Janela com a linha do tempo do quadro (mais novos primeiro), agrupada por dia, com filtros por tipo e por pessoa.
export default function PainelHistorico({ ctx, aoFechar, aoAbrirTarefa }) {
  const { quadro } = ctx;
  const [tipo, setTipo] = useState('todos');
  const [pessoa, setPessoa] = useState('todas');
  const [limite, setLimite] = useState(PASSO);

  const eventos = useMemo(() => [...quadro.historico].sort((a, b) => (a.em < b.em ? 1 : a.em > b.em ? -1 : 0)), [quadro.historico]);
  const pessoas = useMemo(() => {
    const mapa = new Map();
    eventos.forEach((e) => { if (e.autorId && !mapa.has(e.autorId)) mapa.set(e.autorId, e.autorNome || 'Alguém'); });
    return [...mapa];
  }, [eventos]);
  const tarefasExistentes = useMemo(() => new Set(quadro.tarefas.map((t) => t.id)), [quadro.tarefas]);

  const filtrados = eventos.filter((e) => (tipo === 'todos' || e.tipo === tipo) && (pessoa === 'todas' || e.autorId === pessoa));
  const exibidos = filtrados.slice(0, limite);
  const hoje = hojeISO();
  const grupos = [];
  for (const evento of exibidos) {
    const dia = diaLocal(evento.em);
    if (grupos[grupos.length - 1]?.dia !== dia) grupos.push({ dia, itens: [] });
    grupos[grupos.length - 1].itens.push(evento);
  }

  const mudar = (definir) => (e) => { definir(e.target.value); setLimite(PASSO); };

  return (
    <DialogoBase
      titulo="Histórico do quadro" largura="lg" aoFechar={aoFechar}
      subtitulo={`${eventos.length} ${eventos.length === 1 ? 'registro' : 'registros'} em “${quadro.nome}”`}
    >
      <div className="ot-hist-filtros">
        <label className="ot-campo">
          <span>Tipo</span>
          <select value={tipo} onChange={mudar(setTipo)}>
            <option value="todos">Todos os tipos</option>
            {Object.entries(TIPOS).map(([id, { rotulo }]) => <option key={id} value={id}>{rotulo}</option>)}
          </select>
        </label>
        <label className="ot-campo">
          <span>Pessoa</span>
          <select value={pessoa} onChange={mudar(setPessoa)}>
            <option value="todas">Todas as pessoas</option>
            {pessoas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
        </label>
        {(tipo !== 'todos' || pessoa !== 'todas') && (
          <button type="button" className="ot-btn ot-btn--pequeno" onClick={() => { setTipo('todos'); setPessoa('todas'); setLimite(PASSO); }}>Limpar filtros</button>
        )}
      </div>

      {!eventos.length && (
        <div className="ot-hist-vazio"><History size={28} aria-hidden="true" /><p>Nada aconteceu neste quadro ainda.</p><p className="ot-muted">As ações feitas nas tarefas e no quadro aparecerão aqui.</p></div>
      )}
      {eventos.length > 0 && !filtrados.length && (
        <div className="ot-hist-vazio"><History size={28} aria-hidden="true" /><p>Nenhum registro com esses filtros.</p></div>
      )}

      {grupos.map(({ dia, itens }) => (
        <section key={dia} className="ot-hist-dia" aria-label={rotuloDia(dia, hoje)}>
          <h3>{rotuloDia(dia, hoje) || 'Sem data'}</h3>
          <ol className="ot-hist-lista">
            {itens.map((evento) => {
              const { icone: Icone } = TIPOS[evento.tipo] || TIPOS.quadro;
              const abre = evento.tarefaId && tarefasExistentes.has(evento.tarefaId);
              const conteudo = (
                <>
                  <span className={`ot-hist-icone ot-hist-icone--${TIPOS[evento.tipo] ? evento.tipo : 'quadro'}`} aria-hidden="true"><Icone size={15} /></span>
                  <span className="ot-hist-texto">
                    <span>{evento.texto}</span>
                    <span className="ot-hist-meta">{TIPOS[evento.tipo]?.rotulo || 'Quadro'} · {evento.autorNome || 'Alguém'} · <time dateTime={evento.em}>{horaLocal(evento.em)}</time></span>
                  </span>
                </>
              );
              return (
                <li key={evento.id}>
                  {abre
                    ? <button type="button" className="ot-hist-item ot-hist-item--abre" onClick={() => aoAbrirTarefa(evento.tarefaId)} title="Abrir tarefa">{conteudo}</button>
                    : <div className="ot-hist-item">{conteudo}</div>}
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      {filtrados.length > exibidos.length && (
        <button type="button" className="ot-btn ot-hist-mais" onClick={() => setLimite((n) => n + PASSO)}>
          Mostrar mais ({filtrados.length - exibidos.length} restantes)
        </button>
      )}
    </DialogoBase>
  );
}
