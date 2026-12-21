// MODELO · constantes e "fábricas" dos dados do módulo Organização de Tarefas.
// Nada aqui depende de React ou do navegador: tudo é função pura e testável (tests/organizacao-tarefas.test.js).

export const VERSAO_DADOS = 1;

// Etapas que todo quadro novo recebe. A ÚLTIMA etapa é sempre a de "concluído" (usada em pendências e prazos).
export const ETAPAS_PADRAO = ['A fazer', 'Em andamento', 'Em validação', 'Concluído'];
export const RECURSOS_QUADRO = ['checklist', 'subtarefas', 'comentarios', 'anexos', 'prazo', 'prioridade', 'responsaveis', 'etiquetas'];
export const VISOES_INICIAIS = ['kanban', 'lista', 'calendario', 'timeline', 'tabela'];
export const ICONES_QUADRO = ['camadas', 'alvo', 'calendario', 'foguete', 'grafico', 'equipe', 'ideia'];

export const PRIORIDADES = [
  { id: 'baixa', rotulo: 'Baixa', peso: 1 },
  { id: 'media', rotulo: 'Média', peso: 2 },
  { id: 'alta', rotulo: 'Alta', peso: 3 },
  { id: 'urgente', rotulo: 'Urgente', peso: 4 },
];

// Perfis de acesso a um quadro.
export const PERFIS = [
  { id: 'proprietario', rotulo: 'Proprietário', descricao: 'Controle total' },
  { id: 'editor', rotulo: 'Editor', descricao: 'Criar e editar tarefas' },
  { id: 'visualizador', rotulo: 'Visualizador', descricao: 'Somente leitura' },
];

export const TIPOS_QUADRO = [
  { id: 'pessoal', rotulo: 'Pessoal', descricao: 'Acesso exclusivo a você.' },
  { id: 'compartilhado', rotulo: 'Compartilhado', descricao: 'Permite adicionar outros usuários do IACTO.' },
];

// Cores de destaque dos quadros.
export const CORES_QUADRO = ['#2b6fe0', '#0a9a8a', '#8a4fe0', '#e0861a', '#d6406a', '#4a8f2a'];

// Usuário padrão usado só em testes automatizados; no app o usuário vem da tela de login (src/app/autenticacao).
export const USUARIO_LOCAL = { id: 'local', nome: 'Você', email: '' };

export const LIMITES = {
  titulo: 140, descricao: 4000, comentario: 1000, nomeQuadro: 80, nomeEtapa: 40, item: 200,
  historicoPorQuadro: 500, anexosPorTarefa: 5, bytesPorAnexo: 400 * 1024,
};

export const rotuloPrioridade = (id) => PRIORIDADES.find((item) => item.id === id)?.rotulo || 'Média';
export const rotuloPerfil = (id) => PERFIS.find((item) => item.id === id)?.rotulo || id;

let contador = 0;
export function novoId(prefixo = 'id') {
  contador += 1;
  const aleatorio = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefixo}_${Date.now().toString(36)}${contador.toString(36)}${aleatorio}`;
}

export const limpar = (texto, max) => String(texto ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const limparLongo = (texto, max) => String(texto ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);

export function criarParticipante({ id = novoId('p'), nome, email = '', usuario = '', perfil = 'editor', convite }) {
  const participante = { id, nome: limpar(nome, 80) || 'Sem nome', email: limpar(email, 120), usuario: limpar(usuario, 60), perfil };
  // Quem tem conta no IACTO só entra no quadro depois de aceitar o convite (`convite: 'pendente'`).
  return convite === 'pendente' ? { ...participante, convite } : participante;
}

export function criarEtapa(nome, id = novoId('e')) {
  return { id, nome: limpar(nome, LIMITES.nomeEtapa) || 'Etapa' };
}

export function criarQuadro({ id = novoId('q'), nome, descricao = '', tipo = 'pessoal', cor = CORES_QUADRO[0], criador = USUARIO_LOCAL, agora, etapas, icone, visaoInicial, recursos }) {
  const nomesEtapas = Array.isArray(etapas) && etapas.length >= 2 && etapas.length <= 20 && etapas.every(e => typeof e === 'string' && limpar(e, LIMITES.nomeEtapa))
    ? etapas.map(e => limpar(e, LIMITES.nomeEtapa)) : ETAPAS_PADRAO;
  return {
    id,
    nome: limpar(nome, LIMITES.nomeQuadro) || 'Quadro sem nome',
    descricao: limparLongo(descricao, 300),
    tipo: tipo === 'compartilhado' ? 'compartilhado' : 'pessoal',
    cor,
    criadoEm: agora,
    atualizadoEm: agora,
    criadoPor: criador.id,
    participantes: [criarParticipante({ id: criador.id, nome: criador.nome, email: criador.email, usuario: criador.usuario, perfil: 'proprietario' })],
    etapas: nomesEtapas.map((nome) => criarEtapa(nome)),
    ...(ICONES_QUADRO.includes(icone) ? { icone } : {}),
    ...(VISOES_INICIAIS.includes(visaoInicial) ? { visaoInicial } : {}),
    ...(recursos && typeof recursos === 'object' ? { recursos: Object.fromEntries(RECURSOS_QUADRO.map(id => [id, recursos[id] !== false])) } : {}),
    tarefas: [],
    historico: [],
  };
}

export function criarTarefa({ id = novoId('t'), titulo, etapaId, descricao = '', prioridade = 'media', prazo = null, responsaveis = [], etiquetas = [], estimativa = '', dependencias = [], autorId, agora }) {
  return {
    id,
    titulo: limpar(titulo, LIMITES.titulo) || 'Tarefa sem título',
    descricao: limparLongo(descricao, LIMITES.descricao),
    etapaId,
    prioridade: PRIORIDADES.some((item) => item.id === prioridade) ? prioridade : 'media',
    prazo: dataValida(prazo) ? prazo : null,
    responsaveis: [...new Set(responsaveis)],
    etiquetas: [...new Set(etiquetas.map(e => limpar(e, 40)).filter(Boolean))].slice(0, 20),
    estimativa: limpar(estimativa, 80),
    dependencias: [...new Set(dependencias)],
    subtarefas: [],
    checklists: [],
    comentarios: [],
    anexos: [],
    criadaPor: autorId,
    criadaEm: agora,
    atualizadaEm: agora,
    concluidaEm: null,
  };
}

// Data no formato AAAA-MM-DD, existente no calendário.
export function dataValida(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(texto ?? ''));
  if (!m) return false;
  const data = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return data.getUTCFullYear() === +m[1] && data.getUTCMonth() === +m[2] - 1 && data.getUTCDate() === +m[3];
}

export function estadoInicial() {
  return { versao: VERSAO_DADOS, quadros: [], lidasEm: {} };
}
