import { useState } from 'react';
import useOrganizacaoTarefas from '../hooks/useOrganizacaoTarefas.js';
import Apresentacao from '../components/inicio/Apresentacao.jsx';
import ListaQuadros from '../components/inicio/ListaQuadros.jsx';
import PainelResumo from '../components/inicio/PainelResumo.jsx';
import DialogoQuadro from '../components/inicio/DialogoQuadro.jsx';
import QuadroPage from './QuadroPage.jsx';
import '../styles/base.css';
import '../styles/pagina.css';

// Aba "Organização de Tarefas": tela inicial (apresentação, quadros, atividades e pendências) e a tela de cada quadro.
export default function OrganizacaoTarefasPage({ usuario }) {
  const modulo = useOrganizacaoTarefas(usuario);
  const { estado, despachar, contextoDoQuadro, atuarComo, erroSalvar } = modulo;
  const [aberto, setAberto] = useState(null); // { quadroId, tarefaId? } ou null = tela inicial
  const [criando, setCriando] = useState(false);

  const ctx = aberto ? contextoDoQuadro(aberto.quadroId) : null;

  function criarQuadro(dados) {
    despachar({ tipo: 'QUADRO_CRIAR', dados });
    setCriando(false);
  }

  // Quadro recém-criado aparece no topo da lista (o reducer o coloca primeiro).
  return (
    <div className="ot">
      {erroSalvar && <div className="ot-aviso" role="alert">{erroSalvar}</div>}
      {ctx ? (
        <QuadroPage
          key={ctx.quadro.id} ctx={ctx} tarefaInicialId={aberto.tarefaId}
          aoVoltar={() => setAberto(null)} aoAtuarComo={(id) => atuarComo(ctx.quadro.id, id)}
        />
      ) : (
        <div className="ot-inicio">
          <Apresentacao aoCriarQuadro={() => setCriando(true)} aoVerQuadros={() => document.getElementById('ot-meus-quadros')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
          <div className="ot-inicio-grade">
            <ListaQuadros estado={estado} usuario={usuario} aoAbrirQuadro={(id) => setAberto({ quadroId: id })} aoCriarQuadro={() => setCriando(true)} />
            <PainelResumo estado={estado} usuario={usuario} aoAbrirQuadro={(id) => setAberto({ quadroId: id })} aoAbrirTarefa={(quadroId, tarefaId) => setAberto({ quadroId, tarefaId })} />
          </div>
        </div>
      )}
      {criando && <DialogoQuadro aoFechar={() => setCriando(false)} aoCriar={criarQuadro} />}
    </div>
  );
}
