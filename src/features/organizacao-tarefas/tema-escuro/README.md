# Modo escuro · Organização de Tarefas

Estilos escuros da aba **Organização de Tarefas**. Cada arquivo daqui espelha um arquivo claro de `../styles/`. Nenhum CSS claro nem `.jsx` precisa mudar.

## Onde está cada coisa

| Arquivo | O que é |
| --- | --- |
| `escuro.css` | Entrada: só importa os arquivos abaixo (já é importado por `src/app/tema/estilos/tema-escuro.css`). |
| `base.css` | Troca as variáveis `--ot-...` do módulo pela paleta escura e cobre botões, campos, avisos (`.ot-aviso`, `.ot-erro`, `.ot-aviso-demo`, `.ot-aviso-ok`), chips de prioridade e prazo, avatares e janelas `<dialog>` (fundo, cabeçalho, corpo, rodapé). |
| `pagina.css` | Cabeçalho do quadro, abas Kanban / Lista / Calendário e seletor "Atuar como". |
| `inicio.css` | Tela inicial: apresentação (com a ilustração recolorida), cartões de quadro, pendências, atividades e janela "Criar quadro". |
| `kanban.css` | Colunas, cartões arrastáveis, indicador de soltura e menu flutuante. |
| `tarefa.css` | Janela da tarefa: título, painel lateral, subtarefas, checklists, progresso, anexos e comentários. |
| `lista.css` | Visão em lista (tabela e cartões no celular). |
| `calendario.css` | Visão em calendário: dias, hoje, fora do mês e tarefas por prioridade. |
| `filtros.css` | Barra de filtros e busca. |
| `notificacoes.css` | Sino de notificações e seu painel. |
| `historico.css` | Janela de histórico do quadro. |
| `compartilhar.css` | Compartilhar: tipo do quadro, participantes, formulário de pessoas e permissões. |

## Como funciona

1. Toda regra começa com `.app[data-tema="escuro"]`, então o modo claro nunca muda.
2. As cores vêm de `src/app/tema/estilos/variaveis.css` (`--t-superficie`, `--t-borda`, `--t-texto`, `--t-ciano` etc.). Para mudar um tom, altere lá.
3. Cores que o `.jsx` define (cor do quadro, fundo dos avatares) continuam valendo: não são sobrescritas.
4. Campos e janelas usam `color-scheme: dark` para que seletores, datas e barras de rolagem fiquem escuros.
