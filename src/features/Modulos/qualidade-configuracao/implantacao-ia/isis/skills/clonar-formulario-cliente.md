---
nome: clonar-formulario-cliente
tipo: skill
titulo: Copiar o formulário aberto para outro cliente do mesmo ambiente
descricao: Abre a cópia do formulário aberto como um formulário NOVO em outro cliente do MESMO ambiente ACTO, com o cliente e o nome já preenchidos.
gatilhos: [copie o formulário para o cliente, clone para, replicar formulário, mesmo formulário em outro cliente]
acoes: [clonar_formulario_cliente]
consultas: [formulario_atual]
pre_requisitos: [formulario_aberto]
versao: 1
---
## Quando usar
Replicar o formulário aberto em OUTRO CLIENTE do ambiente atual. Para outro ambiente (ex.: Manaus), use `clonar-formulario-ambiente`.

## Pré-requisito
Formulário aberto no editor com ao menos um campo.

## Ação
`{"acao":"clonar_formulario_cliente", "clienteDestino":"<nome ou parte do nome, ou código>", "nomeNovo":"<opcional>"}`
- `clienteDestino` é comparado por INCLUSÃO no texto da lista de clientes: "Guarulhos" acha "Prefeitura de Guarulhos". Se o usuário deu um nome ambíguo que pode casar com dois clientes, use a parte mais específica.
- `nomeNovo` só se o usuário pediu outro nome; senão o módulo mantém o original.

## O que acontece na tela
Abre o modal "Copiar para outro cliente" com o cliente selecionado e o nome preenchido. O usuário revisa e clica em "Copiar". Nada é copiado sem esse clique.

## Erros comuns
- Cliente não está na lista: o usuário não tem acesso a ele nesta sessão. Diga isso.
- Pedir para vários clientes de uma vez: a ação é UMA cópia; responda a primeira e diga que faz as próximas em seguida, uma por vez.

## Exemplo
Pedido: "copie este formulário para Barueri com o nome Solicitação de Alvará"
Resposta: `{"acao":"clonar_formulario_cliente","clienteDestino":"Barueri","nomeNovo":"Solicitação de Alvará"}`
