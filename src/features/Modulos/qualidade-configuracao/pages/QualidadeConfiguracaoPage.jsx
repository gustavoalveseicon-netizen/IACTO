import { Bot, ClipboardCheck, Info, Layers3, SlidersHorizontal } from 'lucide-react';
import CategoriaModulos from '../../../../shared/components/CategoriaModulos.jsx';

function IlustracaoQualidade() {
  return (
    <svg className="categoria-heading-art" viewBox="0 0 640 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path d="M0 150c96-5 153-57 252-53 96 4 131 49 213 27s120-53 175-40v66Z" fill="#c6e8ff" />
      <path d="M93 150c98-5 160-35 247-41 101-8 121 28 199-6 44-19 76-28 101-19v66Z" fill="#a3dcff" opacity=".8" />
      <g transform="translate(405 15) skewX(-5)">
        <rect x="14" y="0" width="157" height="111" rx="8" fill="#087be5" />
        <rect x="21" y="7" width="143" height="96" rx="3" fill="#f8fdff" />
        <path d="M43 32h68M43 53h68M43 74h68" fill="none" stroke="#77dce8" strokeWidth="5" strokeLinecap="round" />
        <circle cx="87" cy="32" r="6" fill="#2bc9dc" />
        <circle cx="65" cy="53" r="6" fill="#2bc9dc" />
        <circle cx="82" cy="74" r="6" fill="#2bc9dc" />
        <path d="M0 111h183c0 8-7 12-15 12H15c-8 0-15-4-15-12Z" fill="#0758b9" />
        <path d="M65 111h57l-4 5H70Z" fill="#66b6f1" />
      </g>
      <g transform="translate(574 92)">
        <path d="m-7-35 14 0 3 8 7 3 8-4 10 10-4 8 3 7 8 3v14l-8 3-3 7 4 8-10 10-8-4-7 3-3 8H-7l-3-8-7-3-8 4-10-10 4-8-3-7-8-3V0l8-3 3-7-4-8 10-10 8 4 7-3Z" fill="#0789ec" stroke="#c8eaff" strokeWidth="3" />
        <circle r="14" fill="#f8fdff" />
      </g>
    </svg>
  );
}

const modules = [
  { id: 'auditoria', name: 'Auditoria', description: 'Auditoria da configuração dos serviços e geração de relatórios.', icon: ClipboardCheck, color: 'blue' },
  { id: 'implantacao', name: 'Implantação IA', description: 'Planejamento e edição de formulários com assistência de IA.', icon: Bot, color: 'purple' },
];

export default function QualidadeConfiguracaoPage({ onOpenModule, modulosPermitidos }) {
  const modulosVisiveis = modulosPermitidos
    ? modules.filter((modulo) => modulosPermitidos.includes(modulo.id))
    : modules;

  return (
    <CategoriaModulos
      title="Qualidade & Configuração"
      description="Ferramentas para revisar e configurar os serviços do ACTO."
      icon={SlidersHorizontal}
      modules={modulosVisiveis}
      onOpenModule={onOpenModule}
      className="categoria-destaque categoria-tres-colunas categoria-colorida"
      headingDecoration={<IlustracaoQualidade />}
      sectionIcon={Layers3}
      noteIcon={Info}
    />
  );
}
