---
nome: copia-de-campo
tipo: skill
titulo: Copiar o valor de um campo para outro entre etapas
descricao: Configura cópia automática do valor de um campo de uma etapa para um campo de outra etapa do fluxo aberto (ou de outro fluxo do cliente); sem campo específico, propõe os pares de mesmo nome.
gatilhos: [copiar o valor, cópia de campo, levar o campo para a etapa, repetir o campo na próxima etapa, campos iguais entre etapas]
acoes: [criar_copia_campo]
consultas: [copias_de_campo, etapas_do_fluxo]
pre_requisitos: [fluxo_aberto]
versao: 2
---
## Quando usar
"Quando abrir a OS, o CPF preenchido na Abertura deve aparecer na Análise", "copie todos os campos iguais da Abertura para o Parecer". A cópia acontece no ACTO na hora em que a OS avança de etapa.

## Pré-requisito
Fluxo aberto. As etapas precisam ter formulário (etapa sem formulário não aparece nas listas).

## Antes de agir
1. `{"consulta":"etapas_do_fluxo"}` se os nomes das etapas não estão claros — a busca é pelo nome (exato ou contido), e o erro lista as opções quando não acha.
2. `{"consulta":"copias_de_campo"}` para não repetir cópia existente (o resultado traz origem, destino e se é entre fluxos).

## Ação
- Um campo: `{"acao":"criar_copia_campo", "etapaOrigem":"Abertura", "campoOrigem":"TXT_CPF", "etapaDestino":"Análise", "campoDestino":"TXT_CPF"}` — `campoDestino` pode ser omitido quando tem o mesmo nome.
- Todos os pares de mesmo nome: omita `campoOrigem` → `{"acao":"criar_copia_campo", "etapaOrigem":"Abertura", "etapaDestino":"Análise"}`. A tela lista os pares para o usuário marcar.
- Para outro fluxo do mesmo cliente: acrescente `"fluxoDestino":"<nome do fluxo>"`.

## O que acontece na tela
Abre "Cópias de Campo do Fluxo", seleciona fluxo/etapa/campo de cada lado e, se for por pares, roda a análise por nome. O usuário confirma em "Adicionar cópia" ou "Criar cópias selecionadas". Nada é gravado antes disso.

## Erros comuns
- Destino sem campo compatível: o ACTO só aceita destino do MESMO TIPO do campo de origem (texto→texto, data→data). Diga isso e sugira criar o campo no formulário da etapa de destino (`campos-do-formulario`) — com o MESMO nome, para o modo pares achar.
- Etapa de destino igual à de origem: não faz sentido; peça as duas etapas.
- Várias cópias de campos diferentes: uma ação por par, ou use o modo pares.
- Quando o pedido é "o cidadão não deve redigitar", a solução completa costuma ser cópia (esta skill) + campo `editavel:false` na etapa seguinte (definido no `plano-de-fluxo` ou no editor).

## Exemplo
Pedido: "o nome e o CPF da Abertura têm que aparecer na Vistoria"
Resposta: `{"acao":"criar_copia_campo","etapaOrigem":"Abertura","etapaDestino":"Vistoria"}` (modo pares — cobre os dois de uma vez; se não tiverem o mesmo nome, uma ação por campo.)
