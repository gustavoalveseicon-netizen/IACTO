import { LayoutGrid, Plus, SquareKanban } from 'lucide-react';
import '../../styles/inicio.css';

// Ondas decorativas dos cantos da faixa (azul no canto superior direito, verde-água no inferior esquerdo).
function Ondas() {
  return (
    <>
      <svg className="ot-hero-onda ot-hero-onda--topo" viewBox="0 0 360 120" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M60 0h300v118C300 70 190 70 110 36 90 28 74 14 60 0z" fill="#0f62d6" />
        <path d="M20 0h60c40 40 130 44 200 86 30 18 60 24 80 22V60C290 56 190 40 140 22 100 8 60 4 20 0z" fill="#58d6c6" opacity=".7" />
      </svg>
      <svg className="ot-hero-onda ot-hero-onda--base" viewBox="0 0 280 90" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M0 0c60 56 120 76 190 90H0z" fill="#30c2b0" />
        <path d="M0 30c40 36 90 52 150 60H0z" fill="#8be3d6" opacity=".7" />
      </svg>
    </>
  );
}

// Faixa de destaque da tela inicial: título, os dois botões e, ao lado (children), o único card da primeira tela.
export default function Apresentacao({ aoCriarQuadro, aoVerQuadros, children }) {
  return (
    <section className="ot-hero" aria-labelledby="ot-hero-titulo">
      <Ondas />
      <div className="ot-hero-texto">
        <div className="ot-hero-topo">
          <span className="ot-hero-icone" aria-hidden="true"><SquareKanban size={34} /></span>
          <span className="ot-hero-divisor" aria-hidden="true" />
          <div>
            <h1 id="ot-hero-titulo">Organização de Tarefas</h1>
            <p>Planeje, organize e acompanhe suas tarefas de forma simples, visual e colaborativa.</p>
          </div>
        </div>
        <div className="ot-hero-acoes">
          <button type="button" className="ot-btn ot-btn--primario ot-hero-botao" onClick={aoCriarQuadro}><Plus size={20} /> Criar Quadro</button>
          <button type="button" className="ot-btn ot-hero-botao ot-hero-contorno" onClick={aoVerQuadros}><LayoutGrid size={19} /> Quadros</button>
        </div>
      </div>
      {children && <div className="ot-hero-lateral">{children}</div>}
    </section>
  );
}
