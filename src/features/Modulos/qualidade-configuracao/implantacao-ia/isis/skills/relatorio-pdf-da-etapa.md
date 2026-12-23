---
nome: relatorio-pdf-da-etapa
tipo: skill
titulo: Configurar o relatório PDF de uma etapa (layout, perfis, paginação, QR Code)
descricao: Abre o modal "Etapa PDF" de uma etapa do fluxo aberto com o layout do relatório ajustado — ligar/desligar PDF, assinatura digital, perfis que acessam, tamanho da página, margens, paginação e posição do QR Code.
gatilhos: [pdf da etapa, relatório da etapa, etapa com pdf, assinatura digital, qr code, margens do relatório, paginação, marca d'água, caixa de texto do pdf, layout do pdf]
acoes: [configurar_pdf_etapa]
consultas: [etapas_do_fluxo]
pre_requisitos: [fluxo_aberto]
versao: 2
---
## Quando usar
Pedidos sobre o documento PDF que a etapa gera: "a etapa DEFERIMENTO gera PDF com assinatura digital", "coloque o QR Code no rodapé", "página A4 com margens de 2 cm", "libere o PDF para o solicitante". Não confunda com `gerar-bpmn` (PDF do DESENHO do fluxo).

## Antes de agir
`{"consulta":"etapas_do_fluxo"}` se os nomes das etapas não estão no contexto. A busca da etapa é exata ou contida; etapa recém-criada e ainda não salva não tem configuração de PDF — peça para salvar as etapas antes. Se o pedido é só ajustar margens/QR, mande junto `com_pdf:true` quando não souber se já está ligado: com o PDF desligado os demais campos ficam desabilitados.

## Como responder
`{"acao":"configurar_pdf_etapa", "etapa":"DEFERIMENTO", "com_pdf":true, "assinatura_digital":true, "perfis":{"solicitante":true,"executor":true}, "qrcode":"inferior_direito", "paginacao":"de"}`

- `com_pdf`: liga/desliga o relatório na etapa. Tudo o mais depende de estar ligado.
- `perfis`: `solicitante`, `beneficiario`, `usuario_identificado`, `executor` — só os citados mudam.
- `largura`/`altura` em cm (A4 = 21 × 29,7); `margens` `{superior, inferior, esquerda, direita}` em cm.
- `paginacao`: `"nenhuma"`, `"simples"` (1, 2, 3…) ou `"de"` (01 de 100). "Rodapé com página X de Y" → `"de"`.
- `qrcode`: `nenhum`, `superior_esquerdo`, `superior_centro`, `superior_direito`, `inferior_esquerdo`, `inferior_centro`, `inferior_direito`, `personalizado` (aí `recuo_horizontal`/`recuo_vertical` em cm). "Rodapé" = inferior, "cabeçalho" = superior; sem lado dito, use `_direito`.
- Só os campos citados mudam; o resto fica como está na etapa. Mande ao menos um.
- `restaurar_padrao:true` volta ao A4 com margens 2,5 e QR superior direito.

## O que fica manual
Marca d'água (upload de imagem) e caixas de texto com tags do formulário são feitas no próprio modal — oriente onde estão, não prometa gravar.

## Erros comuns
- Ajustar margens/QR com `com_pdf:false`: os campos ficam desabilitados.
- Inventar posição de QR fora da lista.

## Depois
Resuma o layout e peça confirmação em "Salvar Etapa PDF".
