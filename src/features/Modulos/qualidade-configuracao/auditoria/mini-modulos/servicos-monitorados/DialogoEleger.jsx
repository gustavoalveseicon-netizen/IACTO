import { useMemo, useState } from 'react';
import { Check, ListChecks, Search, SearchX } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Vazio } from '../../components/Blocos.jsx';
import { SERVICOS_EXEMPLO } from './dados.js';

const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Janela "Eleger serviço para auditoria": busca e marcação são locais; eleger/auditar mostra o aviso de serviço em desenvolvimento.
export default function DialogoEleger({ aoFechar }) {
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState(() => new Set());

  const visiveis = useMemo(() => {
    const termo = normalizar(busca.trim());
    if (!termo) return SERVICOS_EXEMPLO;
    return SERVICOS_EXEMPLO.filter((s) => normalizar(`${s.codigo} ${s.nome} ${s.categoria}`).includes(termo));
  }, [busca]);

  const alternar = (id) => setMarcados((atual) => {
    const novo = new Set(atual);
    if (novo.has(id)) novo.delete(id); else novo.add(id);
    return novo;
  });
  const todosVisiveisMarcados = visiveis.length > 0 && visiveis.every((s) => marcados.has(s.id));
  const alternarVisiveis = () => setMarcados((atual) => {
    const novo = new Set(atual);
    visiveis.forEach((s) => (todosVisiveisMarcados ? novo.delete(s.id) : novo.add(s.id)));
    return novo;
  });

  return (
    <DialogoAud
      titulo="Eleger serviço para auditoria" subtitulo="Marque os serviços que entram na rotina de auditoria contínua." icone={ListChecks} largura="md" aoFechar={aoFechar}
      rodape={(
        <>
          <span className="aud-sm-contagem">{marcados.size === 0 ? 'Nenhum selecionado' : `${marcados.size} selecionado${marcados.size > 1 ? 's' : ''}`}</span>
          <button type="button" className="aud-btn" onClick={aoFechar}>Cancelar</button>
          <BotaoDev acao="Eleger e auditar agora" className="aud-btn aud-btn--primario">Eleger e auditar agora</BotaoDev>
        </>
      )}
    >
      <div className="aud-sm-eleger">
        <label className="aud-sm-busca">
          <Search size={16} aria-hidden="true" />
          <input type="search" placeholder="Buscar por código, nome ou categoria..." value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar serviço" />
        </label>
        <div className="aud-sm-lista-topo">
          <button type="button" className="aud-link" onClick={alternarVisiveis} disabled={visiveis.length === 0}>{todosVisiveisMarcados ? 'Desmarcar todos' : 'Marcar todos'}</button>
          <span>{visiveis.length} de {SERVICOS_EXEMPLO.length} serviços</span>
        </div>
        {visiveis.length === 0 ? (
          <Vazio icone={SearchX} titulo="Nenhum serviço encontrado">Tente buscar por outro código, nome ou categoria.</Vazio>
        ) : (
          <ul className="aud-sm-lista" aria-label="Serviços disponíveis">
            {visiveis.map((servico) => {
              const marcado = marcados.has(servico.id);
              return (
                <li key={servico.id}>
                  <label className={`aud-sm-item${marcado ? ' aud-sm-item--marcado' : ''}`}>
                    <input type="checkbox" checked={marcado} onChange={() => alternar(servico.id)} />
                    <span className="aud-sm-check" aria-hidden="true"><Check size={13} strokeWidth={3} /></span>
                    <span className="aud-sm-item-texto"><strong>{servico.nome}</strong><small>{servico.categoria}</small></span>
                    <span className="aud-sm-codigo">#{servico.codigo}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DialogoAud>
  );
}
