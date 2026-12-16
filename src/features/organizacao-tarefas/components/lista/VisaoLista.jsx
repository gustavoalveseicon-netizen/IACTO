import { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, Inbox, SearchX } from 'lucide-react';
import { PilhaAvatares } from '../Avatar.jsx';
import { formatarData, ordenarTarefas, progressoTarefa, situacaoPrazo } from '../../lib/consultas.js';
import { participanteDe } from '../../lib/permissoes.js';
import { rotuloPrioridade } from '../../lib/modelo.js';
import { ROTULOS_SITUACAO } from '../quadro/tempo.js';
import '../../styles/lista.css';

const COLUNAS = [
  { campo: 'titulo', rotulo: 'Tarefa', inicial: 'asc' },
  { campo: 'etapa', rotulo: 'Etapa', inicial: 'asc' },
  { campo: 'prioridade', rotulo: 'Prioridade', inicial: 'desc' },
  { campo: 'prazo', rotulo: 'Prazo', inicial: 'asc' },
  { campo: 'responsavel', rotulo: 'Responsáveis', inicial: 'asc' },
  { campo: null, rotulo: 'Progresso' },
];

// Visão em lista: tabela ordenável (vira cartões no celular). `tarefas` já chegam filtradas.
export default function VisaoLista({ ctx, tarefas, aoAbrirTarefa }) {
  const { quadro, pode } = ctx;
  const [ordem, setOrdem] = useState({ campo: 'prazo', sentido: 'asc' });

  const linhas = ordenarTarefas(quadro, tarefas, ordem.campo, ordem.sentido);
  const alternar = (coluna) => setOrdem((atual) => (atual.campo === coluna.campo
    ? { campo: coluna.campo, sentido: atual.sentido === 'asc' ? 'desc' : 'asc' }
    : { campo: coluna.campo, sentido: coluna.inicial }));

  if (!quadro.tarefas.length) {
    return (
      <div className="ot-lista-vazio">
        <Inbox size={30} aria-hidden="true" />
        <h2>Nenhuma tarefa neste quadro</h2>
        <p className="ot-muted">{pode.editarTarefas ? 'Crie a primeira tarefa na visão Kanban e ela aparecerá aqui.' : 'Quando alguém criar tarefas, elas aparecerão aqui.'}</p>
      </div>
    );
  }
  if (!tarefas.length) {
    return (
      <div className="ot-lista-vazio">
        <SearchX size={30} aria-hidden="true" />
        <h2>Nenhuma tarefa com esses filtros</h2>
        <p className="ot-muted">Altere a busca ou use “Limpar filtros” para ver as {quadro.tarefas.length} tarefas do quadro.</p>
      </div>
    );
  }

  const colunaAtual = COLUNAS.find((c) => c.campo === ordem.campo);
  const sentidoTexto = ordem.sentido === 'asc' ? 'crescente' : 'decrescente';

  return (
    <div className="ot-lista">
      <div className="ot-lista-ordem">
        <label className="ot-campo">
          <span>Ordenar por</span>
          <select value={ordem.campo} onChange={(e) => setOrdem({ campo: e.target.value, sentido: COLUNAS.find((c) => c.campo === e.target.value).inicial })}>
            {COLUNAS.filter((c) => c.campo).map((c) => <option key={c.campo} value={c.campo}>{c.rotulo}</option>)}
          </select>
        </label>
        <button type="button" className="ot-btn" onClick={() => setOrdem((o) => ({ ...o, sentido: o.sentido === 'asc' ? 'desc' : 'asc' }))} aria-label={`Ordem ${sentidoTexto}. Inverter`}>
          {ordem.sentido === 'asc' ? <ArrowUp size={15} aria-hidden="true" /> : <ArrowDown size={15} aria-hidden="true" />}
          {ordem.sentido === 'asc' ? 'Crescente' : 'Decrescente'}
        </button>
      </div>

      <div className="ot-lista-rolagem">
        <table className="ot-lista-tabela">
          <caption className="ot-so-leitor">Tarefas do quadro, ordenadas por {colunaAtual?.rotulo.toLowerCase()} ({sentidoTexto}).</caption>
          <thead>
            <tr>
              {COLUNAS.map((coluna) => {
                const ativa = coluna.campo === ordem.campo;
                return (
                  <th key={coluna.rotulo} scope="col" aria-sort={coluna.campo ? (ativa ? (ordem.sentido === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
                    {coluna.campo ? (
                      <button type="button" className="ot-lista-ordenar" onClick={() => alternar(coluna)}>
                        {coluna.rotulo}
                        {ativa ? (ordem.sentido === 'asc' ? <ArrowUp size={13} aria-hidden="true" /> : <ArrowDown size={13} aria-hidden="true" />) : <ChevronsUpDown size={13} aria-hidden="true" className="ot-lista-ordenar-neutro" />}
                      </button>
                    ) : coluna.rotulo}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {linhas.map((tarefa) => (
              <LinhaTarefa key={tarefa.id} ctx={ctx} tarefa={tarefa} aoAbrir={() => aoAbrirTarefa(tarefa.id)} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function LinhaTarefa({ ctx, tarefa, aoAbrir }) {
  const { quadro, pode } = ctx;
  const situacao = situacaoPrazo(quadro, tarefa);
  const etapa = quadro.etapas.find((e) => e.id === tarefa.etapaId);
  const responsaveis = tarefa.responsaveis.map((id) => participanteDe(quadro, id)).filter(Boolean);
  const { total, feitos } = progressoTarefa(tarefa);
  const rotuloSituacao = ROTULOS_SITUACAO[situacao];

  // Cliques no seletor de etapa não abrem a tarefa; o botão do título também chega aqui (Enter/Espaço geram clique).
  const aoClicarLinha = (evento) => { if (!evento.target.closest('select')) aoAbrir(); };

  return (
    <tr className={`ot-lista-linha${situacao === 'concluida' ? ' ot-lista-linha--concluida' : ''}`} onClick={aoClicarLinha}>
      <td className="ot-lista-celula-titulo">
        <button type="button" className="ot-lista-titulo">{tarefa.titulo}</button>
      </td>
      <td data-rotulo="Etapa">
        {pode.editarTarefas ? (
          <select
            className="ot-lista-etapa" value={tarefa.etapaId} aria-label={`Etapa de “${tarefa.titulo}”`}
            onChange={(e) => ctx.despachar({ tipo: 'TAREFA_MOVER', tarefaId: tarefa.id, etapaId: e.target.value })}
          >
            {quadro.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        ) : <span className="ot-chip">{etapa?.nome || '—'}</span>}
      </td>
      <td data-rotulo="Prioridade"><span className={`ot-chip ot-prioridade--${tarefa.prioridade}`}>{rotuloPrioridade(tarefa.prioridade)}</span></td>
      <td data-rotulo="Prazo">
        {tarefa.prazo ? (
          <span className="ot-lista-prazo">
            <span>{formatarData(tarefa.prazo)}</span>
            {rotuloSituacao && <span className={`ot-chip ot-prazo--${situacao}`}>{rotuloSituacao}</span>}
          </span>
        ) : <span className="ot-muted">Sem prazo</span>}
      </td>
      <td data-rotulo="Responsáveis">
        {responsaveis.length ? (
          <span className="ot-lista-resp">
            <PilhaAvatares participantes={responsaveis} max={3} tamanho={24} />
            <span className="ot-lista-resp-nome">{responsaveis[0].nome}{responsaveis.length > 1 ? ` +${responsaveis.length - 1}` : ''}</span>
          </span>
        ) : <span className="ot-muted">Sem responsável</span>}
      </td>
      <td data-rotulo="Progresso">
        {total ? (
          <span className="ot-lista-progresso" title={`${feitos} de ${total} itens concluídos`}>
            <span className="ot-lista-barra" aria-hidden="true"><i style={{ width: `${Math.round((feitos / total) * 100)}%` }} /></span>
            <span>{feitos}/{total}<span className="ot-so-leitor"> itens concluídos</span></span>
          </span>
        ) : <span className="ot-muted">—</span>}
      </td>
    </tr>
  );
}
