// Regras do tema: ONDE o modo escuro vale.
// Por enquanto o modo escuro funciona apenas na Home. Para liberar outra tela no futuro,
// basta incluir o nome dela (o mesmo texto usado em `navigate(...)` no App.jsx) na lista abaixo
// e escrever os estilos escuros dessa tela em `estilos/`.

export const TEMA_CLARO = 'claro';
export const TEMA_ESCURO = 'escuro';

// Telas que aceitam o modo escuro.
export const PAGINAS_COM_TEMA_ESCURO = ['Home'];

export const paginaTemTema = (pagina) => PAGINAS_COM_TEMA_ESCURO.includes(pagina);

// Tema realmente aplicado: a escolha da pessoa só vale nas telas liberadas; nas demais fica claro.
export const temaAplicadoNaPagina = (tema, pagina) => (tema === TEMA_ESCURO && paginaTemTema(pagina) ? TEMA_ESCURO : TEMA_CLARO);
