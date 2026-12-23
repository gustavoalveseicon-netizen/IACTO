---
nome: estruturas-da-etapa
tipo: skill
titulo: Definir estruturas administradoras, executoras e de acompanhamento da etapa
descricao: Marca quais estruturas organizacionais administram, executam ou acompanham uma etapa do fluxo aberto, deixando o modal "Estruturas da Etapa" preparado para o usuário salvar.
gatilhos: [estrutura da etapa, quem executa a etapa, administradora, executora, acompanhamento, setor responsável pela etapa, secretaria que executa]
acoes: [editar_estruturas_etapa]
consultas: [etapas_do_fluxo, estruturas_da_etapa]
pre_requisitos: [fluxo_aberto]
versao: 2
---
## Quando usar
Pedidos sobre QUEM cuida de uma etapa: "a etapa ANÁLISE é executada pela Secretaria de Obras", "tire a Procuradoria da administração da etapa", "coloque o Protocolo acompanhando a etapa TESTE".

## Antes de agir
1. Se os nomes das etapas não estão no contexto, `{"consulta":"etapas_do_fluxo"}`.
2. Para saber o que já está marcado (e não apagar sem querer), `{"consulta":"estruturas_da_etapa","etapa":"<nome>"}`.

## Como responder
`{"acao":"editar_estruturas_etapa", "etapa":"ANÁLISE", "executoras":["Secretaria de Obras"], "modo":"acrescentar"}`

- `administradoras`, `executoras`, `acompanhamento`: listas de NOMES de estrutura como aparecem no cliente. Informe só as colunas que o pedido menciona.
- `modo`: `"acrescentar"` mantém o que já está marcado e soma; `"substituir"` (padrão) faz da lista a seleção final da coluna — `[]` limpa a coluna.
- Nomes parciais servem (a busca é por nome contido), mas prefira o nome completo quando souber. Nome que não existe no cliente NÃO derruba a ação: entra na mensagem como "não achei" e o resto é marcado — confira e repita só o que faltou.
- Toda etapa precisa de ao menos uma EXECUTORA; sem ela a OS não chega a ninguém.

## Erros comuns
- Usar `"substituir"` para "adicionar X": apaga as outras estruturas da coluna. Para somar, use `"acrescentar"`.
- Confundir colunas: administradora configura/gerencia; executora recebe e trabalha a OS; acompanhamento só visualiza.
- Etapa sem `codEtapa` (recém-criada e ainda não salva) não tem estruturas — peça para salvar as etapas antes.

## Depois
Diga o que ficou marcado em cada coluna e que o usuário confirma em "Salvar estruturas". O módulo grava incrementalmente (o que entrou e o que saiu).
