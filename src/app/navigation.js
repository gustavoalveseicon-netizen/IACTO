import {
  BookOpen,
  FileStack,
  House,
  KanbanSquare,
  Layers3,
  LineChart,
  SlidersHorizontal,
} from 'lucide-react';

export const homeItem = { label: 'Home', icon: House };

// Abas do menu que não são categorias de módulos (têm página própria).
export const tarefasItem = { label: 'Organização de Tarefas', icon: KanbanSquare };

export const monitoringCategory = 'Monitoração & Saúde do Ambiente';

export const categories = [
  { label: 'Solicitações', icon: Layers3 },
  { label: 'Qualidade & Configuração', icon: SlidersHorizontal },
  { label: monitoringCategory, icon: LineChart },
  { label: 'Automação & Documentos', icon: FileStack },
  { label: 'Referência', icon: BookOpen },
];
