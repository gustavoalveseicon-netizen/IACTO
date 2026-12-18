// Dados de exemplo (fixos) da Auditoria do catálogo. Nada vem do ACTO.

export const ITENS_VERIFICADOS = [
  { id: 'categoria', icone: 'FolderTree', titulo: 'Categoria do portal', texto: 'Pai, avô ou bisavô na árvore de categorias.' },
  { id: 'entidade', icone: 'Building2', titulo: 'Entidade de negócio', texto: 'A quem o serviço pertence no catálogo.' },
  { id: 'portal', icone: 'Globe', titulo: 'Opções do portal', texto: 'Carta, botão solicitar, URL, dados offline, atender e conveniado.' },
  { id: 'carta', icone: 'FileText', titulo: 'Carta de serviço', texto: 'Código, nome, área executora e atualização.' },
  { id: 'fluxo', icone: 'Workflow', titulo: 'Fluxo', texto: 'Etapas e formulários de cada serviço.' },
  { id: 'selecionadas', icone: 'ListChecks', titulo: 'Categorias selecionadas', texto: 'Categorias de portal marcadas no serviço.' },
  { id: 'municipes', icone: 'Users', titulo: 'Estrutura executora', texto: '“MUNÍCIPES” como estrutura executora da 1ª etapa.' },
  { id: 'cadastro', icone: 'LibraryBig', titulo: 'Cadastro de cartas', texto: 'Lido inteiro no fim: mostra a carta sem serviço vinculado.' },
];

export const RESUMO_EXEMPLO = [
  { id: 'servicos', icone: 'Boxes', rotulo: 'Serviços varridos', valor: '342', detalhe: 'catálogo completo', tom: 'azul' },
  { id: 'cartas', icone: 'FileText', rotulo: 'Cartas de serviço', valor: '128', detalhe: '9 sem serviço', tom: 'roxo' },
  { id: 'fluxos', icone: 'Workflow', rotulo: 'Fluxos', valor: '97', detalhe: '14 sem carta', tom: 'verde' },
  { id: 'pendencias', icone: 'TriangleAlert', rotulo: 'Pendências', valor: '31', detalhe: 'a revisar', tom: 'laranja' },
];

export const INDEXADORES = [
  { id: 'cartas', rotulo: 'Cartas de serviço' },
  { id: 'catalogo', rotulo: 'Catálogo (serviços)' },
  { id: 'fluxos', rotulo: 'Fluxos' },
];

// Linhas de exemplo de "Cartas x Catálogo x Fluxo". Campo ausente = sem par do outro lado.
export const LINHAS = [
  { id: 1, carta: { codigo: 'CS-014', nome: 'Poda e remoção de árvore' }, servico: { nome: 'Poda e remoção de árvore', ativo: true }, fluxo: { nome: 'Fluxo — Poda de árvore' }, status: { tom: 'ok', rotulo: 'OK' }, obs: '' },
  { id: 2, carta: { codigo: 'CS-021', nome: 'Alvará de funcionamento — 2ª via' }, servico: { nome: 'Alvará de funcionamento — 2ª via', ativo: true }, fluxo: { nome: 'Fluxo — Alvará' }, status: { tom: 'ok', rotulo: 'OK' }, obs: '' },
  { id: 3, carta: { codigo: 'CS-033', nome: 'Reparo de iluminação pública' }, servico: { nome: 'Reparo de iluminação pública', ativo: true }, fluxo: null, status: { tom: 'aviso', rotulo: 'Sem fluxo' }, obs: 'Serviço ativo no catálogo sem fluxo vinculado.' },
  { id: 4, carta: null, servico: { nome: 'Tapa-buraco em via pública', ativo: true }, fluxo: { nome: 'Fluxo — Tapa-buraco' }, status: { tom: 'erro', rotulo: 'Sem carta' }, obs: 'Opção “carta” marcada no portal, mas nenhuma carta cadastrada.' },
  { id: 5, carta: { codigo: 'CS-047', nome: 'Habite-se — vistoria de imóvel' }, servico: null, fluxo: null, status: { tom: 'roxo', rotulo: 'Carta sem serviço' }, obs: 'Carta existe no cadastro, sem serviço vinculado.' },
  { id: 6, carta: { codigo: 'CS-052', nome: 'Coleta de entulho' }, servico: { nome: 'Coleta de entulho e grandes volumes', ativo: false }, fluxo: { nome: 'Fluxo — Coleta de entulho' }, status: { tom: 'neutro', rotulo: 'Inativo' }, obs: 'Serviço inativo; carta ainda publicada.' },
  { id: 7, carta: { codigo: 'CS-058', nome: 'Denúncia de obra irregular' }, servico: { nome: 'Denúncia de obra irregular', ativo: true }, fluxo: { nome: 'Fluxo — Fiscalização de obras' }, status: { tom: 'ok', rotulo: 'OK' }, obs: '' },
  { id: 8, carta: null, servico: null, fluxo: { nome: 'Fluxo — Ouvidoria (legado)' }, status: { tom: 'aviso', rotulo: 'Fluxo órfão' }, obs: 'Fluxo sem nenhum serviço apontando para ele.' },
];

export const REGRAS_STATUS = [
  { id: 'r1', status: 'OK', tom: 'ok', condicoes: [{ coluna: 'Carta', valor: 'Selecionada' }, { coluna: 'Fluxo', valor: 'Sim' }] },
  { id: 'r2', status: 'Sem carta', tom: 'erro', condicoes: [{ coluna: 'Carta', valor: 'Não' }, { coluna: 'Serviço ativo', valor: 'Sim' }] },
  { id: 'r3', status: 'Sem fluxo', tom: 'aviso', condicoes: [{ coluna: 'Fluxo', valor: 'Não' }] },
  { id: 'r4', status: 'Carta sem serviço', tom: 'roxo', condicoes: [{ coluna: 'Serviço', valor: 'Não' }] },
];

export const COLUNAS_REGRA = ['Carta', 'Serviço', 'Serviço ativo', 'Fluxo', 'Categoria do portal', 'Área executora'];
