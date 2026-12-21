import { useState } from 'react';
import { ArrowLeft, CalendarDays, History, KanbanSquare, List, Network, Share2, Sparkles, Table2 } from 'lucide-react';
import { PilhaAvatares } from '../Avatar.jsx';
import IconeQuadro from './IconeQuadro.jsx';
import { rotuloPerfil } from '../../lib/modelo.js';
import SinoNotificacoes from './SinoNotificacoes.jsx';

export const VISOES = [
  { id: 'isis', rotulo: 'Ísis', icone: Sparkles },
  { id: 'kanban', rotulo: 'Kanban', icone: KanbanSquare },
  { id: 'lista', rotulo: 'Lista', icone: List },
  { id: 'calendario', rotulo: 'Calendário', icone: CalendarDays },
  { id: 'timeline', rotulo: 'Timeline', icone: Network },
  { id: 'tabela', rotulo: 'Tabela', icone: Table2 },
];

// Topo do quadro: voltar, nome, tipo, participantes, visões, compartilhar, histórico, notificações e o seletor de
// demonstração "Atuar como" (permite testar o que cada participante vê e pode fazer).
export default function CabecalhoQuadro({ ctx, visao, aoMudarVisao, aoVoltar, aoCompartilhar, aoHistorico, aoAtuarComo }) {
  const { quadro, ator, perfil, pode } = ctx;
  const [descricaoAberta, setDescricaoAberta] = useState(false);

  return (
    <header className="ot-quadro-cabeca" style={{ '--ot-cor-quadro': quadro.cor }}>
      <div className="ot-quadro-titulo">
        <button type="button" className="ot-icone-botao" onClick={aoVoltar} aria-label="Voltar para Organização de Tarefas"><ArrowLeft size={18} /></button>
        <div className="ot-quadro-nome">
          <h1><IconeQuadro icone={quadro.icone} size={20} /> {quadro.nome}</h1>
          <p className="ot-muted">
            <span className="ot-chip">{quadro.tipo === 'compartilhado' ? 'Compartilhado' : 'Pessoal'}</span>
            {' '}Você está como <strong>{rotuloPerfil(perfil)}</strong>
            {quadro.descricao && <> · <button type="button" className="ot-link" onClick={() => setDescricaoAberta((v) => !v)} aria-expanded={descricaoAberta}>{descricaoAberta ? 'ocultar descrição' : 'ver descrição'}</button></>}
          </p>
          {descricaoAberta && <p className="ot-quadro-descricao">{quadro.descricao}</p>}
        </div>
      </div>

      <div className="ot-quadro-acoes">
        <PilhaAvatares participantes={quadro.participantes} max={5} tamanho={30} />
        <div className="ot-visoes" role="group" aria-label="Forma de visualizar as tarefas">
          {VISOES.map(({ id, rotulo, icone: Icone }) => (
            <button key={id} type="button" className={visao === id ? 'ot-visao ot-visao--ativa' : 'ot-visao'} aria-pressed={visao === id} aria-label={rotulo} title={rotulo} onClick={() => aoMudarVisao(id)}>
              <Icone size={15} aria-hidden="true" /> <span>{rotulo}</span>
            </button>
          ))}
        </div>
        <SinoNotificacoes ctx={ctx} />
        <button type="button" className="ot-btn" onClick={aoHistorico} aria-label="Histórico do quadro"><History size={15} /> <span className="ot-so-largo">Histórico</span></button>
        <button type="button" className="ot-btn ot-btn--primario" onClick={aoCompartilhar}>
          <Share2 size={15} /> {quadro.tipo === 'compartilhado' ? (pode.gerenciarParticipantes ? 'Compartilhar' : 'Participantes') : 'Acesso'}
        </button>
      </div>

      {quadro.participantes.length > 1 && (
        <label className="ot-atuar">
          <span>Atuar como (teste)</span>
          <select value={ator.id} onChange={(evento) => aoAtuarComo(evento.target.value)}>
            {quadro.participantes.map((p) => <option key={p.id} value={p.id}>{p.nome} · {rotuloPerfil(p.perfil)}</option>)}
          </select>
        </label>
      )}
    </header>
  );
}
