import { Check, LayoutGrid, Plus, SquareKanban } from 'lucide-react';
import '../../styles/inicio.css';

const BENEFICIOS = [
  'Crie quadros pessoais ou compartilhados',
  'Organize tarefas por etapas (Kanban)',
  'Acompanhe prazos e prioridades',
  'Colabore com sua equipe em tempo real',
  'Tenha mais produtividade e visibilidade',
];

const AZUL = '#2b7be4';
const LARANJA = '#f5a04a';
// Cartões de cada coluna do mini-quadro: [cor, ...] de cima para baixo.
const COLUNAS = [[AZUL, LARANJA, AZUL], [LARANJA, AZUL], [AZUL, LARANJA]];

// Ilustração decorativa: notebook com um mini-quadro Kanban e uma planta ao lado.
function Ilustracao() {
  return (
    <svg className="ot-apres-ilustracao" viewBox="0 0 360 170" aria-hidden="true" focusable="false">
      <ellipse cx="175" cy="160" rx="150" ry="8" fill="#b9d3f0" opacity=".55" />
      <circle cx="322" cy="38" r="26" fill="#d6e8ff" />
      <circle cx="34" cy="34" r="14" fill="#d6e8ff" />
      <path d="M44 152h252l16 8H28z" fill="#8fb3de" />
      <rect x="44" y="148" width="252" height="6" rx="3" fill="#b4cdee" />
      <rect x="64" y="12" width="212" height="138" rx="9" fill="#1d4f9c" />
      <rect x="71" y="19" width="198" height="124" rx="5" fill="#f6faff" />
      <path d="M71 33V24a5 5 0 0 1 5-5h188a5 5 0 0 1 5 5v9z" fill="#e3efff" />
      <circle cx="80" cy="26" r="2.4" fill="#f0867a" />
      <circle cx="88" cy="26" r="2.4" fill="#f5c451" />
      <circle cx="96" cy="26" r="2.4" fill="#6fcf97" />
      <rect x="108" y="23" width="70" height="6" rx="3" fill="#c3dbfb" />
      {COLUNAS.map((cartoes, i) => {
        const x = 78 + i * 63;
        return (
          <g key={x}>
            <rect x={x} y="40" width="58" height="97" rx="5" fill="#e6f0fc" />
            <rect x={x + 6} y="45" width="30" height="5" rx="2.5" fill="#6b9ae0" />
            {cartoes.map((cor, j) => <rect key={j} x={x + 6} y={56 + j * 14} width="46" height="10" rx="2.5" fill={cor} />)}
          </g>
        );
      })}
      <circle cx="238" cy="112" r="15" fill="#2fb36d" />
      <path d="m231 112 5 5 9-10" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="152" y="150" width="40" height="3" rx="1.5" fill="#6f95c8" />
      <path d="M326 150c-12-4-20-18-18-36 11 4 19 16 18 36z" fill="#3f9f6e" />
      <path d="M326 150c-2-18 4-33 18-42 4 20-4 36-18 42z" fill="#58b883" />
      <path d="M326 150c-10-12-24-18-38-16 6 12 20 19 38 16z" fill="#2f8a5d" />
      <path d="M310 150h32l-4 14h-24z" fill="#e8923f" />
      <rect x="308" y="146" width="36" height="6" rx="2" fill="#f2a95f" />
    </svg>
  );
}

// Faixa de destaque da tela inicial do módulo.
export default function Apresentacao({ aoCriarQuadro, aoVerQuadros }) {
  return (
    <section className="ot-apres" aria-labelledby="ot-apres-titulo">
      <div className="ot-apres-texto">
        <div className="ot-apres-topo">
          <span className="ot-apres-icone" aria-hidden="true"><SquareKanban size={26} /></span>
          <div>
            <h1 id="ot-apres-titulo">Organização de Tarefas</h1>
            <p>Planeje, organize e acompanhe suas tarefas de forma simples, visual e colaborativa.</p>
          </div>
        </div>
        <ul className="ot-apres-lista">
          {BENEFICIOS.map((texto) => (
            <li key={texto}><span className="ot-apres-check" aria-hidden="true"><Check size={11} strokeWidth={3.4} /></span>{texto}</li>
          ))}
        </ul>
        <div className="ot-apres-acoes">
          <button type="button" className="ot-btn ot-btn--primario" onClick={aoCriarQuadro}><Plus size={16} /> Criar Quadro</button>
          <button type="button" className="ot-btn ot-apres-contorno" onClick={aoVerQuadros}><LayoutGrid size={15} /> Meus Quadros</button>
        </div>
      </div>
      <Ilustracao />
    </section>
  );
}
