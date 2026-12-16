# Tema (modo escuro)

Pasta que reúne **tudo** do modo escuro. Nenhum outro arquivo do projeto precisa ser editado para mexer nele.

## Onde está cada coisa

| Arquivo | O que é |
| --- | --- |
| `TemaProvider.jsx` | Guarda a escolha da pessoa (claro ou escuro) e a lembra neste navegador (`localStorage`, chave `iacto.tema`). Só a palavra "claro" ou "escuro" é salva. Expõe `useTema()`. |
| `BotaoTema.jsx` | O botão do tema na barra superior: só um ícone pequeno e discreto (lua no claro, sol no escuro). |
| `imagens/onda-menu.svg` | A onda azul do rodapé do menu lateral no modo escuro. |
| `paginasComTema.js` | **Onde o modo escuro vale.** Hoje só a `Home`. Também decide qual tema é aplicado em cada tela. |
| `estilos/tema-escuro.css` | Entrada dos estilos: apenas importa os arquivos abaixo. |
| `estilos/botao.css` | Visual do botão do tema (pequeno, nos dois modos). |
| `estilos/variaveis.css` | **Paleta de cores** do modo escuro. Para mudar um tom, altere só aqui. |
| `estilos/estrutura.css` | Menu lateral (inclui a onda azul no lugar do cartão de ajuda), barra superior, fundo e botões de ícone. |
| `estilos/home.css` | Conteúdo da Home: boas-vindas, módulos, painéis e rodapé. |
| `estilos/dialogos.css` | Janelas: favoritos e avisos das abas laterais "!" e "?". |

## Como funciona

1. `src/main.jsx` envolve o app com `TemaProvider` e importa `estilos/tema-escuro.css`.
2. `src/app/App.jsx` calcula o tema da tela atual com `temaAplicadoNaPagina(tema, pagina)` e o coloca em `data-tema` no elemento `.app`.
3. Toda regra escura começa com `.app[data-tema="escuro"]`, então o modo claro nunca é alterado.
4. O botão aparece na barra superior apenas nas telas listadas em `paginasComTema.js`.

## Como liberar o modo escuro em outra tela

1. Acrescente o nome da tela em `PAGINAS_COM_TEMA_ESCURO` (`paginasComTema.js`), igual ao usado em `navigate(...)` no `App.jsx`.
2. Crie `estilos/<tela>.css` com as regras escuras dela (use as variáveis `--t-...`) e importe em `estilos/tema-escuro.css`.
3. Confira a tela nos dois modos.
