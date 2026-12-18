// Dados de exemplo (fixos) da Auditoria de OS pai e filha. Nada vem do ACTO.

export const SERVICOS_PAI = [
  { id: 'sp-01', nome: 'Poda e remoção de árvore', categoria: 'Meio Ambiente', os: 148 },
  { id: 'sp-02', nome: 'Reparo de iluminação pública', categoria: 'Serviços Urbanos', os: 312 },
  { id: 'sp-03', nome: 'Tapa-buraco em via pública', categoria: 'Obras e Infraestrutura', os: 267 },
  { id: 'sp-04', nome: 'Coleta de entulho e grandes volumes', categoria: 'Limpeza Urbana', os: 94 },
  { id: 'sp-05', nome: 'Denúncia de obra irregular', categoria: 'Fiscalização', os: 58 },
  { id: 'sp-06', nome: 'Alvará de funcionamento — 2ª via', categoria: 'Tributos e Licenças', os: 121 },
  { id: 'sp-07', nome: 'Ligação de água e esgoto', categoria: 'Saneamento', os: 76 },
  { id: 'sp-08', nome: 'Vistoria de imóvel (Habite-se)', categoria: 'Obras e Infraestrutura', os: 43 },
];

export const KPI_EXEMPLO = { acertos: 34, erros: 4 };

export const OS_EXEMPLO = [
  { pai: 'OS-2026-004182', filha: 'OS-2026-004190', servico: 'Poda e remoção de árvore', conferidos: 7, erros: 1 },
  { pai: 'OS-2026-004215', filha: 'OS-2026-004221', servico: 'Poda e remoção de árvore', conferidos: 7, erros: 0 },
  { pai: 'OS-2026-004307', filha: 'OS-2026-004312', servico: 'Tapa-buraco em via pública', conferidos: 8, erros: 2 },
  { pai: 'OS-2026-004398', filha: 'OS-2026-004405', servico: 'Reparo de iluminação pública', conferidos: 8, erros: 1 },
  { pai: 'OS-2026-004461', filha: 'OS-2026-004466', servico: 'Reparo de iluminação pública', conferidos: 8, erros: 0 },
];

// Campos comparados na OS pai OS-2026-004182 → filha OS-2026-004190
export const CAMPOS_EXEMPLO = [
  { campo: 'Endereço da ocorrência', pai: 'Av. das Flores, 1200', filha: 'Av. das Flores, 1200', ok: true },
  { campo: 'Bairro', pai: 'Jardim Primavera', filha: 'Jardim Primavera', ok: true },
  { campo: 'CEP', pai: '69000-120', filha: '69000-120', ok: true },
  { campo: 'Nome do solicitante', pai: 'Maria das Dores Silva', filha: 'Maria das Dores Silva', ok: true },
  { campo: 'Telefone de contato', pai: '(92) 99123-4567', filha: '(92) 9912-3456', ok: false },
  { campo: 'Descrição da solicitação', pai: 'Árvore com galhos sobre a fiação', filha: 'Árvore com galhos sobre a fiação', ok: true },
  { campo: 'Ponto de referência', pai: 'Em frente à padaria', filha: 'Em frente à padaria', ok: true },
];
