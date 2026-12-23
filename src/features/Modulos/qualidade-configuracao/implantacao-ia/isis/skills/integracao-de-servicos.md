---
nome: integracao-de-servicos
tipo: skill
titulo: Configurar integração de serviços no formulário (parâmetros por referência)
descricao: Cria ou abre uma integração de serviços do catálogo do ACTO no formulário aberto e sugere os parâmetros de entrada/saída copiando como outros formulários do cliente usam a mesma integração.
gatilhos: [integração, consultar CEP, buscar dados do contribuinte, chamar o webservice, parâmetros da integração, integrar com]
acoes: [configurar_integracao]
consultas: [integracoes_do_formulario, formulario_atual]
pre_requisitos: [formulario_salvo]
versao: 2
---
## Quando usar
"Esse formulário precisa consultar o CEP", "ligue a integração de contribuinte aqui igual ao outro formulário", "quais integrações este formulário tem?".

Se o pedido envolve **Entidade de Negócio** (mapear campos da entidade), use `mapear-integracao-entidade` — esta skill é para a integração comum, por parâmetros HTTP.

## Pré-requisito
Formulário aberto e já salvo no ACTO (integração se liga ao `codFormulario`).

## Antes de agir
1. `{"consulta":"integracoes_do_formulario"}` — se a integração já existe, a ação apenas abre para edição (e ignora `nome`, `executarNaAbertura` e `sugerirParametros`).
2. Se o usuário não disse o nome exato do catálogo, tente pelo nome aproximado: a busca é exata ou contida, e o erro lista até 15 opções do catálogo — repita com uma delas.

## Ação
`{"acao":"configurar_integracao", "integracao":"Consulta CEP", "nome":"CEP do requerente", "executarNaAbertura":false}`
- `nome` é o apelido no formulário; se omitir, usa o nome do catálogo.
- `executarNaAbertura: true` marca a execução automática ao abrir a solicitação.
- `sugerirParametros: false` só prepara a integração sem analisar outros formulários.

## O que acontece na tela
Abre "Integrações do Formulário" → "Nova Integração" com o catálogo escolhido, e roda "Sugerir parâmetros": cada parâmetro HTTP é casado com o campo deste formulário que tem o MESMO NOME do campo usado nos outros formulários. O usuário marca/desmarca e clica em "Salvar selecionados". A integração só é criada no ACTO ao salvar o primeiro parâmetro.

## Erros comuns
- "Nenhum outro formulário usa essa integração": não há referência — oriente a cadastrar os parâmetros à mão (parâmetro HTTP → campo, entrada/saída).
- Parâmetros "faltantes": o formulário não tem campo com o nome esperado; ofereça criar o campo com `campos-do-formulario` e repetir.
- Formulário não salvo: peça para salvar no ACTO primeiro.

## Exemplo
Pedido: "coloca a consulta de CEP nesse formulário como está no de Alvará"
Resposta: `{"acao":"configurar_integracao","integracao":"CEP"}`
