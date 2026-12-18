import { useState } from 'react';
import { Check, Columns3 } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { COLUNAS_GRID_EXEMPLO } from './dados.js';

// Janela "Colunas obrigatórias": a marcação é local; salvar mostra o aviso de serviço em desenvolvimento.
export default function DialogoColunas({ aoFechar }) {
  const [marcadas, setMarcadas] = useState(() => new Set(['protocolo', 'solicitante']));
  const alternar = (id) => setMarcadas((atual) => {
    const novo = new Set(atual);
    if (novo.has(id)) novo.delete(id); else novo.add(id);
    return novo;
  });

  return (
    <DialogoAud
      titulo="Colunas obrigatórias" subtitulo="Serviço de exemplo — Alvará de funcionamento" icone={Columns3} largura="md" aoFechar={aoFechar}
      rodape={(
        <>
          <button type="button" className="aud-btn" onClick={aoFechar}>Cancelar</button>
          <BotaoDev acao="Salvar colunas obrigatórias" className="aud-btn aud-btn--primario">Salvar</BotaoDev>
        </>
      )}
    >
      <p className="aud-sm-texto">A auditoria alerta quando alguma destas colunas vier <strong>em branco</strong> no grid de acompanhamento de solicitações. As colunas abaixo são as que o grid deste serviço realmente devolve.</p>
      <ul className="aud-sm-lista aud-sm-lista--colunas" aria-label="Colunas do grid">
        {COLUNAS_GRID_EXEMPLO.map((coluna) => {
          const marcada = marcadas.has(coluna.id);
          return (
            <li key={coluna.id}>
              <label className={`aud-sm-item${marcada ? ' aud-sm-item--marcado' : ''}`}>
                <input type="checkbox" checked={marcada} onChange={() => alternar(coluna.id)} />
                <span className="aud-sm-check" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
                <span className="aud-sm-item-texto"><strong>{coluna.nome}</strong></span>
              </label>
            </li>
          );
        })}
      </ul>
    </DialogoAud>
  );
}
