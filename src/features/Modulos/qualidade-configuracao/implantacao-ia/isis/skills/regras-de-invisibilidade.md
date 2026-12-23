---
nome: regras-de-invisibilidade
tipo: skill
titulo: Ocultar campos conforme o valor de outro campo
descricao: Cria regra de invisibilidade no formulário aberto: quando um campo assume certo valor, oculta outros campos do mesmo formulário.
gatilhos: [ocultar quando, esconder o campo se, invisibilidade, mostrar só quando, condicional]
acoes: [definir_invisibilidade]
consultas: [regras_de_invisibilidade, formulario_atual]
pre_requisitos: [formulario_salvo]
versao: 2
---
## Quando usar
Pedidos do tipo "se Pessoa Jurídica, esconda CPF e RG", "quando Tipo = Outro, mostre o campo Descreva". Repare: "mostrar só quando X" vira "ocultar quando NÃO X" — como a regra é por VALOR que dispara, muitas vezes são várias regras (uma por valor que oculta).

## Pré-requisito
Formulário aberto e salvo no ACTO. O campo de ORIGEM precisa ser de opções (Combobox, Radio, Checkbox) — a regra dispara por valor escolhido.

## Antes de agir
1. Se a lista de campos não está no contexto, `{"consulta":"formulario_atual"}` — precisa dos nomes/legendas exatos.
2. `{"consulta":"regras_de_invisibilidade"}` para não duplicar regra existente.

## Ação
`{"acao":"definir_invisibilidade", "campoOrigem":"<nome ou legenda>", "valor":"<texto da opção que dispara, ou \"-- Sem Valor --\">", "camposOcultar":["<nome1>", "<legenda2>"]}`
- `valor` é comparado com a descrição da opção do campo de origem (igual, sem acento/caixa). Para "quando estiver vazio", use `"-- Sem Valor --"` (ou `"sem valor"`).
- Cada chamada = UMA regra (um valor). Para vários valores, responda uma por vez e avise que fará as próximas.
- "Mostrar X só quando Tipo = Outro" com Tipo de 3 opções = 2 regras (uma por valor que NÃO é Outro), cada uma ocultando X.

## O que acontece na tela
Abre Regras de Invisibilidade, seleciona origem e valor, marca os destinos que achou e lista os que não achou. O usuário revisa e clica em "Incluir regra".

## Erros comuns
- Campo de origem do tipo texto: não tem opções, a ação não acha o valor. Explique que a origem precisa ser lista/opção (`itens-de-campo` define as opções).
- Nome de campo por aproximação: a busca é exata em nome OU legenda — consulte `formulario_atual`.
- Ocultar campo OBRIGATÓRIO: o cidadão não consegue avançar sem preencher o que não vê. Avise e sugira tornar opcional (`campos-do-formulario`).

## Exemplo
Pedido: "quando Tipo de Pessoa for Jurídica, esconda CPF e RG"
Resposta: `{"acao":"definir_invisibilidade","campoOrigem":"Tipo de Pessoa","valor":"Jurídica","camposOcultar":["TXT_CPF","TXT_RG"]}`
