// CONSULTAS · leituras derivadas dos dados (filtros, pendências, atividades, notificações, calendário).
// Funções puras: recebem os dados e devolvem listas/valores prontos para a tela.
import { PRIORIDADES, dataValida } from './modelo.js';
import { participanteDe } from './permissoes.js';

export const FILTROS_PRAZO = [
  { id: 'todos', rotulo: 'Qualquer prazo' },
  { id: 'atrasadas', rotulo: 'Atrasadas' },
  { id: 'hoje', rotulo: 'Vencem hoje' },
  { id: 'semana', rotulo: 'Próximos 7 dias' },
  { id: 'sem-prazo', rotulo: 'Sem prazo' },
];

export const FILTROS_VAZIOS = { busca: '', responsavel: 'todos', prioridade: 'todas', prazo: 'todos', etiqueta: 'todas' };

// Data local de hoje no formato AAAA-MM-DD.
export function hojeISO(agora = new Date()) {
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

export function somarDias(iso, dias) {
  const [a, m, d] = iso.split('-').map(Number);
  const data = new Date(Date.UTC(a, m - 1, d + dias));
  return data.toISOString().slice(0, 10);
}

export const formatarData = (iso) => (dataValida(iso) ? iso.split('-').reverse().join('/') : '—');

export const ultimaEtapaId = (quadro) => quadro.etapas[quadro.etapas.length - 1]?.id;
export const estaConcluida = (quadro, tarefa) => tarefa.etapaId === ultimaEtapaId(quadro);

// 'atrasada' | 'hoje' | 'proxima' (até 3 dias) | 'normal' | 'sem-prazo' | 'concluida'
export function situacaoPrazo(quadro, tarefa, hoje = hojeISO()) {
  if (estaConcluida(quadro, tarefa)) return 'concluida';
  if (!tarefa.prazo) return 'sem-prazo';
  if (tarefa.prazo < hoje) return 'atrasada';
  if (tarefa.prazo === hoje) return 'hoje';
  return tarefa.prazo <= somarDias(hoje, 3) ? 'proxima' : 'normal';
}

const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function filtrarTarefas(quadro, filtros = FILTROS_VAZIOS, hoje = hojeISO()) {
  const busca = semAcento(filtros.busca).trim();
  return quadro.tarefas.filter((tarefa) => {
    if (busca && !semAcento(`${tarefa.titulo} ${tarefa.descricao}`).includes(busca)) return false;
    if (filtros.responsavel === 'sem-responsavel' && tarefa.responsaveis.length) return false;
    if (filtros.responsavel !== 'todos' && filtros.responsavel !== 'sem-responsavel' && !tarefa.responsaveis.includes(filtros.responsavel)) return false;
    if (filtros.prioridade !== 'todas' && tarefa.prioridade !== filtros.prioridade) return false;
    if (filtros.etiqueta && filtros.etiqueta !== 'todas' && !(tarefa.etiquetas || []).includes(filtros.etiqueta)) return false;
    switch (filtros.prazo) {
      case 'atrasadas': return situacaoPrazo(quadro, tarefa, hoje) === 'atrasada';
      case 'hoje': return tarefa.prazo === hoje;
      case 'semana': return Boolean(tarefa.prazo) && tarefa.prazo >= hoje && tarefa.prazo <= somarDias(hoje, 7);
      case 'sem-prazo': return !tarefa.prazo;
      default: return true;
    }
  });
}

export const filtrosAtivos = (filtros) => Object.keys(FILTROS_VAZIOS).filter((chave) => filtros[chave] !== FILTROS_VAZIOS[chave]).length;

const peso = (id) => PRIORIDADES.find((p) => p.id === id)?.peso || 0;

// Ordena para a visão em lista. `campo`: titulo | etapa | prioridade | prazo | responsavel.
export function ordenarTarefas(quadro, tarefas, campo = 'prazo', sentido = 'asc') {
  const fator = sentido === 'desc' ? -1 : 1;
  const etapa = (t) => quadro.etapas.findIndex((e) => e.id === t.etapaId);
  const resp = (t) => semAcento(participanteDe(quadro, t.responsaveis[0])?.nome || '\uffff');
  const chave = {
    titulo: (t) => semAcento(t.titulo), etapa, prioridade: (t) => peso(t.prioridade),
    prazo: (t) => t.prazo || '9999-99-99', responsavel: resp,
  }[campo] || ((t) => t.titulo);
  return [...tarefas].sort((a, b) => {
    const x = chave(a);
    const y = chave(b);
    return (x < y ? -1 : x > y ? 1 : 0) * fator || (a.titulo < b.titulo ? -1 : 1);
  });
}

export function progressoTarefa(tarefa) {
  const itens = [...tarefa.subtarefas.map((s) => s.feita), ...tarefa.checklists.flatMap((c) => c.itens.map((i) => i.feito))];
  return { total: itens.length, feitos: itens.filter(Boolean).length };
}

export const conviteDe = (quadro, usuarioId) => participanteDe(quadro, usuarioId)?.convite === 'pendente';

// Quadros em que o usuário já participa (convites ainda não aceitos ficam de fora).
export const quadrosDoUsuario = (estado, usuarioId) => estado.quadros.filter((q) => participanteDe(q, usuarioId) && !conviteDe(q, usuarioId));

// Convites pendentes: quadros compartilhados em que alguém adicionou o usuário e ele ainda não aceitou nem recusou.
export function convitesDoUsuario(estado, usuarioId) {
  return estado.quadros.filter((q) => conviteDe(q, usuarioId)).map((quadro) => {
    const aviso = quadro.historico.find((item) => item.alvoId === usuarioId && item.tipo === 'acesso');
    return {
      quadro,
      perfil: participanteDe(quadro, usuarioId).perfil,
      convidadoPor: aviso?.autorNome || participanteDe(quadro, quadro.criadoPor)?.nome || 'Alguém',
      em: aviso?.em || quadro.criadoEm,
    };
  }).sort((a, b) => (a.em < b.em ? 1 : -1));
}

// Tarefas ainda abertas atribuídas ao usuário, nos quadros em que ele participa. Atrasadas primeiro, depois por prazo.
export function tarefasPendentes(estado, usuarioId, hoje = hojeISO()) {
  const lista = [];
  for (const quadro of quadrosDoUsuario(estado, usuarioId)) {
    if (quadro.arquivado) continue;
    for (const tarefa of quadro.tarefas) {
      if (!tarefa.responsaveis.includes(usuarioId) || estaConcluida(quadro, tarefa)) continue;
      lista.push({ quadro, tarefa, situacao: situacaoPrazo(quadro, tarefa, hoje) });
    }
  }
  return lista.sort((a, b) => (a.tarefa.prazo || '9999') < (b.tarefa.prazo || '9999') ? -1 : 1);
}

export function atividadesRecentes(estado, usuarioId, limite = 8) {
  return quadrosDoUsuario(estado, usuarioId)
    .flatMap((quadro) => quadro.historico.map((item) => ({ ...item, quadroId: quadro.id, quadroNome: quadro.nome })))
    .sort((a, b) => (a.em < b.em ? 1 : -1))
    .slice(0, limite);
}

// Notificações do participante em UM quadro: o que OUTRAS pessoas fizeram e que lhe diz respeito
// (atribuições, mudanças de acesso, e qualquer alteração em tarefas em que ele é responsável).
export function notificacoesDoQuadro(quadro, usuarioId, lidasEm = null) {
  const minhas = new Set(quadro.tarefas.filter((t) => t.responsaveis.includes(usuarioId)).map((t) => t.id));
  return quadro.historico
    .filter((item) => item.autorId !== usuarioId && (
      (item.alvos && item.alvos.includes(usuarioId)) || item.alvoId === usuarioId || (item.tarefaId && minhas.has(item.tarefaId))
    ))
    .map((item) => ({ ...item, quadroId: quadro.id, quadroNome: quadro.nome, lida: Boolean(lidasEm) && item.em <= lidasEm }));
}

export function notificacoes(estado, usuarioId) {
  const lidasEm = estado.lidasEm?.[usuarioId] || null;
  return quadrosDoUsuario(estado, usuarioId)
    .flatMap((quadro) => notificacoesDoQuadro(quadro, usuarioId, lidasEm))
    .sort((a, b) => (a.em < b.em ? 1 : -1));
}

// Grade de um mês para o calendário: semanas começando no domingo, com dias do mês vizinho preenchendo as pontas.
export function gradeDoMes(ano, mes) {
  const primeiro = new Date(Date.UTC(ano, mes, 1));
  const inicio = new Date(Date.UTC(ano, mes, 1 - primeiro.getUTCDay()));
  const dias = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(inicio.getTime() + i * 86400000);
    dias.push({ iso: d.toISOString().slice(0, 10), dia: d.getUTCDate(), doMes: d.getUTCMonth() === mes });
  }
  // Remove a última semana quando é inteira do mês seguinte.
  return dias.slice(35).every((d) => !d.doMes) ? dias.slice(0, 35) : dias;
}

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export const iniciais = (nome) => {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  return partes.length ? (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase() : '?';
};
