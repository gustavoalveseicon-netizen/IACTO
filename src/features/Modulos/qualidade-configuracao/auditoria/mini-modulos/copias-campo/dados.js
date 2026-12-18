import { CopyCheck, CopyX, Lightbulb, Layers } from 'lucide-react';

// Dados de exemplo (fixos) da Auditoria de cópias de campo. Nada aqui vem do ACTO.
export const SERVICOS_COPIAS = [
  { id: 's1', nome: 'Poda de árvore em via pública' },
  { id: 's2', nome: 'Solicitação de segunda via de IPTU' },
  { id: 's3', nome: 'Tapa-buraco' },
  { id: 's4', nome: 'Alvará de funcionamento' },
  { id: 's5', nome: 'Reparo de iluminação pública' },
  { id: 's6', nome: 'Denúncia de poluição sonora' },
  { id: 's7', nome: 'Vistoria de fiscalização ambiental' },
  { id: 's8', nome: 'Licença para eventos' },
];

export const RESUMO_EXEMPLO = [
  {
    id: 'existentes', tom: 'ok', icone: CopyCheck, rotulo: 'Cópias existentes', valor: 8,
    itens: ['Endereço → Endereço da ocorrência', 'CPF do solicitante → CPF', 'Telefone → Contato'],
  },
  {
    id: 'duplicadas', tom: 'aviso', icone: Layers, rotulo: 'Cópias duplicadas', valor: 2,
    itens: ['Bairro → Bairro (2 regras iguais)', 'Nome → Solicitante (2 regras iguais)'],
  },
  {
    id: 'conflitos', tom: 'erro', icone: CopyX, rotulo: 'Conflitos', valor: 1,
    itens: ['Dois campos de origem gravam em "Descrição"'],
  },
  {
    id: 'sugestoes', tom: 'info', icone: Lightbulb, rotulo: 'Sugestões', valor: 3,
    itens: ['E-mail → E-mail do requerente', 'CEP → CEP da ocorrência', 'Complemento → Referência'],
  },
];
