import { useState } from 'react';
import { Boxes, Building2, FileSearch, FileText, FolderTree, Globe, Info, LibraryBig, ListChecks, Table2, TriangleAlert, Users, Workflow } from 'lucide-react';
import { Painel, Selo, Indicador } from '../../components/blocos.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import JanelaCartasCatalogo from './JanelaCartasCatalogo.jsx';
import { ITENS_VERIFICADOS, RESUMO_EXEMPLO } from './dados.js';
import './estilos.css';

const ICONES = { FolderTree, Building2, Globe, FileText, Workflow, ListChecks, Users, LibraryBig, Boxes, TriangleAlert };

export default function AuditoriaCatalogo() {
  const [janela, setJanela] = useState(false);

  return (
    <>
      <Painel
        titulo="Auditoria do catálogo" icone={FileSearch}
        descricao="Carta, fluxo e categorias de todo o catálogo do cliente ativo."
      >
        <div className="aud-cat-cartao">
          <div className="aud-cat-cartao-texto">
            <span className="aud-cat-cartao-icone" aria-hidden="true"><Table2 size={22} /></span>
            <div>
              <h4>Cartas x Catálogo x Fluxo</h4>
              <p>Cruza o cadastro de cartas, a configuração do catálogo e os fluxos em um só relatório.</p>
            </div>
          </div>
          <div className="aud-cat-cartao-acoes">
            <button type="button" className="aud-btn" onClick={() => setJanela(true)}>Ver resultado completo</button>
            <BotaoDev acao="Auditar catálogo agora" className="aud-btn aud-btn--primario">Auditar catálogo agora</BotaoDev>
          </div>
        </div>

        <h4 className="aud-cat-titulo-lista">O que a varredura confere em <strong>todos os serviços</strong> do catálogo</h4>
        <ul className="aud-cat-itens">
          {ITENS_VERIFICADOS.map(({ id, icone, titulo, texto }) => {
            const Icone = ICONES[icone];
            return (
              <li key={id} className="aud-cat-item">
                <span className="aud-cat-item-icone" aria-hidden="true"><Icone size={18} /></span>
                <div><strong>{titulo}</strong><p>{texto}</p></div>
              </li>
            );
          })}
        </ul>

        <div className="aud-cat-aviso" role="note">
          <Info size={18} aria-hidden="true" />
          <p>São <strong>centenas de chamadas ao ACTO</strong>, uma de cada vez — a varredura leva vários minutos e continua no servidor mesmo se esta tela for fechada.</p>
        </div>

        <div className="aud-cat-progresso" role="progressbar" aria-label="Progresso da varredura (ilustrativo)" aria-valuemin={0} aria-valuemax={100} aria-valuenow={0}>
          <div className="aud-cat-progresso-topo"><strong>Progresso da varredura</strong><Selo tom="neutro">Ilustrativo</Selo></div>
          <div className="aud-cat-barra"><span /></div>
          <small>Iniciando...</small>
        </div>
      </Painel>

      <Painel titulo="Última varredura" icone={Boxes} descricao="Números de exemplo, só para mostrar como o resumo será apresentado." acao={<Selo tom="roxo">Exemplo</Selo>}>
        <div className="aud-cat-resumo">
          {RESUMO_EXEMPLO.map(({ id, icone, rotulo, valor, detalhe, tom }) => <Indicador key={id} icone={ICONES[icone]} rotulo={rotulo} valor={valor} detalhe={detalhe} tom={tom} />)}
        </div>
      </Painel>

      {janela && <JanelaCartasCatalogo aoFechar={() => setJanela(false)} />}
    </>
  );
}
