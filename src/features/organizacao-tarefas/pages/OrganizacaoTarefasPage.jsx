import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, Plus } from 'lucide-react';
import useOrganizacaoTarefas from '../hooks/useOrganizacaoTarefas.js';
import Apresentacao from '../components/inicio/Apresentacao.jsx';
import ListaQuadros from '../components/inicio/ListaQuadros.jsx';
import ConvitesQuadros from '../components/inicio/ConvitesQuadros.jsx';
import TarefasAtribuidas from '../components/inicio/TarefasAtribuidas.jsx';
import ChatIsis from '../components/isis/ChatIsis.jsx';
import DialogoQuadro from '../components/inicio/DialogoQuadro.jsx';
import QuadroPage from './QuadroPage.jsx';
import { convitesDoUsuario, quadrosDoUsuario } from '../lib/consultas.js';
import { responderIsis } from '../lib/isis.js';
import '../styles/base.css';
import '../styles/pagina.css';

const rolarPara = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

// Aba "Organização de Tarefas", com duas telas:
//  • início: título, "Criar Quadro", "Quadros", o card das tarefas atribuídas e, em "Saber mais", convites e atividades;
//  • quadros (botão "Quadros"): o chat da Ísis e a lista de todos os quadros.
// Ao abrir um quadro, a tela entra em modo de foco (sem menu lateral nem barra superior) por `aoMudarFoco`.
export default function OrganizacaoTarefasPage({ usuario, aoMudarFoco }) {
  const modulo = useOrganizacaoTarefas(usuario);
  const { estado, despachar, contextoDoQuadro, atuarComo, erroSalvar } = modulo;
  const [tela, setTela] = useState('inicio'); // 'inicio' | 'quadros'
  const [aberto, setAberto] = useState(null); // { quadroId, tarefaId? } ou null = nenhum quadro aberto
  const [criando, setCriando] = useState(false);

  const ctx = aberto ? contextoDoQuadro(aberto.quadroId) : null;
  const convites = convitesDoUsuario(estado, usuario.id);
  const emFoco = Boolean(ctx);

  useEffect(() => {
    aoMudarFoco?.(emFoco);
    return () => aoMudarFoco?.(false);
  }, [emFoco, aoMudarFoco]);

  function criarQuadro(dados) {
    despachar({ tipo: 'QUADRO_CRIAR', dados });
    setCriando(false);
  }

  const responder = (pergunta) => responderIsis(pergunta, { quadros: quadrosDoUsuario(estado, usuario.id).filter(q => !q.arquivado), convites, usuario });
  const abrirItem = (item) => setAberto({ quadroId: item.quadroId, tarefaId: item.tarefaId });
  const abrirTarefa = (quadroId, tarefaId) => setAberto({ quadroId, tarefaId });
  const abrirQuadro = (id) => setAberto({ quadroId: id });

  let conteudo;
  if (ctx) {
    conteudo = (
      <QuadroPage
        key={ctx.quadro.id} ctx={ctx} tarefaInicialId={aberto.tarefaId} estado={estado} usuario={usuario}
        aoVoltar={() => setAberto(null)} aoAtuarComo={(id) => atuarComo(ctx.quadro.id, id)}
      />
    );
  } else if (tela === 'quadros') {
    conteudo = (
      <div className="ot-quadros-tela">
        <header className="ot-quadros-topo">
          <button type="button" className="ot-icone-botao" onClick={() => setTela('inicio')} aria-label="Voltar para Organização de Tarefas"><ArrowLeft size={18} /></button>
          <div>
            <h1>Quadros</h1>
            <p className="ot-muted">Converse com a Ísis e abra qualquer um dos seus quadros.</p>
          </div>
          <button type="button" className="ot-btn ot-btn--primario" onClick={() => setCriando(true)}><Plus size={16} /> Criar Quadro</button>
        </header>
        <ChatIsis
          className="ot-isis-inicio" nome={usuario.nome.split(' ')[0]} subtitulo="Pergunte sobre suas demandas, prazos e quadros"
          responder={responder} aoAbrirItem={abrirItem}
        />
        <ListaQuadros estado={estado} usuario={usuario} despachar={despachar} aoAbrirQuadro={abrirQuadro} aoCriarQuadro={() => setCriando(true)} />
      </div>
    );
  } else {
    conteudo = (
      <div className="ot-inicio">
        <Apresentacao aoCriarQuadro={() => setCriando(true)} aoVerQuadros={() => setTela('quadros')} />

        <div className="ot-saber-mais">
          <button type="button" onClick={() => rolarPara('ot-saber-mais')}>
            Saber mais {convites.length > 0 && <span className="ot-saber-mais-aviso" title="Convites pendentes">{convites.length}</span>} <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>

        <div id="ot-saber-mais" className="ot-saber-mais-area">
          <ConvitesQuadros
            convites={convites}
            aoAceitar={(quadroId) => despachar({ tipo: 'CONVITE_ACEITAR', quadroId })}
            aoRecusar={(quadroId) => despachar({ tipo: 'CONVITE_RECUSAR', quadroId })}
          />
          <TarefasAtribuidas estado={estado} usuario={usuario} aoAbrirTarefa={abrirTarefa} />
        </div>
      </div>
    );
  }

  return (
    <div className={`ot${emFoco ? ' ot--foco' : ''}`}>
      {erroSalvar && <div className="ot-aviso" role="alert">{erroSalvar}</div>}
      {conteudo}
      {criando && <DialogoQuadro aoFechar={() => setCriando(false)} aoCriar={criarQuadro} />}
    </div>
  );
}
