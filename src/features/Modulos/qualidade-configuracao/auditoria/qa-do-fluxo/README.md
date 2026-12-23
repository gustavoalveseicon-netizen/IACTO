# QA do fluxo + Ísis QA

Tela própria: **Qualidade & Configuração → Auditoria → QA do fluxo**, na rota `/qualidade&configuracao/auditoria/qa-do-fluxo`.

## Organização

| Pasta | Responsabilidade |
| --- | --- |
| `pages/` | Tela, sessão ACTO, cliente e conexão opcional da Ísis |
| `components/` | Adaptador React do QA clássico, requisições e cancelamento |
| `services/` | Acesso à API local |
| `styles/` | Layout, quatro visuais existentes, responsividade e impressão |
| `original/` | Motor, coleta/análise compartilhadas, modais e estilos do IACTO |
| `isis/` | Login da IA, referências, investigação, categorias e evidências |
| [server/qaFluxo/](../../../../../../server/qaFluxo/) | API QA; `isis/` contém autenticação, cofre e investigação |

O QA original de `iACTO/Auditoria/auditoria.html` foi separado por suas dependências, preservando 75 funções expostas pelo adaptador. A coleta e a análise são compartilhadas com o servidor. Para não remover funcionalidades, os renderizadores/handlers clássicos continuam em um DOM escopado, hospedado por React, **sem iframe**; não foram todos reescritos em JSX. Os handlers temporários são restaurados e as leituras canceladas ao sair.

## Operação

1. Entre com a conta ACTO e selecione cliente/ambiente.
2. (Opcional) Conecte a Ísis **antes** de rodar o QA: abra o endereço corporativo exibido e informe o código público. Escolha o modelo da revisão.
3. Em **Escolher serviços e rodar QA**, marque um ou vários serviços. O motor clássico coleta cada um em sequência.
4. Use relatório, filtros de severidade/pilar/texto, campos ignorados e reauditoria. **Salvar JSON** preserva os relatórios; é possível importar os JSONs clássicos. **Baixar relatório(s)** gera ZIP com PDF e XLSX reais por serviço.
5. Investigação aprofundada (opcional, separada): informe lógica esperada e documentos, ou importe TXT/MD/JSON. Confirme o envio sanitizado ao Copilot corporativo e inicie a investigação.
6. Revise as cinco categorias, evidências citadas, rastreamento, impacto e orientação. Exporte JSON ou imprima o diagnóstico em PDF.

## Revisão da Ísis no Rodar QA

Com a Ísis conectada, o relatório só aparece depois que ela revisa o resultado, **uma etapa por vez** (`isis/revisao.js` + `POST /isis/revisar`). Sem conexão, o QA clássico roda como antes, sem revisão.

- Etapa sem apontamentos: a Ísis confere a etapa inteira numa chamada.
- Etapa com apontamentos: é quebrada em blocos (ações e direcionamento, estruturas, integrações, campos, cópias) e depois um bloco com o restante da configuração.
- Cada apontamento recebe **confirmado**, **descartado** (sai do resultado oficial e fica só na lista de descartados) ou **verificar**. A severidade da Ísis prevalece. Cópia nova sugerida por ela é ignorada; outros pontos novos precisam citar algo existente na etapa e só entram se confirmados em um bloco próprio.
- Falha num bloco (resposta cortada, fora do formato ou grande demais): o bloco é dividido e reenviado. O que não puder ser revisado aparece como **Não verificado pela Ísis** e a revisão é marcada como incompleta.
- PDF, XLSX e JSON usam o resultado revisado.

### Manuais usados pela Ísis

As regras resumidas de [manuais.js](../../../../../../server/qaFluxo/isis/manuais.js) vão em cada chamada da revisão, só as do assunto do bloco. Quando uma regra fundamenta o veredito, a Ísis cita o manual no motivo; os dados lidos do ACTO prevalecem. A investigação aprofundada não usa essa base.

Fontes: Manual ACTO completo (equipe, v7), Manual de construção de processos no ACTO, Primeiros passos ACTO, Propriedades por tipo de campo, Integração de CEP (e o exemplo de retorno), Acessos - Configuração e Manual do Usuário IACTO. Os arquivos originais não são copiados para o repositório; ao mudar uma regra importante, revise `manuais.js`.

### Biblioteca da Ísis

[server/bibliotecaIsis/](../../../../../../server/bibliotecaIsis/) guarda o que se soma às regras. Tudo entra direto (sem aprovação) e pode ser removido em **Biblioteca da Ísis**, na própria tela:

- **Documentos** (PDF, DOCX, TXT, MD até 30 MB): divididos em trechos; vão os 3 mais relevantes para cada bloco. O formato `.doc` antigo precisa ser salvo como `.docx`.
- **Aprendizado das auditorias**: cada veredito vira um padrão (sem os nomes entre aspas) com a contagem de confirmados e descartados.
- **Correções e orientações**: o botão **Ísis errou?** no relatório grava a correção. No mesmo fluxo e apontamento, ela é aplicada mesmo que o modelo discorde; nos demais, orienta a Ísis. Orientações livres valem para qualquer fluxo.
- **Novidades do sistema**: os READMEs do IACTO React são lidos pelos chats, respeitando as abas liberadas ao usuário.

**Onde é usada:** revisão do QA, investigação aprofundada, chat do Assistente, chat da Inteligência Organizacional e Ísis da Implantação IA (só nas chamadas ao Copilot corporativo; nunca vai para Gemini ou OpenAI). Nos chats, **Corrigir ou ensinar a Ísis** grava uma orientação na hora. Conclusões confirmadas ou refutadas da investigação também viram aprendizado.

Prioridade no pedido ao modelo: correções e orientações (as do assunto primeiro), regras dos manuais, histórico e trechos, dentro do limite do modelo. O arquivo fica em `data/biblioteca-isis/biblioteca.json` (ou `IACTO_DADOS_DIR`), fora do Git. Na Vercel fica só em memória e pode se perder. A Implantação IA também mantém as skills próprias dela.

## Cópia de campo

A falta de cópia não é apontada quando o destino tem preenchimento garantido: textbox **ID** ou **ID do serviço** (preenche o formulário), preenchimento automático (`tipoObterValor`, valor inicial/padrão, data “Igual a”) ou saída de integração disparada por outro campo.

Durante a execução, o QA informa a etapa e o que está sendo coletado, e mostra cada etapa como aguardando, em análise pela Ísis, concluída ou incompleta. A investigação aprofundada exibe as fases informadas pelo servidor, incluindo o lote atual; não estima porcentagem nem tempo restante.

O QA clássico classifica os apontamentos em **Crítica** (possível impedimento do serviço ou perda grave de dados), **Alta** (impacto importante em etapas, direcionamentos, integrações ou dados essenciais), **Média** (possível falha em determinadas situações), **Baixa** (problema pontual de baixo impacto) e **Informativa** (observação ou melhoria que não prova erro). A severidade é uma indicação inicial das regras automáticas, não uma confirmação do impacto em execução. Cópia direta ausente e parâmetro bidirecional, por exemplo, são informativos; etapa sem ação é crítica. JSONs clássicos importados são reavaliados com as regras atuais.

No diagnóstico da Ísis, a nota de configuração começa em 100 e desconta, por diagnóstico de defeito confirmado, 30 pontos para crítica, 15 para alta, 5 para média, 2 para baixa e nenhum para informativa, com mínimo zero. A aprovação exige nota de pelo menos 95%, ausência de impacto confirmado ou incerto no cliente, nenhuma pendência/inconclusão e coleta completa. Um defeito que impeça o cliente de selecionar, visualizar ou usar o serviço bloqueia a aprovação independentemente da nota. A severidade e o impacto são avaliações da IA e precisam de revisão humana. O mesmo defeito pode aparecer em mais de um diagnóstico e gerar mais de um desconto.

O painel apresenta a etapa identificada, o item, o problema, o impacto e a orientação antes dos detalhes. Estruturas, alertas e eventos recebem verificações específicas por etapa; fontes de dependências, regras, consultas, carregamento, unificação, responsabilidades, PDF e configurações gerais são agrupadas por categoria e etapa ou serviço. Categorias sem item diagnosticado aparecem como **Não avaliado**, nunca como aprovadas. O JSON da Ísis inclui o resumo de nota e categorias. Mais itens podem exigir mais chamadas ao modelo. A nota e “Aprovado na configuração avaliada” dizem respeito somente às evidências analisadas: não comprovam execução de OS, funcionamento das integrações ou cobertura completa de todas as configurações.

Os manuais DOCX de propriedades de campos, primeiros passos, integração de CEP e acessos informam, entre outros aspectos, que estruturas de administração e execução possuem funções distintas; que obrigatório, oculto e edição podem diferir por canal; que sobrescrita por evento pode mudar um valor; e que testar o retorno de uma integração é diferente de verificar seu mapeamento. O Manual ACTO Eicon recomenda testar avanços, retornos, reprovações, retrabalho e conclusões antes de liberar o fluxo. Ausência de alerta ou evento, isoladamente, não comprova erro. Essas referências não substituem a documentação e as regras do serviço concreto.

Os modelos são obtidos ao vivo da conta corporativa; **Atualizar modelos disponíveis** consulta a lista novamente. Ao lado de cada modelo aparece o multiplicador somente se fornecido pelo Copilot, que pode valer apenas para determinados planos; não é preço ou custo final. Entrada e saída informadas são limites, não consumo. No resultado, o consumo de tokens e o número de chamadas são somados a partir dos dados retornados pela API; valores ausentes são marcados como não informados. Uma investigação pode usar várias chamadas, inclusive antes de falha ou cancelamento. Tarifas e faturamento dependem da licença.

O servidor recolhe configurações novas, sem confiar nos achados/configurações enviados pelo navegador. Confirma o vínculo entre catálogo e fluxo e mantém o objetivo de cada serviço, mesmo quando vários compartilham um fluxo. JSONs antigos sem `codCatalogo` continuam aceitos, mas a investigação considera apenas o fluxo e as referências informadas. Após importar um relatório, use **Reauditar** para estabelecer o contexto de leitura do cliente atual.

Com catálogo identificado e vínculo confirmado, a investigação consulta também `POST /api/atividade/GetFormularioInicialParam` com parâmetros iniciais vazios, sem avançar ou salvar a solicitação. Confere fluxo, etapa, formulário e `seqFluxo` zero antes de usar a resposta. Para cada campo informa presença de valor, configuração e comparação literal com valor inicial quando possível; valores reais da abertura não são enviados à IA. A consulta não é repetida automaticamente. Falha ou resposta incompatível tornam a coleta parcial. Essa resposta antecede integrações e regras do navegador: não comprova o preenchimento posterior nem sua correção. Integrações não são executadas pelo QA.

Integrações, ações, condições, cópias, formulários, etapas, campos e apontamentos clássicos recebem itens/evidências identificáveis. Regras e documentos também são evidências citáveis. A Ísis considera preenchimento por integração antes de exigir cópia — por exemplo, ID → integração → CBO_ORIGEM.

Para cada campo, a investigação inclui a configuração retornada pelo editor (`PesquisarCampos?configMode=true`), inclusive propriedades, edição, visibilidade, obrigatoriedade, máscara, limites, PDF e preenchimento automático quando fornecidos. O código `tipoObterValor=10` é identificado como nome do serviço/catálogo; códigos sem significado conhecido não são traduzidos por suposição. Campos de mesmo nome em outras etapas também entram no contexto do lote. Se o editor não retornar um campo listado no formulário, a coleta fica parcial. Preenchimento configurado não comprova execução, aplicação em todos os canais ou preservação de alterações anteriores: a Ísis deve avaliar essas condições antes de concluir se uma cópia é necessária.

Quando falta uma cópia direta entre etapas, o QA clássico a apresenta como investigação, não como perda comprovada. Ele indica outras cópias para o campo de destino, saídas de integração e preenchimento automático configurados; nenhum desses indícios prova, por si só, que o valor ou alterações intermediárias chegam ao destino. A Ísis recebe também as regras, valores automáticos, consultas e demais configurações coletadas e é instruída a investigar fórmulas e outras origens sem inventar relações ou execução. O clássico não interpreta fórmulas automaticamente; qualquer correção deve ser validada e realizada pela pessoa responsável no ACTO.

O backend também coleta, quando disponíveis, detalhes de edição da etapa, dependências, vínculos de usuário, campos de etapa, anexos subscritos, condições e detalhes de alertas/eventos, regras de formulário, valores automáticos, consultas, caixas de PDF, responsabilidades e unificações. As leituras são baseadas nos contratos observados em captura ACTO; respostas não reconhecidas ou falhas ficam explícitas como coleta parcial. Uma resposta apenas de status não demonstra o conteúdo dos vínculos. Conteúdos binários identificados são substituídos por marcador, mantendo metadados; segredos e dados pessoais identificados são ocultados.

**Atenção:** a auditoria unificada em 12 fases solicitada ainda não está implementada. Por enquanto, o QA clássico e a investigação da Ísis continuam com execução e apresentação separadas; as fontes adicionais são apenas uma primeira etapa da mudança. A captura analisada mostra configurações, não comprova persistência de valores em execução.

Para reduzir o consumo, cada lote envia o fluxo sanitizado uma única vez e substitui ações e condições duplicadas por referências às evidências completas presentes no mesmo lote, somente quando isso reduz o tamanho. Quando não há correspondência completa, mantém os dados originais. A lista de evidências exibida/exportada permanece completa; documentos e contexto necessário não são resumidos ou descartados. A economia real de tokens depende do fluxo, modelo e tokenizer e pode ser pequena em fluxos sem duplicações.

**A auditoria não aplica correções no ACTO.** Os controles de correção foram retirados e o proxy genérico do QA recusa métodos diferentes de GET. A investigação usa apenas o POST específico de consulta de abertura descrito acima; não avança nem salva a solicitação. Trocar cliente/conta ou desconectar a Ísis desmonta o QA e cancela seu contexto.

## API local

Todas as rotas usam `/api/qa-fluxo` e exigem sessão ACTO:

| Método/rota | Uso |
| --- | --- |
| `GET /isis/status` | Conexão/restauração da conta |
| `POST /isis/login` | Início do device flow |
| `POST /isis/verificar` | Consulta pelo ID local, não pelo device_code |
| `POST /isis/sair` | Desconexão e remoção da credencial salva |
| `GET /isis/modelos` | Modelos disponíveis à conta/licença |
| `GET /isis/progresso?id=...` | Fase da investigação ativa desta sessão e identificador |
| `POST /acto` | Proxy restrito aos métodos/caminhos do QA original |
| `POST /isis/revisar` | Revisão de um bloco de uma etapa do QA |
| `POST /isis/investigar` | Nova coleta e diagnóstico estruturado |

Modelos, revisão e investigação exigem IA conectada (`428` quando ausente); a leitura `POST /acto` não exige, para o QA clássico rodar sem a Ísis. O proxy só aceita leituras dos caminhos permitidos e não é um acesso genérico à API ACTO. Leituras ACTO renovam autorização recusada uma vez, usando o helper compartilhado com o Painel.

## Conta corporativa e tokens

Reutiliza a configuração, validação de endpoints, cabeçalhos, ocultação e filtro de modelos da Ísis existente. O transporte QA é separado por exigir cofre persistente e contrato JSON validado, enquanto Inteligência Organizacional usa sessão volátil e streaming.

- Configuração no ambiente do servidor: `GHE_HOST`, `GHE_API`, `GHE_CHAT`, `GHE_CLIENT_ID`. Os padrões são os hosts corporativos Eicon; QA exige HTTPS e recusa redirects/endpoints estranhos.
- GitHub token, Copilot token e device_code nunca chegam ao navegador. Ele recebe apenas sessão local, código público e URL de autorização.
- Cofre: `data/qa-fluxo/isis/tokens.enc`, sob `IACTO_DADOS_DIR` quando configurado, cifrado com AES-256-GCM e isolado por conta ACTO/ambiente.
- `IACTO_ISIS_CHAVE` pode fornecer 64 dígitos hexadecimais. Sem ela, uma chave local é gerada lazily em `~/.iacto-react/isis-qa/chave`, fora do projeto. Preserve a mesma chave e proteja o arquivo/diretório com permissões da conta do servidor; no Windows, use ACLs adequadas.
- Chave errada, licença recusada, corrupção ou falha de renovação são erros explícitos, sem sobrescrever o cofre nem inventar diagnósticos.
- Após reinício, faça novo login ACTO da mesma conta/ambiente para restaurar a IA. **Desconectar Ísis** remove a credencial correspondente. Nenhuma senha ACTO é persistida por este módulo.

## Limites e interpretação

- Investigação: até 300 etapas, 3000 itens e 10 minutos; lotes de 8 itens dentro do orçamento do modelo.
- O limite de entrada informado pelo modelo não é confundido com o limite de saída. Quando informada, a janela total também é respeitada. Os lotes são divididos automaticamente quando necessário, antes de enviar qualquer chamada; a estimativa conservadora usa bytes como limite superior aproximado de tokens. Se nem um item com suas evidências completas e referências couber, a investigação é bloqueada com mensagem explícita, sem descartar dados. Quando o fornecedor não informa limites, a entrada usa uma reserva conservadora de 8192 tokens e a saída de 4096.
- Referências: 30 mil caracteres de regras, 200 mil de documentos; até 20 arquivos TXT/MD/JSON, de até 200 kB cada. Excesso não é truncado silenciosamente.
- Resposta precisa cobrir exatamente os itens e citar evidências existentes. Conclusão sem prova, JSON inválido, duplicação ou coleta parcial com classificação conclusiva são recusados.
- Falhas e respostas sem a lista esperada tornam a coleta incompleta, em vez de provar ausência de configuração.
- Configurações/documentos são dados, não comandos para a IA. Dados pessoais e segredos são ocultados antes do envio, que exige confirmação.
- IA pode errar. Evidência de mapeamento **não comprova execução** nem recebimento de valor em uma OS real. Itens sem prova suficiente devem ser investigados/inconclusivos; revise o relatório antes de qualquer correção.

## Validação

`npm test` inclui `tests/qa-fluxo.test.js` com contratos, regras/coleta, arquivos PDF/XLSX/ZIP, device flow, licença, cofre, renovação, proxy, evidências, cobertura, vínculo serviço/fluxo e coleta incompleta. `npm run build` valida a integração; o QA é carregado separadamente.

A interface também foi exercitada em Edge headless isolado, com ACTO/GHE fictícios e rede externa bloqueada: gate IA, QA, JSON/importação, ZIP, investigação, filtros, PDF, cores claras/escuras, viewport de 390 px e desconexão. Não houve uso de conta, licença, OS ou configuração real.
