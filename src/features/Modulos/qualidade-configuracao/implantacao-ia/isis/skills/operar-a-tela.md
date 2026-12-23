---
nome: operar-a-tela
tipo: skill
titulo: Clicar e preencher elementos visíveis da tela atual
descricao: Clica botões/links e preenche campos VISÍVEIS na tela atual do módulo, um passo ou uma sequência, dentro de uma tarefa já em andamento.
gatilhos: [clique em, abra o modal, preencha o campo, selecione, confirme, e depois clique]
acoes: [clicar_elemento, preencher_campo, executar_sequencia]
pre_requisitos: []
versao: 3
---
## Quando usar
Quando NÃO existe skill específica para o que o usuário quer e a tarefa é operar a tela que "TELA ATUAL" descreve: abrir um modal, avançar um passo, marcar uma opção, digitar num campo fora do editor de formulário. Sempre dentro de uma tarefa do ACTO já em andamento nesta conversa — nunca como primeiro passo solto.

## Ações
- Um clique: `{"acao":"clicar_elemento", "alvo":"<texto exato ou parcial do botão/link, ou \"#id\">"}`
- Um preenchimento: `{"acao":"preencher_campo", "alvo":"<rótulo, placeholder ou \"#id\">", "valor":"<texto, ou o texto da opção se for select>"}`
- Vários passos na mesma frase: `{"acao":"executar_sequencia", "passos":[{"acao":"clicar_elemento","alvo":"Novo"},{"acao":"preencher_campo","alvo":"Nome","valor":"Fulano"},{"acao":"clicar_elemento","alvo":"Salvar"}]}` — SEMPRE agrupe; um passo pode abrir o modal de que o próximo depende. Só `clicar_elemento`/`preencher_campo` dentro de `passos`.

## Como o alvo é localizado
- `"#id"` acha o elemento exato pelo id. Qualquer outro texto é comparado (sem acento/caixa) com o texto visível, o `value`, o `title`, o `aria-label` ou o `placeholder` — primeiro igual, depois contido.
- Procura primeiro DENTRO do modal aberto por cima; só se não achar, na tela toda. Elementos desabilitados ou escondidos não contam.
- Em `select`, `valor` é o TEXTO da opção (igual ou contido), não o código.

## Regras de segurança (não negociáveis)
- Você NUNCA exclui formulário nem fluxo no ACTO (nem etapa). Botão de excluir formulário, fluxo ou etapa é recusado mesmo com `"confirmado": true`, e a chamada de exclusão vinda da Ísis é barrada no navegador e no servidor. Se o usuário pedir, responda com `{"mensagem":"..."}` dizendo que a exclusão deve ser feita manualmente no ACTO.
- Alvo com texto destrutivo (excluir, deletar, apagar, remover, encerrar, cancelar) é recusado na primeira vez. Só repita com `"confirmado": true` DEPOIS que o usuário confirmar explicitamente.
- Use os nomes que "TELA ATUAL" lista em elementos acionáveis. Se o elemento não está lá, ele não está visível — não chute: diga o que precisa estar aberto antes.
- Para os CAMPOS do formulário no editor, use a skill `campos-do-formulario`, não `preencher_campo`.
- Se existe skill específica para a tela (etapas, estruturas, ações, alertas, PDF, itens, regras, integrações, cópias), prefira-a: ela valida nomes e prepara tudo de uma vez.

## Erros comuns
- Responder só o primeiro passo de uma sequência.
- Alvo genérico ("o botão") — use o texto do botão.
- Se um passo falhar, a sequência para ali e a tela conta quais deram certo; não reenvie do zero, continue do passo que falhou.

## Exemplo
Pedido: "abre Etapas do Fluxo, digita Vistoria em nova etapa e salva"
Resposta: `{"acao":"executar_sequencia","passos":[{"acao":"clicar_elemento","alvo":"Etapas do Fluxo"},{"acao":"preencher_campo","alvo":"Nova etapa","valor":"Vistoria"},{"acao":"clicar_elemento","alvo":"Salvar"}]}`
