import { BookOpen, FileSearch, GitCompareArrows, ListChecks, Network, Radar, ScanSearch } from 'lucide-react';
import ServicosMonitorados from './servicos-monitorados/ServicosMonitorados.jsx';
import QaFluxo from './qa-fluxo/QaFluxo.jsx';
import ComparadorIntegracoes from './comparador-integracoes/ComparadorIntegracoes.jsx';
import CopiasCampo from './copias-campo/CopiasCampo.jsx';
import OsPaiFilha from './os-pai-filha/OsPaiFilha.jsx';
import AuditoriaCatalogo from './auditoria-catalogo/AuditoriaCatalogo.jsx';
import DocumentacaoProcesso from './documentacao-processo/DocumentacaoProcesso.jsx';

// MINI-MÓDULOS DA AUDITORIA · cada um vive na própria pasta (componente + estilos + escuro + README).
// A ordem daqui é a ordem dos cartões de ferramenta na página. `cor`: azul | verde | laranja | roxo | rosa | ciano | ouro.
// Para criar um mini-módulo novo: crie a pasta, o componente e acrescente uma linha aqui.
export const MINI_MODULOS = [
  { id: 'servicos', rotulo: 'Serviços Monitorados', descricao: 'Auditoria contínua e diffs de configuração', icone: Radar, cor: 'azul', componente: ServicosMonitorados },
  { id: 'qa-fluxo', rotulo: 'QA do fluxo do serviço', descricao: 'Checagem ao vivo, sem persistir nada', icone: ListChecks, cor: 'verde', componente: QaFluxo },
  { id: 'comparador', rotulo: 'Comparador de integrações', descricao: 'Entre formulários, lado a lado', icone: GitCompareArrows, cor: 'laranja', componente: ComparadorIntegracoes },
  { id: 'copias', rotulo: 'Cópias de campo', descricao: 'Entre serviços de origem e destino', icone: Network, cor: 'roxo', componente: CopiasCampo },
  { id: 'os-pai-filha', rotulo: 'OS pai e filha', descricao: 'Confere cópia de campo entre OSs agrupadas', icone: ScanSearch, cor: 'rosa', componente: OsPaiFilha },
  { id: 'catalogo', rotulo: 'Auditoria do catálogo', descricao: 'Carta, fluxo e categorias de todo o catálogo', icone: FileSearch, cor: 'ciano', componente: AuditoriaCatalogo },
  { id: 'documentacao', rotulo: 'Documentação e Processo', descricao: 'PDF do processo e mapa do fluxo em BPMN', icone: BookOpen, cor: 'ouro', componente: DocumentacaoProcesso },
];
