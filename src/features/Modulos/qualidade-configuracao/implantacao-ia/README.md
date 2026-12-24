# Implantação IA

Portagem do módulo **Implantação IA** do IACTO (Multiverso) para o IACTO-REACT, em **Qualidade & Configuração → Implantação IA**.

A tela original roda em um quadro (iframe) da mesma origem, para manter telas, estilos e atalhos sem conflitar com o React. O login, a sessão e a escolha de cliente passam pelo servidor do IACTO-REACT.

## Estrutura

| Pasta | Conteúdo |
|---|---|
| `ImplantacaoIaPage.jsx` | Página React: quadro, botão voltar, tela cheia e atalho das Skills |
| `original/` | Tela portada: `index.html`, `css/` (3 arquivos), `js/` (00 a 25, na ordem de carga), `compartilhado/` e `form-padrao.json` |
| `original/isis-skills.html` | Administração das skills e agentes da Ísis |
| `isis/` | Skills, agentes e ações da Ísis (usados como semente) |
| `servidor/rotas.js` | Liga as rotas do módulo à sessão do IACTO-REACT |
| `servidor/legado/` | Rotas do servidor original: proxy ACTO, Copilot, provedores de IA, skills, planejamento, BPMN e leitura de documentos |
| `python/` | `extrair-form-padrao.py` |
| `tests/` | Testes do módulo original e das rotas |

## Rotas

Todas ficam sob `/api/implantacao-ia` e exigem login.

- `/api/acto/select-client` e `/api/acto/forward`: cliente e chamadas ao ACTO. O token do ACTO fica no servidor.
- `/api/siga/ghe/*`: conexão da conta GitHub da Eicon (Ísis).
- `/api/siga/ia`, `/api/siga/ia-copilot` e `/api/siga/ai-config`: geração por IA.
- `/api/siga/isis/*`: skills, agentes, propostas, planejamento e busca de lei.
- `/api/extrair-doc`: texto de documentos anexados.
- `/api/auditoria/bpmn`: desenho BPMN do fluxo.

## Variáveis de ambiente (todas opcionais)

O servidor não lê arquivos `.env`: defina as variáveis no terminal antes de `npm run dev` / `npm start`, ou no painel da hospedagem.

| Variável | Para que serve |
|---|---|
| `ISIS_ADMINS` | Usuários do ACTO (separados por vírgula) que podem administrar as skills |
| `IACTO_IA_PROVEDOR` | Provedor de IA quando há chave própria (padrão `gemini`) |
| `IACTO_IA_CHAVE` | Chave do provedor. Sem ela, a IA usa o Copilot do usuário conectado |
| `IACTO_IA_MODELO` | Modelo de IA |
| `GROQ_KEYS` | Lista de chaves Groq |
| `IACTO_DADOS_DIR` | Pasta das skills editadas (padrão `data/`) |
| `GHE_CLIENT_ID`, `GHE_HOST`, `GHE_API`, `GHE_CHAT` | Trocar o GitHub Enterprise ou o app de login |

## Clonagem de alertas e eventos

Ao clonar um fluxo (mesmo cliente, outro cliente ou ambiente), as opções **Alertas** e **Eventos** recriam os registros das etapas e do fluxo ([26-clonar-alertas-eventos.js](original/js/26-clonar-alertas-eventos.js)):

- Todo ID de campo, etapa, formulário, fluxo e serviço é trocado pelo do fluxo novo, casando etapa e campo pelo **nome** (inclusive em tags `ID123`, subformulários e JSON em texto).
- Vão junto condições, anexos, imagem do e-mail, PDF das etapas, campos anexados, critérios de data, valores preenchidos pelo evento e SLA (casado pelo nome na etapa nova).
- Nenhum registro fica pela metade: se faltar um campo, etapa, SLA ou serviço no destino, ou uma condição for recusada, o alerta/evento não fica no fluxo novo e o relatório explica o motivo.
- Eventos que preenchem anexo precisam ser recriados à mão. As gravações usam os mesmos endpoints da tela do ACTO (`InserirEvento`, `IncluirCondicaoAlerta`), mas ainda precisam ser conferidas em um ambiente real.

## Relatório final da clonagem (outro cliente ou ambiente)

Nada é avisado no meio do processo. No fim, já de volta à origem, abre uma janela que pode ser copiada ou baixada em `.txt` ([27-relatorio-clone.js](original/js/27-relatorio-clone.js)):

- **Não clonado:** cada item com o motivo e como resolver, inclusive leituras que falharam na origem, SLAs, cópias de/para outros fluxos e regras que não são invisibilidade.
- **Diferenças no JSON:** o fluxo criado é relido e comparado com a origem (campos, invisibilidades, integrações, etapas, configuração do fluxo, ações, alertas, eventos e cópias). IDs são ignorados e tags `ID123` são comparadas pelo nome do campo. Aparece também a propriedade que existe só em um dos ambientes.

A conferência faz leituras extras no ACTO e não altera nada; se uma parte não puder ser lida, ela aparece como "Não conferido".

## Porcentagem e retomada da clonagem

A clonagem mostra uma porcentagem calculada pelas gravações concluídas (a leitura vale até 20% quando faz parte da mesma barra) e o item em andamento ([28-progresso-clone.js](original/js/28-progresso-clone.js)). Se algo falhar, ela **pausa sem desfazer nada**:

- **Continuar clonagem:** repete só o item que falhou, depois de conferir se o ACTO já o gravou (para não duplicar), e segue.
- **Pular este item** ou **Pular os próximos erros:** o item vai para o relatório. Criar o fluxo e ler a origem não podem ser pulados.
- **Parar e ver relatório:** encerra e mostra o que foi feito e o que faltou.

A retomada vale enquanto a aba estiver aberta: recarregar ou fechar a página perde o andamento (o navegador pede confirmação antes).

## Nomes dos formulários e cancelamento

Na clonagem de fluxo, os formulários das etapas recebem o nome `FOR_<ETAPA>_<fluxo>`, com o fluxo sem o prefixo `FLX_`. Exemplo: `FLX_CONSTRUCAO_BOCA_LOBO_ZELADORIA` na etapa Análise Prévia vira `FOR_ANALISE_PREVIA_CONSTRUCAO_BOCA_LOBO_ZELADORIA`. A tela mostra os nomes antes de clonar (acompanham o nome do fluxo e podem ser editados); se o nome já existir no destino, ganha `_1`, `_2`. Um formulário usado em várias etapas é vinculado a todas e leva o nome da primeira. Subformulários mantêm o nome.

**Cancelar clonagem** (dois cliques) termina a gravação em andamento, não começa outra e mostra o que já foi criado. Nada é apagado automaticamente no ACTO.

## Seleção múltipla no editor de formulários

**Ctrl** (ou Shift) + clique seleciona vários campos; **Ctrl+A** marca todos, **Esc** desmarca e **Delete** exclui (com confirmação). Arrastar um selecionado move o grupo, na mesma ordem. No painel, largura, deslocamento, obrigatório, oculto, habilitado, condição de edição, máscara (caixas de texto) e PDF valem para todos; nome, legenda e dica continuam de cada campo. Legendas, estilo, copiar e excluir ficam na barra abaixo do formulário.

## Ísis e o consumo de tokens

Ao mexer nos campos, a Ísis devolve só o que muda (`{"criar":[],"alterar":[],"excluir":[]}`), não o formulário inteiro. Um campo omitido nunca é apagado, e só os campos realmente alterados são enviados ao salvar. A lista atual vai no pedido em uma linha por campo, o HTML da tela omite o canvas e a paleta, e criar ou alterar campos não exige ler skill antes.

## Só alertas

**Clonar: Só alertas** leva os alertas do fluxo aberto (e, se marcado, os eventos) para um fluxo que já existe, neste ou em outro cliente/ambiente. Etapas e campos são casados pelo nome (sem diferenciar acento e espaço), lendo os formulários e também a lista de tags do fluxo (a mesma pesquisa de campos do ACTO). A prévia mostra todas as etapas, com "Sem alertas" onde não há nenhum, e separa os **Alertas do fluxo**, que não são de etapa e são gravados sem `codEtapa`. Ela é organizada por etapa: cada alerta é um subtítulo ("Alerta 1" + nome) com a tabela de onde cada ID entra (assunto, corpo, anexos do formulário, destinatários, critério de data, condições), mostrando o ID antigo e o novo de cada campo. O relatório segue a mesma organização. Cada etapa tem uma caixa de seleção (e há "Marcar todas"): só as marcadas são clonadas. Um alerta igual no destino (nome, etapa e função de disparo) não é recriado: a prévia avisa que ele já existe e que só os IDs serão conectados.

Cada alerta do destino na etapa é conferido, mesmo sem igual na origem, contra as tags oficiais do fluxo (`Formulario/listarFormularioTag`): texto `{ETAPA/CAMPO}` sem ID, com ID errado ou fora de `tagsFormCampo` é reconhecido e ligado sem trocar o resto do texto. O cabeçalho da etapa mostra quantos há na origem e no destino. Um alerta existente recebe as condições que faltam ("Gerenciar condições") e troca IDs que ainda apontem para a origem (`AtualizarAlerta`). No fim sai o relatório.

Quando o ACTO apaga as `{tags}` e sobram só os rótulos, o texto do destino é comparado com o da origem:

- texto igual, sem os campos: recebe o texto da origem com os IDs do destino;
- rótulo vazio (`Nome do Serviço:`): o campo é colocado logo depois dele, com o que os outros alertas ensinam sobre cada rótulo;
- texto diferente: nada é trocado, a menos que você marque **Usar o texto da origem** naquele alerta.

A prévia lista os campos que há no texto da origem e do destino. **Baixar diagnóstico** salva um JSON com os dois textos (sem e-mails e arquivos) para conferir quando a prévia não bater com o ACTO.

Nesta clonagem e na clonagem completa, a condição passa a apontar para o campo, a etapa, o formulário e a opção (Combo/Radio, pela descrição) do fluxo novo.

## Nomes dos formulários

**Fluxo: Nomes dos formulários** renomeia os formulários do fluxo aberto para `FOR_<ETAPA>_<fluxo sem FLX_>`, com prévia editável. Grava pelo mesmo caminho do "Salvar Formulário" e confere o nome no ACTO.

## Dúvidas da Ísis

Quando falta algo que muda o resultado (etapa, campo, cliente, quem executa, opção), a Ísis devolve `{"perguntas":[{"titulo","pergunta","opcoes":[{"rotulo","descricao"}],"multipla"}]}` e o chat mostra um quadro com o título, as opções, um campo "Outra resposta" e os botões **Enviar resposta** e **Pular**. A escolha segue a mesma conversa (`31-isis-perguntas.js`). O chat da Ísis da Home e da Inteligência Organizacional usa o mesmo quadro (`CartaoPergunta.jsx`).

## Abrir um fluxo pelo chat do IACTO

"Abra o fluxo boca de lobo em Osasco Inteligente", no chat da Home ou no assistente, abre este módulo, escolhe o cliente e abre o fluxo (`32-isis-rota.js`). Se a Ísis do IACTO já estiver conectada, a sessão ACTO vai junto; senão, a rota espera o login. Com mais de um cliente ou fluxo parecido, mostra a lista para escolher. Nada é alterado no ACTO.

## Limites

- Gerar imagem ou PDF do fluxo usa o Edge ou o Chrome instalado na máquina. Na Vercel não há navegador: use o formato `.bpmn`.
- Na Vercel, a conexão da Ísis fica em memória e as skills editadas são temporárias.
- O menu, o botão de reportar e a presença do hub antigo não fazem parte do módulo e não foram portados.

## Script Python

Atualiza o formulário padrão a partir de um HAR capturado no ACTO:

```sh
python python/extrair-form-padrao.py "form padrao.har" [codFormulario] [saida.json]
```

## Testes

```sh
node --test "src/features/Modulos/qualidade-configuracao/implantacao-ia/tests/*.test.*"
```

Os testes usam um ACTO simulado. O uso com ACTO, Copilot e provedores de IA reais precisa ser conferido com credenciais.
