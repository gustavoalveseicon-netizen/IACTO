import { useState } from 'react';
import { Download, Network, Play } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Campo, Vazio } from '../../components/blocos.jsx';
import { SERVICOS_COPIAS } from './dados.js';

// Janela "Auditoria de cópias de campo entre serviços": seleção só visual; análise e relatório mostram o aviso de desenvolvimento.
export default function DialogoCopias({ aoFechar }) {
  const [origem, setOrigem] = useState('');
  const [destinos, setDestinos] = useState([]);

  const alternar = (id) => setDestinos((atual) => (atual.includes(id) ? atual.filter((i) => i !== id) : [...atual, id]));
  const trocarOrigem = (id) => { setOrigem(id); setDestinos((atual) => atual.filter((i) => i !== id)); };

  return (
    <DialogoAud
      titulo="Auditoria de cópias de campo entre serviços" icone={Network} largura="lg" aoFechar={aoFechar}
      rodape={(
        <>
          <BotaoDev acao="Baixar relatório (.xls)"><Download size={15} /> Baixar relatório (.xls)</BotaoDev>
          <button type="button" className="aud-btn" onClick={aoFechar}>Fechar</button>
        </>
      )}
    >
      <div className="aud-cop-form">
        <Campo rotulo="Serviço de origem" dica="Serviço que ENVIA as cópias de campo">
          <select value={origem} onChange={(e) => trocarOrigem(e.target.value)}>
            <option value="">Selecione um serviço...</option>
            {SERVICOS_COPIAS.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </Campo>

        <div className="aud-cop-destinos">
          <div className="aud-cop-destinos-topo">
            <span className="aud-cop-rotulo">Serviços de destino</span>
            <button type="button" className="aud-link aud-cop-limpar" onClick={() => setDestinos([])} disabled={destinos.length === 0}>Limpar</button>
          </div>
          <small>Serviços que RECEBEM as cópias ({destinos.length} selecionados)</small>
          <ul className="aud-cop-lista" aria-label="Serviços de destino (exemplo)">
            {SERVICOS_COPIAS.map((servico) => {
              const marcado = destinos.includes(servico.id);
              const ehOrigem = servico.id === origem;
              return (
                <li key={servico.id}>
                  <label className={`aud-cop-item${marcado ? ' aud-cop-item--marcado' : ''}${ehOrigem ? ' aud-cop-item--bloqueado' : ''}`}>
                    <input type="checkbox" checked={marcado} disabled={ehOrigem} onChange={() => alternar(servico.id)} />
                    <span>{servico.nome}</span>
                    {ehOrigem && <em>origem</em>}
                  </label>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="aud-cop-acao">
        <BotaoDev acao="Analisar cópias" className="aud-btn aud-btn--primario aud-btn--largo"><Play size={15} /> Analisar cópias</BotaoDev>
      </div>

      <Vazio icone={Network} titulo="Nenhuma análise executada">
        Selecione um serviço de origem e pelo menos um serviço de destino, depois clique em "Analisar cópias" para ver as cópias existentes e receber sugestões.
      </Vazio>
    </DialogoAud>
  );
}
