# Modo escuro · Acompanhamento de OSs

Estilos escuros das classes `aos-*` (arquivo claro: `../styles/acompanhamento.css`). Elas aparecem no Acompanhamento de OSs, na Verificação de OS duplicada e também em Verificação de Cadastro e Inteligência Organizacional (caixas, login, botões e avisos). Toda regra começa com `.app[data-tema="escuro"]`, então o modo claro não muda. As cores vêm de `src/app/tema/estilos/variaveis.css`.

| Arquivo | O que é |
| --- | --- |
| `escuro.css` | Todo o visual escuro da tela, em seções (veja abaixo). Já é importado por `src/app/tema/estilos/tema-escuro.css`. |

## Seções de `escuro.css`

| Seção | O que cobre |
| --- | --- |
| Base, "voltar" e cabeçalho | Texto, títulos, link "Voltar" e o cabeçalho azul-marinho com ícone ciano (`aos-heading`). |
| Caixas e estados vazios | `aos-box` (superfície escura), textos de apoio (`aos-muted`, `aos-count`) e gráfico vazio. |
| Login e campos | Inputs, selects e a busca (`aos-search`) escuros, com `color-scheme: dark`, foco ciano e estado desabilitado. |
| Botões | `aos-primary` (ciano-petróleo), `aos-secondary` (superfície) e botões desabilitados. |
| Avisos | `aos-error` (vermelho), `aos-warning` (laranja) e `aos-info` (azul). |
| Cliente e serviço | Lista de clientes/serviços e caixas de marcar (`aos-service-option`), com hover e item marcado. |
| Abas | `aos-tabs`: aba ativa em ciano. |
| Painel | Título, "ao vivo" e os cinco indicadores (`aos-metric`). |
| Filtros, gráfico e etapas | Botões de etapa, legenda, linhas/pontos do gráfico SVG (cores trocadas por CSS) e lista de etapas. |
| Tabela de OSs e paginação | `aos-records-table` (cabeçalho, linhas, hover) e `aos-pagination`. |

## Observação

As cores das linhas do gráfico e das bolinhas da legenda vêm do JSX (`PainelAcompanhamento.jsx`). O CSS as troca por atributo/posição; se as cores ou a ordem das séries mudarem no JSX, atualize a seção do gráfico.
