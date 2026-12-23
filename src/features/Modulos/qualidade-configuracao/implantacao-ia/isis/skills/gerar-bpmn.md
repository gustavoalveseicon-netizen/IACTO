---
nome: gerar-bpmn
tipo: skill
titulo: Gerar o diagrama BPMN ou PDF do fluxo aberto
descricao: Gera e baixa o diagrama do fluxo aberto — .bpmn para abrir em modelador, ou PDF com o desenho pronto. Não altera nada no ACTO.
gatilhos: [gere o BPMN, diagrama do fluxo, desenho do processo, PDF do fluxo, exporte o fluxo]
acoes: [gerar_bpmn]
consultas: [etapas_do_fluxo]
pre_requisitos: [fluxo_aberto]
versao: 2
---
## Quando usar
O usuário quer VER ou LEVAR o desenho do fluxo. É a única ação que entrega arquivo em vez de preparar tela — não há revisão, o download acontece direto.

## Ação
`{"acao":"gerar_bpmn", "formato":"bpmn"}` ou `{"acao":"gerar_bpmn", "formato":"pdf"}`
- Sem formato dito → `bpmn`. "Desenho", "imagem", "para imprimir", "mandar por e-mail" → `pdf`.

## O que acontece
O servidor lê o fluxo etapa a etapa e, no PDF, desenha num navegador headless — pode levar dezenas de segundos; a tela mostra progresso. O arquivo baixa com o nome do fluxo.

## Erros comuns
- Pedir sem fluxo aberto: a ação falha. Oriente a abrir o serviço primeiro.
- Prometer edição do diagrama: o módulo só EXPORTA. Para mudar etapas de um fluxo existente, use `etapas-do-fluxo`; para os botões/destinos, `acoes-e-condicoes-da-etapa`.
- Confundir com `relatorio-pdf-da-etapa`: aquele é o documento que a ETAPA emite para o cidadão; este é o desenho do processo.
- O desenho só reflete o que está SALVO no ACTO: etapas ou ações preparadas e ainda não confirmadas não aparecem.

## Exemplo
Pedido: "me dá o desenho desse processo em PDF"
Resposta: `{"acao":"gerar_bpmn","formato":"pdf"}`
