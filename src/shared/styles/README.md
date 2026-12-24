# Estilos compartilhados · cartões das categorias

Estilos escuros **compartilhados** por todas as abas que mostram cartões de módulos (`CategoriaModulos.jsx`):
Solicitações, Qualidade & Configuração, Monitoração & Saúde do Ambiente, Automação & Documentos e Referência.
Cada aba só acrescenta o que é dela na sua própria pasta `tema-escuro/`.

| Arquivo | O que é |
| --- | --- |
| `categoria.css` | Cabeçalho da categoria (com a ilustração), título da seção, contador, cartões dos módulos (uma cor de destaque por cartão: azul, verde, laranja, roxo, rosa, verde-água) e o aviso do rodapé. |

As cores vêm de `src/app/tema/estilos/variaveis.css`. Toda regra começa com `.app[data-tema="escuro"]`, então o tema claro nunca muda.
