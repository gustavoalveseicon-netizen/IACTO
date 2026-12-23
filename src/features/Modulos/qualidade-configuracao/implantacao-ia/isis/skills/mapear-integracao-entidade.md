---
nome: mapear-integracao-entidade
tipo: skill
titulo: Mapear campos de uma integração a uma Entidade de Negócio
descricao: Liga os campos de uma integração já configurada (ou nova) à correspondência de campos de uma Entidade de Negócio do ACTO, no formulário aberto.
gatilhos: [mapear integração, ligar a entidade, integração com entidade, correspondência de campos, de-para da integração]
acoes: [mapear_integracao_entidade]
consultas: [integracoes_do_formulario, entidades_de_negocio]
pre_requisitos: [formulario_salvo]
versao: 2
---
## Quando usar
O usuário quer que uma integração do formulário use os campos de uma Entidade de Negócio (ex.: "mapeie a integração Protocolo com a entidade Servidor").

## Pré-requisito
Formulário ABERTO e JÁ SALVO no ACTO (tem código). Sem isso a ação falha com "Abra um formulário já salvo".

## Antes de agir
1. `{"consulta":"integracoes_do_formulario"}` — confirma o nome exato da integração já mapeada. Se não existir, a ação cria uma nova a partir do CATÁLOGO de integrações com esse nome — aqui a comparação é EXATA (sem "contido"); se o usuário só sabe parte do nome, use `integracao-de-servicos` primeiro, que aceita nome parcial e lista o catálogo.
2. `{"consulta":"entidades_de_negocio"}` — confirma o nome exato da Entidade de Negócio. A comparação é exata (sem acento/caixa importar), então use o nome que voltou na consulta.

## Ação
`{"acao":"mapear_integracao_entidade", "integracao":"<nome exato>", "entidadeNegocio":"<nome exato>"}`

## O que acontece na tela
O módulo abre o modal Integrações do Formulário, seleciona (ou cria) a integração, carrega o catálogo de entidades, seleciona a entidade e monta a correspondência dos campos. NADA é gravado: o usuário revisa e clica em "Salvar selecionados".

## Erros comuns
- Nome aproximado da entidade: a busca é exata. Consulte antes.
- Integração inexistente no catálogo do ACTO: a ação avisa "Não achei a integração de serviços". Diga ao usuário que ela precisa existir no catálogo do ACTO primeiro.
- Pedir com formulário não salvo: oriente a clicar em "Salvar Formulário" no editor e repetir o pedido.
- Confundir com `entidade-composta`: aquela grava dados NO ENCERRAMENTO da OS; esta liga campos da integração DURANTE o fluxo.

## Exemplo
Pedido: "ligue a integração SEI à entidade Processo Administrativo"
Resposta: `{"acao":"mapear_integracao_entidade","integracao":"SEI","entidadeNegocio":"Processo Administrativo"}`
