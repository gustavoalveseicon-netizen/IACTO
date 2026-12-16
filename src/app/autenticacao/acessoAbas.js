import { categories, homeItem, tarefasItem } from '../navigation.js';

// ACESSO ÀS ABAS · quais abas do menu lateral cada usuário enxerga e pode abrir.
// A lista vem do campo `abas` do usuário (usuariosTeste.js); sem o campo, todas as abas são liberadas.
const TODAS_AS_ABAS = [homeItem, ...categories, tarefasItem];

export const abasDoUsuario = (usuario) => TODAS_AS_ABAS.filter((aba) => !usuario?.abas || usuario.abas.includes(aba.label));

// Só as abas do menu são controladas; qualquer outra tela (páginas internas de um módulo, avisos) segue livre.
export function podeAbrir(usuario, label) {
  const ehAba = TODAS_AS_ABAS.some((aba) => aba.label === label);
  return !ehAba || abasDoUsuario(usuario).some((aba) => aba.label === label);
}
