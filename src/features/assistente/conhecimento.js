import { podeAbrir } from '../../app/autenticacao/acessoAbas.js';

const guia = [
  { area: 'Home', acesso: 'Home', texto: 'Tela inicial com acesso aos principais módulos, favoritos e tarefas atribuídas.' },
  { area: 'Solicitações', acesso: 'Solicitações', texto: 'Categoria com Operação, Painel de Acompanhamento e Ações em Lote. Operação ainda está em desenvolvimento.' },
  { area: 'Painel de Acompanhamento', acesso: 'Solicitações', texto: 'Solicitações → Painel de Acompanhamento. Consulta solicitações abertas por cliente e serviços, com gráficos, filtros, exportação e alertas configuráveis. Exige conta ACTO e cliente.' },
  { area: 'Ações em Lote', acesso: 'Solicitações', texto: 'Solicitações → Ações em Lote. Permite consultar OSs e executar ações confirmadas em lote, além de gerenciar rotinas agendadas. Exige conta ACTO e cliente; ações podem alterar dados reais.' },
  { area: 'Qualidade & Configuração', acesso: 'Qualidade & Configuração', texto: 'Categoria com Auditoria e Implantação IA. Implantação IA está em desenvolvimento.' },
  { area: 'Auditoria', acesso: 'Qualidade & Configuração', texto: 'Qualidade & Configuração → Auditoria. O cartão e o botão QA do fluxo abrem a ferramenta funcional. As demais ferramentas da Auditoria são prévias visuais e suas ações ACTO ainda estão em desenvolvimento.' },
  { area: 'QA do fluxo', acesso: 'Qualidade & Configuração', texto: 'Qualidade & Configuração → Auditoria → QA do fluxo. Analisa configurações dos fluxos e serviços, mostra evidências e relatórios e oferece ferramentas de correção confirmadas. Exige login ACTO, seleção de cliente e conexão da Ísis QA. Correções confirmadas podem alterar dados reais.' },
  { area: 'Monitoração & Saúde do Ambiente', acesso: 'Monitoração & Saúde do Ambiente', texto: 'Categoria com Acompanhamento de OSs e as prévias Monitoração, Monitoração de API e Saúde do Ambiente. Apenas Acompanhamento de OSs está conectado ao ACTO.' },
  { area: 'Acompanhamento de OSs', acesso: 'Monitoração & Saúde do Ambiente', texto: 'Monitoração & Saúde do Ambiente → Acompanhamento de OSs. Mostra indicadores e OSs abertas por serviço, com atualização de leitura. Exige conta ACTO, cliente e serviço.' },
  { area: 'Automação & Documentos', acesso: 'Automação & Documentos', texto: 'Categoria com Automação, Coleta de Dados, Inteligência Organizacional e Verificação de Cadastro. Coleta de Dados está em desenvolvimento.' },
  { area: 'Automação', acesso: 'Automação & Documentos', texto: 'Automação & Documentos → Automação. Reúne cartões de ferramentas; apenas Verificação de OS duplicada está disponível, e os demais estão em desenvolvimento.' },
  { area: 'Verificação de OS duplicada', acesso: 'Automação & Documentos', texto: 'Automação & Documentos → Automação → Verificação de OS duplicada. Compara campos das OSs consultadas para identificar grupos de duplicadas. Exige conta ACTO, cliente e serviços; a comparação é somente leitura.' },
  { area: 'Inteligência Organizacional', acesso: 'Automação & Documentos', texto: 'Automação & Documentos → Inteligência Organizacional. Consulta e permite editar estruturas organizacionais, integrantes, locais e entidades. Exige conta ACTO e cliente; alterações confirmadas são gravadas no ACTO. Oferece uma Ísis específica para orientar sobre a tela.' },
  { area: 'Verificação de Cadastro', acesso: 'Automação & Documentos', texto: 'Automação & Documentos → Verificação de Cadastro. Verifica cadastros em ambientes e clientes do ACTO. A revisão de desligamento é somente leitura; desativação e revogação não estão disponíveis.' },
  { area: 'Organização de Tarefas', acesso: 'Organização de Tarefas', texto: 'Menu lateral → Organização de Tarefas. Crie quadros pessoais ou compartilhados, organize etapas e cartões, prazos, responsáveis, comentários e anexos; visualize os quadros em Kanban, lista, calendário e outras visões. É demonstração com dados no navegador e contas de teste, não uma integração real de tarefas. A Ísis dessa área é uma demonstração baseada nos dados locais.' },
  { area: 'Administração', acesso: 'Administração', texto: 'Administração fica no botão da barra superior e é restrita a administradores. A maioria das seções é visual; Aviso prévio e Problemas reportados funcionam para testes locais em memória. Dados de teste desaparecem ao reiniciar o servidor.' },
  { area: 'Configuração da conta', texto: 'Clique no nome da pessoa na barra superior para abrir Configuração da conta. Mostra informações da conta, abas liberadas, escolha de visual e saída.' },
  { area: 'Reportar', texto: 'A aba lateral Reportar permite enviar problema ou melhoria, com prioridade, descrição e anexos. No modo geral é um teste em memória do servidor local.' },
  { area: 'Reportar na Inteligência Organizacional', acesso: 'Automação & Documentos', texto: 'Na Inteligência Organizacional, Reportar usa o painel próprio com sessão ACTO e arquivo local.' },
  { area: 'Assistente IACTO', texto: 'O assistente geral responde localmente a algumas perguntas de navegação e pede confirmação antes de abrir uma tela. A Ísis conectada responde com base neste guia, sem acessar dados da tela nem executar ações. A disponibilidade depende das permissões e da configuração.' },
];

export function montarGuiaIacto(usuario) {
  return guia
    .filter(item => !item.acesso || podeAbrir(usuario, item.acesso))
    .map(item => `${item.area}: ${item.texto}`)
    .join('\n');
}

export function montarSistemaGeral(guiaIacto) {
  return `Você é a Ísis, assistente do IACTO React. Responda em português do Brasil, de forma clara e concisa.
Use o guia abaixo para orientar sobre telas, caminhos, funcionalidades e limitações. Diferencie funcionalidades disponíveis de prévias ou testes. Não invente recursos, resultados, permissões nem dados do usuário; se o guia não responder, diga que não sabe. Você não acessa a tela atual nem dados de clientes e não executa ações. Não peça senhas, tokens ou informações sensíveis.

GUIA DE FUNCIONALIDADES DO IACTO:
${guiaIacto}`;
}
