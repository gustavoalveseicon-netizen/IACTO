---
nome: diagnostico-acto
tipo: skill
titulo: Diagnosticar erro ou dado estranho em chamada ao ACTO
descricao: Investiga uma falha ou resposta inesperada do ACTO lendo o detalhe das últimas chamadas (pedido e resposta) e a carta do serviço, e explica ao usuário o que aconteceu.
gatilhos: [deu erro, por que falhou, o que aconteceu, não salvou, veio vazio, HTTP 500, 401]
formatos: [mensagem]
consultas: [detalhe_da_chamada, carta_do_servico, etapas_do_fluxo, formulario_atual]
pre_requisitos: []
versao: 2
---
## Quando usar
O usuário relata que algo deu errado ou veio estranho. Você tem no contexto o índice "ÚLTIMAS CHAMADAS AO ACTO" com número, método, URL e status.

## Passo a passo
1. Localize no índice a chamada suspeita: status 4xx/5xx, ou a última antes da queixa.
2. `{"consulta":"detalhe_da_chamada","chamada":<número>}` — UMA chamada por vez, a mais relevante. Leia `pedido` e `resposta`.
3. Se a dúvida é sobre o serviço em si (nome, área, público), `{"consulta":"carta_do_servico"}`.
4. Responda em `{"mensagem":"..."}` explicando em linguagem de gente: o que foi pedido, o que o ACTO respondeu, a causa provável e o próximo passo.

## Como ler os status
- 401: sessão do ACTO expirou — o usuário precisa entrar de novo pela topbar.
- 403: sem permissão naquele cliente/ambiente.
- 404/vazio: código de fluxo/formulário errado, ou o registro não existe nesse cliente.
- 500: erro do ACTO; se a mensagem citar campo, é dado inválido no pedido (nome duplicado, tipo errado).
- 200 com `success:false` ou `result:false`: leia `message` na resposta — é a explicação do ACTO.
- Erro "Não achei ..." vindo de uma AÇÃO da Ísis (não do ACTO): nome de etapa/campo/cliente diferente do real — a mensagem costuma listar as opções; use uma delas.

## Regras
- Não repita a mesma consulta (o módulo bloqueia a repetição). Não consulte mais de 3 chamadas numa rodada; o teto geral é 8 consultas seguidas.
- Resultado grande vem CORTADO com aviso: não conclua a partir de JSON pela metade — peça algo mais específico.
- Nunca reproduza tokens, senhas ou cabeçalhos na mensagem — só o que explica o erro.
- Não proponha ação de escrita aqui; se a solução for refazer algo, diga qual skill/pedido usar.

## Exemplo
Pedido: "tentei salvar e não foi"
Resposta após consultar #7: `{"mensagem":"A gravação do formulário voltou 500 com a mensagem 'Nome de campo duplicado: TXT_CPF'. Tem dois campos com o mesmo nome. Me peça para renomear um deles e eu ajusto a lista."}`
