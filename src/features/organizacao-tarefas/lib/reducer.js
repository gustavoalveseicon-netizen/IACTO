// REDUTOR · todas as mudanças de dados do módulo, como função pura: (estado, ação) → novo estado.
// Cada ação traz `autor` (id do participante que agiu), `agora` (ISO) e, só na demonstração, `perfilForcado`.
// Ação sem permissão, com quadro/tarefa inexistente ou com dados inválidos devolve o MESMO estado (nada muda).
// Toda mudança relevante vira um evento no histórico do quadro (usado em "Atividades" e nas notificações).
import {
  LIMITES, PRIORIDADES, criarEtapa, criarParticipante, criarQuadro, criarTarefa, dataValida, estadoInicial, limpar, limparLongo, novoId,
} from './modelo.js';
import { acaoPermitida, participanteDe, perfilDe } from './permissoes.js';
import { localizarUsuario } from '../../../app/autenticacao/usuariosTeste.js';

const nomeDe = (quadro, id) => participanteDe(quadro, id)?.nome || 'Alguém';
const ultimaEtapa = (quadro) => quadro.etapas[quadro.etapas.length - 1];

function evento(quadro, acao, tipo, texto, extra = {}) {
  return { id: novoId('h'), em: acao.agora, autorId: acao.autor, autorNome: nomeDe(quadro, acao.autor), tipo, texto, ...extra };
}

// Aplica a mudança no quadro, registra o evento e atualiza a data. `fazer` devolve { quadro, eventos } ou null (inválido).
function mudarQuadro(estado, acao, fazer) {
  const indice = estado.quadros.findIndex((q) => q.id === acao.quadroId);
  if (indice < 0) return estado;
  const atual = estado.quadros[indice];
  if (!acaoPermitida(acao.tipo, atual, acao.autor, acao.perfilForcado)) return estado;
  const resultado = fazer(atual);
  if (!resultado) return estado;
  const eventos = resultado.eventos || [];
  const quadro = {
    ...resultado.quadro,
    atualizadoEm: acao.agora,
    historico: [...eventos, ...resultado.quadro.historico].slice(0, LIMITES.historicoPorQuadro),
  };
  return { ...estado, quadros: estado.quadros.map((q, i) => (i === indice ? quadro : q)) };
}

function mudarTarefa(estado, acao, fazer) {
  return mudarQuadro(estado, acao, (quadro) => {
    const tarefa = quadro.tarefas.find((t) => t.id === acao.tarefaId);
    if (!tarefa) return null;
    const resultado = fazer(tarefa, quadro);
    if (!resultado) return null;
    const nova = { ...resultado.tarefa, atualizadaEm: acao.agora };
    return { quadro: { ...quadro, tarefas: quadro.tarefas.map((t) => (t.id === tarefa.id ? nova : t)) }, eventos: resultado.eventos };
  });
}

const idsValidos = (quadro, ids) => [...new Set((ids || []).filter((id) => participanteDe(quadro, id)))];
const dependenciasValidas = (quadro, ids, tarefaId) => Array.isArray(ids) ? [...new Set(ids.filter(id => id !== tarefaId && quadro.tarefas.some(t => t.id === id)))] : [];
const nomes = (quadro, ids) => ids.map((id) => nomeDe(quadro, id)).join(', ');

// Pessoa que já tem conta no IACTO (usuário de teste) reaproveita o próprio id, para o quadro aparecer na conta dela.
function participanteConhecido(dados) {
  const conhecido = localizarUsuario(dados);
  return conhecido
    ? { id: conhecido.id, nome: conhecido.nome, email: conhecido.email, usuario: conhecido.usuario, perfil: dados.perfil, convite: 'pendente' }
    : dados;
}

// Convite aceito ou recusado pela própria pessoa convidada (não exige permissão de proprietário).
function responderConvite(estado, acao, aceitar) {
  const indice = estado.quadros.findIndex((q) => q.id === acao.quadroId);
  const quadro = estado.quadros[indice];
  const eu = quadro && participanteDe(quadro, acao.autor);
  if (!eu || eu.convite !== 'pendente') return estado;
  const dono = quadro.criadoPor;
  const texto = aceitar ? `${eu.nome} aceitou o convite para o quadro.` : `${eu.nome} recusou o convite para o quadro.`;
  const aviso = { id: novoId('h'), em: acao.agora, autorId: eu.id, autorNome: eu.nome, tipo: 'acesso', texto, alvos: [dono] };
  const participantes = aceitar
    ? quadro.participantes.map((p) => (p.id === eu.id ? (({ convite, ...resto }) => resto)(p) : p))
    : quadro.participantes.filter((p) => p.id !== eu.id);
  const novo = { ...quadro, participantes, atualizadoEm: acao.agora, historico: [aviso, ...quadro.historico].slice(0, LIMITES.historicoPorQuadro) };
  return { ...estado, quadros: estado.quadros.map((q, i) => (i === indice ? novo : q)) };
}

export function reduzir(estado, acao) {
  switch (acao.tipo) {
    case 'QUADRO_CRIAR': {
      const criador = { id: acao.autor, nome: acao.autorNome, email: acao.autorEmail || '', usuario: acao.autorUsuario || '' };
      const quadro = criarQuadro({ ...acao.dados, criador, agora: acao.agora });
      const convidados = (acao.dados.participantes || []).map(participanteConhecido).filter((p) => p.id !== criador.id);
      quadro.participantes = [...quadro.participantes, ...(quadro.tipo === 'compartilhado' ? convidados.map(criarParticipante) : [])];
      quadro.historico = [{ id: novoId('h'), em: acao.agora, autorId: acao.autor, autorNome: criador.nome, tipo: 'quadro', texto: `${criador.nome} criou o quadro “${quadro.nome}”.` }];
      return { ...estado, quadros: [quadro, ...estado.quadros] };
    }
    case 'CONVITE_ACEITAR': return responderConvite(estado, acao, true);
    case 'CONVITE_RECUSAR': return responderConvite(estado, acao, false);
    case 'QUADRO_FAVORITAR': {
      const quadro = estado.quadros.find(q => q.id === acao.quadroId);
      const participante = participanteDe(quadro, acao.autor);
      if (!participante || participante.convite === 'pendente') return estado;
      const favoritos = quadro.favoritos || [];
      const novo = favoritos.includes(acao.autor) ? favoritos.filter(id => id !== acao.autor) : [...favoritos, acao.autor];
      return { ...estado, quadros: estado.quadros.map(q => q.id === quadro.id ? { ...q, favoritos: novo } : q) };
    }
    case 'QUADRO_ARQUIVAR':
      return mudarQuadro(estado, acao, quadro => {
        if (typeof acao.valor !== 'boolean' || Boolean(quadro.arquivado) === acao.valor) return null;
        return { quadro: { ...quadro, arquivado: acao.valor }, eventos: [evento(quadro, acao, 'quadro', `${nomeDe(quadro, acao.autor)} ${acao.valor ? 'arquivou' : 'restaurou'} o quadro “${quadro.nome}”.`)] };
      });
    case 'QUADRO_EXCLUIR': {
      const quadro = estado.quadros.find((q) => q.id === acao.quadroId);
      if (!quadro || !acaoPermitida(acao.tipo, quadro, acao.autor, acao.perfilForcado)) return estado;
      return { ...estado, quadros: estado.quadros.filter((q) => q.id !== quadro.id) };
    }
    case 'QUADRO_EDITAR':
      return mudarQuadro(estado, acao, (quadro) => {
        const nome = limpar(acao.dados.nome, LIMITES.nomeQuadro);
        if (!nome) return null;
        return {
          quadro: { ...quadro, nome, descricao: limparLongo(acao.dados.descricao ?? quadro.descricao, 300), cor: acao.dados.cor || quadro.cor },
          eventos: [evento(quadro, acao, 'quadro', `${nomeDe(quadro, acao.autor)} atualizou os dados do quadro.`)],
        };
      });
    case 'QUADRO_TIPO':
      return mudarQuadro(estado, acao, (quadro) => {
        if (!['pessoal', 'compartilhado'].includes(acao.valor) || acao.valor === quadro.tipo) return null;
        // Um quadro só volta a ser pessoal quando não há mais ninguém além do proprietário.
        if (acao.valor === 'pessoal' && quadro.participantes.length > 1) return null;
        return { quadro: { ...quadro, tipo: acao.valor }, eventos: [evento(quadro, acao, 'acesso', `${nomeDe(quadro, acao.autor)} tornou o quadro ${acao.valor}.`)] };
      });

    case 'ETAPA_ADICIONAR':
      return mudarQuadro(estado, acao, (quadro) => {
        const nome = limpar(acao.nome, LIMITES.nomeEtapa);
        if (!nome) return null;
        // A nova etapa entra antes da última (a de conclusão).
        const etapas = [...quadro.etapas.slice(0, -1), criarEtapa(nome), ultimaEtapa(quadro)];
        return { quadro: { ...quadro, etapas }, eventos: [evento(quadro, acao, 'etapa', `${nomeDe(quadro, acao.autor)} criou a etapa “${nome}”.`)] };
      });
    case 'ETAPA_RENOMEAR':
      return mudarQuadro(estado, acao, (quadro) => {
        const nome = limpar(acao.nome, LIMITES.nomeEtapa);
        if (!nome || !quadro.etapas.some((e) => e.id === acao.etapaId)) return null;
        return { quadro: { ...quadro, etapas: quadro.etapas.map((e) => (e.id === acao.etapaId ? { ...e, nome } : e)) }, eventos: [evento(quadro, acao, 'etapa', `${nomeDe(quadro, acao.autor)} renomeou uma etapa para “${nome}”.`)] };
      });
    case 'ETAPA_EXCLUIR':
      return mudarQuadro(estado, acao, (quadro) => {
        const etapa = quadro.etapas.find((e) => e.id === acao.etapaId);
        // Só etapas vazias, e o quadro mantém no mínimo duas.
        if (!etapa || quadro.etapas.length <= 2 || quadro.tarefas.some((t) => t.etapaId === etapa.id)) return null;
        return { quadro: { ...quadro, etapas: quadro.etapas.filter((e) => e.id !== etapa.id) }, eventos: [evento(quadro, acao, 'etapa', `${nomeDe(quadro, acao.autor)} excluiu a etapa “${etapa.nome}”.`)] };
      });

    case 'PARTICIPANTE_ADICIONAR':
      return mudarQuadro(estado, acao, (quadro) => {
        const nome = limpar(acao.dados.nome, 80);
        const email = limpar(acao.dados.email, 120).toLowerCase();
        const usuario = limpar(acao.dados.usuario, 60).toLowerCase();
        if (quadro.tipo !== 'compartilhado' || (!nome && !email && !usuario)) return null;
        const duplicado = quadro.participantes.some((p) => (email && p.email.toLowerCase() === email) || (usuario && p.usuario.toLowerCase() === usuario));
        if (duplicado) return null;
        const perfil = acao.dados.perfil === 'visualizador' ? 'visualizador' : 'editor';
        const conhecido = participanteConhecido({ nome, email, usuario, perfil });
        if (quadro.participantes.some((p) => p.id === conhecido.id)) return null;
        const novo = criarParticipante({ ...conhecido, nome: conhecido.nome || email || usuario });
        return { quadro: { ...quadro, participantes: [...quadro.participantes, novo] }, eventos: [evento(quadro, acao, 'acesso', `${nomeDe(quadro, acao.autor)} adicionou ${novo.nome} como ${perfil === 'editor' ? 'editor' : 'visualizador'}.`, { alvoId: novo.id })] };
      });
    case 'PARTICIPANTE_PERFIL':
      return mudarQuadro(estado, acao, (quadro) => {
        const alvo = participanteDe(quadro, acao.participanteId);
        if (!alvo || alvo.perfil === 'proprietario' || !['editor', 'visualizador'].includes(acao.perfil) || alvo.perfil === acao.perfil) return null;
        return { quadro: { ...quadro, participantes: quadro.participantes.map((p) => (p.id === alvo.id ? { ...p, perfil: acao.perfil } : p)) }, eventos: [evento(quadro, acao, 'acesso', `${nomeDe(quadro, acao.autor)} mudou o acesso de ${alvo.nome} para ${acao.perfil === 'editor' ? 'editor' : 'visualizador'}.`, { alvoId: alvo.id })] };
      });
    case 'PARTICIPANTE_REMOVER':
      return mudarQuadro(estado, acao, (quadro) => {
        const alvo = participanteDe(quadro, acao.participanteId);
        if (!alvo || alvo.perfil === 'proprietario') return null;
        const tarefas = quadro.tarefas.map((t) => (t.responsaveis.includes(alvo.id) ? { ...t, responsaveis: t.responsaveis.filter((id) => id !== alvo.id) } : t));
        return { quadro: { ...quadro, tarefas, participantes: quadro.participantes.filter((p) => p.id !== alvo.id) }, eventos: [evento(quadro, acao, 'acesso', `${nomeDe(quadro, acao.autor)} removeu ${alvo.nome} do quadro.`)] };
      });

    case 'TAREFA_CRIAR':
      return mudarQuadro(estado, acao, (quadro) => {
        const etapaId = acao.dados.etapaId || quadro.etapas[0].id;
        if (!quadro.etapas.some((e) => e.id === etapaId) || !limpar(acao.dados.titulo, LIMITES.titulo)) return null;
        const responsaveis = idsValidos(quadro, acao.dados.responsaveis);
        const tarefa = criarTarefa({ ...acao.dados, etapaId, responsaveis,
          etiquetas: Array.isArray(acao.dados.etiquetas) ? acao.dados.etiquetas : [],
          dependencias: dependenciasValidas(quadro, acao.dados.dependencias, acao.dados.id), autorId: acao.autor, agora: acao.agora });
        if (etapaId === ultimaEtapa(quadro).id) tarefa.concluidaEm = acao.agora;
        const eventos = [evento(quadro, acao, 'tarefa', `${nomeDe(quadro, acao.autor)} criou a tarefa “${tarefa.titulo}”.`, { tarefaId: tarefa.id })];
        if (responsaveis.length) eventos.unshift(evento(quadro, acao, 'atribuicao', `${nomeDe(quadro, acao.autor)} atribuiu “${tarefa.titulo}” a ${nomes(quadro, responsaveis)}.`, { tarefaId: tarefa.id, alvos: responsaveis }));
        return { quadro: { ...quadro, tarefas: [...quadro.tarefas, tarefa] }, eventos };
      });
    case 'TAREFA_EDITAR':
      return mudarTarefa(estado, acao, (tarefa, quadro) => {
        const d = acao.dados || {};
        const titulo = d.titulo === undefined ? tarefa.titulo : limpar(d.titulo, LIMITES.titulo);
        if (!titulo) return null;
        const responsaveis = d.responsaveis === undefined ? tarefa.responsaveis : idsValidos(quadro, d.responsaveis);
        const novos = responsaveis.filter((id) => !tarefa.responsaveis.includes(id));
        const nova = {
          ...tarefa, titulo,
          descricao: d.descricao === undefined ? tarefa.descricao : limparLongo(d.descricao, LIMITES.descricao),
          prioridade: PRIORIDADES.some((p) => p.id === d.prioridade) ? d.prioridade : tarefa.prioridade,
          prazo: d.prazo === undefined ? tarefa.prazo : (dataValida(d.prazo) ? d.prazo : null),
          responsaveis,
          etiquetas: Array.isArray(d.etiquetas) ? [...new Set(d.etiquetas.map(e => limpar(e, 40)).filter(Boolean))].slice(0, 20) : (tarefa.etiquetas || []),
          estimativa: d.estimativa === undefined ? (tarefa.estimativa || '') : limpar(d.estimativa, 80),
          dependencias: d.dependencias === undefined ? (tarefa.dependencias || []) : dependenciasValidas(quadro, d.dependencias, tarefa.id),
        };
        const eventos = [evento(quadro, acao, 'tarefa', `${nomeDe(quadro, acao.autor)} editou a tarefa “${nova.titulo}”.`, { tarefaId: tarefa.id })];
        if (novos.length) eventos.unshift(evento(quadro, acao, 'atribuicao', `${nomeDe(quadro, acao.autor)} atribuiu “${nova.titulo}” a ${nomes(quadro, novos)}.`, { tarefaId: tarefa.id, alvos: novos }));
        return { tarefa: nova, eventos };
      });
    case 'TAREFA_MOVER':
      return mudarQuadro(estado, acao, (quadro) => {
        const tarefa = quadro.tarefas.find((t) => t.id === acao.tarefaId);
        const destino = quadro.etapas.find((e) => e.id === acao.etapaId);
        if (!tarefa || !destino) return null;
        const resto = quadro.tarefas.filter((t) => t.id !== tarefa.id);
        const naEtapa = resto.filter((t) => t.etapaId === destino.id);
        const posicao = Math.max(0, Math.min(Number.isInteger(acao.indice) ? acao.indice : naEtapa.length, naEtapa.length));
        const concluida = destino.id === ultimaEtapa(quadro).id;
        const movida = { ...tarefa, etapaId: destino.id, atualizadaEm: acao.agora, concluidaEm: concluida ? (tarefa.concluidaEm || acao.agora) : null };
        // Reinsere mantendo a ordem relativa das demais tarefas: a posição vale dentro da etapa de destino.
        const antes = naEtapa[posicao];
        const lista = antes ? resto.flatMap((t) => (t.id === antes.id ? [movida, t] : [t])) : [...resto, movida];
        const mudouEtapa = tarefa.etapaId !== destino.id;
        if (!mudouEtapa && lista.map((t) => t.id).join() === quadro.tarefas.map((t) => t.id).join()) return null;
        const eventos = mudouEtapa ? [evento(quadro, acao, 'movimento', `${nomeDe(quadro, acao.autor)} moveu “${tarefa.titulo}” para ${destino.nome}.`, { tarefaId: tarefa.id })] : [];
        return { quadro: { ...quadro, tarefas: lista }, eventos };
      });
    case 'TAREFA_EXCLUIR':
      return mudarQuadro(estado, acao, (quadro) => {
        const tarefa = quadro.tarefas.find((t) => t.id === acao.tarefaId);
        if (!tarefa) return null;
        const tarefas = quadro.tarefas.filter(t => t.id !== tarefa.id).map(t => t.dependencias?.includes(tarefa.id) ? { ...t, dependencias: t.dependencias.filter(id => id !== tarefa.id) } : t);
        return { quadro: { ...quadro, tarefas }, eventos: [evento(quadro, acao, 'tarefa', `${nomeDe(quadro, acao.autor)} excluiu a tarefa “${tarefa.titulo}”.`)] };
      });

    case 'SUBTAREFA_ADICIONAR':
      return mudarTarefa(estado, acao, (tarefa) => {
        const titulo = limpar(acao.titulo, LIMITES.item);
        return titulo ? { tarefa: { ...tarefa, subtarefas: [...tarefa.subtarefas, { id: novoId('s'), titulo, feita: false }] } } : null;
      });
    case 'SUBTAREFA_ALTERNAR':
      return mudarTarefa(estado, acao, (tarefa) => (tarefa.subtarefas.some((s) => s.id === acao.itemId)
        ? { tarefa: { ...tarefa, subtarefas: tarefa.subtarefas.map((s) => (s.id === acao.itemId ? { ...s, feita: !s.feita } : s)) } } : null));
    case 'SUBTAREFA_EXCLUIR':
      return mudarTarefa(estado, acao, (tarefa) => ({ tarefa: { ...tarefa, subtarefas: tarefa.subtarefas.filter((s) => s.id !== acao.itemId) } }));

    case 'CHECKLIST_ADICIONAR':
      return mudarTarefa(estado, acao, (tarefa) => {
        const titulo = limpar(acao.titulo, LIMITES.item) || 'Checklist';
        return { tarefa: { ...tarefa, checklists: [...tarefa.checklists, { id: novoId('c'), titulo, itens: [] }] } };
      });
    case 'CHECKLIST_EXCLUIR':
      return mudarTarefa(estado, acao, (tarefa) => ({ tarefa: { ...tarefa, checklists: tarefa.checklists.filter((c) => c.id !== acao.checklistId) } }));
    case 'CHECKLIST_ITEM_ADICIONAR':
      return mudarTarefa(estado, acao, (tarefa) => {
        const texto = limpar(acao.texto, LIMITES.item);
        if (!texto || !tarefa.checklists.some((c) => c.id === acao.checklistId)) return null;
        return { tarefa: { ...tarefa, checklists: tarefa.checklists.map((c) => (c.id === acao.checklistId ? { ...c, itens: [...c.itens, { id: novoId('i'), texto, feito: false }] } : c)) } };
      });
    case 'CHECKLIST_ITEM_ALTERNAR':
      return mudarTarefa(estado, acao, (tarefa) => ({ tarefa: { ...tarefa, checklists: tarefa.checklists.map((c) => (c.id === acao.checklistId ? { ...c, itens: c.itens.map((i) => (i.id === acao.itemId ? { ...i, feito: !i.feito } : i)) } : c)) } }));
    case 'CHECKLIST_ITEM_EXCLUIR':
      return mudarTarefa(estado, acao, (tarefa) => ({ tarefa: { ...tarefa, checklists: tarefa.checklists.map((c) => (c.id === acao.checklistId ? { ...c, itens: c.itens.filter((i) => i.id !== acao.itemId) } : c)) } }));

    case 'COMENTARIO_ADICIONAR':
      return mudarTarefa(estado, acao, (tarefa, quadro) => {
        const texto = limparLongo(acao.texto, LIMITES.comentario);
        if (!texto) return null;
        const comentario = { id: novoId('m'), autorId: acao.autor, autorNome: nomeDe(quadro, acao.autor), texto, em: acao.agora };
        return { tarefa: { ...tarefa, comentarios: [...tarefa.comentarios, comentario] }, eventos: [evento(quadro, acao, 'comentario', `${comentario.autorNome} comentou em “${tarefa.titulo}”.`, { tarefaId: tarefa.id })] };
      });
    case 'COMENTARIO_EXCLUIR':
      return mudarTarefa(estado, acao, (tarefa, quadro) => {
        const comentario = tarefa.comentarios.find((c) => c.id === acao.comentarioId);
        // Cada pessoa apaga o próprio comentário; o proprietário apaga qualquer um.
        const dono = comentario && (comentario.autorId === acao.autor || perfilDe(quadro, acao.autor, acao.perfilForcado) === 'proprietario');
        return dono ? { tarefa: { ...tarefa, comentarios: tarefa.comentarios.filter((c) => c.id !== comentario.id) } } : null;
      });

    case 'ANEXO_ADICIONAR':
      return mudarTarefa(estado, acao, (tarefa, quadro) => {
        const a = acao.anexo || {};
        if (tarefa.anexos.length >= LIMITES.anexosPorTarefa || !a.nome || !(a.tamanho <= LIMITES.bytesPorAnexo)) return null;
        const anexo = { id: novoId('a'), nome: limpar(a.nome, 120), tamanho: a.tamanho, tipo: limpar(a.tipo, 80), dados: String(a.dados || ''), em: acao.agora, autorId: acao.autor };
        return { tarefa: { ...tarefa, anexos: [...tarefa.anexos, anexo] }, eventos: [evento(quadro, acao, 'anexo', `${nomeDe(quadro, acao.autor)} anexou “${anexo.nome}” em “${tarefa.titulo}”.`, { tarefaId: tarefa.id })] };
      });
    case 'ANEXO_EXCLUIR':
      return mudarTarefa(estado, acao, (tarefa) => ({ tarefa: { ...tarefa, anexos: tarefa.anexos.filter((a) => a.id !== acao.anexoId) } }));

    // Marca as notificações do participante como lidas (não é uma alteração do quadro).
    case 'NOTIFICACOES_LER':
      return { ...estado, lidasEm: { ...estado.lidasEm, [acao.autor]: acao.agora } };
    default:
      return estado;
  }
}

export { estadoInicial };
