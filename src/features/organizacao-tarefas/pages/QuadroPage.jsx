import { useMemo, useState } from 'react';
import { FILTROS_VAZIOS, filtrarTarefas } from '../lib/consultas.js';
import CabecalhoQuadro from '../components/quadro/CabecalhoQuadro.jsx';
import FiltrosQuadro from '../components/quadro/FiltrosQuadro.jsx';
import PainelHistorico from '../components/quadro/PainelHistorico.jsx';
import DialogoCompartilhar from '../components/quadro/DialogoCompartilhar.jsx';
import PaginaIsis from '../components/isis/PaginaIsis.jsx';
import VisaoKanban from '../components/kanban/VisaoKanban.jsx';
import VisaoLista from '../components/lista/VisaoLista.jsx';
import VisaoCalendario from '../components/calendario/VisaoCalendario.jsx';
import DialogoTarefa from '../components/tarefa/DialogoTarefa.jsx';

// Tela de UM quadro, em tela cheia: cabeçalho, filtros e a visão escolhida. A primeira visão é a da Ísis
// (chat + resumo), que antecede o Kanban; quem chega por uma tarefa específica já cai no Kanban.
// `ctx` vem de useOrganizacaoTarefas().contextoDoQuadro(id): { quadro, ator, perfil, pode, despachar, ... }.
export default function QuadroPage({ ctx, usuario, tarefaInicialId = null, aoVoltar, aoAtuarComo }) {
  const [visao, setVisao] = useState(tarefaInicialId ? 'kanban' : 'isis');
  const [filtros, setFiltros] = useState(FILTROS_VAZIOS);
  const [tarefaAbertaId, setTarefaAbertaId] = useState(tarefaInicialId);
  const [compartilhando, setCompartilhando] = useState(false);
  const [historico, setHistorico] = useState(false);

  const tarefas = useMemo(() => filtrarTarefas(ctx.quadro, filtros), [ctx.quadro, filtros]);
  const tarefaAberta = ctx.quadro.tarefas.some((t) => t.id === tarefaAbertaId) ? tarefaAbertaId : null;
  const comum = { ctx, tarefas, aoAbrirTarefa: setTarefaAbertaId };

  return (
    <div className="ot-quadro" data-ot-visao={visao}>
      <CabecalhoQuadro
        ctx={ctx} visao={visao} aoMudarVisao={setVisao} aoVoltar={aoVoltar} aoAtuarComo={aoAtuarComo}
        aoCompartilhar={() => setCompartilhando(true)} aoHistorico={() => setHistorico(true)}
      />
      {visao !== 'isis' && <FiltrosQuadro ctx={ctx} filtros={filtros} aoMudar={setFiltros} total={ctx.quadro.tarefas.length} exibidas={tarefas.length} />}
      <div className="ot-quadro-corpo">
        {visao === 'isis' && <PaginaIsis ctx={ctx} usuario={usuario} aoAbrirKanban={() => setVisao('kanban')} aoAbrirTarefa={(id) => { setVisao('kanban'); setTarefaAbertaId(id); }} />}
        {visao === 'kanban' && <VisaoKanban {...comum} />}
        {visao === 'lista' && <VisaoLista {...comum} />}
        {visao === 'calendario' && <VisaoCalendario {...comum} />}
      </div>

      {tarefaAberta && <DialogoTarefa ctx={ctx} tarefaId={tarefaAberta} aoFechar={() => setTarefaAbertaId(null)} />}
      {compartilhando && <DialogoCompartilhar ctx={ctx} aoFechar={() => setCompartilhando(false)} />}
      {historico && <PainelHistorico ctx={ctx} aoFechar={() => setHistorico(false)} aoAbrirTarefa={(id) => { setHistorico(false); setTarefaAbertaId(id); }} />}
    </div>
  );
}
