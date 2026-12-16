// Funções puras da árvore de estruturas da Tela 2 (testáveis no Node).

export function normalizarTexto(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function contarNos(no) {
  return 1 + no.filhos.reduce((soma, filho) => soma + contarNos(filho), 0);
}

export function acharNo(no, id) {
  if (!no) return null;
  if (no.id === id) return no;
  for (const filho of no.filhos) {
    const achado = acharNo(filho, id);
    if (achado) return achado;
  }
  return null;
}

// Ids das estruturas que têm subordinadas (as únicas que expandem e recolhem).
export function idsComFilhos(no, saida = []) {
  if (no.filhos.length) saida.push(no.id);
  no.filhos.forEach(filho => idsComFilhos(filho, saida));
  return saida;
}

// Caminho da raiz até a estrutura, como lista de nomes.
export function caminhoAte(no, id, trilha = []) {
  const atual = [...trilha, no.nome];
  if (no.id === id) return atual;
  for (const filho of no.filhos) {
    const achado = caminhoAte(filho, id, atual);
    if (achado) return achado;
  }
  return null;
}

// Ids das superiores de uma estrutura (para abrir o caminho até ela numa árvore recolhida).
export function idsAntecessores(no, id, trilha = []) {
  if (no.id === id) return trilha;
  for (const filho of no.filhos) {
    const achado = idsAntecessores(filho, id, [...trilha, no.id]);
    if (achado) return achado;
  }
  return null;
}

// Todos os ids da árvore (usado para saber o que ainda existe depois de uma releitura).
export function todosIds(no, saida = new Set()) {
  saida.add(no.id);
  no.filhos.forEach(filho => todosIds(filho, saida));
  return saida;
}

// Pesquisa: ids visíveis = estruturas cujo nome contém o termo + suas superiores.
// Sem termo devolve null (tudo visível, respeitando o expandir/recolher).
export function idsVisiveis(raiz, termo) {
  const busca = normalizarTexto(termo);
  if (!busca) return null;
  const visiveis = new Set();
  const visitar = no => {
    let achou = normalizarTexto(no.nome).includes(busca);
    for (const filho of no.filhos) if (visitar(filho)) achou = true;
    if (achou) visiveis.add(no.id);
    return achou;
  };
  visitar(raiz);
  return visiveis;
}

// Estado da árvore depois de uma releitura (pós-gravação): mantém o que estava aberto, abre `expandir`
// e escolhe a estrutura selecionada. Sem `id`, a já selecionada continua enquanto existir; só se sumiu
// (foi excluída) vale `reserva` (a superior) e, por último, a raiz.
export function reconciliarArvore(raiz, { expandidos, selecionado, id, reserva, expandir = [] }) {
  const existentes = todosIds(raiz);
  const abertos = new Set([...expandidos].filter(antigo => existentes.has(antigo)));
  expandir.filter(alvo => existentes.has(alvo)).forEach(alvo => abertos.add(alvo));
  const escolhido = [id, selecionado, reserva, raiz.id].find(candidato => candidato != null && candidato !== '' && existentes.has(candidato));
  (idsAntecessores(raiz, escolhido) || []).forEach(antecessor => abertos.add(antecessor));
  return { expandidos: abertos, selecionado: escolhido };
}
