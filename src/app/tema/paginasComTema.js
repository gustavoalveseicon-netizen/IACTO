// Regras do tema: ONDE o modo escuro vale.
// O modo escuro vale em TODAS as telas do IACTO (Home, todas as abas do menu e as telas dentro dos módulos).
// Se uma tela nova ainda não tiver o visual escuro pronto, liste o nome dela em `PAGINAS_SEM_TEMA_ESCURO`
// (o mesmo texto usado em `navigate(...)` no App.jsx): nela o tema fica claro e o botão do tema some.

export const TEMA_CLARO = 'claro';
export const TEMA_ESCURO = 'escuro';

// Telas que ainda ficam sempre no tema claro.
export const PAGINAS_SEM_TEMA_ESCURO = [];

export const paginaTemTema = (pagina) => !PAGINAS_SEM_TEMA_ESCURO.includes(pagina);

// Tema realmente aplicado: a escolha da pessoa vale em todas as telas liberadas.
export const temaAplicadoNaPagina = (tema, pagina) => (tema === TEMA_ESCURO && paginaTemTema(pagina) ? TEMA_ESCURO : TEMA_CLARO);
