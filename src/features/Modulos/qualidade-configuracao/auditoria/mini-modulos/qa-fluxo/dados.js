import { Braces, Cable, Copy, GitBranch, ListTree, Route, TextCursorInput } from 'lucide-react';

// Dados de exemplo (fixos) do QA do fluxo. Nada aqui vem do ACTO.
export const SERVICOS_QA = [
  { id: 'qa-1', nome: 'Poda de árvore em via pública', categoria: 'Meio Ambiente', etapas: 7 },
  { id: 'qa-2', nome: 'Solicitação de segunda via de IPTU', categoria: 'Fazenda', etapas: 4 },
  { id: 'qa-3', nome: 'Tapa-buraco', categoria: 'Obras e Serviços Urbanos', etapas: 6 },
  { id: 'qa-4', nome: 'Alvará de funcionamento', categoria: 'Desenvolvimento Econômico', etapas: 11 },
  { id: 'qa-5', nome: 'Reparo de iluminação pública', categoria: 'Obras e Serviços Urbanos', etapas: 5 },
  { id: 'qa-6', nome: 'Denúncia de poluição sonora', categoria: 'Meio Ambiente', etapas: 6 },
  { id: 'qa-7', nome: 'Certidão de regularidade fiscal', categoria: 'Fazenda', etapas: 3 },
  { id: 'qa-8', nome: 'Agendamento de consulta na UBS', categoria: 'Saúde', etapas: 5 },
  { id: 'qa-9', nome: 'Matrícula na rede municipal', categoria: 'Educação', etapas: 8 },
  { id: 'qa-10', nome: 'Licença para eventos', categoria: 'Cultura e Turismo', etapas: 9 },
];

export const VERIFICACOES_QA = [
  { id: 'acoes', icone: Route, titulo: 'Ações das etapas', texto: 'Botões de cada etapa, destinos e etapas sem saída.' },
  { id: 'condicoes', icone: GitBranch, titulo: 'Condições', texto: 'Regras de cada ação, comparações e valores esperados.' },
  { id: 'estruturas', icone: ListTree, titulo: 'Estruturas', texto: 'Estruturas executoras e responsáveis de cada etapa.' },
  { id: 'integracoes', icone: Cable, titulo: 'Integrações', texto: 'Integrações configuradas e parâmetros mapeados.' },
  { id: 'campos', icone: TextCursorInput, titulo: 'Campos', texto: 'Campos obrigatórios, ocultos e referências quebradas.' },
  { id: 'direcionamentos', icone: Braces, titulo: 'Direcionamentos', texto: 'Para onde cada etapa encaminha a solicitação.' },
  { id: 'copias', icone: Copy, titulo: 'Cópias de campo', texto: 'Cópias entre formulários, duplicadas ou sem destino.' },
];
