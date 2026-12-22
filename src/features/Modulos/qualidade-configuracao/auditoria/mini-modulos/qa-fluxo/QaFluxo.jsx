import { useState } from 'react';
import { Activity, FileJson, ListChecks, Play, ShieldCheck } from 'lucide-react';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Painel, Selo } from '../../components/Blocos.jsx';
import DialogoQa from './DialogoQa.jsx';
import { VERIFICACOES_QA } from './dados.js';
import './estilos.css';

// QA do fluxo do serviço (visual): a janela abre de verdade, mas nada é lido nem executado no ACTO.
export default function QaFluxo() {
  const [aberto, setAberto] = useState(false);

  return (
    <div className="aud-qa">
      <Painel
        titulo="QA do fluxo do serviço" icone={ListChecks}
        descricao="Checagem ao vivo, sem persistir nada"
        acao={(
          <>
            <BotaoDev acao="Carregar QA (JSON)"><FileJson size={15} /> Carregar QA (JSON)</BotaoDev>
            <button type="button" className="aud-btn aud-btn--primario" onClick={() => setAberto(true)}><Play size={15} /> Rodar QA do fluxo</button>
          </>
        )}
      >
        <div className="aud-qa-intro">
          <span className="aud-qa-intro-icone" aria-hidden="true"><ShieldCheck size={22} /></span>
          <p>
            Escolha qualquer serviço do cliente ativo e rode o QA do fluxo — checa ações, condições, estruturas, integrações, campos,
            direcionamentos e cópias de campo, e monta um relatório em PDF. É leitura ao vivo no ACTO; o serviço não precisa estar na
            lista de <strong>Serviços Monitorados</strong> e nada é persistido.
          </p>
        </div>
      </Painel>

      <Painel
        titulo="O que o QA verifica" icone={Activity}
        descricao="Prévia ilustrativa: cada verificação aparece aqui com o resultado depois que o QA for executado."
        acao={<Selo tom="neutro">Exemplo</Selo>}
      >
        <ul className="aud-qa-verificacoes">
          {VERIFICACOES_QA.map(({ id, icone: Icone, titulo, texto }) => (
            <li key={id} className="aud-qa-verificacao">
              <span className="aud-qa-verificacao-icone" aria-hidden="true"><Icone size={18} /></span>
              <div>
                <strong>{titulo}</strong>
                <p>{texto}</p>
                <Selo tom="neutro">Aguardando execução</Selo>
              </div>
            </li>
          ))}
        </ul>
      </Painel>

      {aberto && <DialogoQa aoFechar={() => setAberto(false)} />}
    </div>
  );
}
