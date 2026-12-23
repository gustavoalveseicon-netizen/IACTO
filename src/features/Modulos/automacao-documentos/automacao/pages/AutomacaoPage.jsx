import { ArrowLeft, ClipboardList, Copy, Database, FileInput, FilePlus2, Info, Layers3, Network, Settings2, SlidersHorizontal, Trash2 } from 'lucide-react';
import CategoriaModulos from '../../../../../shared/components/CategoriaModulos.jsx';
import '../../styles/automacao-documentos.css';
import '../styles/automacao.css';

const ferramentas = [
  { name: 'Botões do Catálogo de Serviços', description: 'Configure opções de botões em vários serviços do catálogo.', icon: SlidersHorizontal, color: 'blue' },
  { name: 'Família PRUC', description: 'Envie dados de ordens de serviço para uma API do PRUC.', icon: Network, color: 'green' },
  { name: 'Abertura de OSs em Lote', description: 'Prepare a abertura de ordens de serviço a partir de uma planilha ou de dados digitados.', icon: FilePlus2, color: 'orange' },
  { name: 'Inativação em Lote de BD', description: 'Selecione entidades de negócio para inativação em lote.', icon: Database, color: 'purple' },
  { name: 'Verificação de Duplicados de BD', description: 'Consulte registros duplicados por CPF ou nome.', icon: Copy, color: 'pink' },
  { name: 'Verificação de OS duplicada', description: 'Compare os campos do grid e encontre ordens de serviço duplicadas.', icon: Copy, color: 'teal' },
  { name: 'Exclusão de Fluxo em lote', description: 'Veja o que acontece com cada fluxo e exclua vários com conferência no ACTO.', icon: Trash2, color: 'pink' },
  { name: 'Gerenciar Rotinas', description: 'Crie e acompanhe rotinas de automação para o cliente e ambiente selecionados.', icon: ClipboardList, color: 'teal' },
  { name: 'Importar Configuração', description: 'Importe uma configuração de API para uma rotina.', icon: FileInput, color: 'blue' },
];

export default function AutomacaoPage({ onBack, onOpenTool }) {
  return (
    <div className="automacao-ferramentas">
      <button type="button" className="automacao-voltar" onClick={onBack}><ArrowLeft size={17} /> Voltar para Automação &amp; Documentos</button>
      <CategoriaModulos
        title="Automação"
        description="Conheça as ferramentas para automatizar atividades no ACTO."
        icon={Settings2}
        modules={ferramentas}
        onOpenModule={onOpenTool}
        className="categoria-destaque categoria-colorida automacao-categoria"
        sectionTitle="Ferramentas de automação"
        sectionDescription="Selecione uma ferramenta para acessar."
        countLabel="ferramentas"
        sectionIcon={Layers3}
        noteIcon={Info}
        note="A verificação de OS duplicada e a exclusão de fluxo em lote estão disponíveis; as demais ferramentas estão em desenvolvimento."
      />
    </div>
  );
}
