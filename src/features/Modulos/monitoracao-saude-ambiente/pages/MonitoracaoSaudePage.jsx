import { ClipboardCheck, Code2, Eye, HeartPulse, Info, Layers3 } from 'lucide-react';
import CategoriaModulos from '../../../../shared/components/CategoriaModulos.jsx';

function IconeMonitor({ size, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <rect x="2" y="3" width="20" height="14" rx="1" />
      <path d="M8 21h8M12 17v4M5 10h3l1-2 2 5 2-6 2 3h4" />
    </svg>
  );
}

function IlustracaoMonitoracao() {
  return (
    <svg className="categoria-heading-art" viewBox="0 0 640 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
      <path d="M0 150C100 137 153 85 245 91s126 57 202 45 131-61 193-70v84Z" fill="#c6e5ff" opacity=".8" />
      <path d="M91 150c101-4 143-49 241-46s128 37 200 10 70-41 108-49v85Z" fill="#afd9fa" opacity=".55" />
      <g transform="translate(405 14) rotate(-2 80 63)">
        <rect x="7" y="0" width="160" height="117" rx="14" fill="#338fd3" />
        <rect x="14" y="7" width="146" height="89" rx="8" fill="#f3faff" />
        <path d="M29 81h116M29 22v59" fill="none" stroke="#d7efff" strokeWidth="2" />
        <path d="M34 59h14v22H34zM55 51h14v30H55zM76 40h14v41H76zM97 36h14v45H97zM118 20h14v61h-14z" fill="#8bd3f4" />
        <circle cx="87" cy="106" r="4" fill="#a5d9fa" />
        <path d="M74 116h26l2 11h12c3 0 6 2 6 5H54c0-3 3-5 6-5h12Z" fill="#338fd3" />
      </g>
      <circle cx="563" cy="105" r="29" fill="#09bf82" />
      <path d="m550 105 9 9 18-20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const modules = [
  {
    name: 'Monitoração',
    description: 'Monitoração de disponibilidade e tempo de resposta de aplicações web.',
    icon: Eye,
    color: 'blue',
  },
  {
    name: 'Monitoração de API',
    description: 'Monitoramento e validação de endpoints REST.',
    icon: Code2,
    color: 'green',
  },
  {
    name: 'Saúde do Ambiente',
    description: 'Ordens de serviço por cliente, temas em aberto e previsões.',
    icon: HeartPulse,
    color: 'orange',
  },
  {
    name: 'Acompanhamento de OSs',
    description: 'Ordens de serviço por serviço, tendências de demanda e alertas.',
    icon: ClipboardCheck,
    color: 'purple',
  },
];

export default function MonitoracaoSaudePage({ onOpenModule }) {
  return (
    <CategoriaModulos
      title="Monitoração & Saúde do Ambiente"
      description="Acompanhe indicadores e ferramentas para cuidar da saúde da sua operação."
      icon={IconeMonitor}
      modules={modules}
      onOpenModule={onOpenModule}
      note="Acompanhamento de OSs disponível com conexão ao ACTO · demais módulos em desenvolvimento."
      className="categoria-destaque"
      headingDecoration={<IlustracaoMonitoracao />}
      sectionIcon={Layers3}
      noteIcon={Info}
    />
  );
}
