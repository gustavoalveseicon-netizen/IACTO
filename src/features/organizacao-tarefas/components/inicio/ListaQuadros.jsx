import { Clock, Plus, SquareKanban, Users } from 'lucide-react';
import { PilhaAvatares } from '../Avatar.jsx';
import { quadrosDoUsuario, estaConcluida } from '../../lib/consultas.js';
import { participanteDe } from '../../lib/permissoes.js';
import { rotuloPerfil } from '../../lib/modelo.js';
import { dataCurta } from './tempo.js';
import '../../styles/inicio.css';

function CartaoQuadro({ quadro, usuario, aoAbrir }) {
  const total = quadro.tarefas.length;
  const concluidas = quadro.tarefas.filter((tarefa) => estaConcluida(quadro, tarefa)).length;
  const percentual = total ? Math.round((concluidas / total) * 100) : 0;
  const perfil = participanteDe(quadro, usuario.id)?.perfil;
  return (
    <li>
      <button type="button" className="ot-quadro-cartao" style={{ '--ot-cor-quadro': quadro.cor }} onClick={() => aoAbrir(quadro.id)}>
        <span className="ot-quadro-faixa" aria-hidden="true" />
        <span className="ot-quadro-cartao-corpo">
          <span className="ot-quadro-cartao-topo">
            <strong>{quadro.nome}</strong>
            <span className={`ot-chip ot-perfil ot-perfil--${perfil}`}>{rotuloPerfil(perfil)}</span>
          </span>
          <span className="ot-quadro-descricao-curta">{quadro.descricao || 'Sem descrição.'}</span>
          <span className="ot-quadro-numeros">
            <span>{total} {total === 1 ? 'tarefa' : 'tarefas'}</span>
            <span>{concluidas}/{total} concluídas</span>
          </span>
          <span className="ot-barra" role="progressbar" aria-label="Tarefas concluídas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percentual}>
            <span style={{ width: `${percentual}%` }} />
          </span>
          <span className="ot-quadro-rodape">
            <PilhaAvatares participantes={quadro.participantes} max={4} tamanho={24} />
            <span className="ot-quadro-data"><Clock size={12} aria-hidden="true" /> {dataCurta(quadro.atualizadoEm)}</span>
          </span>
        </span>
      </button>
    </li>
  );
}

function Grupo({ titulo, icone: Icone, quadros, vazio, usuario, aoAbrirQuadro, aoCriarQuadro, comNovo }) {
  return (
    <div className="ot-grupo">
      <h3 className="ot-grupo-titulo"><Icone size={16} aria-hidden="true" /> {titulo} <span className="ot-grupo-contagem">{quadros.length}</span></h3>
      {!quadros.length && <p className="ot-muted ot-grupo-vazio">{vazio}</p>}
      {(quadros.length > 0 || comNovo) && (
        <ul className="ot-quadros-grade">
          {quadros.map((quadro) => <CartaoQuadro key={quadro.id} quadro={quadro} usuario={usuario} aoAbrir={aoAbrirQuadro} />)}
          {comNovo && (
            <li>
              <button type="button" className="ot-quadro-novo" onClick={aoCriarQuadro}><Plus size={20} aria-hidden="true" /> Novo quadro</button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

// Meus quadros, separados em pessoais e compartilhados (os compartilhados em que participo, inclusive os que sou dono).
export default function ListaQuadros({ estado, usuario, aoAbrirQuadro, aoCriarQuadro }) {
  const meus = quadrosDoUsuario(estado, usuario.id);
  const pessoais = meus.filter((quadro) => quadro.tipo !== 'compartilhado');
  const compartilhados = meus.filter((quadro) => quadro.tipo === 'compartilhado');
  return (
    <section id="ot-meus-quadros" className="ot-painel" aria-labelledby="ot-meus-quadros-titulo">
      <h2 id="ot-meus-quadros-titulo" className="ot-painel-titulo">Meus quadros</h2>
      {meus.length === 0 ? (
        <div className="ot-vazio">
          <span className="ot-vazio-icone" aria-hidden="true"><SquareKanban size={28} /></span>
          <strong>Você ainda não tem quadros</strong>
          <p className="ot-muted">Crie o primeiro quadro para organizar suas tarefas por etapas, prazos e prioridades.</p>
          <button type="button" className="ot-btn ot-btn--primario" onClick={aoCriarQuadro}><Plus size={16} /> Criar meu primeiro quadro</button>
        </div>
      ) : (
        <>
          <Grupo
            titulo="Quadros pessoais" icone={SquareKanban} quadros={pessoais} vazio="Nenhum quadro pessoal ainda."
            usuario={usuario} aoAbrirQuadro={aoAbrirQuadro} aoCriarQuadro={aoCriarQuadro} comNovo
          />
          <Grupo
            titulo="Quadros compartilhados" icone={Users} quadros={compartilhados} vazio="Nenhum quadro compartilhado ainda. Crie um quadro do tipo Compartilhado para colaborar."
            usuario={usuario} aoAbrirQuadro={aoAbrirQuadro} aoCriarQuadro={aoCriarQuadro}
          />
        </>
      )}
    </section>
  );
}
