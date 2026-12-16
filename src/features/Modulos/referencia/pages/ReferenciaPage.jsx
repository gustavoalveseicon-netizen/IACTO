import { BookOpen, FileText } from 'lucide-react';
import CategoriaModulos from '../../components/CategoriaModulos.jsx';

const modules = [
  { name: 'Documentação da API', description: 'Referência das APIs e conexões do ACTO.', icon: BookOpen, color: 'blue' },
  { name: 'Manual do Usuário', description: 'Guia de uso dos módulos e funcionalidades do IACTO.', icon: FileText, color: 'green' },
];

export default function ReferenciaPage({ onOpenModule }) {
  return <CategoriaModulos title="Referência" description="Documentação e materiais de apoio para consulta." icon={BookOpen} modules={modules} onOpenModule={onOpenModule} />;
}
