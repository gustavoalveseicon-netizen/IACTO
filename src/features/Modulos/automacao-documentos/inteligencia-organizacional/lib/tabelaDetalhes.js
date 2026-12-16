// Filtro, ordenação e paginação das tabelas da Tela 2 (puro).
import { normalizarTexto } from './arvoreDetalhes.js';

export const TAMANHOS_PAGINA = [5, 10, 25];

export function filtrarLinhas(linhas, termo, campos) {
  const busca = normalizarTexto(termo);
  if (!busca) return linhas;
  return linhas.filter(linha => campos.some(campo => normalizarTexto(linha[campo]).includes(busca)));
}

export function ordenarLinhas(linhas, campo, sentido) {
  if (!campo) return linhas;
  const fator = sentido === 'desc' ? -1 : 1;
  return [...linhas].sort((a, b) =>
    fator * String(a[campo] ?? '').localeCompare(String(b[campo] ?? ''), 'pt-BR', { sensitivity: 'base', numeric: true }));
}

export function paginarLinhas(linhas, pagina, tamanho) {
  const total = linhas.length;
  const paginas = Math.max(1, Math.ceil(total / tamanho));
  const atual = Math.min(Math.max(1, pagina), paginas);
  const inicio = (atual - 1) * tamanho;
  const itens = linhas.slice(inicio, inicio + tamanho);
  return { itens, total, pagina: atual, paginas, de: total ? inicio + 1 : 0, ate: inicio + itens.length };
}

export function textoRodape({ total, de, ate }) {
  return total ? `Mostrando de ${de} até ${ate} de ${total} registro${total === 1 ? '' : 's'}` : 'Nenhum registro';
}

// Números de página exibidos: até 5, em janela em torno da atual.
export function janelaDePaginas(atual, paginas, largura = 5) {
  const inicio = Math.max(1, Math.min(atual - Math.floor(largura / 2), paginas - largura + 1));
  const fim = Math.min(paginas, inicio + largura - 1);
  return Array.from({ length: fim - inicio + 1 }, (_, i) => inicio + i);
}
