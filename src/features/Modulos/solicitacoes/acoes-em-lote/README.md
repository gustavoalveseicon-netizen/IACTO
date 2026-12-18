# Ações em Lote

Módulo independente do Hub antigo, recriado a partir de `iACTO/Ações em lote`.
Abra **Solicitações → Ações em Lote**, ou `/solicitacoes/acoes-em-lote`.

## Organização

| Local | Responsabilidade |
| --- | --- |
| `pages/AcoesLotePage.jsx` | Sessão, consulta, seleção, confirmações e atualização do painel |
| `components/` | Acesso ACTO, filtros, diálogo, resultados e editor de rotinas |
| `services/acoesLoteService.js` | API local e identificação das OSs |
| `styles/acoes-lote.css` | Visual responsivo, com a paleta clara/escura do aplicativo |
| `server/acoesLote/operacoes.js` | Contratos ACTO, consulta, atribuição, avanço e cancelamento |
| `server/acoesLote/fila.js` | Execução sequencial, progresso, resultados e retirada da fila |
| `server/acoesLote/rotinas.js` | Validação de credenciais, CRUD e agendamento |
| `server/acoesLote/armazenamento.js` | Arquivo cifrado AES-256-GCM e gravação por substituição |
| `server/acoesLote/rotas.js` | Rotas autenticadas e isolamento por conta, ambiente e cliente |

## Fluxo e limites

- Login com a conta ACTO e escolha de um cliente disponível à conta. Senhas manuais não são persistidas.
- Até 10 serviços por consulta; páginas de 200, no máximo 20 páginas. Período, etapa, executor e horas paradas são filtros locais após a leitura.
- Consulta truncada, mudança no total ou repetição de OSs gera aviso de resultado parcial. Resposta inválida, página vazia prematura ou incompleta gera erro, não uma lista vazia de sucesso.
- Seleção por OS, página ou toda a consulta (quando cabe no limite). Máximo de 1000 OSs por envio, em trabalhos de até 100; máximo de 10 trabalhos ativos por conta/ambiente, incluindo clientes diferentes.
- Confirmação explícita antes de assumir/avançar, cancelar, resolver pendências, executar uma rotina imediatamente ou excluí-la. Cancelamento exige motivo.
- Uma execução de escrita por vez no servidor, compartilhada entre usuários e rotinas, com 1200 ms entre OSs. Chamadas deste módulo ao ACTO têm concorrência máxima 2; leituras têm orçamento de 30 s e escritas de 110 s. Cinco falhas de infraestrutura no mesmo endpoint/ambiente suspendem suas leituras por 60 s.
- As OSs são assumidas para o código que o ACTO devolve no login, nunca para um executor enviado pelo navegador. Valores existentes do formulário são preservados; campos FILE/SPACE não são enviados como valores.
- Sem ação única ou exatamente uma ação de classe `success`, a OS é assumida e fica pendente. Resolver exige escolher uma ação oferecida; o servidor relê a etapa e recusa o avanço se etapa ou opções mudaram. A resolução entra na mesma fila, sem reassumir a OS.
- Erros são apresentados por OS. Falhas incertas nunca são repetidas automaticamente: confira a situação no ACTO antes de uma nova tentativa. Expiração da sessão ou troca de cliente interrompe o restante do trabalho, preservando o resultado parcial.
- O identificador do envio evita repetir uma submissão manual na mesma sessão. Reenvio com o mesmo identificador e outro conteúdo é recusado. Depois de sair/reiniciar, confira o ACTO antes de reenviar.
- Somente trabalhos ainda na fila podem ser retirados; um trabalho iniciado não é interrompido. A fila manual fica em memória. São mantidos os últimos 40 trabalhos encerrados, preservando também trabalhos com pendências não resolvidas; sessões e fila manual não sobrevivem ao reinício.

## Rotinas e cofre

As rotinas usam o ambiente e cliente selecionados na tela; a conta da execução pode ser outra, mas precisa ter acesso a esse mesmo cliente. Para outro ambiente/cliente, entre nesse escopo antes de cadastrar. Isso mantém lista, histórico e alterações isolados por cliente.

É necessário definir **IACTO_LOTE_CHAVE** no ambiente do processo do servidor: 32 bytes aleatórios representados por 64 caracteres hexadecimais. Sem a chave, ações manuais continuam funcionando; a tela informa que rotinas estão indisponíveis.

Gere e guarde a chave **uma única vez**. Exemplo PowerShell, em uma sessão local confiável:

```powershell
$chave = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
[Environment]::SetEnvironmentVariable('IACTO_LOTE_CHAVE', $chave, 'User')
$env:IACTO_LOTE_CHAVE = $chave
npm run dev
```

Depois, preserve a mesma chave nos próximos processos; reinicie o VS Code para que novos terminais herdem a variável de usuário. Não gere uma chave nova sobre um cofre existente. Não inclua a chave em código, Git, logs, capturas ou documentação. Em implantação, prefira o gerenciador de segredos da infraestrutura.

O arquivo fica em `data/acoes-lote/rotinas.enc`, sob `IACTO_DADOS_DIR` quando configurado. A pasta padrão está ignorada pelo Git. Todo o registro, incluindo credenciais e último resultado, é cifrado; a API nunca devolve a senha. Restrinja o diretório e a variável às contas autorizadas do sistema operacional (ACLs no Windows). Faça backup do arquivo e da chave separadamente.

Credenciais e acesso ao cliente são conferidos antes de criar/editar. Senha vazia na edição mantém a anterior; mudar a conta exige nova senha. Falha na validação não substitui credenciais válidas. Chave incorreta ou arquivo corrompido bloqueia o cofre sem sobrescrevê-lo.

- Intervalo de 1 a 10080 minutos e/ou até 24 horários fixos, no horário de Brasília (UTC−3). O agendador verifica a cada 30 s; o servidor deve permanecer ligado.
- Uma rotina não se sobrepõe a si mesma. Execução imediata também entra na fila; cada execução consulta os filtros salvos e aplica no máximo 200 OSs, sinalizando qualquer corte.
- Horários consumidos são persistidos antes do início. Atraso superior a duas horas não é executado automaticamente. Ao reiniciar, execuções em andamento ficam sinalizadas como interrompidas, sem retomada das escritas.
- Pausar/editar/excluir uma rotina em execução é recusado; retire primeiro uma execução que ainda esteja na fila ou aguarde a conclusão. Pausar ou excluir não desfaz alterações anteriores no ACTO.
- O último resultado das rotinas é persistido; trabalhos manuais têm apenas histórico em memória. Pendências cujo executor da rotina foi alterado exigem conferência no ACTO.

## Validação

`node --test tests\acoes-lote.test.js tests\servidor.test.js` usa ACTO simulado, sem alterações reais. `npm run build` valida a interface e a integração. O controle de acesso do Hub antigo não foi migrado: o app continua destinado ao uso local, com as permissões efetivas da própria conta ACTO.
