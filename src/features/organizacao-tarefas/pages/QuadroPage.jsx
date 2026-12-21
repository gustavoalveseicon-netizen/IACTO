import { useMemo, useState } from 'react';
import { FILTROS_VAZIOS, estaConcluida, filtrarTarefas } from '../lib/consultas.js';
import CabecalhoQuadro from '../components/quadro/CabecalhoQuadro.jsx';
import FiltrosQuadro from '../components/quadro/FiltrosQuadro.jsx';
import PainelHistorico from '../components/quadro/PainelHistorico.jsx';
import DialogoCompartilhar from '../components/quadro/DialogoCompartilhar.jsx';
import PaginaIsis from '../components/isis/PaginaIsis.jsx';
import VisaoKanban from '../components/kanban/VisaoKanban.jsx';
import VisaoLista from '../components/lista/VisaoLista.jsx';
import VisaoCalendario from '../components/calendario/VisaoCalendario.jsx';
import VisaoTimeline from '../components/timeline/VisaoTimeline.jsx';
import DialogoTarefa from '../components/tarefa/DialogoTarefa.jsx';

// Tela de UM quadro, em tela cheia: cabeçalho, filtros e a visão escolhida. A primeira visão é a da Ísis
// (chat + resumo), que antecede o Kanban; quem chega por uma tarefa específica já cai no Kanban.
// `ctx` vem de useOrganizacaoTarefas().contextoDoQuadro(id): { quadro, ator, perfil, pode, despachar, ... }.
export default function QuadroPage({ ctx, usuario, tarefaInicialId = null, aoVoltar, aoAtuarComo }) {
  const [visao, setVisao] = useState(tarefaInicialId ? 'kanban' : (ctx.quadro.visaoInicial || 'isis'));
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [tarefaAbertaId, setTarefaAbertaId] = useState(tarefaInicialId);
  const [compartilhando, setCompartilhando] = useState(false);
  const [historico, setHistorico] = useState(false);

  const tarefas = useMemo(() => filtrarTarefas(ctx.quadro, filtros), [ctx.quadro, filtros]);
  const tarefaAberta = ctx.quadro.tarefas.some((t) => t.id === tarefaAbertaId) ? tarefaAbertaId : null;
  const comum = { ctx, tarefas, aoAbrirTarefa: setTarefaAbertaId };
  const total = ctx.quadro.tarefas.length;
  const concluidas = ctx.quadro.tarefas.filter(t => estaConcluida(ctx.quadro, t)).length;
  const progresso = total ? Math.round((concluidas / total) * 100) : 0;

  return (
    <div className="ot-quadro" data-ot-visao={visao}>
      <CabecalhoQuadro
        ctx={ctx} visao={visao} aoMudarVisao={setVisao} aoVoltar={aoVoltar} aoAtuarComo={aoAtuarComo}
        aoCompartilhar={() => setCompartilhando(true)} aoHistorico={() => setHistorico(true)}
      />
      {ctx.quadro.arquivado && <p className="ot-aviso" role="status">Este quadro está arquivado e disponível somente para leitura. O proprietário pode restaurá-lo na lista de quadros.</p>}
      {visao === 'kanban' && <section className="ot-resumo-quadro" aria-label="Resumo do quadro">
        <strong className="ot-resumo-quadro-titulo">Resumo do quadro</strong>
        <div><strong>{total}</strong><span>Tarefas</span></div>
        {ctx.quadro.etapas.slice(1, -1).map(etapa => <div key={etapa.id}><strong>{ctx.quadro.tarefas.filter(t => t.etapaId === etapa.id).length}</strong><span>{etapa.nome}</span></div>)}
        <div><strong>{concluidas}</strong><span>Concluídas</span></div>
        <div className="ot-resumo-quadro-progresso"><span>Progresso geral</span><span className="ot-barra"><span style={{ width: `${progresso}%` }} /></span><strong>{progresso}%</strong></div>
      </section>}
      {visao !== 'isis' && <FiltrosQuadro ctx={ctx} filtros={filtros} aoMudar={setFiltros} total={ctx.quadro.tarefas.length} exibidas={tarefas.length} />}
      <div className="ot-quadro-corpo">
        {visao === 'isis' && <PaginaIsis ctx={ctx} usuario={usuario} aoAbrirKanban={() => setVisao('kanban')} aoAbrirTarefa={(id) => { setVisao('kanban'); setTarefaAbertaId(id); }} />}
        {visao === 'kanban' && <VisaoKanban {...comum} />}
        {visao === 'lista' && <VisaoLista {...comum} />}
        {visao === 'calendario' && <VisaoCalendario {...comum} />}
        {visao === 'timeline' && <VisaoTimeline {...comum} />}
        {visao === 'tabela' && <VisaoLista {...comum} />}
      </div>

      {tarefaAberta && <DialogoTarefa ctx={ctx} tarefaId={tarefaAberta} aoFechar={() => setTarefaAbertaId(null)} />}
      {compartilhando && <DialogoCompartilhar ctx={ctx} aoFechar={() => setCompartilhando(false)} />}
      {historico && <PainelHistorico ctx={ctx} aoFechar={() => setHistorico(false)} aoAbrirTarefa={(id) => { setHistorico(false); setTarefaAbertaId(id); }} />}
    </div>
  );
}
