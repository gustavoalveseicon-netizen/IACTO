import { BarChart3, FilePlus2, Grid2X2, Info, Layers3, ListChecks } from 'lucide-react';
import CategoriaModulos from '../../../../shared/components/CategoriaModulos.jsx';
import '../styles/solicitacoes.css';

function IlustracaoSolicitacoes() {
  return (
    <svg className="categoria-heading-art" viewBox="0 0 640 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path d="M0 150c125-10 146-68 255-61 80 5 113 50 190 35s123-52 195-45v71Z" fill="#c6e8ff" />
      <path d="M110 150c111-7 153-36 238-41 88-5 129 23 196-5 38-16 66-29 96-25v71Z" fill="#9fd9ff" opacity=".8" />
      <g transform="translate(405 12) rotate(4 75 65)">
        <rect x="0" y="46" width="69" height="81" rx="8" fill="#eaf7ff" stroke="#90d5ff" strokeWidth="3" />
        <path d="M13 63h42M13 77h42M13 91h34M13 105h38" stroke="#9cdcff" strokeWidth="5" strokeLinecap="round" />
        <rect x="56" y="10" width="115" height="120" rx="10" fill="#087be5" />
        <rect x="62" y="15" width="103" height="108" rx="7" fill="#f7fcff" />
        <path d="M97 13V8c0-4 4-7 8-7s8 3 8 7v5h17c3 0 5 2 5 5v4H78v-4c0-3 2-5 5-5Z" fill="#00a0f4" />
        <path d="m75 43 6 6 10-12m-16 33 6 6 10-12m-16 33 6 6 10-12" fill="none" stroke="#08bc66" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M101 42h46M101 54h30M101 69h46M101 81h30M101 96h46M101 108h30" fill="none" stroke="#a9ddff" strokeWidth="4" strokeLinecap="round" />
        <path d="m155 97 50-52 8 8-50 52-13 5Z" fill="#0789ec" />
        <path d="m196 54 9-9 8 8-9 9Z" fill="#0754bf" />
      </g>
    </svg>
  );
}

const modules = [
  { name: 'Operação', description: 'Abertura e gestão de solicitações no ACTO.', icon: FilePlus2, color: 'blue' },
  { name: 'Painel de Acompanhamento', description: 'Acompanhamento de solicitações por cliente e serviço.', icon: BarChart3, color: 'green' },
  { name: 'Ações em Lote', description: 'Consulta e ações em várias ordens de serviço.', icon: ListChecks, color: 'orange' },
];

export default function SolicitacoesPage({ onOpenModule }) {
  return (
    <CategoriaModulos
      title="Solicitações"
      description="Ferramentas para abrir, acompanhar e gerenciar solicitações."
      icon={Layers3}
      modules={modules}
      onOpenModule={onOpenModule}
      className="categoria-destaque categoria-tres-colunas categoria-colorida solicitacoes-categoria"
      headingDecoration={<IlustracaoSolicitacoes />}
      sectionIcon={Grid2X2}
      noteIcon={Info}
    />
  );
}
