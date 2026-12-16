import { Briefcase, Database, Network, UserCheck, Users } from 'lucide-react';
import { ORDEM_INDICADORES, descreverIndicadores } from './indicadores.js';

const ICONES = { estruturas: Network, integrantes: Users, agentesPublicos: UserCheck, servicos: Briefcase, entidades: Database };

export default function Indicadores({ totais }) {
  const cards = descreverIndicadores(totais);
  return (
    <div className="io-indicadores">
      {ORDEM_INDICADORES.map(({ id, rotulo, cor }) => {
        const Icone = ICONES[id];
        const c = cards[id];
        return (
          <div key={id} className={`io-indicador io-${cor}${c.carregando ? ' io-carregando' : ''}`} title={c.dica} aria-busy={c.carregando || undefined}>
            <span className="io-indicador-icone"><Icone size={18} aria-hidden="true" /></span>
            <div>
              <strong className="io-indicador-valor">{c.carregando ? '…' : (c.valor == null ? '—' : c.valor.toLocaleString('pt-BR'))}</strong>
              <span>{rotulo}</span>
              {c.extra && <small className="io-indicador-extra">{c.extra}</small>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
