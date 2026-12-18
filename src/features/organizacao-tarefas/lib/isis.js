// ÍSIS · respostas do assistente do módulo. É uma DEMONSTRAÇÃO sem IA real: entende algumas perguntas comuns
// (demandas, atrasadas, vencem hoje, prioridades, convites, quadros, resumo, equipe) e responde só com os dados
// que já estão no navegador. Função pura, fácil de testar: nada aqui lê tela, relógio ou armazenamento.
import { estaConcluida, formatarData, hojeISO, situacaoPrazo, somarDias } from './consultas.js';
import { PRIORIDADES } from './modelo.js';
import { participanteDe } from './permissoes.js';

const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const tem = (texto, ...padroes) => padroes.some((padrao) => padrao.test(texto));
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const LIMITE_ITENS = 8;

export const SUGESTOES_ISIS = ['Quais são minhas demandas?', 'O que está atrasado?', 'O que vence hoje?', 'Resumo dos quadros'];

const pesoPrioridade = (id) => PRIORIDADES.find((p) => p.id === id)?.peso || 0;
const rotuloPrioridade = (id) => PRIORIDADES.find((p) => p.id === id)?.rotulo || 'Média';

function itemDaTarefa(quadro, tarefa, hoje, comQuadro) {
  const situacao = situacaoPrazo(quadro, tarefa, hoje);
  const prazo = tarefa.prazo ? `${situacao === 'atrasada' ? 'Atrasada · ' : situacao === 'hoje' ? 'Vence hoje · ' : ''}${formatarData(tarefa.prazo)}` : 'Sem prazo';
  const etapa = quadro.etapas.find((e) => e.id === tarefa.etapaId)?.nome;
  return {
    id: `${quadro.id}-${tarefa.id}`, titulo: tarefa.titulo, quadroId: quadro.id, tarefaId: tarefa.id,
    detalhe: [comQuadro && quadro.nome, etapa, prazo, rotuloPrioridade(tarefa.prioridade)].filter(Boolean).join(' · '),
    tom: situacao === 'atrasada' ? 'erro' : situacao === 'hoje' ? 'aviso' : 'neutro',
  };
}

function listar(tarefas, hoje, comQuadro) {
  const ordenadas = [...tarefas].sort((a, b) => ((a.tarefa.prazo || '9999') < (b.tarefa.prazo || '9999') ? -1 : 1) || pesoPrioridade(b.tarefa.prioridade) - pesoPrioridade(a.tarefa.prioridade));
  const itens = ordenadas.slice(0, LIMITE_ITENS).map(({ quadro, tarefa }) => itemDaTarefa(quadro, tarefa, hoje, comQuadro));
  return { itens, resto: Math.max(0, ordenadas.length - LIMITE_ITENS) };
}

const resposta = (texto, itens = [], resto = 0) => ({ texto: resto ? `${texto} (mostrando ${LIMITE_ITENS}; há mais ${resto}.)` : texto, itens });

// Responde a `pergunta` com base em `quadros` (os quadros do escopo: todos os do usuário, ou só o quadro aberto).
export function responderIsis(pergunta, { quadros, convites = [], usuario, hoje = hojeISO() }) {
  const p = semAcento(pergunta).replace(/[?!.,;]/g, ' ');
  const umQuadro = quadros.length === 1;
  const comQuadro = !umQuadro;
  const nome = String(usuario.nome || '').split(' ')[0];
  const abertas = quadros.flatMap((quadro) => quadro.tarefas.filter((tarefa) => !estaConcluida(quadro, tarefa)).map((tarefa) => ({ quadro, tarefa })));
  const minhas = abertas.filter(({ tarefa }) => tarefa.responsaveis.includes(usuario.id));
  const daEquipe = tem(p, /\b(equipe|time|todas|todos|quadro inteiro)\b/);
  const base = daEquipe ? abertas : minhas;
  const de = daEquipe ? 'do quadro' : 'suas';
  const escopo = (texto) => `${texto}${umQuadro ? ' neste quadro' : ''}`;

  if (tem(p, /\b(oi|ola|bom dia|boa tarde|boa noite|ajuda|ajudar|o que voce faz|quem e voce)\b/)) {
    return resposta(`Oi, ${nome}! Eu sou a Ísis. Posso mostrar suas demandas, o que está atrasado ou vence hoje, as prioridades, seus convites e um resumo dos quadros. É só perguntar.`);
  }
  if (tem(p, /\bconvite/)) {
    return convites.length
      ? resposta(`Você tem ${plural(convites.length, 'convite pendente', 'convites pendentes')}. Aceite ou recuse em “Saber mais”, na tela inicial.`, convites.map(({ quadro, convidadoPor }) => ({ id: quadro.id, titulo: quadro.nome, detalhe: `Convidado por ${convidadoPor}`, tom: 'info' })))
      : resposta('Você não tem convites pendentes no momento.');
  }
  if (tem(p, /\b(atrasad|vencid|fora do prazo)/)) {
    const lista = base.filter(({ quadro, tarefa }) => situacaoPrazo(quadro, tarefa, hoje) === 'atrasada');
    if (!lista.length) return resposta(escopo(`Nenhuma tarefa ${de} está atrasada`) + '. 🎉');
    const { itens, resto } = listar(lista, hoje, comQuadro);
    return resposta(escopo(`${plural(lista.length, 'tarefa atrasada', 'tarefas atrasadas')} (${de})`), itens, resto);
  }
  if (tem(p, /\b(hoje|vence|vencem|vencendo)\b/) && !tem(p, /\bsemana\b/)) {
    const lista = base.filter(({ tarefa }) => tarefa.prazo === hoje);
    if (!lista.length) return resposta(escopo(`Nenhuma tarefa ${de} vence hoje`) + '.');
    const { itens, resto } = listar(lista, hoje, comQuadro);
    return resposta(escopo(`${plural(lista.length, 'tarefa vence', 'tarefas vencem')} hoje (${de})`), itens, resto);
  }
  if (tem(p, /\b(semana|proximos dias|proxima)\b/)) {
    const lista = base.filter(({ tarefa }) => tarefa.prazo && tarefa.prazo >= hoje && tarefa.prazo <= somarDias(hoje, 7));
    if (!lista.length) return resposta(escopo(`Nada ${de} vence nos próximos 7 dias`) + '.');
    const { itens, resto } = listar(lista, hoje, comQuadro);
    return resposta(escopo(`${plural(lista.length, 'tarefa vence', 'tarefas vencem')} nos próximos 7 dias (${de})`), itens, resto);
  }
  if (tem(p, /\b(prioridade|prioritari|urgente|alta)\b/)) {
    const lista = base.filter(({ tarefa }) => pesoPrioridade(tarefa.prioridade) >= 3);
    if (!lista.length) return resposta(escopo(`Nenhuma tarefa ${de} tem prioridade alta ou urgente`) + '.');
    const { itens, resto } = listar(lista, hoje, comQuadro);
    return resposta(escopo(`${plural(lista.length, 'tarefa de prioridade alta ou urgente', 'tarefas de prioridade alta ou urgente')} (${de})`), itens, resto);
  }
  if (tem(p, /\b(demanda|demandas|tarefa|tarefas|pendente|pendentes|atribu|fazer|tenho|preciso)\b/) && !tem(p, /\b(quadro|quadros)\b/)) {
    if (!base.length) return resposta(escopo(daEquipe ? 'Não há tarefas abertas' : `Você não tem demandas abertas, ${nome}`) + '. 👍');
    const { itens, resto } = listar(base, hoje, comQuadro);
    return resposta(escopo(daEquipe ? `${plural(base.length, 'tarefa aberta', 'tarefas abertas')}` : `${nome}, você tem ${plural(base.length, 'demanda aberta', 'demandas abertas')}`), itens, resto);
  }
  if (tem(p, /\b(quem|responsavel|responsaveis|carga)\b/) || (daEquipe && tem(p, /\b(pessoa|pessoas)\b/))) {
    const linhas = new Map();
    for (const { quadro, tarefa } of abertas) {
      const donos = tarefa.responsaveis.length ? tarefa.responsaveis : [null];
      for (const id of donos) {
        const nomeResp = id ? participanteDe(quadro, id)?.nome || 'Alguém' : 'Sem responsável';
        linhas.set(nomeResp, (linhas.get(nomeResp) || 0) + 1);
      }
    }
    if (!linhas.size) return resposta('Não há tarefas abertas para distribuir.');
    const itens = [...linhas.entries()].sort((a, b) => b[1] - a[1]).map(([quem, total]) => ({ id: quem, titulo: quem, detalhe: plural(total, 'tarefa aberta', 'tarefas abertas'), tom: 'neutro' }));
    return resposta(escopo('Tarefas abertas por pessoa'), itens);
  }
  if (tem(p, /\b(resumo|situacao|andamento|progresso|panorama|status|como esta|como estao)\b/) || tem(p, /\bquadros?\b/)) {
    if (!quadros.length) return resposta('Você ainda não participa de nenhum quadro. Crie o primeiro em “Criar Quadro”.');
    const itens = quadros.map((quadro) => {
      const total = quadro.tarefas.length;
      const feitas = quadro.tarefas.filter((tarefa) => estaConcluida(quadro, tarefa)).length;
      const atrasadas = quadro.tarefas.filter((tarefa) => situacaoPrazo(quadro, tarefa, hoje) === 'atrasada').length;
      return {
        id: quadro.id, quadroId: quadro.id, titulo: quadro.nome,
        detalhe: `${plural(total, 'tarefa', 'tarefas')} · ${feitas} concluída${feitas === 1 ? '' : 's'}${atrasadas ? ` · ${plural(atrasadas, 'atrasada', 'atrasadas')}` : ''}`,
        tom: atrasadas ? 'erro' : 'neutro',
      };
    });
    return resposta(umQuadro ? 'Resumo deste quadro' : `Você participa de ${plural(quadros.length, 'quadro', 'quadros')}`, itens);
  }
  return resposta(`Não entendi bem, ${nome}. Tente algo como “quais são minhas demandas?”, “o que está atrasado?”, “o que vence hoje?” ou “resumo dos quadros”.`);
}
