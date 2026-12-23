---
nome: itens-de-campo
tipo: skill
titulo: Definir as opções de um Combo ou Radio
descricao: Preenche a lista de opções (texto, valor, padrão) de um campo Combo ou Radio do formulário aberto, substituindo ou acrescentando aos itens atuais, via modal Itens / Fonte de Dados.
gatilhos: [opções do campo, itens do combo, valores do radio, lista de escolhas, adicione a opção, tirar a opção]
acoes: [definir_itens_campo]
consultas: [formulario_atual]
pre_requisitos: [formulario_aberto]
versao: 2
---
## Quando usar
"O campo Tipo de Imóvel tem que ter Residencial, Comercial e Industrial", "acrescente a opção Outros no combo de Bairro", "o padrão do Radio Urgente é Não".

## Pré-requisito
Formulário aberto no editor. O campo precisa ser Combo (tipo 7) ou Radio (tipo 5). Se o campo ainda não existe, primeiro crie-o com `campos-do-formulario` (a lista de campos NÃO aceita opções) e, na rodada seguinte, defina os itens aqui.

## Antes de agir
`{"consulta":"formulario_atual"}` para confirmar o nome do campo e o tipo. A busca é por nome ou legenda (exato primeiro, depois contido — "Urgente" acha "RAD_URGENTE").

## Ação
```
{"acao":"definir_itens_campo", "campo":"TIPO_IMOVEL", "modo":"substituir",
 "itens":[{"texto":"Residencial","valor":"RES","padrao":true},{"texto":"Comercial","valor":"COM"},{"texto":"Industrial","valor":"IND"}]}
```
- Forma curta: `"itens":["Residencial","Comercial"]` — texto e valor iguais.
- `valor` omitido = igual ao texto. Só um item pode ser `padrao`.
- `modo:"acrescentar"` preserva os itens já cadastrados (itens com valor repetido são ignorados). Padrão é `substituir`.
- Para REMOVER uma opção, use `substituir` com a lista completa sem ela.
- Valor curto e estável (RES, COM, S, N): é o que fica gravado na OS e o que regras de invisibilidade e condições comparam.

## O que acontece na tela
Seleciona o campo, abre "Itens / Fonte de Dados" na origem interna com a lista preparada. O usuário confere e clica em "Salvar" no modal; depois salva o formulário no ACTO. Nada é gravado antes.

## Limites
- Fonte externa (domínio/tabela do ACTO) não é coberta: oriente a marcar "Domínio" no modal e escolher tabela e colunas à mão.
- Campo de outro tipo (Texto, Check): a ação recusa e diz o tipo; proponha trocar o tipo ou criar um Combo.

## Exemplo
Pedido: "o radio Urgente deve ter Sim e Não, padrão Não"
Resposta: `{"acao":"definir_itens_campo","campo":"Urgente","itens":[{"texto":"Sim","valor":"S"},{"texto":"Não","valor":"N","padrao":true}]}`
