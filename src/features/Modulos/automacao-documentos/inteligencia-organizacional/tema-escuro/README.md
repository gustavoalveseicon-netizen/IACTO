# Modo escuro · Inteligência Organizacional

Estilos escuros do módulo (Automação & Documentos → Inteligência Organizacional). Toda regra começa com `.app[data-tema="escuro"]` e usa as variáveis `--t-...` de `src/app/tema/estilos/variaveis.css`; o modo claro não é alterado.

| Arquivo | O que é |
| --- | --- |
| `escuro.css` | Entrada: só importa os arquivos abaixo (já importado por `app/tema/estilos/tema-escuro.css`). |
| `base.css` | Cores de estado do módulo (aviso, erro, sucesso, informação) e campos de formulário escuros. |
| `estruturas.css` | Lista de estruturas, indicadores, tabelas, pesquisa de vínculos e janela de caminhos. |
| `detalhes.css` | Editar estrutura: árvore, dados, abas, tabelas, janelas, ferramentas adicionais e filtro de exportação. |
| `exportacao.css` | Janela de exportação: seleção, "Mapeando dados" e download. |
| `isis.css` | Chat da Ísis no painel lateral. |
| `reportar-problema.css` | Painel lateral "Reportar problema". |

As classes `.aos-*` (login, botões e avisos do frame) são estilizadas em `acompanhamento-os/tema-escuro/`.
