// BLOCOS DE ACESSO · pedaços visuais compartilhados por Usuários, Grupos e Módulos (só visual).
import { MODULOS } from '../dados/acesso.js';
import { AvatarAdm } from './blocos.jsx';

// Avatares sobrepostos com "+N" no final.
export function PilhaAvatares({ nomes, max = 4, tamanho = 30 }) {
  if (!nomes.length) return <span className="adm-pilha-vazia">Nenhuma pessoa ainda</span>;
  const visiveis = nomes.slice(0, max);
  const resto = nomes.length - visiveis.length;
  return (
    <span className="adm-pilha" title={nomes.join(', ')}>
      {visiveis.map((nome) => <span className="adm-pilha-item" key={nome}><AvatarAdm nome={nome} tamanho={tamanho} /></span>)}
      {resto > 0 && <span className="adm-pilha-item adm-pilha-mais" style={{ width: tamanho, height: tamanho }}>+{resto}</span>}
    </span>
  );
}

// Chips de módulos (nomes curtos) com "+N" quando passa do limite.
export function ChipsModulos({ ids, max = 3 }) {
  const mapa = Object.fromEntries(MODULOS.map((modulo) => [modulo.id, modulo]));
  const visiveis = ids.slice(0, max);
  const resto = ids.length - visiveis.length;
  if (!ids.length) return <span className="adm-pilha-vazia">Nenhum módulo</span>;
  return (
    <span className="adm-chips">
      {visiveis.map((id) => <span className="adm-chip" key={id} title={mapa[id].nome}>{mapa[id].curto}</span>)}
      {resto > 0 && <span className="adm-chip adm-chip--mais" title={ids.slice(max).map((id) => mapa[id].nome).join(', ')}>+{resto}</span>}
    </span>
  );
}
