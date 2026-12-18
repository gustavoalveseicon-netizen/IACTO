// Dados de exemplo (fixos) do Comparador de integrações. Nada aqui vem do ACTO.
export const FORMULARIOS = [
  { id: 'f1', nome: 'Formulário de Abertura — Poda de árvore', servico: 'Poda de árvore em via pública', integracoes: 5 },
  { id: 'f2', nome: 'Formulário de Abertura — Tapa-buraco', servico: 'Tapa-buraco', integracoes: 4 },
  { id: 'f3', nome: 'Formulário de Abertura — Iluminação pública', servico: 'Reparo de iluminação pública', integracoes: 5 },
  { id: 'f4', nome: 'Formulário de Vistoria — Alvará', servico: 'Alvará de funcionamento', integracoes: 6 },
  { id: 'f5', nome: 'Formulário de Retorno — Poluição sonora', servico: 'Denúncia de poluição sonora', integracoes: 3 },
  { id: 'f6', nome: 'Formulário de Abertura — IPTU 2ª via', servico: 'Solicitação de segunda via de IPTU', integracoes: 4 },
  { id: 'f7', nome: 'Formulário de Cadastro — Matrícula', servico: 'Matrícula na rede municipal', integracoes: 7 },
];

export const COLUNAS_EXEMPLO = ['Abertura — Poda de árvore', 'Abertura — Tapa-buraco', 'Abertura — Iluminação'];

// estado: 'tem' | 'falta' | 'diverge'
export const INTEGRACOES_EXEMPLO = [
  { nome: 'Consulta de CEP (ViaCEP)', celulas: [{ estado: 'tem' }, { estado: 'tem' }, { estado: 'tem' }] },
  { nome: 'Validação de CPF', celulas: [{ estado: 'tem' }, { estado: 'tem' }, { estado: 'falta' }] },
  { nome: 'Geocodificação do endereço', celulas: [{ estado: 'tem' }, { estado: 'diverge', detalhe: 'lat → Latitude' }, { estado: 'diverge', detalhe: 'lat → Lat' }] },
  { nome: 'Consulta de logradouro', celulas: [{ estado: 'tem' }, { estado: 'falta' }, { estado: 'tem' }] },
  { nome: 'Envio de notificação por e-mail', celulas: [{ estado: 'tem' }, { estado: 'tem' }, { estado: 'tem' }] },
];

export const DIVERGENCIAS_EXEMPLO = [
  { integracao: 'Geocodificação do endereço', parametro: 'lat', valores: ['Latitude', 'Lat'] },
  { integracao: 'Geocodificação do endereço', parametro: 'lng', valores: ['Longitude', 'Lng'] },
];
