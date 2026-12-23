# Exclusão de Fluxo em lote

Automação & Documentos → Automação → Exclusão de Fluxo em lote. Usa a conta ACTO do usuário e o cliente escolhido.

## Como o ACTO exclui um fluxo

Conferido no frontend oficial (`os.acto.net.br`): a tela "Fluxo de Serviço" chama `DELETE /api/Fluxo/Excluir` com `{ id, motivo }`. A operação é tratada como **anulação** e exige motivo. A consulta do ACTO mostra fluxos inativos junto dos ativos.

O ACTO não informa por que arquiva. A tela mostra uma **previsão** (arquivamento) com a origem de cada argumento e, depois de excluir, **confere** o resultado na consulta:

| Resultado | Significado |
| --- | --- |
| Arquivado | O fluxo continua na consulta como inativo. |
| Excluído | O fluxo não aparece mais na consulta. |
| Recusado | O ACTO recusou ou o fluxo continua ativo (mensagem do ACTO quando houver). |
| Não confirmado | A conferência falhou. O lote para; confira no ACTO antes de repetir. |

## Antes de excluir (análise automática ao selecionar)

Serviços vinculados, OSs abertas por serviço, etapas, alertas ativos e cópias de campo. Dado que não pôde ser lido aparece como `?`, nunca como zero.

## Proteções

- O servidor só exclui fluxo analisado nesta sessão e cliente, um por vez.
- Exige motivo (10 a 500 caracteres), a marcação "Li o que acontece" e a palavra `EXCLUIR`.
- Máximo de 20 fluxos por lote; **Parar após o atual** interrompe a fila; erro ou resultado não confirmado também interrompe.
- Relatório CSV do resultado.

## Arquivos

| Arquivo | O que é |
| --- | --- |
| `ExclusaoFluxoLotePage.jsx` | Login ACTO, lista, análise, confirmação e execução. |
| `analise.js` | Regras puras: impacto, previsão e classificação do resultado. |
| `exclusaoFluxoService.js` | Chamadas ao backend. |
| `server/exclusaoFluxo/rotas.js` | Leituras, análise e exclusão conferida. |

Na Vercel a análise fica na memória da instância; se outra instância atender, o servidor pede uma nova análise (nada é excluído).
