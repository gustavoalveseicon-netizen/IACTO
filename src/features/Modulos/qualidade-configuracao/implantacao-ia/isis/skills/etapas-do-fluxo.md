---
nome: etapas-do-fluxo
tipo: skill
titulo: Acrescentar, renomear, reordenar etapas e trocar o formulário da etapa
descricao: Edita a lista de etapas do fluxo aberto — etapa nova, renomear, definir qual formulário vai em cada etapa e reordenar — deixando tudo preparado no editor para o usuário salvar.
gatilhos: [nova etapa, renomear etapa, ordem das etapas, formulário da etapa, incluir etapa depois de, trocar o formulário]
acoes: [editar_etapas]
consultas: [etapas_do_fluxo]
pre_requisitos: [fluxo_aberto]
versao: 3
---
## Quando usar
"Inclua uma etapa Vistoria depois da Análise", "renomeie Abertura para Solicitação", "a etapa Parecer usa o formulário FORM_PARECER", "inverta Análise e Vistoria".

## Pré-requisito
Fluxo aberto. Para trocar/definir formulário, ele já precisa existir no cliente (a busca é pelo nome); se não existe, crie antes com `campos-do-formulario`.

## Antes de agir
`{"consulta":"etapas_do_fluxo"}` para usar os nomes reais das etapas (a busca é pelo nome, exato ou contido).

## Ação
Uma só ação com os blocos que precisar (todos opcionais, pelo menos um):
```
{"acao":"editar_etapas",
 "adicionar":[{"nome":"VISTORIA","formulario":"FORM_VISTORIA","apos":"ANÁLISE"}],
 "renomear":[{"de":"ABERTURA","para":"SOLICITAÇÃO"}],
 "formularios":[{"etapa":"PARECER","formulario":"FORM_PARECER"}],
 "ordem":["SOLICITAÇÃO","ANÁLISE","VISTORIA","PARECER"]}
```
- Nomes de etapa novos vão em MAIÚSCULAS (padrão do ACTO). Nome que já existe no fluxo é recusado.
- `formulario` é buscado pelo nome entre os formulários do CLIENTE (exato, depois contido). `"formulario":""` só vale para etapa NOVA ou que ainda não tem formulário: tirar o formulário de uma etapa existente é recusado (desvincular é manual).
- `ordem` pode citar só as primeiras; as não citadas ficam depois, na ordem atual. Não repita etapa.
- A ordem de aplicação é: renomear → formulários → adicionar → ordem. Em `ordem` e em `apos`, use os nomes NOVOS.

## O que acontece na tela
Abre "Etapas do Fluxo" com a lista já alterada. O usuário revisa e clica em "Salvar etapas no ACTO". Nada é gravado antes disso — e enquanto não salvar, a etapa nova não tem código: estruturas, ações, alertas, cópias e PDF dela só depois de salvar.

## Limites
- Você NUNCA exclui formulário, fluxo ou etapa no ACTO, nem desvincula o formulário de uma etapa — nem por esta ação, nem clicando no ✕ (o clique é recusado) nem salvando uma lista com etapa a menos (a gravação é barrada). Excluir pode deixar OS órfã: diga ao usuário que a exclusão é feita manualmente, por ele, no ACTO (ou no ✕ do editor, com confirmação).
- Grupos/estruturas, ações e PDF da etapa não são editados aqui — use `estruturas-da-etapa`, `acoes-e-condicoes-da-etapa` e `relatorio-pdf-da-etapa`. Depois de incluir uma etapa no meio, lembre o usuário de rever as AÇÕES das vizinhas: o destino "ANÁLISE → PARECER" continua pulando a etapa nova.
- Fluxo que ainda não existe é `plano-de-fluxo`, não esta skill.

## Exemplo
Pedido: "depois da Análise precisa ter uma etapa de Vistoria com o formulário de vistoria"
Resposta: `{"acao":"editar_etapas","adicionar":[{"nome":"VISTORIA","formulario":"vistoria","apos":"Análise"}]}`
