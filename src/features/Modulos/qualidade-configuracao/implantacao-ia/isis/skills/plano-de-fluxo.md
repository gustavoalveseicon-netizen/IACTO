---
nome: plano-de-fluxo
tipo: skill
titulo: Planejar etapas, formulários e ações de um fluxo novo
descricao: Devolve o plano completo de um fluxo (etapas em ordem, um formulário por etapa com campos cumulativos e ações de saída) para o módulo criar o serviço a partir do rascunho.
gatilhos: [crie o fluxo, etapas do serviço, monte o serviço, planeje o fluxo, rascunho do fluxo, ajuste o rascunho]
formatos: [plano]
consultas: [etapas_do_fluxo, formulario_padrao, carta_do_servico]
pre_requisitos: [cliente_selecionado]
versao: 5
---
## Quando usar
Pedido sobre a ESTRUTURA de um serviço novo: quais etapas, em que ordem, o formulário de cada uma e o que cada botão faz. Não é para alterar campos de um formulário já aberto (`campos-do-formulario`) nem etapas de um fluxo já criado (`etapas-do-fluxo`).

## Antes de agir
- `{"consulta":"carta_do_servico"}` se o serviço está no catálogo: traz nome oficial, área executora e público — use nos nomes e na descrição.
- `{"consulta":"formulario_padrao"}` se vai criar campos e o exemplo não está no contexto: copia nomenclatura e máscaras reais.
- Só se o pedido for ajustar um fluxo que JÁ EXISTE no ACTO, pare: isso é `etapas-do-fluxo`. Aqui o resultado é um rascunho para criar fluxo novo.

## Formato exato (formato 2 do contrato)
Um OBJETO — nunca array solto:
```
{"nome":"PODA_DE_ARVORE","descricao":"Solicitação de poda de árvore em via pública",
 "etapas":["ABERTURA","ANÁLISE","EXECUÇÃO","ENCERRAMENTO"],
 "formularios":[
   {"etapa":"ABERTURA","nome":"FOR_PODA_ARVORE_ABERTURA","descricao":"Pedido do cidadão","campos":[
     {"nome":"LBL_LOCAL_DA_ARVORE","legenda":"LOCAL DA ÁRVORE","descricao":"","tipoCampo":1,"largura":12,"obrigatorio":false,"mascara":"","editavel":true},
     {"nome":"TXT_CEP","legenda":"CEP","descricao":"","tipoCampo":2,"largura":3,"obrigatorio":true,"mascara":"maskcep","editavel":true},
     {"nome":"TXT_TIPO_LOGRADOURO", ... },{"nome":"TXT_LOGRADOURO", ... },{"nome":"TXT_NUMERO", ... },
     {"nome":"TXT_COMPLEMENTO", ... },{"nome":"TXT_BAIRRO", ... },{"nome":"TXT_CIDADE", ... },{"nome":"TXT_UF", ... },
     {"nome":"LBL_DADOS_DO_PEDIDO","legenda":"DADOS DO PEDIDO","descricao":"","tipoCampo":1,"largura":12,"obrigatorio":false,"mascara":"","editavel":true},
     {"nome":"TXA_MOTIVO","legenda":"Motivo","descricao":"","tipoCampo":3,"largura":12,"obrigatorio":true,"mascara":"","editavel":true},
     {"nome":"ARQ_FOTO","legenda":"Foto da árvore","descricao":"","tipoCampo":11,"largura":12,"obrigatorio":false,"mascara":"","editavel":true}]},
   {"etapa":"ANÁLISE","nome":"FOR_PODA_ARVORE_ANALISE","descricao":"Parecer técnico","campos":[
     {"nome":"LBL_LOCAL_DA_ARVORE","legenda":"LOCAL DA ÁRVORE","descricao":"","tipoCampo":1,"largura":12,"obrigatorio":false,"mascara":"","editavel":false},
     {"nome":"TXT_CEP","legenda":"CEP","descricao":"","tipoCampo":2,"largura":3,"obrigatorio":true,"mascara":"maskcep","editavel":false},
     ... (demais campos e Labels da ABERTURA, todos com "editavel":false) ...,
     {"nome":"LBL_PARECER_TECNICO","legenda":"PARECER TÉCNICO","descricao":"","tipoCampo":1,"largura":12,"obrigatorio":false,"mascara":"","editavel":true},
     {"nome":"RAD_PARECER","legenda":"Parecer","descricao":"","tipoCampo":5,"largura":6,"obrigatorio":true,"mascara":"","editavel":true}]}],
 "acoes":[
   {"etapa":"ABERTURA","acao":"AVANÇAR","destinos":["ANÁLISE"]},
   {"etapa":"ANÁLISE","acao":"APROVAR","destinos":["EXECUÇÃO"],"condicoes":[{"etapaCampo":"ANÁLISE","campo":"RAD_PARECER","valor":"Favorável"}]},
   {"etapa":"ANÁLISE","acao":"REPROVAR","destinos":["ENCERRAMENTO"]},
   {"etapa":"ENCERRAMENTO","acao":"CONCLUIR","destinos":[]}]}
```
- `etapas`: lista de NOMES (strings) em MAIÚSCULAS, na ordem do processo. Toda etapa citada em `formularios`/`acoes` precisa estar aqui — o módulo descarta o que aponta para etapa inexistente.
- `formularios`: EXATAMENTE um por etapa, com `etapa` (obrigatório — sem ele o formulário é descartado em silêncio) e `nome` no padrão `FOR_<SERVICO>_<ETAPA>`. Etapa sem formulário ganha um formulário só com um Label.
- Campos seguem as regras de `campos-do-formulario` (tipos, prefixos, largura, máscaras). Não há `codFormularioCampo` aqui.
- CUMULATIVO: o formulário de cada etapa REPETE os campos das anteriores (mesma ordem, `editavel:false`) e ACRESCENTA os específicos (`editavel:true`). O da última etapa contém tudo.
- Não gere os blocos "IDENTIFICAÇÃO DO INTERESSADO" nem "REGISTRO": o modelo padrão já os traz. Liste só o que é específico da etapa.
- Endereço: nunca um campo só. Os 8 campos, nesta ordem: TXT_CEP (maskcep), TXT_TIPO_LOGRADOURO, TXT_LOGRADOURO, TXT_NUMERO, TXT_COMPLEMENTO, TXT_BAIRRO, TXT_CIDADE, TXT_UF. O módulo completa se faltar.
- Seções (OBRIGATÓRIO): o formulário de cada etapa é dividido em VÁRIAS seções, não uma só. Cada seção começa com um Label (tipoCampo 1, `LBL_`, legenda em MAIÚSCULAS, largura 12) e os campos que o seguem pertencem a ela até o próximo Label — cada Label vira uma seção do acordeon no ACTO. Agrupe por assunto (ex.: LOCAL, DADOS DO PEDIDO, DOCUMENTOS, PARECER). Etapa com 6 campos ou mais precisa de pelo menos 2 seções; campos sem Label antes caem todos na mesma seção, e é isso que se quer evitar. Na etapa seguinte repita os Labels das etapas anteriores junto com os campos (`editavel:false`) e abra uma seção nova para o que é específico dela.
- `acoes`: `acao` é o NOME do tipo (AVANÇAR, APROVAR, REPROVAR, CANCELAR, CONCLUIR…) como existe no ACTO; `destinos` vazio = encerra o fluxo; `condicoes` opcional, `etapaCampo` é a etapa do formulário onde está o campo. Toda etapa precisa de saída, e a última precisa de uma ação com `destinos: []`.

## O que acontece na tela
Abre o rascunho no passo 2 do modal "Criar fluxo": etapas, formulários e ações editáveis. O usuário revisa, escolhe o serviço livre — ou marca "Criar novo serviço no catálogo" (nome, entidade, descrição, pasta; ver `criar-servico-catalogo`) — e clica em criar. Nada vai ao ACTO antes disso. Vindo do "Implantar" do planejamento sem serviço livre correspondente, a opção de criar já abre preenchida com o nome do serviço planejado.

## Ajustes depois do primeiro plano
Cada nova resposta SUBSTITUI o rascunho inteiro: devolva o plano completo com a mudança aplicada, nunca só a etapa alterada. Estruturas, alertas, cópias e PDF são configurados depois de criado, com as skills próprias.

## Convenções
- Primeira etapa é a abertura pelo solicitante; última encerra a OS.
- Agrupe por ATOR e por MOMENTO — não uma etapa por campo. Prefira o mínimo (3 a 6; acima de 8 só se o usuário pedir).
- Combobox (7) só para lista curta e fixa; cadastro existente é Entidade de Negócio (21).

## Erros comuns
- `etapas` como objetos ou `formularios` sem `etapa` → nada é criado.
- Formulário repetido em duas etapas, ou etapa sem formulário.
- Ação sem `destinos` numa etapa que não é a última (encerra o fluxo cedo).
- Devolver o array de campos solto: fora do editor, o contrato é o OBJETO.
- Formulário com um Label só (ou nenhum) e todos os campos depois dele: vira uma seção única no ACTO. Divida por assunto.
- Achar que tirar etapa/formulário do plano apaga algo no ACTO: o rascunho é local, e gravar NUNCA exclui formulário, fluxo ou etapa existente (o sistema barra). Exclusão é manual, no ACTO.
