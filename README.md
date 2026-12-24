# IACTO React

Projeto independente com interface React e servidor próprio para comunicação com o ACTO. O Hub IACTO antigo não precisa ser iniciado.

## Organização do código

- `src/app/`: composição da aplicação, autenticação, layout e tema.
- `src/features/`: áreas independentes da interface e seus módulos de domínio.
- `src/shared/`: componentes, API, estilos e utilidades usados por mais de um módulo.
- `src/features/Modulos/`: interfaces organizadas por categoria e módulo.
- `tests/`: testes de integração da aplicação; testes unitários de domínio ficam em `tests/` junto ao módulo.
- `server/`, `api/` e `Vercel/`: integração e publicação do backend próprio.
- `.env.example`: referência a variáveis opcionais do servidor; valores são definidos no ambiente de execução, nunca no frontend.

## Executar

```sh
npm install
npm run dev
```

Abra o endereço informado pelo Vite. Em desenvolvimento, o próprio Vite inicia a API local. Para servir o build localmente, execute `npm run build` e depois `npm start`; acesse `http://127.0.0.1:3101`. O servidor escuta apenas conexões locais.

Para a versão temporária de testes na Vercel, com API em Vercel Functions e sem banco de dados, consulte [Vercel/README.md](Vercel/README.md) e suas limitações.

## Acompanhamento de OSs

Abra **Monitoração & Saúde do Ambiente → Acompanhamento de OSs**, entre com sua conta ACTO e selecione o cliente e o serviço. Não há login separado no IACTO. O servidor guarda o token ACTO em memória e expõe à interface apenas uma sessão temporária; reiniciar o servidor encerra as sessões. Nenhuma senha é gravada.

Os indicadores e a lista paginada mostram as OSs abertas retornadas pelo ACTO para o serviço escolhido. As consultas são somente leitura e repetidas sem sobreposição, com pausa em aba oculta e recuo em caso de falha. A lista e a série ficam apenas em memória; concluídas e histórico anterior não estão conectados. A aba Saúde geral do ambiente e os demais módulos continuam em desenvolvimento.

É necessário acesso de rede às APIs ACTO e uma conta autorizada no ambiente escolhido. Esta configuração destina-se ao uso local; publicação para outros usuários exige configurar HTTPS, controles de acesso e infraestrutura próprios. As permissões de usuários e grupos do Hub antigo ainda não foram migradas.

Os cálculos e a normalização do catálogo foram reaproveitados do módulo original. Execute `npm test` para verificar os contratos com dados simulados, sem acessar o ACTO.

## Categorias de módulos

O menu apresenta as categorias Solicitações, Qualidade & Configuração, Monitoração & Saúde do Ambiente, Automação & Documentos e Referência. Acompanhamento de OSs, Verificação de OS duplicada, Exclusão de Fluxo em lote e Ações em Lote estão disponíveis; consulte também as seções dos outros módulos implementados abaixo. A documentação e o manual ainda não estão conectados.

## Ações em Lote

Em **Solicitações → Ações em Lote** (`/solicitacoes/acoes-em-lote`), entre com sua conta ACTO, escolha o cliente e consulte até 10 serviços. Selecione OSs e confirme **Assumir e avançar** ou **Cancelar**, com motivo obrigatório no cancelamento. A fila divide até 1000 OSs em trabalhos de 100, processa uma execução por vez e apresenta progresso, erros e pendências de decisão. Não há repetição automática de escritas incertas.

Também há criação, edição, pausa, exclusão e execução imediata de **rotinas agendadas**, com intervalo/horários de Brasília e credenciais próprias cifradas. É necessário configurar `IACTO_LOTE_CHAVE` no ambiente do servidor, preservando a mesma chave entre reinícios. Sem ela, somente as rotinas ficam indisponíveis, com aviso explícito. O cofre fica em `data/acoes-lote/rotinas.enc` (ou sob `IACTO_DADOS_DIR`).

Organização, configuração do cofre, contratos, limites e cuidados operacionais: [README do módulo](src/features/Modulos/solicitacoes/acoes-em-lote/README.md). A fila manual é volátil; rotinas e seu último resultado são persistidos, mas escritas interrompidas não são retomadas automaticamente. Testes usam ACTO simulado, sem alterações em OSs reais.

## Painel de Acompanhamento

Em **Solicitações → Painel de Acompanhamento** (`/solicitacoes/painel-de-acompanhamento`), a página **Solicitações em tempo real** reproduz o fluxo do `iACTO/Painel de Acompanhamento/painel.html`, em vez de abrir Acompanhamento de OSs. Entre no ACTO, escolha cliente/ambiente, marque vários serviços e clique em **Buscar solicitações**. A lista lateral permite buscar nome/código, selecionar/limpar os serviços exibidos e recolher a seção. O cabeçalho mostra clientes disponíveis, serviços, selecionados e OSs recebidas. Os outros tipos de painel continuam desabilitados como no original.

Usa o catálogo `ObterCatalogoServico` e a pesquisa de acompanhamento do ACTO com `codStatus: -1` (abertas), lotes de três catálogos, seleção completa em `CodCatalogosTodos` e até 9.999 registros por lote, como no original. Até dois lotes são lidos simultaneamente. Como no proxy original, um bearer recusado é renovado na própria conta/cliente e a leitura é repetida uma única vez; lotes simultâneos compartilham a renovação. Cortes e falhas de lotes ficam explícitos; não são apresentados como uma contagem completa. Uma falha total mantém a última leitura marcada como desatualizada. Trocar cliente ou seleção cancela leituras e limpa resultados para não misturar contextos.

São três gráficos: **solicitações por serviço/etapa**, **solicitante por etapa** e **solicitante × soma de dias em aberto**. Cliques nos gráficos filtram a lista agrupada por serviço; também há pesquisa por texto, múltiplas etapas e solicitante. As colunas base e as colunas dinâmicas do ACTO podem ser mostradas, ocultadas, renomeadas e reordenadas, com preferências locais. Links de OS usam o site do ambiente, não a API Azure.

**Exportar CSV** inclui todas as OSs da consulta, como no original, com proteção contra fórmulas do Excel. **Exportar PDF** abre a impressão do navegador, com gráficos e os grupos expandidos da lista filtrada. A atualização automática começa somente ao clicar em **Iniciar**, com intervalo de 1 a 60 minutos (padrão 5), contagem regressiva e botão **Parar**; não inicia consultas sobrepostas. Uma sessão local temporária pode ser restaurada ao recarregar a aba, separada por usuário local. Senhas não são persistidas no navegador; o bearer real ACTO fica apenas no servidor, e os dados das OSs não são persistidos.

### Alertas por e-mail do Painel

O botão **Alertas** permite criar, editar, ativar/pausar, excluir e testar alertas de OSs paradas na etapa. Defina os serviços, nomes exatos das etapas (vazio = qualquer etapa), tempo na etapa, destinatários, conta ACTO de execução e intervalo e/ou horários de Brasília. O cliente/ambiente são os selecionados no painel; a lista é isolada por conta, ambiente e cliente. A conta de execução pode ser diferente, mas precisa ter acesso ao mesmo cliente. A senha é validada antes de salvar; vazia na edição mantém a anterior.

O limite de tempo usa **dataInicioEtapaAtual**, não a data de abertura; datas ausentes/inválidas são informadas e não causam alertas falsos. Havendo OSs na condição, o envio contém snapshot agrupado por etapa e planilha `.xls` em formato HTML, como no original. Testar exige confirmação na tela e pode enviar e-mail real. Falha ou corte de leitura não envia uma planilha incompleta; entrega parcial/incerta é sinalizada sem reenvio automático.

Configuração somente no ambiente do servidor:
- `IACTO_PAINEL_CHAVE`: chave própria de 64 dígitos hexadecimais para AES-256-GCM. Gere uma única vez (por exemplo, `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), guarde fora do código e preserve entre reinícios. **Nunca gere outra chave se o cofre já existir.** Sem ela, somente os alertas ficam indisponíveis, com aviso. O cofre é `data/painel/alertas.enc` (ou sob `IACTO_DADOS_DIR`), com credenciais e definições cifradas. Chave errada/corrupção bloqueia sem sobrescrever. Proteja diretório e variáveis com permissões da conta que executa o servidor.
- SMTP: `SMTP_HOST`, `SMTP_PORT` (587 por padrão), `SMTP_USER`, `SMTP_PASS` e `SMTP_FROM`. Porta 465 usa TLS direto; demais portas exigem STARTTLS. `SMTP_SECURE=true` permite TLS direto em outra porta. Não coloque senhas no frontend, no repositório nem no documento de atividades. Sem SMTP, o painel de leitura funciona e as definições podem ser salvas, mas os envios ficam indisponíveis.

O servidor precisa permanecer ligado. O agendador verifica a cada 20 segundos, executa um alerta por vez e persiste o próximo horário antes de ler/enviar, evitando repetição do mesmo disparo após reinício. Execuções interrompidas não são retomadas; horários vencidos há mais de duas horas são registrados como não executados. Limites: 25 alertas por conta/ambiente/cliente, 200 no servidor, 1.000 serviços por consulta/alerta, 20 destinatários, 24 horários, intervalo de até 10.080 minutos e tempo limite de até 525.600 minutos. Credenciais, OSs e e-mails reais não são usados pelos testes.

## Implantação IA

Em **Qualidade & Configuração → Implantação IA**, crie e edite fluxos e formulários do ACTO com a Ísis. É a portagem do módulo do IACTO original. Estrutura, variáveis de ambiente e limites em [`README.md` do módulo](src/features/Modulos/qualidade-configuracao/implantacao-ia/README.md).

## Exclusão de Fluxo em lote

Em **Automação & Documentos → Automação → Exclusão de Fluxo em lote**, selecione fluxos para ver o que acontece antes de excluir (previsão de arquivamento e o porquê, serviços, OSs abertas, alertas e cópias de campo), informe o motivo, confirme e o resultado é conferido no ACTO (arquivado, excluído, recusado ou não confirmado). Detalhes e proteções em [`README.md` da ferramenta](src/features/Modulos/automacao-documentos/automacao/exclusao-fluxo-lote/README.md).

## Verificação de OS duplicada

Em **Automação & Documentos → Automação → Verificação de OS duplicada**, entre com sua conta ACTO, selecione cliente e marque um ou mais serviços. Confirme a seleção, escolha o status e carregue as OSs. Os códigos selecionados são enviados juntos em `CodCatalogos` e `CodCatalogosTodos` em todas as páginas, como na consulta do ACTO. A busca não remove serviços já marcados; é possível selecionar os serviços exibidos ou limpar a seleção. Use **Trocar serviços** para revisar a consulta.

Por padrão são consultados todos os status disponíveis à conta; também é possível escolher pendentes/em atendimento, pendente, em atendimento, finalizado ou cancelado. Alterar o status exige carregar as OSs novamente. Escolha um ou mais campos do grid e inicie a comparação. Todos os campos selecionados devem coincidir, ignorando maiúsculas/minúsculas e espaços nas pontas. OSs com qualquer campo escolhido vazio ficam fora da comparação. A comparação inclui OSs de todos os serviços selecionados; campos ausentes em um serviço são tratados como vazios. Os dados permanecem em memória, são somente de leitura e não são alterados no ACTO.

O período opcional usa a data de abertura do grid (`dataCriacaoFmt`) e inclui os dias inicial e final. O filtro é aplicado localmente após carregar as OSs, portanto não acelera a consulta ao ACTO. Com período ativo, OSs sem data reconhecível são excluídas e informadas no aviso.

O resultado apresenta indicadores de grupos, OSs comparadas, não comparadas e OSs duplicadas. Este último conta todas as OSs pertencentes aos grupos encontrados, inclusive a primeira OS de cada grupo.
Cada OS do resultado mostra seu status retornado pelo ACTO, mesmo quando status não é um dos campos usados na comparação. Ao selecionar vários serviços, a grade também mostra o serviço de cada OS.

A leitura ocorre em páginas. Se o total de OSs mudar, a consulta continua com um aviso: a lista pode ficar incompleta ou desatualizada e OSs repetidas na leitura são consideradas uma só vez. Com vários serviços, os campos das páginas são reunidos, pois cada serviço pode ter colunas diferentes. Falhas, alterações nas colunas de uma consulta de serviço único, páginas incompletas ou OSs repetidas sem mudança detectada no total interrompem a análise. Alterações simultâneas sem mudança de total também podem passar despercebidas; para dados que mudam durante a consulta, repita a verificação. A disponibilidade de OSs encerradas e o formato dos campos dependem da API e das permissões ACTO; valores complexos não são comparados automaticamente.

Se o ACTO não informar as colunas em alguma página, campos dinâmicos reconhecidos nas OSs são apresentados por código e um aviso informa que a lista de campos pode estar incompleta. Se faltarem as OSs ou o total necessário para paginar, a consulta é interrompida com uma mensagem específica.

A aba lateral **Reportar** permite registrar problema ou melhoria **de teste** com prioridade baixa, média, alta ou urgente na memória do servidor Node local e os mostra em Administração → Problemas reportados. A prioridade inicial é média; relatos antigos sem prioridade aparecem como não informada. Não envia e-mail; os dados desaparecem ao reiniciar. Capturas e anexos não são filtrados, e as contas de teste não são autenticação real: não use dados sensíveis. Dentro da Inteligência Organizacional, o reporte continua usando o painel próprio (veja abaixo).

O **Assistente IACTO** responde localmente a perguntas de localização de algumas telas, como QA do fluxo e Verificação de OS duplicada, e só navega depois da confirmação, respeitando as abas permitidas à conta. É uma lista limitada de perguntas, não uma IA local. Na conversa geral com a Ísis, perguntas de localização reconhecidas também oferecem navegação por botão ou confirmação por texto. Perguntas não reconhecidas podem ser encaminhadas à **Ísis**, usando login pessoal ACTO e autorização da conta corporativa GitHub; é preciso enviar a pergunta manualmente após conectar. No assistente geral não é preciso selecionar cliente; os módulos que precisam de cliente continuam solicitando essa escolha. A pergunta e um guia de funcionalidades filtrado pelas permissões da conta são enviados ao Copilot corporativo; a tela não é enviada pelo assistente geral. Não inclua dados sensíveis. O guia é mantido em `src/features/assistente/conhecimento.js` e deve ser atualizado quando módulos ou suas limitações mudarem. Na Inteligência Organizacional, o acesso à Ísis específica do módulo continua disponível pelo assistente.

## Inteligência Organizacional

Em **Automação & Documentos → Inteligência Organizacional**, entre com a conta ACTO e escolha o cliente. Todos os dados são lidos ao vivo do ACTO com a conta do usuário (não há carga agendada nem banco de dados). Código em `src/features/Modulos/automacao-documentos/inteligencia-organizacional/`:

| Pasta | Conteúdo |
| --- | --- |
| `pages/` | Casca do módulo: sessão, navegação entre lista e detalhes, painéis das abas laterais |
| `estruturas/` e `vinculos/` | Tela 1: indicadores, lista de estruturas, busca, ordenação, paginação e pesquisa de vínculos com "Saber mais" |
| `exportacao/` | Exportação de estruturas e dados em CSV (UTF-8 com BOM, separador `;`, partes dentro do limite de linhas do Excel) |
| `detalhes/` e `edicao/` | Tela 2: árvore, abas Integrantes/Local/Serviço/Entidade, pesquisa de vínculos, ações em lote (leitura) e edição |
| `isis/` | Assistente Ísis (aba "?") |
| `reportar-problema/` | Reportar problema ou melhoria (aba "!") |
| `services/`, `lib/`, `styles/` | Acesso ao ACTO, regras puras e estilos |

- **Edição grava no ACTO**: renomear, criar subestrutura, excluir (com motivo), grupo de trabalho, operadores na distribuição, integrantes, locais e entidades. Uma gravação por vez, sem repetição automática, com releitura depois de qualquer tentativa; quando não é possível saber se o ACTO aplicou a alteração, a tela informa que o resultado é incerto. Serviços são alterados no fluxo do serviço, não aqui.
- **Servidor**: `POST /api/inteligencia/acto` é um proxy restrito a uma lista fixa de método + caminho (`server/inteligencia/proxyActo.js`); qualquer outro endpoint é recusado (403). Recusas explícitas do ACTO voltam como 422 e falhas de servidor/rede como 502.
- **Ísis**: conexão pela conta GitHub Enterprise da Eicon de cada pessoa (device flow). O token do GitHub fica só em memória na sessão do servidor e nunca chega ao navegador; sair da conta ACTO ou reiniciar o servidor exige reconectar. Variáveis: `GHE_HOST`, `GHE_API`, `GHE_CHAT`, `GHE_CLIENT_ID`, `GHE_PERMITIR_HTTP`, `GHE_HOSTS_PERMITIDOS`, `GHE_SILENCIO_MS`, `GHE_TETO_MS`, `GHE_TIMEOUT_MS`. Atrás de nginx, desligue o buffering da rota (o servidor envia `X-Accel-Buffering: no`). O contexto da tela é filtrado (CPF, e-mail, tokens etc.) antes de sair.
- **Reportar**: os relatos de problemas ou melhorias, com prioridade, ficam em arquivo local (`data/relatos/relatos.jsonl`, pasta configurável por `IACTO_DADOS_DIR`; ignorada pelo Git), com ID `INO-0001`, limites de tamanho/anexos do original, ocultação de dados pessoais e limite de 6 envios a cada 10 minutos por sessão. Notificação opcional por `IACTO_RELATOS_WEBHOOK_URL` (https, formato Teams). Ainda sem captura de tela, e-mail, Azure DevOps ou tela de Admin para consultar os relatos.
- **Limitações**: sem a carga agendada do original, os totais e a pesquisa de vínculos consultam o ACTO estrutura por estrutura (até 5 em paralelo) e podem demorar em clientes grandes; o resultado fica em cache de 10 minutos nesta sessão do navegador. Ações em lote da Tela 2 cobrem só os passos de leitura, como no original.

## Verificação de Cadastro

Em **Automação & Documentos → Verificação de Cadastro**, entre com a conta ACTO, informe CPF, e-mail ou nome, escolha um ou mais ambientes e acompanhe cada resposta ao vivo. Código em `src/features/Modulos/automacao-documentos/verificacao-cadastro/` (`pages/`, `components/`, `desligamento/`, `hooks/`, `services/`, `lib/`, `styles/`) e `server/verificacaoCadastro/`.

- **Como a pessoa é localizada**: ao entrar, o sistema **tenta o login em todos os ambientes** com a mesma conta e mostra, por ambiente, se o acesso foi confirmado e quais clientes a conta enxerga (por exemplo, ACTO, Gestão Urbana Osasco, Prefeitura Municipal de Osasco). Na verificação, **cada cliente é consultado separadamente e nunca se para no primeiro acerto**; o resultado aparece numa tabela por cliente (com "Detalhes" e "Tentar novamente" por cliente). Para cada cliente são usadas duas fontes confirmadas nas capturas do ACTO: a busca de usuários do cliente (`PesquisarUsuarios`, que acha quem não está em nenhuma estrutura) e a lista de integrantes de cada estrutura (`PesquisarUsuariosPorEstrutura`, com nome, CPF e e-mail). CPF e e-mail são comparações exatas; nome pode devolver homônimos ("Revisar correspondências").
- **Estados**: *Encontrado*, *Não encontrado* (só quando toda a varredura do cliente respondeu), *Não foi possível verificar* (login recusado, timeout, falha de cliente ou estrutura, lista vazia) e *Acesso necessário*. Falha nunca vira "não encontrado". O resultado do ambiente é o conjunto dos clientes: um cliente sem resposta impede o "não encontrado" do ambiente.
- **Credenciais**: a conta informada no acesso é mantida só na memória da tela e enviada a cada consulta; o servidor a usa para autenticar aquele ambiente e não a guarda. Ambientes que recusaram a conta no login não são tentados de novo na verificação: pedem outra credencial só para aquele ambiente (sem reaproveitá-la), ou podem ser pulados. Após 3 credenciais recusadas no mesmo ambiente, novas tentativas ficam bloqueadas por 15 minutos.
- **Privacidade**: nada é gravado (sem banco, histórico, cache, armazenamento do navegador ou logs com os dados). CPF completo, formatado, e e-mail completo aparecem no resumo, nos resultados por cliente e no resultado final/popup. Os dados pessoais não são acrescentados à URL; senha e hashes nunca saem do servidor.
- **Estruturas organizacionais**: opcional; lista as estruturas (com caminho) onde a pessoa é integrante e se é atribuível a gestor. **Grupos e permissões** aparecem como "não foi possível consultar": nenhuma API que liste os grupos de uma pessoa foi confirmada.
- **Desligamento**: as etapas de CPF, conferência do nome e revisão por ambiente funcionam (somente leitura). A **desativação e a revogação de acessos não estão disponíveis**: não há API de desativação confirmada nos ambientes, então o botão fica bloqueado e as contas aparecem como "Não executável". Para habilitar, é preciso capturar (HAR) a chamada de desativação e confirmar o contrato.
- **Telas compactas e resultado**: o painel "Acesso por ambiente" e cada cartão de ambiente começam **recolhidos** e abrem com o `>` (o cartão abre sozinho quando pede outra credencial). Quando a última consulta termina, um **popup** mostra o resultado (indicadores, cada ambiente e cada cliente, com as pessoas encontradas) e o mesmo conteúdo fica na seção **Resultado final**, no fim da página (`components/ResultadoFinal.jsx`, `PopupResultado.jsx`, `lib/resultadoFinal.js`).
- **Desempenho**: a varredura consulta cada estrutura (5 em paralelo, 2 clientes por vez por ambiente) e pode demorar em ambientes e clientes grandes. Cada consulta de integrantes tem limite de 20 segundos; se uma estrutura não responder, ela é marcada como não verificada e a varredura continua, apresentando o resultado como parcial. CPF/e-mail sem estruturas pedidas param no primeiro acerto **dentro de cada cliente**.

## Login de teste e Organização de Tarefas

Ao abrir o app aparece a tela inicial de login. **Login a mão** leva ao formulário de usuários de teste; a opção Microsoft e o suporte ainda não estão disponíveis. A sessão vale por aba e **Sair** volta ao login. Código e instruções em `src/app/autenticacao/` (README próprio).

A aba **Organização de Tarefas** (`src/features/organizacao-tarefas/`, README próprio) é um quadro Kanban no estilo Trello. Os dados ficam no `localStorage` e as ações são registradas em nome do usuário logado; os dois usuários de teste compartilham quadros (adicione um ao outro em *Compartilhar*).


## Auditoria, Administração e Conta

- **Auditoria** (Qualidade & Configuração → Abrir Auditoria): o **QA do fluxo** abre uma tela funcional própria, descrita abaixo. As outras ferramentas continuam visuais, em `src/features/Modulos/qualidade-configuracao/auditoria/mini-modulos/`, e suas ações ACTO mostram "Serviço em desenvolvimento".
- **Administração** (`src/features/administracao`): visual, só para administradores.
- **Configuração da conta** (`src/features/conta`): abre ao clicar no nome, na barra superior.

## QA do fluxo + Ísis QA

Em **Qualidade & Configuração → Auditoria → QA do fluxo**, ou `/qualidade&configuracao/auditoria/qa-do-fluxo`, entre no ACTO e escolha cliente/ambiente. A Ísis é opcional: conectada antes de rodar o QA, revisa o resultado etapa por etapa. O motor completo do QA original foi preservado: seleção de serviços, coleta, regras, rastreio de falhas, filtros, campos ignorados, reauditoria, JSON e ZIP com PDF/XLSX por serviço, além dos editores de estruturas, ações, condições e correções confirmadas.

A **Biblioteca da Ísis** (na mesma tela) junta documentos enviados, correções da equipe (botão **Ísis errou?**) e o aprendizado das auditorias; todas as Ísis do IACTO React usam esse conhecimento, junto com os manuais e os READMEs liberados. Os dados ficam em `data/biblioteca-isis/` (ou sob `IACTO_DADOS_DIR`). Detalhes no [README do QA do fluxo](src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/README.md).

Na investigação aprofundada, a Ísis faz uma **nova coleta somente leitura**, verifica o vínculo serviço/fluxo, investiga formulários, campos, integrações, ações, condições e cópias e compara regras/documentos informados. O relatório separa defeitos confirmados, itens a investigar, falsos positivos, configurações corretas e inconclusivos, com evidência, rastreio, impacto e orientação. A confirmação de envio ao Copilot corporativo é explícita; credenciais e dados pessoais são ocultados. A IA nunca aplica correções. As ferramentas clássicas de correção **podem alterar configurações reais**, sempre com confirmação.

Os modelos são atualizados da conta corporativa; o seletor mostra o multiplicador quando fornecido pelo serviço, e o resultado mostra tokens informados pelo Copilot e número de chamadas. Não há cálculo de preço sem dados da licença. O sistema divide lotes conforme o limite de entrada e a janela total, sem descartar evidências; um item que não couber nem sozinho é informado antes do envio.

O login GitHub Enterprise Eicon usa device flow e exige licença/modelo disponível. Tokens reais ficam no servidor, em cofre AES-256-GCM separado por conta/ambiente; podem ser restaurados após novo login ACTO. A chave fica fora do projeto ou é fornecida por `IACTO_ISIS_CHAVE`; preserve-a entre reinícios. Não exponha o servidor nem arquivos de dados a outros usuários.

[Organização, APIs, cofre, limites e operação](src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/README.md). A auditoria é de **configuração**, não prova de execução de uma OS. Testes e validação de interface usam ACTO/GHE fictícios, sem consultas ou mudanças reais.
