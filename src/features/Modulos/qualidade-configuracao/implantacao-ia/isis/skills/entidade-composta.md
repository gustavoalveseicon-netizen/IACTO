---
nome: entidade-composta
tipo: skill
titulo: Configurar Entidade Composta (destino dos dados ao encerrar a OS)
descricao: Define para qual Entidade de Negócio de DESTINO os dados deste serviço são copiados ao encerrar a OS, e abre o mapeamento de campos.
gatilhos: [entidade composta, ao encerrar a OS, gravar na entidade, destino dos dados, alimentar o cadastro]
acoes: [configurar_entidade_composta]
consultas: [entidades_de_negocio, formulario_atual]
pre_requisitos: [formulario_salvo]
versao: 1
---
## Quando usar
O usuário quer que, ao encerrar a OS, os dados do formulário alimentem um cadastro (Entidade de Negócio) — ex.: "quando encerrar, grave o servidor na entidade Servidores".

## Antes de agir
`{"consulta":"entidades_de_negocio"}` para usar o nome exato da entidade de destino. A ação compara pelo nome ou pelo rótulo do combo, sem acento/caixa, mas precisa ser o nome inteiro.

## Ação
`{"acao":"configurar_entidade_composta", "entidadeDestino":"<nome exato>"}`

## O que acontece na tela
Abre o modal Entidade Composta, seleciona a entidade de destino e carrega a correspondência campo do formulário → atributo da entidade. O usuário revisa e clica em "Salvar selecionados".

## Erros comuns
- Confundir com `mapear-integracao-entidade`: aquela é para INTEGRAÇÃO; esta é para o ENCERRAMENTO da OS alimentar um cadastro.
- Entidade sem atributos compatíveis: o mapeamento vem vazio. Diga ao usuário que os nomes dos campos precisam se aproximar dos atributos da entidade.

## Exemplo
Pedido: "ao encerrar, copie os dados para a entidade Fornecedores"
Resposta: `{"acao":"configurar_entidade_composta","entidadeDestino":"Fornecedores"}`
