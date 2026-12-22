import { useMemo, useState } from 'react';
import { GitCompareArrows, Search } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Vazio } from '../../components/Blocos.jsx';
import { FORMULARIOS } from './dados.js';

const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Janela "Comparar formulários": só seleção visual; o botão final mostra o aviso de serviço em desenvolvimento.
export default function DialogoComparar({ aoFechar }) {
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState([]);

  const visiveis = useMemo(() => {
    const termo = normalizar(busca.trim());
    return FORMULARIOS.filter((f) => !termo || normalizar(`${f.nome} ${f.servico}`).includes(termo));
  }, [busca]);

  const alternar = (id) => setMarcados((atual) => (atual.includes(id) ? atual.filter((i) => i !== id) : [...atual, id]));

  return (
    <DialogoAud
      titulo="Comparar formulários" icone={GitCompareArrows} largura="lg" aoFechar={aoFechar}
      subtitulo="Selecione 2 ou mais formulários do cliente ativo."
      rodape={(
        <>
          <span className={`aud-cmp-contador${marcados.length ? ' aud-cmp-contador--ativo' : ''}`}>
            {marcados.length === 0 ? 'Nenhum selecionado.' : `${marcados.length} selecionado${marcados.length > 1 ? 's' : ''}.`}
          </span>
          <button type="button" className="aud-btn" onClick={aoFechar}>Cancelar</button>
          <BotaoDev acao="Comparar formulários selecionados" className="aud-btn aud-btn--primario">Comparar selecionados</BotaoDev>
        </>
      )}
    >
      <label className="aud-cmp-busca">
        <Search size={16} aria-hidden="true" />
        <input type="search" placeholder="Buscar formulário ou serviço..." value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>

      <ul className="aud-cmp-lista" aria-label="Formulários do cliente ativo (exemplo)">
        {visiveis.map((form) => {
          const marcado = marcados.includes(form.id);
          return (
            <li key={form.id}>
              <label className={`aud-cmp-item${marcado ? ' aud-cmp-item--marcado' : ''}`}>
                <input type="checkbox" checked={marcado} onChange={() => alternar(form.id)} />
                <span className="aud-cmp-item-texto">
                  <strong>{form.nome}</strong>
                  <small>{form.servico}</small>
                </span>
                <span className="aud-cmp-item-qtd">{form.integracoes} integrações</span>
              </label>
            </li>
          );
        })}
      </ul>
      {visiveis.length === 0 && <Vazio icone={Search} titulo="Nenhum formulário encontrado">Tente outro termo de busca.</Vazio>}
    </DialogoAud>
  );
}
