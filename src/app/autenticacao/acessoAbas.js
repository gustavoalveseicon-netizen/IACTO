import { categories, homeItem, monitoringCategory, tarefasItem } from '../navigation.js';

// ACESSO ÀS ABAS · quais abas do menu lateral cada usuário enxerga e pode abrir.
// A lista vem do campo `abas` do usuário (usuariosTeste.js); sem o campo, todas as abas são liberadas.
const TODAS_AS_ABAS = [homeItem, ...categories, tarefasItem];
const MODULOS_POR_PAGINA = {
  Operação: 'operacao',
  'Painel de Acompanhamento': 'painel',
  'Ações em Lote': 'lote',
  'Acompanhamento de OSs': 'oss',
  Auditoria: 'auditoria',
  'QA do fluxo': 'auditoria',
  'Implantação IA': 'implantacao',
  Monitoração: 'monitoracao',
  'Monitoração de API': 'api',
  'Saúde do Ambiente': 'saude',
  Automação: 'automacao',
  'Coleta de Dados': 'coleta',
  'Inteligência Organizacional': 'inteligencia',
  'Verificação de Cadastro': 'verificacao',
  'Verificação de OS duplicada': 'automacao',
  'Exclusão de Fluxo em lote': 'automacao',
};
const MODULOS_POR_CATEGORIA = {
  Solicitações: ['operacao', 'painel', 'lote'],
  'Qualidade & Configuração': ['auditoria', 'implantacao'],
  [monitoringCategory]: ['monitoracao', 'api', 'saude', 'oss'],
  'Automação & Documentos': ['automacao', 'coleta', 'inteligencia', 'verificacao'],
};

export const abasDoUsuario = (usuario) => TODAS_AS_ABAS.filter((aba) => !usuario?.abas || usuario.abas.includes(aba.label));

export function podeAbrir(usuario, label) {
  if (label === 'Administração') return Boolean(usuario?.admin);
  if (Array.isArray(usuario?.modulos)) {
    const modulo = MODULOS_POR_PAGINA[label];
    if (modulo) return usuario.modulos.includes(modulo);
    const modulosDaCategoria = MODULOS_POR_CATEGORIA[label];
    if (modulosDaCategoria) return modulosDaCategoria.some((id) => usuario.modulos.includes(id));
    return abasDoUsuario(usuario).some((aba) => aba.label === label);
  }
  const ehAba = TODAS_AS_ABAS.some((aba) => aba.label === label);
  return !ehAba || abasDoUsuario(usuario).some((aba) => aba.label === label);
}

export function paginaInicialDoUsuario(usuario) {
  if (usuario?.modulos?.length === 1 && usuario.modulos[0] === 'auditoria') {
    return { current: 'Auditoria', parentCategory: 'Qualidade & Configuração' };
  }
  return { current: abasDoUsuario(usuario)[0]?.label || 'Home', parentCategory: null };
}
