# Skills e agentes da Ísis

Conhecimento operacional da Ísis (assistente do módulo Implantação IA), em
Markdown com frontmatter. O hub (`Monitoração de API/isisstore.js`) lê esta
pasta no boot como **seed**, copia para `/app/data/isis/` (cópia **viva**, a que
é servida) e expõe:

| Rota | Quem | O quê |
|---|---|---|
| `GET /api/siga/isis/cardapio` | logado no módulo | nome + título + descrição + gatilhos de cada skill/agente (ETag) |
| `GET /api/siga/isis/skills/:nome` | logado no módulo | corpo completo da skill |
| `GET /api/siga/isis/agentes/:nome` | logado no módulo | corpo completo do agente |
| `GET /api/siga/isis/acoes` | logado no módulo | `acoes.json` |
| `PUT /api/siga/isis/{skills,agentes}/:nome` | **admin** | grava na cópia viva (`{"texto": "<markdown>"}`) |
| `DELETE …/:nome` | **admin** | remove da viva (seed volta no próximo boot) |
| `POST /api/siga/isis/propostas` | logado no módulo | **modo aprendizado**: propõe uma skill (`{"nome","texto"}`); admin publica direto, os demais entram na fila |
| `GET /api/siga/isis/propostas` | **admin** | fila de propostas (autor, título, texto) |
| `POST …/propostas/:nome/aprovar` · `DELETE …/propostas/:nome` | **admin** | publica na viva / recusa |

Duas telas usam essas rotas, ambas **só para administrador**:

- **Skills da Ísis** (`/isis` → `Implantação IA/isis-skills.html`, link na
  topbar da landing ao lado de "Administração"): o editor dedicado. Lista
  skills, agentes e propostas pendentes numa coluna com filtro; abre o
  Markdown num editor com cabeçalho interpretado ao vivo, conferência das
  regras do servidor (nome, tamanhos, `versao`, ações/consultas/skills que
  existem) e o catálogo de `acoes.json` clicável para inserir em `acoes:`.
  Salva com PUT, exclui com confirmação, aprova ou recusa propostas. A rota
  da página passa por `requireSigaSession` + `requireSigaAdmin` — usuário
  comum recebe 403 mesmo com o link na mão.
- **Administração → Skills e agentes da Ísis** (`public/admin.html`): a
  versão compacta, em tabela e modal, para quem já está no painel admin.

O front (`index.html`, funções `copCarregarCardapio`, `copBlocoSkills`,
`copCatalogoDoc`) põe só o **cardápio** no prompt. O corpo entra na conversa
quando a Ísis pede `{"consulta":"skill","nome":"..."}`. A Ísis opera **sempre
no papel completo** (todas as skills; a combo "Papel" fica oculta). Um
**agente** é lido só como roteiro, por `{"consulta":"agente","nome":"..."}` —
não recorta o cardápio.

### Modo aprendizado (botão "🎓 Ensinar" no painel da Ísis)

O usuário liga a gravação, faz a tarefa na tela e desliga. O front anota só o
**rastro** — botão clicado, campo preenchido (sem senha/token), método+rota+status
das chamadas de escrita ao ACTO e ações que a própria Ísis executou — e pede ao
modelo que escreva a skill no formato desta pasta, usando o catálogo de ações.
O texto é revisável antes de enviar. Quem é admin publica na hora; os demais
enviam para a fila de propostas — visível em **Skills da Ísis** (`/isis`) e em
**Administração → Propostas do modo aprendizado** —, onde o admin lê,
edita, aprova ou recusa. Propostas ficam em `/app/data/isis/propostas/` (teto 30)
e nunca entram no prompt antes da aprovação.

## Regras

- **Skill orienta, não concede poder.** Só pode citar `acoes`/`consultas` que
  existam em `acoes.json` — o servidor recusa o resto. Quem executa continua
  sendo a whitelist `COP_ACOES` do front. Escopo, conduta e confirmação de ação
  destrutiva ficam no prompt base, fora daqui.
- **A Ísis não exclui formulário nem fluxo.** Cerca em camadas (IIAA-0002):
  o prompt base (`COP_ACOES_DOC_CABECA`) e as skills dizem isso; no front,
  tudo o que roda dentro de `iaComOrigem` (ações da Ísis, "Criar fluxo novo",
  "Alterar este fluxo") sai com `X-SIGA-Origem: ia` e as rotas de
  `IA_CERCA_ROTAS` são recusadas antes de sair; clique em "excluir
  formulário/fluxo/etapa" é recusado mesmo confirmado; e o
  `/api/acto/forward` responde 403 para exclusão marcada como da IA. Skill
  nova não deve ensinar o contrário.
- **Uma skill por ação.** Nova ação em `COP_ACOES`? Mesmo commit: entrada em
  `acoes.json`, skill nova aqui e a linha correspondente em
  `COP_ACOES_DOC_ESPECIFICAS` (fallback quando o cardápio não carrega).
- **Tamanhos**: skill ≤ 8 KB, agente ≤ 4 KB, `descricao` ≤ 220 chars (é a linha
  do cardápio), `titulo` ≤ 80. Sem HTML ativo.
- **Versão**: o seed só substitui a cópia viva quando `versao` subir. Mudou o
  texto? Suba `versao`, senão produção continua com o antigo.
- Nome do arquivo = `nome` do frontmatter: `^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$`.

## Formato

```markdown
---
nome: minha-skill
tipo: skill                 # ou agente
titulo: Até 80 caracteres
descricao: Uma linha, até 220 caracteres — é o que a Ísis vê no cardápio.
gatilhos: [frase típica 1, frase típica 2]
acoes: [nome_da_acao]       # de acoes.json
consultas: [etapas_do_fluxo]
formatos: [campos]          # campos | plano | mensagem, quando a skill responde por formato
pre_requisitos: [fluxo_aberto]
skills: [a, b]              # só em agente: skills permitidas
versao: 1
---
## Quando usar
## Antes de agir (consultas)
## Ação (formato exato)
## O que acontece na tela
## Erros comuns
## Exemplo pedido → resposta
```

Teste: `Monitoração de API/t_isis_store.js` (valida também todo o seed desta pasta).
