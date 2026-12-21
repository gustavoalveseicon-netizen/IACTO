import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import { participanteDe } from '../../lib/permissoes.js';
import { formatarDataHora } from './formatos.js';
import TarefaTitulo from './TarefaTitulo.jsx';
import TarefaDescricao from './TarefaDescricao.jsx';
import TarefaPropriedades from './TarefaPropriedades.jsx';
import TarefaSubtarefas from './TarefaSubtarefas.jsx';
import TarefaChecklists from './TarefaChecklists.jsx';
import TarefaAnexos from './TarefaAnexos.jsx';
import TarefaComentarios from './TarefaComentarios.jsx';
import TarefaHistorico from './TarefaHistorico.jsx';
import TarefaEtiquetas from './TarefaEtiquetas.jsx';
import '../../styles/tarefa.css';

// Janela de uma tarefa: título, descrição, etapa, prioridade, prazo, responsáveis, subtarefas, checklists, anexos,
// comentários e histórico. Somente leitura para quem não pode editar tarefas.
export default function DialogoTarefa({ ctx, tarefaId, aoFechar }) {
  const { quadro, pode } = ctx;
  const tarefa = quadro.tarefas.find((t) => t.id === tarefaId);
  const existe = Boolean(tarefa);
  const [confirmando, setConfirmando] = useState(false);

  // A tarefa pode ser excluída em outra aba enquanto a janela está aberta.
  useEffect(() => { if (!existe) aoFechar(); }, [existe]);
  if (!tarefa) return null;

  const criador = participanteDe(quadro, tarefa.criadaPor)?.nome;
  const habilitado = recurso => quadro.recursos?.[recurso] !== false;

  function excluir() {
    ctx.despachar({ tipo: 'TAREFA_EXCLUIR', tarefaId: tarefa.id });
    aoFechar();
  }

  const rodape = confirmando ? (
    <>
      <span className="ot-tarefa-confirmacao" role="alert">Excluir esta tarefa e tudo o que há nela?</span>
      <button type="button" className="ot-btn" onClick={() => setConfirmando(false)}>Cancelar</button>
      <button type="button" className="ot-btn ot-btn--perigo" onClick={excluir}><Trash2 size={15} aria-hidden="true" /> Sim, excluir</button>
    </>
  ) : (
    <>
      {pode.editarTarefas && <button type="button" className="ot-btn ot-btn--perigo ot-tarefa-excluir" onClick={() => setConfirmando(true)}><Trash2 size={15} aria-hidden="true" /> Excluir tarefa</button>}
      <button type="button" className="ot-btn" onClick={aoFechar}>Fechar</button>
    </>
  );

  return (
    <DialogoBase
      titulo="Detalhes da tarefa" largura="lg" rodape={rodape} aoFechar={aoFechar}
      subtitulo={`${quadro.nome}${criador ? ` · criada por ${criador}` : ''} em ${formatarDataHora(tarefa.criadaEm)}${pode.editarTarefas ? '' : ' · somente leitura'}`}
    >
      <div className="ot-tarefa">
        <TarefaTitulo ctx={ctx} tarefa={tarefa} />
        <div className="ot-tarefa-grade">
          <div className="ot-tarefa-principal">
            <TarefaDescricao ctx={ctx} tarefa={tarefa} />
            {habilitado('subtarefas') && <TarefaSubtarefas ctx={ctx} tarefa={tarefa} />}
            {habilitado('checklist') && <TarefaChecklists ctx={ctx} tarefa={tarefa} />}
            {habilitado('anexos') && <TarefaAnexos ctx={ctx} tarefa={tarefa} />}
            {habilitado('comentarios') && <TarefaComentarios ctx={ctx} tarefa={tarefa} />}
            {habilitado('etiquetas') && <TarefaEtiquetas ctx={ctx} tarefa={tarefa} />}
            <TarefaHistorico ctx={ctx} tarefa={tarefa} />
          </div>
          <aside className="ot-tarefa-lateral" aria-label="Propriedades da tarefa">
            <TarefaPropriedades ctx={ctx} tarefa={tarefa} />
          </aside>
        </div>
      </div>
    </DialogoBase>
  );
}
