---
nome: alerta-email-etapa
tipo: skill
titulo: Criar alerta por e-mail em uma etapa do fluxo
descricao: Cria um alerta por e-mail numa etapa do fluxo aberto, com nome e destinatários pré-preenchidos, para o usuário revisar e salvar.
gatilhos: [alerta por e-mail, avise por e-mail, notifique quando chegar na etapa, mande e-mail na etapa]
acoes: [criar_alerta_email]
consultas: [etapas_do_fluxo, alertas_da_etapa]
pre_requisitos: [fluxo_aberto]
versao: 2
---
## Quando usar
"Quando a OS chegar na etapa Análise, avise fulano@x.gov.br". Só canal E-MAIL; para o corpo da mensagem o usuário edita no modal.

## Pré-requisito
Fluxo aberto com etapas carregadas.

## Antes de agir
1. `{"consulta":"etapas_do_fluxo"}` se o nome da etapa não está claro — aqui a comparação é EXATA pelo nome (diferente das outras ações de etapa, "Análise" NÃO acha "Análise técnica").
2. `{"consulta":"alertas_da_etapa","etapa":"<nome>"}` para não criar alerta repetido; sem `etapa`, lista os alertas de todas as etapas do fluxo.

## Ação
`{"acao":"criar_alerta_email", "etapa":"<nome exato>", "nomeAlerta":"<nome curto e descritivo>", "destinatarios":["a@x.gov.br","b@x.gov.br"]}`
- Nome do alerta: "Aviso de chegada — Análise", "Pendência do solicitante" etc. Curto. Os três campos são obrigatórios.
- Destinatários: só os e-mails que o usuário ditou. Não invente domínio.
- Um alerta por ação. Várias etapas = uma rodada por etapa, avisando.

## O que acontece na tela
Abre Alertas da Etapa, cria um alerta novo, desmarca os canais de app/push, deixa só e-mail, preenche destinatários e marca "notificar outros". O usuário revisa, escreve/ajusta o corpo e clica em "Salvar alerta".

## Erros comuns
- E-mail ditado por voz vem com "arroba" e "ponto": normalize para `@` e `.` antes de responder.
- Etapa aproximada ("análise" quando é "Análise técnica"): consulte etapas e use o nome inteiro.
- Alerta por app/push ou para grupos/perfis: não é coberto — oriente a ajustar os canais no próprio modal depois que ele abrir.

## Exemplo
Pedido: "na etapa Vistoria, avise joao arroba prefeitura ponto gov ponto br"
Resposta: `{"acao":"criar_alerta_email","etapa":"Vistoria","nomeAlerta":"Aviso de chegada — Vistoria","destinatarios":["joao@prefeitura.gov.br"]}`
