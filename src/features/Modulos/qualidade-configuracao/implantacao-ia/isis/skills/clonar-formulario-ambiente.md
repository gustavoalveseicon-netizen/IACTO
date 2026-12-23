---
nome: clonar-formulario-ambiente
tipo: skill
titulo: Copiar o formulário aberto para um cliente de OUTRO ambiente ACTO
descricao: Abre a cópia do formulário aberto para um cliente de outro ambiente ACTO (ex.: Manaus) já autenticado nesta sessão, com destino e nome preenchidos.
gatilhos: [copie para o ambiente, outro ambiente, Manaus, produção para homologação, entre ambientes]
acoes: [clonar_formulario_ambiente]
consultas: [formulario_atual]
pre_requisitos: [formulario_aberto, ambiente_autenticado]
versao: 1
---
## Quando usar
Replicar o formulário aberto em um cliente de OUTRO ambiente ACTO. Para outro cliente do mesmo ambiente, use `clonar-formulario-cliente`.

## Pré-requisitos
- Formulário aberto com campos.
- O ambiente de destino precisa estar AUTENTICADO nesta sessão (o usuário faz login pela topbar "trocar ambiente/cliente"). A lista de destino só mostra clientes de ambientes autenticados.

## Ação
`{"acao":"clonar_formulario_ambiente", "ambienteDestino":"<nome do ambiente>", "clienteDestino":"<nome ou código>", "nomeNovo":"<opcional>"}`
Os dois textos são comparados por inclusão no rótulo da lista ("Manaus — Prefeitura de Manaus").

## O que acontece na tela
Abre "Copiar para outro cliente" em modo entre ambientes, com destino selecionado. O usuário revisa as opções (Entidade de Negócio, subformulários — que podem não existir no destino) e clica em "Copiar".

## Erros comuns
- "Não achei X no ambiente Y": quase sempre o ambiente não foi autenticado. Oriente: topbar → trocar ambiente → login → repetir o pedido.
- Subformulário e Entidade de Negócio NÃO viajam automaticamente: avise o usuário para conferir no destino.

## Exemplo
Pedido: "manda esse formulário para a Prefeitura de Manaus no ambiente Manaus"
Resposta: `{"acao":"clonar_formulario_ambiente","ambienteDestino":"Manaus","clienteDestino":"Prefeitura de Manaus"}`
