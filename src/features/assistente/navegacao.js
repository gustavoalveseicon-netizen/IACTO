const destinos = [
  { nome: 'QA do fluxo', atual: 'QA do fluxo', pai: 'Auditoria', aba: 'Qualidade & Configuração', caminho: 'Qualidade & Configuração → Auditoria → QA do fluxo', padrao: /\bqa\b|\bqa do fluxo\b/ },
  { nome: 'Auditoria', atual: 'Auditoria', pai: 'Qualidade & Configuração', aba: 'Qualidade & Configuração', caminho: 'Qualidade & Configuração → Auditoria', padrao: /\bauditoria\b/ },
  { nome: 'Implantação IA', atual: 'Implantação IA', pai: 'Qualidade & Configuração', aba: 'Qualidade & Configuração', caminho: 'Qualidade & Configuração → Implantação IA', padrao: /\bimplantacao ia\b/ },
  { nome: 'Organização de Tarefas', atual: 'Organização de Tarefas', aba: 'Organização de Tarefas', caminho: 'Organização de Tarefas', padrao: /\borganizacao de tarefas\b|\bquadros? de tarefas\b|\bminhas tarefas\b/ },
  { nome: 'Inteligência Organizacional', atual: 'Inteligência Organizacional', pai: 'Automação & Documentos', aba: 'Automação & Documentos', caminho: 'Automação & Documentos → Inteligência Organizacional', padrao: /\binteligencia organizacional\b/ },
  { nome: 'Verificação de OS duplicada', atual: 'Verificação de OS duplicada', pai: 'Automação', aba: 'Automação & Documentos', caminho: 'Automação & Documentos → Automação → Verificação de OS duplicada', padrao: /\b(?:verificacao de )?oss? duplicadas?\b/ },
  { nome: 'Exclusão de Fluxo em lote', atual: 'Exclusão de Fluxo em lote', pai: 'Automação', aba: 'Automação & Documentos', caminho: 'Automação & Documentos → Automação → Exclusão de Fluxo em lote', padrao: /\b(?:exclusao|excluir) (?:de )?fluxos?\b/ },
  { nome: 'Verificação de Cadastro', atual: 'Verificação de Cadastro', pai: 'Automação & Documentos', aba: 'Automação & Documentos', caminho: 'Automação & Documentos → Verificação de Cadastro', padrao: /\bverificacao de cadastro\b/ },
  { nome: 'Acompanhamento de OSs', atual: 'Acompanhamento de OSs', pai: 'Monitoração & Saúde do Ambiente', aba: 'Monitoração & Saúde do Ambiente', caminho: 'Monitoração & Saúde do Ambiente → Acompanhamento de OSs', padrao: /\bacompanhamento de os/ },
  { nome: 'Painel de Acompanhamento', atual: 'Painel de Acompanhamento', pai: 'Solicitações', aba: 'Solicitações', caminho: 'Solicitações → Painel de Acompanhamento', padrao: /\bpainel de acompanhamento\b/ },
  { nome: 'Administração', atual: 'Administração', aba: 'Administração', caminho: 'Administração', padrao: /\badministracao\b/ },
  { nome: 'Configuração da conta', atual: 'Configuração da conta', caminho: 'Configuração da conta', padrao: /\bconfiguracao da conta\b|\bminha conta\b/ },
  { nome: 'Home', atual: 'Home', aba: 'Home', caminho: 'Home', padrao: /\bhome\b|\btela inicial\b/ },
];

const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// "Abra o fluxo boca de lobo em Osasco Inteligente": a Ísis percorre o caminho até o fluxo.
const VERBO = '(?:abr\\w*|me leve (?:ao|para o|no)|me leva (?:ao|para o|no|pro)|vai (?:no|ao|para o|pro)|entr\\w* no)';
export function interpretarAbertura(texto) {
  const pergunta = normalizar(texto).replace(/[?!.,;"'“”]+/g, ' ').replace(/ (?:na|no) implantacao(?: ia)?\b/g, '')
    .replace(/\s+/g, ' ').trim().replace(/ (?:por favor|pra mim|para mim)$/, '');
  if (/\b(nao|excluir|exclua|apagar|apague|deletar)\b/.test(pergunta)) return null;
  const clienteAntes = pergunta.match(new RegExp('\\b' + VERBO + ' (?:em|no|na) (.+?) o fluxo (.+)$'));
  const fluxoDireto = !clienteAntes && pergunta.match(new RegExp('\\b' + VERBO + ' (?:o |a )?fluxo (.+)$'));
  if (!clienteAntes && !fluxoDireto) return null;
  let [fluxo, cliente] = clienteAntes ? [clienteAntes[2], clienteAntes[1]] : [fluxoDireto[1], ''];
  const partes = !clienteAntes && fluxo.match(/^(.+) (?:em|no|na|do cliente) (.+)$/);
  if (partes) [, fluxo, cliente] = partes;
  fluxo = fluxo.replace(/^(?:(?:de|do|da|chamado) )+/, '');
  cliente = cliente.replace(/^(?:(?:cliente|prefeitura municipal|prefeitura|de|do|da) )+/, '');
  return fluxo && !/^(em|no|na) /.test(fluxo) ? { fluxo, cliente } : null;
}

// A Implantação IA (mesma aba) lê o pedido; a sessão ACTO da Ísis vai junto para não pedir login de novo.
export function pedirRota({ fluxo, cliente, sessao }) {
  window.sessionStorage.setItem('iacto.isis.rota', JSON.stringify({ fluxo, cliente, em: Date.now(),
    sessao: sessao && { token: sessao.token, username: sessao.usuario, envKey: sessao.ambiente, clientes: sessao.clientes } }));
}

export function interpretarMensagem(texto, pendente = null) {
  const pergunta = normalizar(texto).replace(/[?!.,;]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (pendente && /^(sim|pode|pode abrir|pode me levar|sim por favor|sim me leve|quero|me leve|abrir)$/.test(pergunta)) return { tipo: 'confirmar', destino: pendente };
  if (pendente && /^(nao|nao obrigado|nao obrigada|cancelar|agora nao)$/.test(pergunta)) return { tipo: 'cancelar' };
  if (/^(oi|ola|bom dia|boa tarde|boa noite|ajuda)$/.test(pergunta)) return { tipo: 'saudacao' };
  const destino = destinos.find((item) => item.padrao.test(pergunta));
  const intencao = /\b(onde|abrir|abra|acessar|acesse|acesso|encontro|encontrar|encontra|achar|chegar|navegar|ir|leve|levar|localizar|localizo)\b|\bcomo (?:eu )?vou (?:para|pra|ate|em|ao|a)\b/;
  if (destino && (intencao.test(pergunta) || pergunta === normalizar(destino.nome))) return { tipo: 'navegacao', destino };
  return { tipo: 'avancada' };
}
