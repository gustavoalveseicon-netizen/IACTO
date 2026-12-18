// Dados de exemplo (fixos) de Documentação e Processo. Nada vem do ACTO.

export const MODOS = [
  { id: 'catalogo', rotulo: 'Catálogo de Serviços' },
  { id: 'cartas', rotulo: 'Base de cadastro de Cartas de Serviço', nota: 'só serviços com carta' },
  { id: 'portal', rotulo: 'Categoria do portal' },
  { id: 'fluxos', rotulo: 'Lista de Fluxos' },
];

export const CATEGORIAS = [
  { id: 'urbanos', nome: 'Serviços Urbanos', subs: ['Iluminação pública', 'Limpeza urbana', 'Vias e calçadas'] },
  { id: 'ambiente', nome: 'Meio Ambiente', subs: ['Arborização', 'Fiscalização ambiental'] },
  { id: 'tributos', nome: 'Tributos e Licenças', subs: ['Alvarás', 'IPTU', 'ISS'] },
  { id: 'obras', nome: 'Obras e Infraestrutura', subs: ['Vistorias', 'Pavimentação'] },
];

export const SERVICOS = [
  { id: 's01', nome: 'Reparo de iluminação pública', n1: 'urbanos', n2: 'Iluminação pública', carta: true, fluxo: 'Fluxo — Iluminação pública', etapas: 6 },
  { id: 's02', nome: 'Coleta de entulho e grandes volumes', n1: 'urbanos', n2: 'Limpeza urbana', carta: true, fluxo: 'Fluxo — Coleta de entulho', etapas: 5 },
  { id: 's03', nome: 'Limpeza de bueiro e boca de lobo', n1: 'urbanos', n2: 'Limpeza urbana', carta: false, fluxo: 'Fluxo — Drenagem urbana', etapas: 4 },
  { id: 's04', nome: 'Conserto de calçada danificada', n1: 'urbanos', n2: 'Vias e calçadas', carta: true, fluxo: 'Fluxo — Calçadas', etapas: 7 },
  { id: 's05', nome: 'Poda e remoção de árvore', n1: 'ambiente', n2: 'Arborização', carta: true, fluxo: 'Fluxo — Poda de árvore', etapas: 8 },
  { id: 's06', nome: 'Denúncia de queimada ou desmatamento', n1: 'ambiente', n2: 'Fiscalização ambiental', carta: false, fluxo: 'Fluxo — Fiscalização ambiental', etapas: 6 },
  { id: 's07', nome: 'Alvará de funcionamento — 2ª via', n1: 'tributos', n2: 'Alvarás', carta: true, fluxo: 'Fluxo — Alvará', etapas: 9 },
  { id: 's08', nome: 'Segunda via de IPTU', n1: 'tributos', n2: 'IPTU', carta: true, fluxo: 'Fluxo — IPTU', etapas: 3 },
  { id: 's09', nome: 'Certidão negativa de débitos de ISS', n1: 'tributos', n2: 'ISS', carta: false, fluxo: 'Fluxo — Certidões', etapas: 4 },
  { id: 's10', nome: 'Vistoria de imóvel (Habite-se)', n1: 'obras', n2: 'Vistorias', carta: true, fluxo: 'Fluxo — Habite-se', etapas: 10 },
  { id: 's11', nome: 'Tapa-buraco em via pública', n1: 'obras', n2: 'Pavimentação', carta: false, fluxo: 'Fluxo — Tapa-buraco', etapas: 5 },
];
