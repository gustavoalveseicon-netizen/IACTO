import { Check, Mail, SquareKanban, Users, X } from 'lucide-react';
import { rotuloPerfil } from '../../lib/modelo.js';
import '../../styles/inicio.css';

// Convites para quadros compartilhados: quem adicionou o usuário a um quadro aparece aqui até ele aceitar ou recusar.
export default function ConvitesQuadros({ convites, aoAceitar, aoRecusar }) {
  return (
    <section className="ot-painel ot-painel--convites" aria-labelledby="ot-convites-titulo">
      <div className="ot-painel-cabeca">
        <span className="ot-painel-icone ot-painel-icone--verde" aria-hidden="true"><Users size={30} /></span>
        <div>
          <h2 id="ot-convites-titulo">Convites para quadros</h2>
          <p>Quando alguém adicionar você a um quadro compartilhado, os convites aparecerão aqui.</p>
        </div>
      </div>

      {convites.length > 0 ? (
        <ul className="ot-convites">
          {convites.map(({ quadro, convidadoPor, perfil }) => (
            <li key={quadro.id} className="ot-convite" style={{ '--ot-cor-quadro': quadro.cor }}>
              <span className="ot-convite-icone" aria-hidden="true"><SquareKanban size={24} /></span>
              <span className="ot-convite-divisor" aria-hidden="true" />
              <div className="ot-convite-texto">
                <strong>{quadro.nome}</strong>
                <span>Convidado por {convidadoPor} · {rotuloPerfil(perfil)}</span>
              </div>
              <span className="ot-convite-selo"><Users size={13} aria-hidden="true" /> Compartilhado</span>
              <div className="ot-convite-acoes">
                <button type="button" className="ot-btn ot-btn--aceitar" onClick={() => aoAceitar(quadro.id)}><Check size={17} /> Aceitar</button>
                <button type="button" className="ot-btn ot-btn--recusar" onClick={() => aoRecusar(quadro.id)}><X size={17} /> Recusar</button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="ot-convites-vazio">
          <Mail size={26} aria-hidden="true" />
          <span>Seus convites aparecerão aqui.</span>
        </div>
      )}
    </section>
  );
}
