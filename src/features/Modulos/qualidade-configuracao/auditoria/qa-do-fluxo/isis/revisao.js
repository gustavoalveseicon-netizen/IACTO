// Revisão oficial da Ísis sobre o QA clássico: uma etapa por vez. Etapas com apontamentos são
// quebradas em blocos até a Ísis verificar tudo; o veredito dela prevalece no resultado.
import { normTxt, qaCampoId, qaObrigatorio, qaTemPreenchimentoAutomatico, qaTipoCampo } from '../original/analise.js';

const BLOCOS = [
  { id: 'roteamento', nome: 'Ações e direcionamento', tipos: ['acoes', 'condicoes', 'direcionamento'] },
  { id: 'estruturas', nome: 'Estruturas', tipos: ['estruturas'] },
  { id: 'integracoes', nome: 'Integrações e obrigatoriedade', tipos: ['integracoes', 'ambos', 'obrigatoriedade'] },
  { id: 'campos', nome: 'Campos', tipos: ['campos'] },
  { id: 'copias', nome: 'Cópias de campo', tipos: ['copias'] },
];
const TUDO = BLOCOS.map(b => b.id);
const MAX_POR_BLOCO = 6;
const FATAIS = new Set([401, 403, 409, 428]);

export const chaveAchado = a =>
  `${a.tipo}|${(a.etapas || []).map(e => e.codEtapa).join(',')}|${String(a.mensagem).split(' Encadeamento:')[0]}`;

// Cada apontamento é revisado uma única vez, na etapa de destino (a última citada).
const etapaDoAchado = (achado, etapas) =>
  etapas.find(e => e.codEtapa === achado.etapas?.at(-1)?.codEtapa) || etapas[0];

const propriedades = c => ({
  codigo: c.codFormularioCampo, nome: c.nome, legenda: c.legenda || undefined, tipo: qaTipoCampo(c.codCampo) || c.tipo,
  obrigatorio: qaObrigatorio(c), preenchimentoAutomatico: qaTemPreenchimentoAutomatico(c),
  tipoObterValor: c.tipoObterValor, idQuePreencheOFormulario: qaCampoId(c) || undefined,
  mascara: c.mask || undefined, formula: formulaDe(c),
});

// "propriedade" traz a fórmula num objeto (às vezes em texto); os critérios de data vêm como lista.
function formulaDe(c) {
  let p = c.propriedade;
  if (typeof p === 'string') { try { p = JSON.parse(p); } catch { return undefined; } }
  return p && !Array.isArray(p) && p.formula ? String(p.formula) : undefined;
}

export function montarCarga(relatorio, etapa, blocos, itens, { reduzido = false, permitirNovos = false } = {}) {
  const inclui = id => blocos.includes(id);
  const citado = nome => !reduzido || itens.some(a => normTxt(a.mensagem).includes(`"${normTxt(nome)}"`));
  const chaves = new Set(etapa.campos.filter(c => citado(c.nome)).map(c => normTxt(c.nome)));
  const integracoes = Object.fromEntries(Object.entries(etapa.integracoes || {}).filter(([nome, ig]) =>
    citado(nome) || (ig.parametros || []).some(p => chaves.has(normTxt(p.campoNome)))));
  const nasIntegracoes = new Set(Object.values(integracoes).flatMap(ig => (ig.parametros || []).map(p => normTxt(p.campoNome))));
  const dados = { codEtapa: etapa.codEtapa, nome: etapa.nome, sequencia: etapa.sequencia };
  if (inclui('roteamento')) Object.assign(dados, { alertas: etapa.alertas, eventos: etapa.eventos,
    acoes: etapa.acoes.map(a => ({ nome: a.nome, destinos: a.destinos, fim: a.etapaSeguinteFim,
      condicoes: (a.regras || []).map(r => `${r.formularioCampo?.nome || r.campo || '?'} = ${r.formularioCampo?.descValor ?? r.descValor ?? r.valor}`) })) });
  if (inclui('estruturas')) Object.assign(dados, { estruturaAdministracao: etapa.estruturaAdm,
    estruturaExecucao: etapa.estruturaExe, estruturaAcompanhamento: etapa.estruturaCon });
  if (inclui('integracoes') || inclui('copias')) dados.integracoes = integracoes;
  if (inclui('campos') || inclui('copias') || inclui('integracoes')) {
    const todos = inclui('campos') || inclui('copias');
    dados.campos = etapa.campos.filter(c => qaCampoId(c) || (chaves.has(normTxt(c.nome)) && (todos || nasIntegracoes.has(normTxt(c.nome)))))
      .map(propriedades);
  }
  if (inclui('copias')) dados.copias = (relatorio.copias || []).filter(cp =>
    [cp.etapaFonte, cp.etapaDestino].some(nome => normTxt(nome) === normTxt(etapa.nome)) &&
    (citado(cp.nomeFonte) || citado(cp.nomeDestino)))
    .map(cp => ({ de: `${cp.etapaFonte}.${cp.nomeFonte}`, para: `${cp.etapaDestino}.${cp.nomeDestino}` }));
  if (inclui('copias') || inclui('campos')) dados.mesmoCampoEmOutrasEtapas = relatorio.etapas
    .filter(e => e.codEtapa !== etapa.codEtapa)
    .flatMap(e => e.campos.filter(c => chaves.has(normTxt(c.nome))).map(c => ({ etapa: e.nome, ...propriedades(c) })));
  return {
    servico: { nome: relatorio.svc.nome },
    fluxo: reduzido ? undefined : relatorio.etapas.map(e => ({ codEtapa: e.codEtapa, nome: e.nome,
      acoes: e.acoes.map(a => ({ nome: a.nome, destinos: a.destinos, fim: a.etapaSeguinteFim })) })),
    etapa: dados,
    apontamentos: itens.map(a => ({ id: a.id, tipo: a.tipo, severidade: a.severidade, mensagem: a.mensagem })),
    permitirNovos,
  };
}

export function planejarBlocos(itens) {
  if (!itens.length) return [{ nome: 'Etapa completa', blocos: TUDO, itens: [] }];
  const plano = [], restantes = [];
  for (const bloco of BLOCOS) {
    const doBloco = itens.filter(a => bloco.tipos.includes(a.tipo));
    if (!doBloco.length) { restantes.push(bloco.id); continue; }
    for (let i = 0; i < doBloco.length; i += MAX_POR_BLOCO) {
      plano.push({ nome: bloco.nome, blocos: [bloco.id], itens: doBloco.slice(i, i + MAX_POR_BLOCO) });
    }
  }
  if (restantes.length) plano.push({ nome: 'Demais configurações', blocos: restantes, itens: [] });
  return plano;
}

export function aplicarVereditos(achados, isis) {
  const oficiais = [], descartados = [];
  for (const a of achados) {
    const v = isis.vereditos[chaveAchado(a)];
    if (v?.veredito === 'descartado') descartados.push({ ...a, isis: v });
    else if (!v) oficiais.push({ ...a, isis: { veredito: 'nao-verificado' }, mensagem: `${a.mensagem} — Não verificado pela Ísis.` });
    else oficiais.push({ ...a, isis: v, original: a.mensagem, severidade: v.severidade, correcao: v.veredito === 'confirmado' ? a.correcao : null,
      mensagem: `${a.mensagem} — Ísis ${v.veredito === 'confirmado' ? 'confirmou' : 'pede verificação'}: ${v.motivo}` });
  }
  const fora = new Set(descartados.map(a => a.id));
  for (const a of oficiais) {
    if (!a.relacionados?.some(id => fora.has(id))) continue;
    a.relacionados = a.relacionados.filter(id => !fora.has(id));
    if (!a.relacionados.length) a.mensagem = a.mensagem.replace(/ Encadeamento:.*?(?= — Ísis| — Não|$)/, '');
  }
  return { achados: [...oficiais, ...isis.novos], descartados };
}

export async function revisarRelatorio(relatorio, { chamar, modelo, signal, progresso = () => {} }) {
  const etapas = relatorio.etapas;
  const isis = { modelo, vereditos: {}, novos: [], etapas: [], consumo: { chamadas: 0, total: 0 },
    manuais: { nomes: [], parciais: 0 }, biblioteca: { correcoes: 0, historico: 0, documentos: [] } };
  const andamento = etapas.map(e => ({ codEtapa: e.codEtapa, nome: e.nome, estado: 'aguardando', detalhe: '' }));
  const avisar = (indice, estado, detalhe = '') => {
    andamento[indice] = { ...andamento[indice], estado, detalhe };
    progresso(andamento.map(a => ({ ...a })));
  };
  const porEtapa = new Map(etapas.map(e => [e.codEtapa, []]));
  for (const a of relatorio.achados) porEtapa.get(etapaDoAchado(a, etapas).codEtapa).push(a);

  async function revisar(etapa, plano, itens, opcoes, falhas, candidatos) {
    signal?.throwIfAborted();
    let resposta;
    try {
      resposta = await chamar(montarCarga(relatorio, etapa, plano.blocos, itens, opcoes), signal);
    } catch (e) {
      if (signal?.aborted || FATAIS.has(e.status)) throw e;
      if (itens.length > 1) {
        const meio = Math.ceil(itens.length / 2);
        await revisar(etapa, plano, itens.slice(0, meio), opcoes, falhas, candidatos);
        await revisar(etapa, plano, itens.slice(meio), { ...opcoes, permitirNovos: false }, falhas, candidatos);
        return;
      }
      if (e.status === 413 && !itens.length && plano.blocos.length > 1) {
        for (const id of plano.blocos) await revisar(etapa, { nome: plano.nome, blocos: [id] }, itens, opcoes, falhas, candidatos);
        return;
      }
      if (e.status === 413 && itens.length && !opcoes.reduzido) return revisar(etapa, plano, itens, { ...opcoes, reduzido: true }, falhas, candidatos);
      falhas.push(`${plano.nome}: ${e.message}`);
      return;
    }
    isis.consumo.chamadas++;
    isis.consumo.total += resposta.uso?.total || 0;
    isis.manuais.nomes = [...new Set([...isis.manuais.nomes, ...(resposta.manuais?.nomes || [])])];
    if (resposta.manuais?.completo === false) isis.manuais.parciais++;
    if (resposta.biblioteca) {
      isis.biblioteca.correcoes = Math.max(isis.biblioteca.correcoes, resposta.biblioteca.correcoes || 0);
      isis.biblioteca.historico = Math.max(isis.biblioteca.historico, resposta.biblioteca.historico || 0);
      isis.biblioteca.documentos = [...new Set([...isis.biblioteca.documentos, ...(resposta.biblioteca.documentos || [])])];
      if (resposta.biblioteca.aviso) isis.biblioteca.aviso = resposta.biblioteca.aviso;
    }
    const porId = new Map(itens.map(a => [a.id, a]));
    for (const r of resposta.resultados) {
      isis.vereditos[chaveAchado(porId.get(r.id))] = { veredito: r.veredito, severidade: r.severidade, motivo: r.motivo };
    }
    // Falta de cópia só vem do QA clássico, que já aplica a regra do ID e do preenchimento automático.
    candidatos.push(...(resposta.novos || []).filter(n => n.tipo !== 'copias'));
  }

  for (const [indice, etapa] of etapas.entries()) {
    const itens = porEtapa.get(etapa.codEtapa), falhas = [], candidatos = [];
    const resumo = { codEtapa: etapa.codEtapa, nome: etapa.nome, apontados: itens.length, novos: 0, blocos: 0, falhas };
    isis.etapas.push(resumo);
    if (isis.erro) { falhas.push(isis.erro); avisar(indice, 'incompleta', 'Não revisada'); continue; }
    try {
      avisar(indice, 'auditando', `${itens.length} apontamento(s) do QA`);
      const plano = planejarBlocos(itens);
      for (const [i, bloco] of plano.entries()) {
        avisar(indice, 'revisando', `Bloco ${i + 1} de ${plano.length}: ${bloco.nome}`);
        resumo.blocos++;
        await revisar(etapa, bloco, bloco.itens, { permitirNovos: true }, falhas, candidatos);
      }
      const unicos = [...new Map(candidatos.map(n => [`${n.tipo}|${n.referencia}|${n.mensagem}`, n])).values()].slice(0, 20);
      if (unicos.length) {
        // Problema novo levantado pela Ísis só entra depois de confirmado num bloco próprio.
        avisar(indice, 'revisando', `Confirmando ${unicos.length} ponto(s) levantado(s) pela Ísis`);
        const pendentes = unicos.map((n, i) => ({ id: `ISI-${etapa.codEtapa}-${i + 1}`, tipo: n.tipo, severidade: n.severidade,
          etapas: [{ nome: etapa.nome, codEtapa: etapa.codEtapa }], mensagem: `Apontado pela Ísis em "${n.referencia}": ${n.mensagem}` }));
        resumo.blocos++;
        await revisar(etapa, { nome: 'Confirmação', blocos: TUDO }, pendentes, { permitirNovos: false }, falhas, []);
        for (const a of pendentes) {
          const v = isis.vereditos[chaveAchado(a)];
          delete isis.vereditos[chaveAchado(a)];
          if (v?.veredito !== 'confirmado') continue;
          isis.novos.push({ ...a, severidade: v.severidade, isis: v, original: a.mensagem, mensagem: `${a.mensagem} — ${v.motivo}` });
          resumo.novos++;
        }
      }
      avisar(indice, falhas.length ? 'incompleta' : 'concluida', falhas.length ? 'Parte não verificada' : 'Verificada pela Ísis');
    } catch (e) {
      if (signal?.aborted) throw e;
      isis.erro = e.message;
      falhas.push(e.message);
      avisar(indice, 'incompleta', e.message);
    }
  }
  for (const resumo of isis.etapas) {
    const vereditos = porEtapa.get(resumo.codEtapa).map(a => isis.vereditos[chaveAchado(a)]?.veredito || 'nao-verificado');
    for (const [chave, valor] of [['confirmados', 'confirmado'], ['descartados', 'descartado'], ['verificar', 'verificar'], ['naoVerificados', 'nao-verificado']]) {
      resumo[chave] = vereditos.filter(v => v === valor).length;
    }
  }
  isis.revisadoEm = new Date().toISOString();
  const { achados, descartados } = aplicarVereditos(relatorio.achados, isis);
  isis.descartados = descartados;
  return { ...relatorio, isis, achados };
}
