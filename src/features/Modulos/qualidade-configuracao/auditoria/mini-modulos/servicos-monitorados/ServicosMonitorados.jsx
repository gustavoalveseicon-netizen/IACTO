import { useState } from 'react';
import { CalendarClock, Columns3, Download, FileSearch, GitCompareArrows, Plus, Radar, ShieldCheck, ShieldPlus } from 'lucide-react';
import { Indicador, Painel, Selo, Vazio } from '../../components/blocos.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import DialogoEleger from './DialogoEleger.jsx';
import DialogoColunas from './DialogoColunas.jsx';
import './estilos.css';

// Mini-módulo "Serviços Monitorados" (visual): estado vazio da lista, painel de detalhe e a janela de eleger serviços.
export default function ServicosMonitorados() {
  const [janela, setJanela] = useState(null); // 'eleger' | 'colunas' | null

  return (
    <Painel
      titulo="Serviços Monitorados" descricao="Auditoria contínua e diffs de configuração" icone={Radar}
      acao={(
        <>
          <BotaoDev acao="Auditar todos agora" className="aud-btn"><ShieldCheck size={15} /> Auditar todos agora</BotaoDev>
          <button type="button" className="aud-btn aud-btn--primario" onClick={() => setJanela('eleger')}><Plus size={15} /> Eleger serviço</button>
        </>
      )}
    >
      <div className="aud-sm-indicadores">
        <Indicador icone={ShieldPlus} rotulo="Serviços eleitos" valor="0" detalhe="na rotina de auditoria" tom="azul" />
        <Indicador icone={CalendarClock} rotulo="Última varredura" valor="—" detalhe="nenhuma ainda" tom="roxo" />
        <Indicador icone={GitCompareArrows} rotulo="Diferenças abertas" valor="0" detalhe="desde a última leitura" tom="laranja" />
      </div>

      <div className="aud-sm-grade">
        <section className="aud-sm-caixa" aria-label="Serviços eleitos">
          <header className="aud-sm-caixa-topo">
            <h4>Serviços eleitos <Selo tom="neutro">0</Selo></h4>
            <button type="button" className="aud-link aud-sm-link-icone" onClick={() => setJanela('colunas')}><Columns3 size={14} /> Colunas obrigatórias</button>
          </header>
          <Vazio icone={ShieldPlus} titulo="Nenhum serviço eleito ainda.">
            Use <button type="button" className="aud-link" onClick={() => setJanela('eleger')}>+ Eleger serviço</button> para começar a monitorar.
          </Vazio>
        </section>

        <section className="aud-sm-caixa" aria-label="Detalhe do serviço">
          <header className="aud-sm-caixa-topo">
            <h4>Detalhe do serviço</h4>
            <BotaoDev acao="Baixar JSON" className="aud-btn"><Download size={15} /> Baixar JSON</BotaoDev>
          </header>
          <Vazio icone={FileSearch} titulo="Selecione um serviço">
            Clique em um serviço à esquerda para ver as diferenças e o snapshot atual.
          </Vazio>
        </section>
      </div>

      {janela === 'eleger' && <DialogoEleger aoFechar={() => setJanela(null)} />}
      {janela === 'colunas' && <DialogoColunas aoFechar={() => setJanela(null)} />}
    </Painel>
  );
}
