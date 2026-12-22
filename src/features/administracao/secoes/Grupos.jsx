import { FolderPlus, Info, Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { AvisoVisual, Painel } from '../components/Blocos.jsx';
import { ChipsModulos, PilhaAvatares } from '../components/Acesso.jsx';
import { GRUPOS_ACESSO, MODULOS_LIBERAVEIS, usuariosDoGrupo } from '../dados/acesso.js';
import '../styles/acesso.css';

function CartaoGrupo({ grupo }) {
  const Icone = grupo.icone;
  const pessoas = usuariosDoGrupo(grupo.id);
  const percentual = Math.round((grupo.modulos.length / MODULOS_LIBERAVEIS.length) * 100);
  return (
    <article className={`adm-grupo adm-tom--${grupo.tom}`}>
      <header className="adm-grupo-topo">
        <span className="adm-grupo-icone" aria-hidden="true"><Icone size={22} /></span>
        <div>
          <h3>{grupo.nome}</h3>
          <p>{grupo.descricao}</p>
        </div>
      </header>

      <div className="adm-grupo-pessoas">
        <PilhaAvatares nomes={pessoas.map((pessoa) => pessoa.nome)} />
        <span className="adm-grupo-contagem"><strong>{pessoas.length}</strong> {pessoas.length === 1 ? 'pessoa' : 'pessoas'}</span>
      </div>

      <div className="adm-grupo-modulos">
        <div className="adm-grupo-modulos-topo"><span>Módulos do grupo</span><strong>{grupo.modulos.length} de {MODULOS_LIBERAVEIS.length}</strong></div>
        <div className="adm-barra-fina" role="img" aria-label={`${percentual}% dos módulos`}><span style={{ width: `${percentual}%` }} /></div>
        <ChipsModulos ids={grupo.modulos} max={4} />
      </div>

      <footer className="adm-grupo-rodape">
        <button type="button" className="adm-btn"><Pencil size={14} /> Editar</button>
        <button type="button" className="adm-btn adm-btn--icone adm-btn--perigo" aria-label={`Excluir grupo ${grupo.nome}`} title="Excluir"><Trash2 size={15} /></button>
      </footer>
    </article>
  );
}

// Seção "Grupos de acesso": pacotes reutilizáveis de módulos. Dados de exemplo.
export default function Grupos() {
  const totalPessoas = GRUPOS_ACESSO.reduce((soma, grupo) => soma + usuariosDoGrupo(grupo.id).length, 0);
  return (
    <div className="adm-secao">
      <Painel
        titulo="Grupos cadastrados"
        descricao={`${GRUPOS_ACESSO.length} grupos reúnem ${totalPessoas} pessoas. Quem está no grupo recebe exatamente os módulos dele.`}
        icone={UsersRound}
        acao={<button type="button" className="adm-btn adm-btn--primario"><Plus size={16} /> Novo grupo</button>}
      >
        <div className="adm-grupos-grade">
          {GRUPOS_ACESSO.map((grupo) => <CartaoGrupo key={grupo.id} grupo={grupo} />)}
          <button type="button" className="adm-grupo-novo">
            <span aria-hidden="true"><FolderPlus size={24} /></span>
            <strong>Novo grupo</strong>
            <small>Monte um pacote de módulos e reaproveite para várias pessoas.</small>
          </button>
        </div>
      </Painel>
      <p className="adm-nota-seguranca adm-nota-seguranca--solta"><Info size={14} aria-hidden="true" /> Alterar um grupo muda, de uma só vez, os módulos de todas as pessoas que estão nele.</p>
      <AvisoVisual />
    </div>
  );
}
