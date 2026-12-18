# Modo escuro · Automação

Estilos escuros da lista de ferramentas de Automação e da tela Verificação de OS duplicada. Toda regra começa com `.app[data-tema="escuro"]`, então o modo claro não muda. As cores vêm de `src/app/tema/estilos/variaveis.css`.

| Arquivo | O que é |
| --- | --- |
| `escuro.css` | Visual escuro da tela, em seções (veja abaixo). Já é importado por `src/app/tema/estilos/tema-escuro.css`. |

## Seções de `escuro.css`

| Seção | O que cobre |
| --- | --- |
| Lista de ferramentas | Link "Voltar" (`automacao-voltar`). O cabeçalho e os cartões vêm de `src/features/Modulos/components/tema-escuro/categoria.css`. |
| Verificação de OS duplicada: formulário | Status, datas de abertura (`duplicadas-status`, `duplicadas-periodo`) e a caixa de campos para comparar (`duplicadas-campos`). |
| Verificação de OS duplicada: indicadores | Os quatro cartões do resultado (`duplicadas-indicador--*`), recoloridos pelas variáveis `--indicador-*`. |
| Verificação de OS duplicada: grupos | Grupos de OSs repetidas (`duplicadas-grupo`) e o selo de status (`duplicadas-status-badge`). |

## Observação

Caixas, login, botões, avisos, lista de serviços e tabelas dessa tela usam as classes `aos-*`, estilizadas em `src/features/Modulos/monitoracao-saude-ambiente/acompanhamento-os/tema-escuro/escuro.css`.
