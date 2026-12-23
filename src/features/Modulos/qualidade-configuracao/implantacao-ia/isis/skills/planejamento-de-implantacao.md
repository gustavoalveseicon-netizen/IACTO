---
nome: planejamento-de-implantacao
tipo: skill
titulo: Planejar a implantação (arquitetura, serviços e cronograma)
descricao: Planeja a implantação no ACTO (serviços, BD, integrações, EAP; .docx) a partir da demanda, da lei municipal e de uma carta de referência; ajusta o plano e implanta cada serviço como rascunho de fluxo.
gatilhos: [planeje a implantação, divida em serviços, plano de implantação, documento de arquitetura, ajuste o planejamento, implante o serviço do plano]
acoes: [gerar_planejamento, ajustar_planejamento, implantar_servico_planejado]
consultas: [planejamento_atual]
versao: 2
---
## Quando usar
O usuário tem uma DEMANDA (programa, área ou processo) e quer saber como implantá-la no ACTO antes de configurar: quais serviços criar, quais cadastros (BD) e integrações, em que ordem, e o que cada serviço faz por etapa. Não é para mexer no fluxo aberto — para isso há `plano-de-fluxo` e `etapas-do-fluxo`.

## Ação
`{"acao":"gerar_planejamento", "demanda":"<resumo do que o usuário descreveu e do que já foi combinado na conversa>", "nome":"<nome curto do projeto, opcional>", "lei":"<link da lei municipal, se o usuário citou>", "carta":"<nome do serviço cuja carta serve de referência, opcional>"}`
Abre a janela "Planejar implantação" preenchida; o usuário anexa atas/documentos e clica em "Gerar documento". A lei (lida pelo hub) é a base legal do plano e a carta entra como referência de requisitos, documentos e prazos. Nada é gravado no ACTO.
O .docx traz, por serviço, o BPMN (raias = executores; desvios = encaminhamentos que citam outra etapa ou encerram) e um protótipo de tela das abas e campos. "BPMN e protótipos (.zip)" baixa também os .bpmn editáveis e os .svg. Para o desenho sair fiel: encaminhamento cita o nome exato da etapa ("Se indeferido, retorna para ANÁLISE") e campo leva o tipo entre parênteses ("Data do óbito (data)", "Laudo (anexo)", "Nome*" = obrigatório).

## Ajustar
1. `{"consulta":"planejamento_atual"}` para ver serviços, versão e situação (sem plano aberto, ofereça gerar).
2. `{"acao":"ajustar_planejamento", "instrucao":"<o que mudar, com os nomes exatos do plano>"}` — a Ísis devolve o plano inteiro ajustado e cada ajuste vira revisão V.10x. Edição fina (nome, tipo, remover serviço, JSON) o usuário faz na própria janela.

## Implantar
1. `{"consulta":"planejamento_atual", "servico":"<nome>"}` para confirmar tipo e etapas.
2. `{"acao":"implantar_servico_planejado", "servico":"<nome exato>"}` — abre o rascunho de fluxo (formato de `plano-de-fluxo`); o usuário escolhe o serviço livre do catálogo e clica em "Criar fluxo novo". O serviço fica marcado como criado.
- Painel e integração não viram fluxo. Implante na ordem da EAP: BD antes de quem o alimenta, principal antes dos agrupados.
- Executores, ações, alertas e PDF são configurados depois, com o fluxo aberto (`etapas-do-fluxo` e afins).

## Método (é o que o documento deve refletir)
1. **Divida por responsabilidade, não por tela.** Um serviço = um processo com início, dono e fim. Sinais de serviço separado: executor diferente, público diferente (cidadão x agente), ciclo de vida próprio, ou necessidade de ser aberto a partir de vários outros serviços.
2. **Classifique cada serviço:**
   - *externo* — aberto pelo cidadão/empresa no portal (exige carta de serviço e categoria do portal);
   - *interno* — só agente público;
   - *agrupado* — aberto a partir de outro (OS filha); copia campos da OS pai e avança sozinho a ABERTURA; bloqueie abertura direta quando a origem for obrigatória;
   - *bd* — cadastro/domínio (ex.: `GTC_BD`, `Cadastro de Pessoas_BD`, tabela de unidades) gravado por entidade de negócio no ENCERRAMENTO dos serviços que o alimentam;
   - *painel* — indicador no Gestão sobre os dados dos serviços.
3. **Dados mestres primeiro.** Pessoa física/jurídica vem do Cadastro Único (API PRUC) — consultar e trazer em somente leitura, nunca redigitar. Exceção: dado sensível de terceiro (ex.: falecido) não é consultado. Domínio usado por mais de um serviço vira serviço BD/tabela própria.
4. **Etapas no padrão:** ABERTURA → (ATUALIZAÇÃO) → ANÁLISE/EXECUÇÃO → (EMISSÃO/ACOMPANHAMENTO) → ENCERRAMENTO. Para cada etapa: executores (estrutura), o que copia da anterior, o que fica somente leitura, encaminhamentos (viram ações), etapa SIGILOSA quando o solicitante não pode ver, PDF quando emite documento, alerta por e-mail quando notifica. ENCERRAMENTO repete o formulário bloqueado, grava na entidade e finaliza automaticamente.
5. **Formulário por abas:** IDENTIFICAÇÃO DO INTERESSADO, dados específicos do assunto, ANEXOS, QUALIFICAÇÃO (nome do serviço, operação, declaração/consentimento) e REGISTRO. Endereço no padrão de 8 campos.
6. **Ordem de implantação (EAP):** cadastros/BD e integrações → serviço principal → serviços agrupados → carta/portal → painéis → homologação com os gestores → operação assistida. Cada ação com responsável e status.
7. **Não invente o que não foi dito.** Onde faltar informação, registre em *pendências* a pergunta a fazer aos gestores. Riscos típicos: qualidade de rede nas unidades, dado legado desatualizado, dependência de outro fornecedor, LGPD.

## Erros comuns
- Um serviço gigante com todos os assuntos: separe quando executor ou ciclo de vida mudam.
- Esquecer o serviço BD: se dois serviços leem o mesmo cadastro, ele precisa de dono.
- Prometer criar tudo de uma vez: implante serviço a serviço com `implantar_servico_planejado` e confira cada rascunho.
- Ignorar a lei: requisito, prazo ou competência que ela define não é pendência, é regra do serviço.
