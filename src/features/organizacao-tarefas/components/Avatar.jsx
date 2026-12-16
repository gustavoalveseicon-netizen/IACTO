import { iniciais } from '../lib/consultas.js';

const PALETA = ['#2b6fe0', '#0a9a8a', '#8a4fe0', '#e0861a', '#d6406a', '#4a8f2a', '#2a8fb5'];
const corDe = (id) => PALETA[[...String(id)].reduce((soma, c) => soma + c.charCodeAt(0), 0) % PALETA.length];

// Círculo com as iniciais da pessoa. `participantes`: use <PilhaAvatares> para vários.
export function Avatar({ participante, tamanho = 28 }) {
  return (
    <span className="ot-avatar" style={{ width: tamanho, height: tamanho, background: corDe(participante?.id), fontSize: Math.round(tamanho * 0.4) }} title={participante?.nome} aria-label={participante?.nome}>
      {iniciais(participante?.nome)}
    </span>
  );
}

export function PilhaAvatares({ participantes, max = 4, tamanho = 26 }) {
  const visiveis = participantes.slice(0, max);
  const resto = participantes.length - visiveis.length;
  return (
    <span className="ot-pilha">
      {visiveis.map((p) => <Avatar key={p.id} participante={p} tamanho={tamanho} />)}
      {resto > 0 && <span className="ot-avatar ot-avatar--resto" style={{ width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.4) }} title={`mais ${resto}`}>+{resto}</span>}
    </span>
  );
}
