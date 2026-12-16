import { normalizarTexto as normalizar } from './consulta.js';

// O menu do catálogo (Catalogo/CarregarMenuFiltro) vem como árvore plana:
// `tipo: 0` é pasta, `tipo: 1` é serviço abrível. A Operação usa o mesmo critério
// e nenhuma flag do nó exclui serviço — só a falta de `codCatalogo`, que impede abrir.

// O ACTO devolve o menu em `data.menu` ou `valor.menu` conforme o ambiente.
export function extrairMenu(dados) {
  const menu = dados && (
    (dados.data && dados.data.menu) ||
    (dados.valor && dados.valor.menu) ||
    dados.menu
  );
  if (!Array.isArray(menu)) throw new Error('O ACTO não devolveu a lista de serviços deste cliente.');
  return menu;
}

export function normalizarServicos(menu) {
  const pastas = new Map(menu.filter(i => Number(i.tipo) === 0).map(i => [i.id, i.label]));
  return menu
    .filter(i => Number(i.tipo) === 1 && i.codCatalogo)
    .map(i => ({
      codCatalogo: i.codCatalogo,
      nome: String(i.label || ''),
      descricao: i.description && i.description !== i.label ? String(i.description) : '',
      grupo: String(pastas.get(i.parentId) || '')
    }))
    .sort((a, b) =>
      a.grupo.localeCompare(b.grupo, 'pt-BR', { sensitivity: 'base' }) ||
      a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));
}

// Pesquisa por nome, pasta, descrição ou código, sem diferenciar acento nem caixa.
export function filtrarServicos(servicos, termo) {
  const busca = normalizar(String(termo || '').trim());
  if (!busca) return servicos;
  return servicos.filter(s =>
    normalizar(s.nome).includes(busca) ||
    normalizar(s.grupo).includes(busca) ||
    normalizar(s.descricao).includes(busca) ||
    String(s.codCatalogo).includes(busca));
}
