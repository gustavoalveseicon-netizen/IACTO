import { useRef, useState } from 'react';
import { MoreHorizontal, Plus, X } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import { LIMITES } from '../../lib/modelo.js';
import CartaoTarefa from './CartaoTarefa.jsx';
import MenuFlutuante from './MenuFlutuante.jsx';

// Uma coluna do Kanban (uma etapa): nome, contador, menu da etapa, cartões e o campo para adicionar cartão.
export default function ColunaKanban({
  ctx, etapa, indice, cartoes, totalNaEtapa, arrastoId, alvo, aoAbrirTarefa, aoMoverCartao, aoIniciarArrasto, aoFimArrasto, eventosSoltar,
}) {
  const { quadro, pode } = ctx;
  const [renomeando, setRenomeando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [adicionando, setAdicionando] = useState(false);
  const [titulo, setTitulo] = useState('');
  const lista = useRef(null);
  const encerrado = useRef(false);

  const ultima = indice === quadro.etapas.length - 1;
  const podeExcluir = totalNaEtapa === 0 && quadro.etapas.length > 2 && !ultima;
  const motivoNaoExcluir = totalNaEtapa > 0 ? 'Mova ou exclua os cartões desta etapa antes.'
    : ultima ? 'A última etapa marca as tarefas como concluídas.' : 'O quadro precisa de pelo menos duas etapas.';
  const naoArrastado = cartoes.filter((t) => t.id !== arrastoId);
  const noAlvo = alvo?.etapaId === etapa.id;
  const idDoUltimo = naoArrastado[naoArrastado.length - 1]?.id;

  function terminarRenomear(confirmar, valor) {
    if (encerrado.current) return;
    encerrado.current = true;
    setRenomeando(false);
    if (confirmar && valor.trim() && valor.trim() !== etapa.nome) ctx.despachar({ tipo: 'ETAPA_RENOMEAR', etapaId: etapa.id, nome: valor });
  }

  function criarCartao(evento) {
    evento.preventDefault();
    if (!titulo.trim()) return;
    if (ctx.despachar({ tipo: 'TAREFA_CRIAR', dados: { titulo, etapaId: etapa.id } })) {
      setTitulo('');
      requestAnimationFrame(() => { if (lista.current) lista.current.scrollTop = lista.current.scrollHeight; });
    }
  }

  const itensEtapa = [
    { rotulo: 'Renomear etapa', aoEscolher: () => { encerrado.current = false; setRenomeando(true); } },
    { rotulo: 'Excluir etapa', perigo: true, desabilitado: !podeExcluir, dica: podeExcluir ? undefined : motivoNaoExcluir, aoEscolher: () => setExcluindo(true) },
  ];

  return (
    <section className={`ot-coluna${noAlvo ? ' ot-coluna--alvo' : ''}`} aria-label={`Etapa ${etapa.nome}`} data-etapa-id={etapa.id} {...eventosSoltar}>
      <header className="ot-coluna-cabeca">
        {renomeando ? (
          <input
            className="ot-input ot-coluna-renomear" defaultValue={etapa.nome} maxLength={LIMITES.nomeEtapa} aria-label={`Novo nome da etapa ${etapa.nome}`}
            autoFocus onFocus={(evento) => evento.target.select()}
            onBlur={(evento) => terminarRenomear(true, evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === 'Enter') terminarRenomear(true, evento.target.value);
              if (evento.key === 'Escape') terminarRenomear(false, '');
            }}
          />
        ) : (
          <h3 className="ot-coluna-nome">{etapa.nome}</h3>
        )}
        <span className="ot-coluna-contador" aria-label={`${cartoes.length} ${cartoes.length === 1 ? 'cartão' : 'cartões'}${cartoes.length !== totalNaEtapa ? ` de ${totalNaEtapa}` : ''}`}>
          {cartoes.length !== totalNaEtapa ? `${cartoes.length}/${totalNaEtapa}` : totalNaEtapa}
        </span>
        {pode.gerenciarEtapas && !renomeando && <MenuFlutuante rotulo={`Opções da etapa ${etapa.nome}`} icone={MoreHorizontal} itens={itensEtapa} />}
      </header>

      <ul className="ot-coluna-lista" role="list" ref={lista} aria-label={`Cartões da etapa ${etapa.nome}`}>
        {cartoes.map((tarefa, i) => {
          const marcador = noAlvo && arrastoId && (alvo.antesId === tarefa.id ? 'antes' : (!alvo.antesId && tarefa.id === idDoUltimo ? 'depois' : null));
          return (
            <CartaoTarefa
              key={tarefa.id} ctx={ctx} tarefa={tarefa} etapaAtualId={etapa.id} marcador={marcador}
              anteriorId={cartoes[i - 1]?.id} proximoId={cartoes[i + 1]?.id} emArrasto={arrastoId === tarefa.id}
              aoAbrir={() => aoAbrirTarefa(tarefa.id)} aoIniciarArrasto={aoIniciarArrasto} aoFimArrasto={aoFimArrasto}
              aoMoverEtapa={(destinoId) => aoMoverCartao(tarefa.id, destinoId, {}, `para a etapa ${quadro.etapas.find((e) => e.id === destinoId)?.nome}`)}
              aoMoverVizinho={(sentido) => aoMoverCartao(tarefa.id, etapa.id, sentido < 0 ? { antesId: cartoes[i - 1]?.id } : { depoisId: cartoes[i + 1]?.id }, sentido < 0 ? 'para cima' : 'para baixo')}
            />
          );
        })}
        {cartoes.length === 0 && (
          <li className="ot-coluna-vazia">
            {totalNaEtapa > 0 ? 'Nenhum cartão corresponde aos filtros.' : pode.editarTarefas ? 'Nenhum cartão. Adicione um ou arraste aqui.' : 'Nenhum cartão nesta etapa.'}
          </li>
        )}
      </ul>

      {pode.editarTarefas && (
        <footer className="ot-coluna-rodape">
          {adicionando ? (
            <form
              className="ot-coluna-novo" onSubmit={criarCartao}
              onBlur={(evento) => { if (!evento.currentTarget.contains(evento.relatedTarget) && !titulo.trim()) setAdicionando(false); }}
              onKeyDown={(evento) => { if (evento.key === 'Escape') { evento.stopPropagation(); setAdicionando(false); setTitulo(''); } }}
            >
              <input
                className="ot-input" value={titulo} maxLength={LIMITES.titulo} placeholder="Título do cartão" autoFocus
                aria-label={`Título do novo cartão em ${etapa.nome}`} onChange={(evento) => setTitulo(evento.target.value)}
              />
              <div className="ot-coluna-novo-acoes">
                <button type="submit" className="ot-btn ot-btn--primario ot-btn--pequeno" disabled={!titulo.trim()}>Adicionar</button>
                <button type="button" className="ot-icone-botao" aria-label="Cancelar" onClick={() => { setAdicionando(false); setTitulo(''); }}><X size={16} /></button>
              </div>
            </form>
          ) : (
            <button type="button" className="ot-coluna-adicionar" onClick={() => setAdicionando(true)}>
              <Plus size={15} aria-hidden="true" /> Adicionar cartão
              <span className="ot-sr-only"> em {etapa.nome}</span>
            </button>
          )}
        </footer>
      )}

      {excluindo && (
        <DialogoBase
          titulo="Excluir etapa" largura="sm" aoFechar={() => setExcluindo(false)}
          rodape={(
            <>
              <button type="button" className="ot-btn" onClick={() => setExcluindo(false)}>Cancelar</button>
              <button type="button" className="ot-btn ot-btn--perigo" onClick={() => { ctx.despachar({ tipo: 'ETAPA_EXCLUIR', etapaId: etapa.id }); setExcluindo(false); }}>Excluir etapa</button>
            </>
          )}
        >
          <p>Excluir a etapa <strong>{etapa.nome}</strong>? Esta ação não pode ser desfeita.</p>
        </DialogoBase>
      )}
    </section>
  );
}
