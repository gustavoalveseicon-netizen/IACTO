# Organização de Tarefas

Aba do menu lateral com um quadro Kanban no estilo Trello: quadros pessoais ou compartilhados, etapas, tarefas, prazos, prioridades, responsáveis, comentários, anexos, histórico e notificações.

> **Demonstração**: o login é de teste (`src/app/autenticacao`: Gustavo Barreto e Isis Almeida) e não há servidor. Os dados ficam no `localStorage` do navegador, então os dois usuários, em abas diferentes, compartilham quadros: ao adicionar "Isis Almeida" (por nome, e-mail ou usuário) o quadro aparece na conta dela. Outras pessoas continuam sendo nomes simulados; o seletor **"Atuar como (teste)"**, no cabeçalho do quadro, troca quem está agindo para testar permissões e notificações. Abas abertas do mesmo navegador se atualizam entre si.

## Onde está cada coisa

| Pasta / arquivo | O que é |
| --- | --- |
| `pages/OrganizacaoTarefasPage.jsx` | Página da aba: decide entre a tela inicial e a tela de um quadro. |
| `pages/QuadroPage.jsx` | Tela de um quadro: cabeçalho, filtros e a visão escolhida (Kanban, Lista ou Calendário). |
| `hooks/useOrganizacaoTarefas.js` | Estado do módulo: carrega, aplica ações, salva e acompanha outras abas. |
| `services/armazenamento.js` | Guarda e lê os dados (`localStorage`). **Único arquivo a trocar** para usar um banco de dados. |
| `lib/modelo.js` | Constantes (etapas padrão, prioridades, perfis, limites) e fábricas dos dados. |
| `lib/permissoes.js` | Quem pode o quê: Proprietário (controle total), Editor (cria e edita tarefas), Visualizador (somente leitura). |
| `lib/reducer.js` | Todas as mudanças de dados (ações), com checagem de permissão e registro no histórico. |
| `lib/consultas.js` | Leituras: filtros, prazos, pendências, atividades, notificações, calendário. |
| `components/inicio/` | Tela inicial: apresentação, lista de quadros, pendências/atividades e criação de quadro. |
| `components/quadro/` | Cabeçalho, filtros, compartilhamento, histórico e notificações do quadro. |
| `components/kanban/` | Colunas, cartões e arrastar e soltar. |
| `components/tarefa/` | Janela da tarefa: descrição, subtarefas, checklists, comentários, anexos e histórico. |
| `components/lista/`, `components/calendario/` | As outras duas formas de ver as tarefas. |
| `components/DialogoBase.jsx`, `Avatar.jsx` | Peças compartilhadas (janela modal e avatares). |
| `styles/` | Um CSS por área; todas as classes começam com `ot-`. |

Testes: `tests/organizacao-tarefas*.test.js` (lógica pura).

## Regras principais

- Etapas padrão: A fazer, Em andamento, Em validação, Concluído. A **última etapa é sempre a de conclusão**.
- Quadro **pessoal** é só do criador; **compartilhado** aceita outros participantes (por nome, e-mail ou usuário). Um quadro só volta a ser pessoal sem outros participantes.
- Anexos: até 5 por tarefa e 400 KB cada, guardados no próprio navegador.
- A criação oferece modelos de etapas, edição inicial das etapas, cor, ícone e visão inicial. A última etapa continua representando a conclusão.
- Os recursos escolhidos determinam as seções exibidas nos detalhes da tarefa; não apagam dados. Etiquetas são textos locais, com até 20 por tarefa.
- A lista de quadros apresenta indicadores de quadros ativos, pesquisa, filtros e favoritos individuais por usuário. Só o proprietário pode arquivar ou restaurar; o arquivamento mantém tarefas e deixa o quadro em somente leitura, fora das pendências e dos indicadores de ativos.
- No Kanban, **Adicionar cartão** abre uma janela com título, descrição, responsável, etapa, prioridade, prazo, etiquetas, estimativa e dependências. Estimativa e dependências são informativas e não impedem a conclusão. Anexos, checklists, subtarefas e comentários são adicionados nos detalhes após a criação, quando habilitados. Não há recorrência nem notificações externas.
- Notificações: o que **outras** pessoas fizeram e diz respeito a quem agiu (atribuições, mudanças de acesso, alterações nas tarefas dele).
- **Convites**: ao adicionar uma pessoa que tem conta no IACTO (Gustavo Barreto, Isis Almeida), ela recebe um convite em "Convites para quadros" (tela inicial) e só vê o quadro depois de **Aceitar**; **Recusar** a remove do quadro. O dono é avisado nos dois casos. Pessoas simuladas (sem conta) entram direto. Código: `components/inicio/ConvitesQuadros.jsx`, ações `CONVITE_ACEITAR`/`CONVITE_RECUSAR` em `lib/reducer.js`, `convitesDoUsuario` em `lib/consultas.js`.
- Tela inicial: título, **Criar Quadro**, **Quadros** e o card **Tarefas atribuídas a mim**; em **Saber mais** (logo abaixo) ficam os **Convites** e a lista completa de **Tarefas atribuídas a mim**. (As *Atividades recentes* agora ficam na aba Administração.)
- **Quadros** (botão da tela inicial) abre outra tela: o **chat da Ísis** em cima e a lista de todos os quadros embaixo. A seta volta para o início; ao voltar de um quadro aberto, você cai de novo nessa tela.
- **Quadro em tela cheia**: ao abrir um quadro, o menu lateral e a barra superior somem; a seta devolve a tela normal. Novos quadros abrem na visão escolhida; quadros anteriores continuam abrindo na Ísis. Também há Kanban, Lista, Calendário, Timeline de prazos e Tabela (a mesma tabela ordenável da Lista). A Timeline mostra vencimentos, não durações.
- **Ísis** (`lib/isis.js`, `components/isis/`): demonstração sem IA real. Entende perguntas como "quais são minhas demandas?", "o que está atrasado?", "o que vence hoje?", prioridades, convites, resumo e carga por pessoa, e responde só com os dados do navegador. Para ligar uma IA de verdade, troque a função `responder` passada ao `ChatIsis`.

## Para virar produto

1. Trocar `services/armazenamento.js` por chamadas a um servidor com banco de dados.
2. Trocar o login de teste (`src/app/autenticacao`) pela conta autenticada do IACTO e buscar participantes reais.
3. Remover o seletor "Atuar como" (`components/quadro/CabecalhoQuadro.jsx`).
4. Fazer o servidor repetir as checagens de `lib/permissoes.js`.
