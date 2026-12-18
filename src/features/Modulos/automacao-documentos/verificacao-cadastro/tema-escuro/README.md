# Modo escuro · Verificação de Cadastro

Estilos escuros desta tela (Automação & Documentos → Verificação de Cadastro, inclusive o Desligamento). Toda regra começa com `.app[data-tema="escuro"]`, então o modo claro não muda. As cores vêm de `src/app/tema/estilos/variaveis.css`.

| Arquivo | O que é |
| --- | --- |
| `escuro.css` | Entrada: só importa os arquivos abaixo (já é importado por `app/tema/estilos/tema-escuro.css`). |
| `formulario.css` | Localizar cadastro, campos, tipos de pesquisa, seleção de ambientes e painel de acessos (recolhível). |
| `execucao.css` | Indicadores, cartões de ambiente (recolhíveis), badges de estado, tabela por cliente, pessoa/estruturas e credencial alternativa. |
| `resultado.css` | "Resultado final" e o popup "Resultado da verificação" (cabeçalho, corpo, rodapé e botão X). |
| `desligamento.css` | O que é só do Desligamento (nome localizado e revisão dos ambientes). |

As classes `aos-*` (caixas, botões, avisos, cabeçalho) são estilizadas em `monitoracao-saude-ambiente/acompanhamento-os/tema-escuro/`.
