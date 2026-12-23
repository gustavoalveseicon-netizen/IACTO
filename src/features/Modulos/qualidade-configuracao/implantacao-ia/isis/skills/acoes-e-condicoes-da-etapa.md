---
nome: acoes-e-condicoes-da-etapa
tipo: skill
titulo: Criar ou editar ações da etapa (destinos, fim do fluxo, confirmação, condições)
descricao: Prepara no modal "Ações da etapa" uma ação nova ou a edição de uma existente — tipo, etapas de destino ou fim do fluxo, ordem e confirmação — e orienta as condições por campo.
gatilhos: [ação da etapa, aprovar vai para, reprovar volta para, encerra o fluxo, encaminhar para, condição da ação, se o campo for, botão da etapa, avançar da última etapa]
acoes: [editar_acoes_etapa]
consultas: [etapas_do_fluxo, acoes_da_etapa, formulario_atual]
pre_requisitos: [fluxo_aberto]
versao: 2
---
## Quando usar
Pedidos sobre o que acontece quando o servidor age numa etapa: "ao aprovar em ANÁLISE vai para EXECUÇÃO", "reprovar volta para TRIAGEM", "a última etapa deve encerrar o fluxo ao avançar", "só pode aprovar se o campo PARECER for Favorável".

## Antes de agir
1. `{"consulta":"etapas_do_fluxo"}` se os nomes não estão no contexto.
2. `{"consulta":"acoes_da_etapa","etapa":"<nome>"}` para ver as ações já existentes (nome, ordem, `encerra_fluxo`, destinos, condições) — evita duplicar e diz se é caso de `editar`.
3. Se a condição depende de um campo de opções, `{"consulta":"formulario_atual"}` com o formulário da etapa aberto confirma o nome do campo e os valores possíveis.

## Como responder
Nova ação: `{"acao":"editar_acoes_etapa", "etapa":"ANÁLISE", "acao_tipo":"Aprovar", "destinos":["EXECUÇÃO"]}`
Fim do fluxo: `{"acao":"editar_acoes_etapa", "etapa":"CONCLUSÃO", "acao_tipo":"Avançar", "fim":true}`
Editar existente: `{"acao":"editar_acoes_etapa", "etapa":"ANÁLISE", "editar":"Reprovar", "destinos":["TRIAGEM"], "confirmacao":true, "texto_confirmacao":"Deseja reprovar esta solicitação?"}`

- `acao_tipo`: nome do tipo como o fluxo oferece (Aprovar, Reprovar, Encaminhar, Avançar…), igual ou contido. Se não existir, o erro lista os disponíveis — repita com um deles. `editar` + `acao_tipo` juntos trocam o tipo da ação existente.
- `destinos`: nomes de etapas do MESMO fluxo (menos a própria), igual ou contido. Vários destinos = ação multi-destino. Informar `destinos` desmarca "encerra o fluxo".
- `fim:true` marca "encerra o fluxo" e dispensa destinos. Toda etapa precisa de ao menos uma saída; a última precisa de uma ação com `fim`.
- `ordem`: posição do botão na tela do ACTO (0 = primeiro).
- `confirmacao:true` + `texto_confirmacao` (até 300 caracteres): pergunta antes de executar — use em reprovar, cancelar, encerrar.
- `condicoes`: pode listar `[{"campo":"PARECER","valor":"Favorável"}]` só para ORIENTAR — o módulo não as grava; o usuário escolhe etapa → campo → valor no bloco "Condições" e clica "+ adicionar condição". Explique isso na mensagem. Em fluxo NOVO, as condições entram gravadas pelo `plano-de-fluxo`.

## Erros comuns
- Criar a mesma ação duas vezes: consulte `acoes_da_etapa` primeiro e use `editar`.
- Destino igual à própria etapa (não existe na lista).
- Prometer que a condição foi gravada: ela é manual no modal.
- Etapa recém-criada e não salva: não tem código — peça para salvar as etapas antes.
- Várias etapas num pedido ("todas as etapas avançam para a seguinte"): uma ação por etapa, uma por rodada, avisando que fará as próximas.

## Depois
Resuma a ação preparada e peça confirmação em "Salvar ação". Cada ação é salva individualmente.
