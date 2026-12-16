import { Bot, Database, FileStack, Info, Layers3, ListChecks, Network, Settings2, UserRoundCheck } from 'lucide-react';
import CategoriaModulos from '../../components/CategoriaModulos.jsx';
import '../styles/automacao-documentos.css';

function IlustracaoAutomacao() {
  return (
    <svg className="categoria-heading-art" viewBox="0 0 640 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path d="M0 150c101-5 149-64 249-60 90 4 131 50 213 30s123-49 178-39v69Z" fill="#c6e8ff" />
      <path d="M88 150c115-8 165-40 254-43 92-4 122 24 198-7 44-18 76-28 100-19v69Z" fill="#a3d8ff" opacity=".8" />
      <g transform="translate(389 34)">
        <path d="M0 16a7 7 0 0 1 7-7h27l7 9h52a7 7 0 0 1 7 7v60H0Z" fill="#993be0" />
        <path d="M12 11a7 7 0 0 1 7-7h27l7 9h52a7 7 0 0 1 7 7v65H12Z" fill="#ffca16" />
        <path d="M18 28a8 8 0 0 1 8-8h77a8 8 0 0 1 8 8v57H18Z" fill="#ffb400" />
      </g>
      <g transform="translate(437 12) skewX(-5)">
        <rect x="14" y="0" width="157" height="111" rx="8" fill="#087be5" />
        <rect x="21" y="7" width="143" height="96" rx="3" fill="#f8fdff" />
        <path d="m36 32 5 5 9-11m-14 30 5 5 9-11m-14 30 5 5 9-11" fill="none" stroke="#08bc66" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M62 31h52M62 42h40M62 55h52M62 66h40M62 79h52M62 90h40" fill="none" stroke="#b3d9f4" strokeWidth="4" strokeLinecap="round" />
        <path d="M0 111h183c0 8-7 12-15 12H15c-8 0-15-4-15-12Z" fill="#0758b9" />
        <path d="M65 111h57l-4 5H70Z" fill="#66b6f1" />
      </g>
      <g transform="translate(597 95)">
        <path d="m-6-30 12 0 3 7 6 3 7-4 9 9-4 7 3 6 7 3v12l-7 3-3 6 4 7-9 9-7-4-6 3-3 7H-6l-3-7-6-3-7 4-9-9 4-7-3-6-7-3V1l7-3 3-6-4-7 9-9 7 4 6-3Z" fill="#0789ec" stroke="#c8eaff" strokeWidth="3" />
        <circle r="12" fill="#f8fdff" />
      </g>
    </svg>
  );
}

const modules = [
  { name: 'Automação', description: 'Rotinas para automatizar atividades de configuração do ACTO.', icon: Settings2, color: 'blue' },
  { name: 'Tarefas', description: 'Organização e direcionamento de tarefas com assistência de IA.', icon: ListChecks, color: 'green' },
  { name: 'Chatbot ACTO', description: 'Consulta à base de conhecimento e aos manuais do ACTO.', icon: Bot, color: 'orange' },
  { name: 'Coleta de Dados', description: 'Consulta e exportação de dados estatísticos do ACTO.', icon: Database, color: 'purple' },
  { name: 'Inteligência Organizacional', description: 'Pesquisa e análise da estrutura organizacional do ACTO.', icon: Network, color: 'pink' },
  { name: 'Verificação de Cadastro', description: 'Consulta de cadastros nos ambientes ACTO.', icon: UserRoundCheck, color: 'teal' },
];

export default function AutomacaoDocumentosPage({ onOpenModule }) {
  return (
    <CategoriaModulos
      title="Automação & Documentos"
      description="Ferramentas para automação, dados e conhecimento."
      icon={FileStack}
      modules={modules}
      onOpenModule={onOpenModule}
      className="categoria-destaque categoria-colorida automacao-categoria"
      headingDecoration={<IlustracaoAutomacao />}
      sectionIcon={Layers3}
      noteIcon={Info}
    />
  );
}
