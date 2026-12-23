# Regras de criação no ACTO (Implantação IA)

Resumo das skills e validações da Implantação IA. Itens marcados como "Convenção" são o padrão usado ao criar; uma divergência não é erro, no máximo informativa.

## Serviço e catálogo
- Serviço: criado com nome, entidade de negócio (nome único no cliente), descrição e pasta. Nasce ativo, sem fluxo, na pasta "SERVIÇOS EM CONSTRUÇÃO"; publicar no portal é configuração posterior.
- Serviço sem fluxo não aparece na pesquisa de serviços: é normal.
- Convenção de serviços: externo (portal, com carta e categoria), interno, agrupado (OS filha que copia campos da OS pai e avança a abertura sozinha), BD (cadastro gravado por entidade de negócio no encerramento), painel.

## Fluxo e etapas
- Etapas: nomes únicos; o fluxo precisa de pelo menos uma. Etapa recém-criada precisa ser salva antes de receber estruturas, ações, alertas, cópias e PDF.
- Etapa incluída no meio do fluxo exige rever os destinos das ações vizinhas, senão a nova etapa é pulada.
- Excluir etapa, formulário ou fluxo pode deixar OS órfã.
- Convenção de etapas: primeira é a abertura e a última o encerramento; 3 a 6 etapas, por responsável e momento; o encerramento repete o formulário bloqueado, grava na entidade e finaliza.
- Convenção de formulário: um por etapa (FOR_SERVICO_ETAPA), cumulativo: repete os campos das etapas anteriores como somente leitura e acrescenta os da etapa.

## Campos
- Tipos de campo: 1 Label (seção/acordeon), 2 Caixa de Texto, 3 Área de Texto, 4 Checkbox, 5 Radio, 7 Combobox, 9 Data, 11 Arquivo, 21 Entidade de Negócio, 24 Subformulário. Subformulário não pode conter subformulário.
- Nome e tipo de campo existente não mudam: para trocar é excluir e criar outro, e o novo não herda dados de OS abertas. Largura de 1 a 12.
- Máscaras só existem em Caixa de Texto: CPF, CNPJ, CEP, telefone, celular, RG, número, decimal, moeda, data e boleto.
- Convenção de nomes: maiúsculas, sem espaço ou acento, prefixos LBL_, TXT_, TXA_, CHK_, RAD_, CBO_, DT_, ARQ_, ENT_.
- Convenção de máscaras: CPF com máscara CPF, CNPJ com CNPJ, CEP com CEP, celular com celular.
- Convenção de endereço: 8 campos (CEP, tipo de logradouro, logradouro, número, complemento, bairro, cidade, UF), nunca um campo só.
- Convenção de seções: cada Label abre uma seção; etapa com 6 campos ou mais deve ter pelo menos 2 seções.
- Convenção de listas: cadastro que já existe (cliente, unidade, servidor) usa Entidade de Negócio; lista curta e fixa usa Combobox.

## Opções de Radio e Combobox
- Itens: cada opção tem texto e valor; o valor é o gravado na OS e o que condições e invisibilidade comparam. Apenas um item padrão; valores repetidos são ignorados. Pode vir de itens internos ou de um domínio.

## Fórmulas
- Fórmula existe em Caixa de Texto com máscara número, decimal, moeda, concatenar ou diferença de datas; o campo com fórmula fica somente leitura.
- Fórmula usa {código} para o valor de um campo, {HOJE} e {CTE100} para número fixo. Fora de chaves o ACTO lê algarismos como código de campo, e a conta sai errada.
- Fórmula não pode usar o próprio campo; o código deve ser de um campo do formulário (ou do subformulário). O ACTO lê em fórmula Caixa de Texto, Área de Texto, Checkbox, Radio, Combobox e Data.
- Fórmula aritmética: parênteses balanceados, operador entre os valores, ponto como separador decimal; Hoje não pode entrar numa conta.
- Fórmula de concatenação: operadores são ignorados e espaços removidos.
- Fórmula de diferença de datas: exatamente {data maior}-{data menor}, com formato do resultado escolhido; sem formato não calcula.
- Fórmula FRM: "FRM" maiúsculo no início vira JavaScript; só {código} é substituído, {HOJE} e {CTE} não.

## Ações e condições
- Ação da etapa: tipo (Avançar, Aprovar, Reprovar, Encaminhar, Cancelar, Concluir) com destinos no mesmo fluxo, diferentes da própria etapa, ou "encerra o fluxo" sem destino.
- Ação de saída: toda etapa precisa de uma; a última precisa de ação que encerra. Ação que encerra o fluxo antes do fim interrompe o processo cedo.
- Ação com vários destinos cria etapas paralelas e pede dependência.
- Condição de ação: etapa, campo e valor interno da opção. Ações iguais repetidas na mesma etapa são duplicidade.
- Convenção de confirmação: reprovar, cancelar e encerrar pedem confirmação.

## Estruturas
- Estrutura administradora gerencia e distribui; executora recebe e trabalha a OS; acompanhamento só visualiza. Toda etapa precisa de ao menos uma executora, senão a OS não chega a ninguém.

## Integrações
- Integração: vem do catálogo, liga-se a um formulário salvo, pode executar na abertura ou somente na ação. Sem parâmetros não faz nada.
- Parâmetro de integração: tem nome (chave do serviço), é entrada e/ou saída e tem uma única origem: campo do formulário (com o campo escolhido e sem valor fixo), valor fixo (preenchido e sem campo) ou estrutura JSON.
- Parâmetro "EntidadeNegocio" com valor fixo igual ao nome técnico da entidade e sem campo é como o ACTO registra a entidade escolhida: está correto.
- Mapeamento de integração com Entidade de Negócio traz e grava dados durante o fluxo; Entidade Composta grava no destino só no encerramento da OS.
- Pessoa física e jurídica vêm do Cadastro Único (API PRUC), em somente leitura.

## Cópia de campo
- Cópia de campo: acontece quando a OS avança; só entre etapas diferentes, com formulário, e entre campos do mesmo tipo (texto com texto, data com data). Pode ir para outro fluxo do cliente. Cópia repetida é desnecessária.
- Para o solicitante não redigitar: cópia mais campo somente leitura na etapa seguinte.

## Invisibilidade
- Regra de invisibilidade: a origem é Combobox, Radio ou Checkbox; uma regra por valor (inclusive sem valor); oculta campos do mesmo formulário. Ocultar campo obrigatório impede o avanço.

## Alertas e PDF
- Alerta por etapa: canais e-mail, aplicação e app; precisa de nome e destinatários.
- PDF da etapa: só vale com o PDF ligado; perfis solicitante, beneficiário, usuário identificado e executor; padrão A4 (21 x 29,7 cm) com margens de 2,5 cm; QR Code, paginação e assinatura digital são opcionais.
