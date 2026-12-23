---
nome: criar-servico-catalogo
tipo: skill
titulo: Criar serviço novo no catálogo (com ou sem fluxo)
descricao: Prepara o cadastro do serviço no catálogo (nome, entidade, descrição, pasta) e, se pedido, o Novo Fluxo ligado a ele. O usuário confirma.
gatilhos: [crie o serviço, novo serviço no catálogo, serviço não existe no catálogo]
acoes: [criar_servico_catalogo]
consultas: [carta_do_servico]
pre_requisitos: [cliente_selecionado]
versao: 1
---
## Quando usar
O serviço ainda NÃO existe no catálogo do cliente e o usuário quer criá-lo — sozinho ou já com um fluxo. Se o serviço existe e só falta o fluxo, não crie outro: use `plano-de-fluxo` (rascunho completo) ou o Novo Fluxo escolhendo o serviço existente.

## Ação
Só o serviço:
`{"acao":"criar_servico_catalogo", "nome":"<Nome do serviço>", "entidade":"<opcional>", "descricao":"<opcional>", "pasta":"<opcional>"}`

Serviço + fluxo simples (só etapas):
`{"acao":"criar_servico_catalogo", "nome":"...", "descricao":"...", "fluxo":{"nome":"NOME_DO_FLUXO","descricao":"...","etapas":["ABERTURA","ANÁLISE","ENCERRAMENTO"]}}`

Para fluxo com formulários e ações, prefira `plano-de-fluxo`: o rascunho dele também oferece "Criar novo serviço no catálogo" no passo 2.

Para CLONAR um fluxo existente num serviço novo (neste cliente, em outro cliente ou em outro ambiente), não use esta ação: oriente o usuário a abrir o clone pelo menu do fluxo e marcar "Criar novo serviço no catálogo" (no clone para outro cliente/ambiente, no passo 2). O serviço nasce no catálogo do DESTINO.

## Campos
- **nome**: como o cidadão/operador vê no catálogo. Use o nome da carta ou do planejamento, sem abreviar.
- **entidade**: nome da entidade de negócio que o ACTO cria junto com o serviço. É ÚNICO no cliente. Sem valor, a tela usa o próprio nome.
- **descricao**: uma frase sobre o que o serviço faz. Sem valor, vai o nome.
- **pasta**: pasta do catálogo onde o serviço fica. Sem valor, "SERVIÇOS EM CONSTRUÇÃO" (o lugar de serviço ainda sem publicação). Só mude se o usuário disser a pasta.

## O que acontece (HAR "criar serviço no catálogo")
- `POST Catalogo/Inserir` com `{nome, descricao, tipo:1, ativo:1, codCatalogoPai, entidadeNegocio}`. `tipo:1` é serviço; `tipo:0` é pasta, e esta ação nunca cria pasta.
- A resposta é só `{"result":true,"data":true}`: o código do serviço novo NÃO vem nela. O módulo descobre relendo a lista de serviços (`PesquisarServicoFilho`) e comparando com a de antes.
- O serviço novo não aparece em `PesquisarServicos` enquanto não tiver fluxo — isso é normal, não falha.
- Com fluxo: primeiro o serviço, depois o `Fluxo/Cadastrar` ligado a ele. Se o fluxo falhar, o serviço criado fica selecionado como "existente" — tentar de novo NÃO o recria.

## Erros comuns
- **"O nome da Entidade já existe"**: nada foi criado. Sugira outro nome de entidade (ex.: acrescentar o órgão ou o ano) e peça para o usuário confirmar de novo.
- **Resposta perdida / demora**: o módulo não reenvia sozinho e avisa para conferir o catálogo antes. Não sugira "tentar de novo" sem essa conferência — duplicaria o serviço.
- Criar serviço que já existe com outro nome: pergunte antes se não é o mesmo da carta ou da lista de serviços livres.
- Prometer publicação: o serviço nasce ativo, mas sem fluxo e numa pasta de construção; publicar no portal é configuração posterior no ACTO.

## Exemplo
Pedido: "cria no catálogo o serviço Poda de Árvore em Via Pública, com um fluxo de abertura, vistoria e conclusão"
Resposta: `{"acao":"criar_servico_catalogo","nome":"Poda de Árvore em Via Pública","descricao":"Solicitação de poda de árvore localizada em calçada ou via pública.","fluxo":{"nome":"PODA_ARVORE_VIA_PUBLICA","etapas":["ABERTURA","VISTORIA","CONCLUSÃO"]}}`
