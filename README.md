# IACTO React

Projeto independente com interface React e servidor próprio para comunicação com o ACTO. O Hub IACTO antigo não precisa ser iniciado.

## Executar

```sh
npm install
npm run dev
```

Abra o endereço informado pelo Vite. Em desenvolvimento, o próprio Vite inicia a API local. Para servir o build localmente, execute `npm run build` e depois `npm start`; acesse `http://127.0.0.1:3101`. O servidor escuta apenas conexões locais.

## Acompanhamento de OSs

Abra **Monitoração & Saúde do Ambiente → Acompanhamento de OSs**, entre com sua conta ACTO e selecione o cliente e o serviço. Não há login separado no IACTO. O servidor guarda o token ACTO em memória e expõe à interface apenas uma sessão temporária; reiniciar o servidor encerra as sessões. Nenhuma senha é gravada.

Os indicadores e a lista paginada mostram as OSs abertas retornadas pelo ACTO para o serviço escolhido. As consultas são somente leitura e repetidas sem sobreposição, com pausa em aba oculta e recuo em caso de falha. A lista e a série ficam apenas em memória; concluídas e histórico anterior não estão conectados. A aba Saúde geral do ambiente e os demais módulos continuam em desenvolvimento.

É necessário acesso de rede às APIs ACTO e uma conta autorizada no ambiente escolhido. Esta configuração destina-se ao uso local; publicação para outros usuários exige configurar HTTPS, controles de acesso e infraestrutura próprios. As permissões de usuários e grupos do Hub antigo ainda não foram migradas.

Os cálculos e a normalização do catálogo foram reaproveitados do módulo original. Execute `npm test` para verificar os contratos com dados simulados, sem acessar o ACTO.

## Categorias de módulos

O menu apresenta as categorias Solicitações, Qualidade & Configuração, Monitoração & Saúde do Ambiente, Automação & Documentos e Referência. O Acompanhamento de OSs e a Verificação de OS duplicada estão disponíveis; as demais ferramentas de Automação e os outros módulos ainda estão em desenvolvimento. A documentação e o manual ainda não estão conectados.

## Verificação de OS duplicada

Em **Automação & Documentos → Automação → Verificação de OS duplicada**, entre com sua conta ACTO, selecione cliente e marque um ou mais serviços. Confirme a seleção, escolha o status e carregue as OSs. Os códigos selecionados são enviados juntos em `CodCatalogos` e `CodCatalogosTodos` em todas as páginas, como na consulta do ACTO. A busca não remove serviços já marcados; é possível selecionar os serviços exibidos ou limpar a seleção. Use **Trocar serviços** para revisar a consulta.

Por padrão são consultados todos os status disponíveis à conta; também é possível escolher pendentes/em atendimento, pendente, em atendimento, finalizado ou cancelado. Alterar o status exige carregar as OSs novamente. Escolha um ou mais campos do grid e inicie a comparação. Todos os campos selecionados devem coincidir, ignorando maiúsculas/minúsculas e espaços nas pontas. OSs com qualquer campo escolhido vazio ficam fora da comparação. A comparação inclui OSs de todos os serviços selecionados; campos ausentes em um serviço são tratados como vazios. Os dados permanecem em memória, são somente de leitura e não são alterados no ACTO.

O período opcional usa a data de abertura do grid (`dataCriacaoFmt`) e inclui os dias inicial e final. O filtro é aplicado localmente após carregar as OSs, portanto não acelera a consulta ao ACTO. Com período ativo, OSs sem data reconhecível são excluídas e informadas no aviso.

O resultado apresenta indicadores de grupos, OSs comparadas, não comparadas e OSs duplicadas. Este último conta todas as OSs pertencentes aos grupos encontrados, inclusive a primeira OS de cada grupo.
Cada OS do resultado mostra seu status retornado pelo ACTO, mesmo quando status não é um dos campos usados na comparação. Ao selecionar vários serviços, a grade também mostra o serviço de cada OS.

A leitura ocorre em páginas. Se o total de OSs mudar, a consulta continua com um aviso: a lista pode ficar incompleta ou desatualizada e OSs repetidas na leitura são consideradas uma só vez. Com vários serviços, os campos das páginas são reunidos, pois cada serviço pode ter colunas diferentes. Falhas, alterações nas colunas de uma consulta de serviço único, páginas incompletas ou OSs repetidas sem mudança detectada no total interrompem a análise. Alterações simultâneas sem mudança de total também podem passar despercebidas; para dados que mudam durante a consulta, repita a verificação. A disponibilidade de OSs encerradas e o formato dos campos dependem da API e das permissões ACTO; valores complexos não são comparados automaticamente.

Se o ACTO não informar as colunas em alguma página, campos dinâmicos reconhecidos nas OSs são apresentados por código e um aviso informa que a lista de campos pode estar incompleta. Se faltarem as OSs ou o total necessário para paginar, a consulta é interrompida com uma mensagem específica.

As abas laterais de reporte de problemas e do assistente são prévias nos demais módulos: não enviam relatos nem respondem perguntas enquanto esses serviços estão em desenvolvimento. Dentro da Inteligência Organizacional elas abrem painéis funcionais (veja abaixo).

## Inteligência Organizacional

Em **Automação & Documentos → Inteligência Organizacional**, entre com a conta ACTO e escolha o cliente. Todos os dados são lidos ao vivo do ACTO com a conta do usuário (não há carga agendada nem banco de dados). Código em `src/features/Modulos/automacao-documentos/inteligencia-organizacional/`:

| Pasta | Conteúdo |
| --- | --- |
| `pages/` | Casca do módulo: sessão, navegação entre lista e detalhes, painéis das abas laterais |
| `estruturas/` e `vinculos/` | Tela 1: indicadores, lista de estruturas, busca, ordenação, paginação e pesquisa de vínculos com "Saber mais" |
| `exportacao/` | Exportação de estruturas e dados em CSV (UTF-8 com BOM, separador `;`, partes dentro do limite de linhas do Excel) |
| `detalhes/` e `edicao/` | Tela 2: árvore, abas Integrantes/Local/Serviço/Entidade, pesquisa de vínculos, ações em lote (leitura) e edição |
| `isis/` | Assistente Ísis (aba "?") |
| `reportar-problema/` | Reportar problema (aba "!") |
| `services/`, `lib/`, `styles/` | Acesso ao ACTO, regras puras e estilos |

- **Edição grava no ACTO**: renomear, criar subestrutura, excluir (com motivo), grupo de trabalho, operadores na distribuição, integrantes, locais e entidades. Uma gravação por vez, sem repetição automática, com releitura depois de qualquer tentativa; quando não é possível saber se o ACTO aplicou a alteração, a tela informa que o resultado é incerto. Serviços são alterados no fluxo do serviço, não aqui.
- **Servidor**: `POST /api/inteligencia/acto` é um proxy restrito a uma lista fixa de método + caminho (`server/inteligencia/proxyActo.js`); qualquer outro endpoint é recusado (403). Recusas explícitas do ACTO voltam como 422 e falhas de servidor/rede como 502.
- **Ísis**: conexão pela conta GitHub Enterprise da Eicon de cada pessoa (device flow). O token do GitHub fica só em memória na sessão do servidor e nunca chega ao navegador; sair da conta ACTO ou reiniciar o servidor exige reconectar. Variáveis: `GHE_HOST`, `GHE_API`, `GHE_CHAT`, `GHE_CLIENT_ID`, `GHE_PERMITIR_HTTP`, `GHE_HOSTS_PERMITIDOS`, `GHE_SILENCIO_MS`, `GHE_TETO_MS`, `GHE_TIMEOUT_MS`. Atrás de nginx, desligue o buffering da rota (o servidor envia `X-Accel-Buffering: no`). O contexto da tela é filtrado (CPF, e-mail, tokens etc.) antes de sair.
- **Reportar problema**: os relatos ficam em arquivo local (`data/relatos/relatos.jsonl`, pasta configurável por `IACTO_DADOS_DIR`; ignorada pelo Git), com ID `INO-0001`, limites de tamanho/anexos do original, ocultação de dados pessoais e limite de 6 envios a cada 10 minutos por sessão. Notificação opcional por `IACTO_RELATOS_WEBHOOK_URL` (https, formato Teams). Ainda sem captura de tela, e-mail, Azure DevOps ou tela de Admin para consultar os relatos.
- **Limitações**: sem a carga agendada do original, os totais e a pesquisa de vínculos consultam o ACTO estrutura por estrutura (até 5 em paralelo) e podem demorar em clientes grandes; o resultado fica em cache de 10 minutos nesta sessão do navegador. Ações em lote da Tela 2 cobrem só os passos de leitura, como no original.

## Verificação de Cadastro

Em **Automação & Documentos → Verificação de Cadastro**, entre com a conta ACTO, informe CPF, e-mail ou nome, escolha um ou mais ambientes e acompanhe cada resposta ao vivo. Código em `src/features/Modulos/automacao-documentos/verificacao-cadastro/` (`pages/`, `components/`, `desligamento/`, `hooks/`, `services/`, `lib/`, `styles/`) e `server/verificacaoCadastro/`.

- **Como a pessoa é localizada**: ao entrar, o sistema **tenta o login em todos os ambientes** com a mesma conta e mostra, por ambiente, se o acesso foi confirmado e quais clientes a conta enxerga (por exemplo, ACTO, Gestão Urbana Osasco, Prefeitura Municipal de Osasco). Na verificação, **cada cliente é consultado separadamente e nunca se para no primeiro acerto**; o resultado aparece numa tabela por cliente (com "Detalhes" e "Tentar novamente" por cliente). Para cada cliente são usadas duas fontes confirmadas nas capturas do ACTO: a busca de usuários do cliente (`PesquisarUsuarios`, que acha quem não está em nenhuma estrutura) e a lista de integrantes de cada estrutura (`PesquisarUsuariosPorEstrutura`, com nome, CPF e e-mail). CPF e e-mail são comparações exatas; nome pode devolver homônimos ("Revisar correspondências").
- **Estados**: *Encontrado*, *Não encontrado* (só quando toda a varredura do cliente respondeu), *Não foi possível verificar* (login recusado, timeout, falha de cliente ou estrutura, lista vazia) e *Acesso necessário*. Falha nunca vira "não encontrado". O resultado do ambiente é o conjunto dos clientes: um cliente sem resposta impede o "não encontrado" do ambiente.
- **Credenciais**: a conta informada no acesso é mantida só na memória da tela e enviada a cada consulta; o servidor a usa para autenticar aquele ambiente e não a guarda. Ambientes que recusaram a conta no login não são tentados de novo na verificação: pedem outra credencial só para aquele ambiente (sem reaproveitá-la), ou podem ser pulados. Após 3 credenciais recusadas no mesmo ambiente, novas tentativas ficam bloqueadas por 15 minutos.
- **Privacidade**: nada é gravado (sem banco, histórico, cache, armazenamento do navegador ou logs com os dados). CPF e e-mail voltam mascarados; senha e hashes nunca saem do servidor.
- **Estruturas organizacionais**: opcional; lista as estruturas (com caminho) onde a pessoa é integrante e se é atribuível a gestor. **Grupos e permissões** aparecem como "não foi possível consultar": nenhuma API que liste os grupos de uma pessoa foi confirmada.
- **Desligamento**: as etapas de CPF, conferência do nome e revisão por ambiente funcionam (somente leitura). A **desativação e a revogação de acessos não estão disponíveis**: não há API de desativação confirmada nos ambientes, então o botão fica bloqueado e as contas aparecem como "Não executável". Para habilitar, é preciso capturar (HAR) a chamada de desativação e confirmar o contrato.
- **Telas compactas e resultado**: o painel "Acesso por ambiente" e cada cartão de ambiente começam **recolhidos** e abrem com o `>` (o cartão abre sozinho quando pede outra credencial). Quando a última consulta termina, um **popup** mostra o resultado (indicadores, cada ambiente e cada cliente, com as pessoas encontradas) e o mesmo conteúdo fica na seção **Resultado final**, no fim da página (`components/ResultadoFinal.jsx`, `PopupResultado.jsx`, `lib/resultadoFinal.js`).
- **Desempenho**: a varredura consulta cada estrutura (5 em paralelo, 2 clientes por vez por ambiente) e pode demorar em ambientes e clientes grandes; CPF/e-mail sem estruturas pedidas param no primeiro acerto **dentro de cada cliente**.

## Login de teste e Organização de Tarefas

Ao abrir o app aparece a tela de login com dois usuários de teste (**Gustavo Berreto** e **Isis Almeida**) e o botão **Entrar** (sem senha); a sessão vale por aba e **Sair** volta ao login. Código e instruções em `src/app/autenticacao/` (README próprio).

A aba **Organização de Tarefas** (`src/features/organizacao-tarefas/`, README próprio) é um quadro Kanban no estilo Trello. Os dados ficam no `localStorage` e as ações são registradas em nome do usuário logado; os dois usuários de teste compartilham quadros (adicione um ao outro em *Compartilhar*).

