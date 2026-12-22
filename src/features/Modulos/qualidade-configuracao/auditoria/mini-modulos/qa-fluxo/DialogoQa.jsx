import { useMemo, useState } from 'react';
import { ListChecks, Search } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Vazio } from '../../components/Blocos.jsx';
import { SERVICOS_QA } from './dados.js';

const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Janela "QA do fluxo — sem eleger para auditoria": só seleção visual, nada é executado.
export default function DialogoQa({ aoFechar }) {
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState([]);

  const visiveis = useMemo(() => {
    const termo = normalizar(busca.trim());
    return SERVICOS_QA.filter((s) => !termo || normalizar(`${s.nome} ${s.categoria}`).includes(termo));
  }, [busca]);

  const alternar = (id) => setMarcados((atual) => (atual.includes(id) ? atual.filter((i) => i !== id) : [...atual, id]));

  return (
    <DialogoAud
      titulo="QA do fluxo — sem eleger para auditoria" icone={ListChecks} largura="lg" aoFechar={aoFechar}
      subtitulo="Roda o QA direto no ACTO, sem adicionar este serviço à lista de auditoria contínua. Marque um ou mais serviços para empilhar — os relatórios são gerados um de cada vez, em sequência (nunca em paralelo)."
      rodape={(
        <>
          <span className={`aud-qa-contador${marcados.length ? ' aud-qa-contador--ativo' : ''}`}>
            {marcados.length === 0 ? 'Nenhum selecionado.' : `${marcados.length} selecionado${marcados.length > 1 ? 's' : ''}.`}
          </span>
          <button type="button" className="aud-btn" onClick={aoFechar}>Cancelar</button>
          <BotaoDev acao="Rodar QA do fluxo" className="aud-btn aud-btn--primario">Rodar QA</BotaoDev>
        </>
      )}
    >
      <label className="aud-qa-busca">
        <Search size={16} aria-hidden="true" />
        <input type="search" placeholder="Buscar serviço ou categoria..." value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>

      <ul className="aud-qa-lista" aria-label="Serviços do cliente ativo (exemplo)">
        {visiveis.map((servico) => {
          const marcado = marcados.includes(servico.id);
          return (
            <li key={servico.id}>
              <label className={`aud-qa-item${marcado ? ' aud-qa-item--marcado' : ''}`}>
                <input type="checkbox" checked={marcado} onChange={() => alternar(servico.id)} />
                <span className="aud-qa-item-texto">
                  <strong>{servico.nome}</strong>
                  <small>{servico.categoria}</small>
                </span>
                <span className="aud-qa-item-etapas">{servico.etapas} etapas</span>
              </label>
            </li>
          );
        })}
      </ul>
      {visiveis.length === 0 && <Vazio icone={Search} titulo="Nenhum serviço encontrado">Tente outro termo de busca.</Vazio>}
    </DialogoAud>
  );
}
