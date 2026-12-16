import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { LIMITES } from '../../lib/modelo.js';
import ColunaKanban from './ColunaKanban.jsx';
import { indiceNaEtapa, tarefasDaEtapa } from './posicao.js';
import '../../styles/kanban.css';

// Visão Kanban: uma coluna por etapa, cartões na ordem do quadro, arrastar e soltar (HTML5) e movimentação por menu/teclado.
export default function VisaoKanban({ ctx, tarefas, aoAbrirTarefa }) {
  const { quadro, pode } = ctx;
  const [arrastoId, setArrastoId] = useState(null);
  const [alvo, setAlvo] = useState(null); // { etapaId, antesId } — antesId null = fim da coluna
  const [aviso, setAviso] = useState('');
  const [focoId, setFocoId] = useState(null);
  const [criandoEtapa, setCriandoEtapa] = useState(false);
  const [nomeEtapa, setNomeEtapa] = useState('');
  const arrastando = useRef(null);
  const raiz = useRef(null);
  const [altura, setAltura] = useState(null);

  // O quadro ocupa o que sobra da tela (abaixo do cabeçalho e dos filtros); cada coluna rola por dentro.
  useLayoutEffect(() => {
    const el = raiz.current;
    const medir = () => setAltura(Math.max(360, Math.floor(window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 16)));
    medir();
    window.addEventListener('resize', medir);
    const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(medir) : null;
    const quadroEl = el.closest('.ot-quadro');
    if (observador && quadroEl) observador.observe(quadroEl);
    return () => { window.removeEventListener('resize', medir); observador?.disconnect(); };
  }, []);

  // Depois de mover por menu o cartão pode ter trocado de coluna: devolve o foco a ele.
  useEffect(() => {
    if (!focoId) return;
    raiz.current?.querySelector(`[data-cartao-id="${focoId}"] .ot-cartao-corpo`)?.focus();
    setFocoId(null);
  }, [focoId, quadro]);

  function moverCartao(tarefaId, etapaId, ancora, descricao) {
    const tarefa = quadro.tarefas.find((t) => t.id === tarefaId);
    const mudou = ctx.despachar({ tipo: 'TAREFA_MOVER', tarefaId, etapaId, indice: indiceNaEtapa(quadro, tarefaId, etapaId, ancora) });
    setFocoId(tarefaId);
    if (tarefa) setAviso(mudou ? `Cartão “${tarefa.titulo}” movido ${descricao}.` : `O cartão “${tarefa.titulo}” já está nessa posição.`);
  }

  function iniciarArrasto(evento, tarefaId) {
    evento.dataTransfer.effectAllowed = 'move';
    evento.dataTransfer.setData('text/plain', tarefaId);
    arrastando.current = tarefaId;
    setTimeout(() => setArrastoId(tarefaId), 0);
  }

  function fimArrasto() {
    arrastando.current = null;
    setArrastoId(null);
    setAlvo(null);
  }

  // Ponto de soltura: antes do primeiro cartão (que não seja o arrastado) cujo meio está abaixo do ponteiro.
  function pontoDeSoltura(evento) {
    const cartoes = [...evento.currentTarget.querySelectorAll('[data-cartao-id]')].filter((el) => el.dataset.cartaoId !== arrastando.current);
    const antes = cartoes.find((el) => {
      const caixa = el.getBoundingClientRect();
      return evento.clientY < caixa.top + caixa.height / 2;
    });
    return { antesId: antes?.dataset.cartaoId ?? null, ultimoId: cartoes[cartoes.length - 1]?.dataset.cartaoId ?? null };
  }

  const eventosDaEtapa = (etapaId) => ({
    onDragOver: (evento) => {
      if (!arrastando.current || !pode.editarTarefas) return;
      evento.preventDefault();
      evento.dataTransfer.dropEffect = 'move';
      const { antesId } = pontoDeSoltura(evento);
      setAlvo((atual) => (atual && atual.etapaId === etapaId && atual.antesId === antesId ? atual : { etapaId, antesId }));
    },
    onDragLeave: (evento) => {
      if (!evento.currentTarget.contains(evento.relatedTarget)) setAlvo((atual) => (atual?.etapaId === etapaId ? null : atual));
    },
    onDrop: (evento) => {
      if (!arrastando.current || !pode.editarTarefas) return;
      evento.preventDefault();
      const tarefaId = arrastando.current;
      const { antesId, ultimoId } = pontoDeSoltura(evento);
      fimArrasto();
      const etapa = quadro.etapas.find((e) => e.id === etapaId);
      moverCartao(tarefaId, etapaId, antesId ? { antesId } : { depoisId: ultimoId }, `para ${etapa?.nome}`);
    },
  });

  function criarEtapa(evento) {
    evento.preventDefault();
    if (!nomeEtapa.trim()) return;
    ctx.despachar({ tipo: 'ETAPA_ADICIONAR', nome: nomeEtapa });
    setNomeEtapa('');
    setCriandoEtapa(false);
  }

  return (
    <div className="ot-kanban" ref={raiz} style={altura ? { height: altura } : undefined}>
      <div className="ot-kanban-colunas">
        {quadro.etapas.map((etapa, indice) => (
          <ColunaKanban
            key={etapa.id} ctx={ctx} etapa={etapa} indice={indice} cartoes={tarefasDaEtapa(quadro, tarefas, etapa.id)}
            totalNaEtapa={quadro.tarefas.filter((t) => t.etapaId === etapa.id).length} arrastoId={arrastoId} alvo={alvo}
            aoAbrirTarefa={aoAbrirTarefa} aoMoverCartao={moverCartao} aoIniciarArrasto={iniciarArrasto} aoFimArrasto={fimArrasto}
            eventosSoltar={eventosDaEtapa(etapa.id)}
          />
        ))}
        {pode.gerenciarEtapas && (criandoEtapa ? (
          <form
            className="ot-coluna ot-coluna-nova" onSubmit={criarEtapa}
            onBlur={(evento) => { if (!evento.currentTarget.contains(evento.relatedTarget) && !nomeEtapa.trim()) setCriandoEtapa(false); }}
            onKeyDown={(evento) => { if (evento.key === 'Escape') { setCriandoEtapa(false); setNomeEtapa(''); } }}
          >
            <input
              className="ot-input" value={nomeEtapa} maxLength={LIMITES.nomeEtapa} placeholder="Nome da etapa" autoFocus
              aria-label="Nome da nova etapa" onChange={(evento) => setNomeEtapa(evento.target.value)}
            />
            <p className="ot-muted">A nova etapa entra antes da última (“{quadro.etapas[quadro.etapas.length - 1].nome}”).</p>
            <div className="ot-coluna-novo-acoes">
              <button type="submit" className="ot-btn ot-btn--primario ot-btn--pequeno" disabled={!nomeEtapa.trim()}>Adicionar etapa</button>
              <button type="button" className="ot-btn ot-btn--pequeno" onClick={() => { setCriandoEtapa(false); setNomeEtapa(''); }}>Cancelar</button>
            </div>
          </form>
        ) : (
          <button type="button" className="ot-kanban-nova-etapa" onClick={() => setCriandoEtapa(true)}>
            <Plus size={16} aria-hidden="true" /> <span>Nova etapa</span>
          </button>
        ))}
      </div>
      <p className="ot-sr-only" role="status" aria-live="polite">{aviso}</p>
    </div>
  );
}
