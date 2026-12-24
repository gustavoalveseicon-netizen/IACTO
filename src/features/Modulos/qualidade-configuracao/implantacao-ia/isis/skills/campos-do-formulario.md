---
nome: campos-do-formulario
tipo: skill
titulo: Criar, alterar e remover campos do formulário aberto
descricao: Monta ou altera a lista de campos do formulário no editor (criar campo de CPF, acrescentar telefone, remover campo, mudar legenda, obrigatoriedade, largura ou máscara).
gatilhos: [crie um campo, acrescente, remova o campo, monte um formulário, mude a legenda, torne obrigatório, largura, máscara]
formatos: [campos]
consultas: [formulario_atual, campos_do_subformulario, formulario_padrao]
pre_requisitos: [cliente_selecionado]
versao: 5
---
## Quando usar
Qualquer pedido que mexa nos CAMPOS de um formulário: criar, acrescentar, remover, renomear legenda, mudar obrigatoriedade, largura ou máscara. Sem formulário aberto, responda mesmo assim: o módulo abre um em branco e coloca os campos nele.

Vale também para o formulário do RASCUNHO do fluxo aberto no editor embutido (o contexto diz "formulário do rascunho"): o mesmo formato 1, só que o resultado vai para o rascunho — nada vai ao ACTO até o usuário criar/alterar o fluxo. Nesse caso os `codFormularioCampo` podem vir como `"iaDraft_N"`; use-os iguais. Os campos herdados do cabeçalho/rodapé do formulário padrão nunca são excluídos.

Não é para: opções de Combo/Radio (`itens-de-campo`), ocultar campo por valor (`regras-de-invisibilidade`), fluxo novo (`plano-de-fluxo`).

## Antes de agir (só o necessário — cada consulta gasta tokens)
1. Para CRIAR campos não precisa de consulta nenhuma.
2. Para alterar ou excluir um campo que você não consegue identificar pelo nome, e a lista NÃO está no contexto: `{"consulta":"formulario_atual"}`.
3. Se o pedido é sobre o que há DENTRO de um Subformulário (tipoCampo 24, com `subformulario=<código>`), `{"consulta":"campos_do_subformulario","subformulario":<código>}`. Esses campos são de OUTRO formulário: para alterá-los, oriente a abrir o subformulário no editor (campo no canvas → "ver campos" → "Abrir subformulário no editor").
4. Para montar um formulário inteiro sem o exemplo padrão no contexto, `{"consulta":"formulario_padrao"}` para copiar nomenclatura e máscaras reais.

## Como responder (formato 1 do contrato)
UM OBJETO JSON SÓ COM O QUE MUDA — nunca o formulário inteiro:
`{"criar":[...], "alterar":[...], "excluir":[...]}` (use só as chaves necessárias)
- criar: `{"nome":"TXT_NOME_COMPLETO","legenda":"Nome Completo","tipoCampo":2,"largura":6,"obrigatorio":true}`; omita `descricao` vazia;
- alterar: `{"codFormularioCampo":1201,"legenda":"Novo rótulo"}` (ou `"campo":"<nome>"`) só com as propriedades que mudam;
- excluir: `[1202, "TXT_FAX"]` (códigos ou nomes), só quando o usuário pedir para remover.
O que não for citado fica exatamente como está.

## O que a edição altera de fato
Em campo EXISTENTE só mudam `legenda`, `descricao`, `obrigatorio`, `largura`, `mascara` e `opcoes`. `nome` e `tipoCampo` são ignorados: para trocar o tipo ou o nome, é excluir e criar outro (o campo novo não herda dados de OS já abertas — avise). Campos novos entram numa seção nova no fim; a ordem dos existentes não muda por aqui.

## Regras que o módulo valida
- `tipoCampo`: 1 Label (título de seção/acordeon), 2 Caixa de Texto, 3 Área de Texto, 4 Checkbox, 5 Radio, 7 Combobox (opções fixas e poucas), 9 Data, 11 Arquivo, 21 Entidade de Negócio (cadastro existente — prefira 21 a 7 para cliente, unidade, servidor). Outro valor vira 2. Não crie 24 (Subformulário) por aqui.
- `nome` em MAIÚSCULAS, sem espaço/acento (o módulo normaliza e resolve duplicata com sufixo _2), prefixo por tipo: LBL_, TXT_, TXA_, CHK_, RAD_, CBO_, DT_, ARQ_, ENT_.
- `largura` 1 a 12 (12 = linha inteira; fora da faixa vira 12). Os campos fluem na grade em sequência.
- `mascara` só em tipo 2 e com formato conhecido: maskcpf, maskcnpj, maskcep, maskphone, maskphonecel, maskrg, masknumber, maskdecimal, maskmoney, maskdate, maskboletobancario. Valor desconhecido é descartado. Para tirar a máscara, mande `"mascara":""`.
- Endereço nunca é um campo só: TXT_CEP (maskcep), TXT_TIPO_LOGRADOURO, TXT_LOGRADOURO, TXT_NUMERO, TXT_COMPLEMENTO, TXT_BAIRRO, TXT_CIDADE, TXT_UF.
- Ordem lógica: identificação → contato → detalhes → anexos.

## O que acontece na tela
Os campos entram no canvas (novos em verde). O usuário revisa e clica em "Salvar Formulário" — nada vai ao ACTO antes, e só os campos realmente mudados são enviados. Itens de Combo/Radio, regras e integrações vêm DEPOIS de salvar. No formulário do rascunho, a mudança já fica guardada no rascunho e propaga para as etapas seguintes; o ACTO só muda ao criar/alterar o fluxo.

## Erros comuns
- Devolver o formulário inteiro: gasta tokens à toa. Só o que muda.
- Combobox (7) para cliente/unidade/servidor: é Entidade de Negócio (21).
- CPF sem `maskcpf`; celular sem `maskphonecel`.
- Prometer mudança de tipo ou de nome por edição — não acontece.
- Responder em prosa ou com JSON dentro de `mensagem`: nada é aplicado.

## Exemplo
Pedido: "acrescente CPF e celular obrigatórios"
Resposta: `{"criar":[{"nome":"TXT_CPF","legenda":"CPF","tipoCampo":2,"largura":4,"mascara":"maskcpf","obrigatorio":true},{"nome":"TXT_CELULAR","legenda":"Celular","tipoCampo":2,"largura":4,"mascara":"maskphonecel","obrigatorio":true}]}`
