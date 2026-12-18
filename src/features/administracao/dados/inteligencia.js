// DADOS DE EXEMPLO · seções Assistente de IA, Skills e agentes da Ísis e Problemas reportados.
// Tudo fixo no código: nenhuma chamada de servidor.

export const PROVEDORES = [
  { id: 'gemini', nome: 'Google Gemini', detalhe: 'Rápido e com boa janela de contexto.', cor: '#4f7cff', sigla: 'G', modelos: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'] },
  { id: 'openai', nome: 'OpenAI', detalhe: 'Família GPT, uso geral.', cor: '#14a06a', sigla: 'O', modelos: ['gpt-4.1', 'gpt-4.1-mini', 'gpt-4o'] },
  { id: 'anthropic', nome: 'Anthropic (Claude)', detalhe: 'Bom em textos longos e raciocínio.', cor: '#d9773a', sigla: 'A', modelos: ['claude-sonnet-4', 'claude-opus-4', 'claude-haiku-3.5'] },
  { id: 'groq', nome: 'Groq', detalhe: 'Respostas muito rápidas.', cor: '#e0483d', sigla: 'Q', modelos: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'] },
  { id: 'copilot', nome: 'GitHub Copilot', detalhe: 'Conexão pela conta do GitHub.', cor: '#7c4de0', sigla: 'C', modelos: ['gpt-4.1', 'claude-sonnet-4', 'gemini-2.5-pro'] },
];

export const USOS_IA = [
  { titulo: 'Comentários da Monitoração', texto: 'Resume o painel e sugere o que merece atenção em cada estrutura.' },
  { titulo: 'Assistente Ísis', texto: 'Responde dúvidas e executa as skills ensinadas pela equipe.' },
];

export const SKILLS = [
  { id: 'consultar-os', nome: 'consultar-os', titulo: 'Consultar andamento de OS', descricao: 'Busca uma ordem de serviço pelo número e resume etapa, responsável e prazo.', versao: '1.4.0', origem: 'Repositório', ativa: true },
  { id: 'verificar-cadastro', nome: 'verificar-cadastro', titulo: 'Verificar cadastro de cliente', descricao: 'Confere documentos e campos obrigatórios e aponta o que está faltando.', versao: '1.2.1', origem: 'Repositório', ativa: true },
  { id: 'resumir-monitoracao', nome: 'resumir-monitoracao', titulo: 'Resumir painel de Monitoração', descricao: 'Gera o comentário do painel com os principais desvios do período.', versao: '2.0.0', origem: 'Personalizada', ativa: true },
  { id: 'abrir-tarefa', nome: 'abrir-tarefa', titulo: 'Abrir tarefa na Organização', descricao: 'Cria uma tarefa com título, responsável e prazo a partir de uma conversa.', versao: '1.0.3', origem: 'Aprovada do aprendizado', ativa: true },
  { id: 'conciliar-estrutura', nome: 'conciliar-estrutura', titulo: 'Conciliar estrutura organizacional', descricao: 'Compara a estrutura do ACTO com a última carga e lista as diferenças.', versao: '0.9.0', origem: 'Personalizada', ativa: false },
];

export const AGENTES = [
  { id: 'atendimento', nome: 'atendimento', titulo: 'Agente de atendimento', descricao: 'Papel que agrupa as skills de consulta de OS e verificação de cadastro.', versao: '1.1.0', origem: 'Repositório', skills: ['consultar-os', 'verificar-cadastro'], ativa: true },
  { id: 'analista-monitoracao', nome: 'analista-monitoracao', titulo: 'Analista de monitoração', descricao: 'Interpreta o painel, comenta desvios e sugere prioridades para o dia.', versao: '1.0.0', origem: 'Personalizada', skills: ['resumir-monitoracao', 'conciliar-estrutura'], ativa: true },
  { id: 'organizador', nome: 'organizador', titulo: 'Organizador de tarefas', descricao: 'Transforma pedidos em tarefas e acompanha os prazos combinados.', versao: '0.8.2', origem: 'Aprovada do aprendizado', skills: ['abrir-tarefa'], ativa: false },
];

export const PROPOSTAS = [
  { id: 'p1', nome: 'emitir-segunda-via', titulo: 'Emitir segunda via de boleto', autor: 'Marina Souza', enviada: '15/12/2026 às 17:42', passos: 6 },
  { id: 'p2', nome: 'reabrir-chamado', titulo: 'Reabrir chamado encerrado', autor: 'Douglas', enviada: '14/12/2026 às 09:15', passos: 4 },
  { id: 'p3', nome: 'exportar-relatorio-semanal', titulo: 'Exportar relatório semanal de OSs', autor: 'Isis Almeida', enviada: '12/12/2026 às 16:03', passos: 9 },
];

export const CONTEUDO_SKILL = `---
name: consultar-os
description: Busca uma OS pelo número e resume a situação.
version: 1.4.0
---

# Consultar andamento de OS

1. Peça o número da OS, se a pessoa não informou.
2. Abra o módulo **Acompanhamento de OSs**.
3. Resuma etapa atual, responsável e prazo.
4. Se houver atraso, destaque o motivo registrado.`;

export const PROBLEMAS = [
  { id: 'INO-0006', modulo: 'Acompanhamento de OSs', quando: 'Hoje, 11:20', usuario: 'Marina Souza', descricao: 'Ao filtrar por data, a lista volta vazia mesmo havendo ordens no período selecionado.', prioridade: 'alta', estado: 'aberto' },
  { id: 'INO-0005', modulo: 'Verificação de Cadastro', quando: 'Hoje, 09:48', usuario: 'Douglas', descricao: 'O botão Salvar fica desabilitado depois de anexar o segundo documento do cliente.', prioridade: 'urgente', estado: 'aberto' },
  { id: 'INO-0004', modulo: 'Inteligência Organizacional', quando: 'Ontem, 16:31', usuario: 'Isis Almeida', descricao: 'O gráfico de estruturas não atualiza depois de trocar o período para os últimos 30 dias.', prioridade: 'media', estado: 'aberto' },
  { id: 'INO-0003', modulo: 'Organização de Tarefas', quando: '14/12, 10:05', usuario: 'Gustavo Barreto', descricao: 'Ao arrastar um cartão para Concluído, ele volta para a coluna anterior após recarregar.', prioridade: 'media', estado: 'aberto' },
  { id: 'INO-0002', modulo: 'Automação', quando: '11/12, 14:12', usuario: 'Marina Souza', descricao: 'Texto cortado no título do fluxo quando o nome tem mais de 40 caracteres.', prioridade: 'baixa', estado: 'aberto' },
  { id: 'INO-0001', modulo: 'Monitoração', quando: '09/12, 08:50', usuario: 'Douglas', descricao: 'O comentário da IA não aparece quando o painel é aberto pelo celular.', prioridade: 'baixa', estado: 'arquivado', tratativa: 'Comportamento esperado em telas pequenas; orientado o uso do modo detalhado.' },
];
