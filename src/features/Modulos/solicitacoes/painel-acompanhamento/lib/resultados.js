import { linhaCsv } from '../../../automacao-documentos/inteligencia-organizacional/lib/exportacao.js';

export const nomeServico = os => os.servico || os.catalogo || os.nomeCatalogo || '(sem serviço)';
export const nomeEtapa = os => os.etapa || os.etapaAtual || '(sem etapa)';
export const nomeSolicitante = os => String(os.solicitante || '(sem solicitante)').trim();
export const normalizarTexto = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
export const COLUNAS_BASE = [
  ['os', 'OS'], ['descricao', 'Descrição'], ['solicitante', 'Solicitante'], ['abertura', 'Abertura'],
  ['emAberto', 'Em Aberto'], ['status', 'Status'], ['etapa', 'Etapa atual'], ['executor', 'Executor'],
].map(([key, label]) => ({ key, label, visible: true }));
const cobertos = new Set(['seqFluxo', '24293~451296', 'solicitante', 'dataSolicitacao', 'status', 'descStatus', 'etapa', 'etapaAtual', 'executorAtual']);

export function dataOs(valor) {
  const bruto = valor && typeof valor === 'object' ? valor.$date : valor;
  if (!bruto) return null;
  const data = new Date(bruto);
  return Number.isNaN(data.getTime()) ? null : data;
}
export function diasEmAberto(valor, agora = new Date()) {
  const data = dataOs(valor);
  if (!data) return null;
  return Math.max(0, Math.round((Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate()) -
    Date.UTC(data.getFullYear(), data.getMonth(), data.getDate())) / 86400000));
}
export const formatarData = valor => dataOs(valor)?.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) || '—';
export function formatarValor(valor) {
  if (valor == null || valor === '') return '—';
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  if (valor?.$date || (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(valor))) return formatarData(valor);
  if (typeof valor === 'object') return JSON.stringify(valor).slice(0, 120);
  return String(valor);
}
export function valorColuna(os, chave) {
  switch (chave) {
    case 'os': return os.seqFluxo;
    case 'descricao': return os['24293~451296'] || os.descricao;
    case 'solicitante': return os.solicitante;
    case 'abertura': return formatarData(os.dataSolicitacao);
    case 'emAberto': return diasEmAberto(os.dataSolicitacao);
    case 'status': return os.status || os.descStatus;
    case 'etapa': return nomeEtapa(os);
    case 'executor': return os.executorAtual;
    default: return os[chave.slice(4)];
  }
}
export function descobrirColunas(linhas, titulos, anteriores = []) {
  const nomes = new Map(titulos.map(c => [c.col, c.tit]));
  const dinamicas = [...new Set(linhas.flatMap(os => Object.keys(os)))].filter(k => !cobertos.has(k))
    .map(k => ({ key: `raw:${k}`, label: nomes.get(k) || (/^[\d~]+$/.test(k) ? `Campo ${k}` :
      k.replace(/[_-]+/g, ' ').replace(/([a-z\d])([A-Z])/g, '$1 $2')), visible: true }));
  const registro = [...COLUNAS_BASE, ...dinamicas];
  const atuais = new Map(registro.map(c => [c.key, c]));
  const reconciliadas = anteriores.filter(c => atuais.has(c.key)).map(c => ({
    ...atuais.get(c.key), visible: c.visible !== false, ...(c.personalizado ? { personalizado: c.personalizado } : {}),
  }));
  const vistas = new Set(reconciliadas.map(c => c.key));
  reconciliadas.push(...registro.filter(c => !vistas.has(c.key)));
  if (!reconciliadas.some(c => c.visible)) reconciliadas[0].visible = true;
  return reconciliadas;
}
export function filtrarTexto(linhas, texto) {
  const tokens = normalizarTexto(texto).trim().split(/\s+/).filter(Boolean);
  return linhas.filter(os => {
    const hay = normalizarTexto([os.seqFluxo, os['24293~451296'], os.descricao, os.solicitante, nomeEtapa(os), os.executorAtual].join(' '));
    return tokens.every(t => hay.includes(t));
  });
}
export function filtrarResultados(linhas, etapas, solicitante) {
  return linhas.filter(os => (!etapas.size || etapas.has(nomeEtapa(os))) && (!solicitante || nomeSolicitante(os) === solicitante));
}
export function agruparServicos(linhas, sort = { key: 'os', desc: false }) {
  const grupos = new Map();
  for (const os of linhas) {
    const nome = nomeServico(os);
    if (!grupos.has(nome)) grupos.set(nome, []);
    grupos.get(nome).push(os);
  }
  const comparador = (a, b) => {
    const valor = os => sort.key === 'abertura' ? dataOs(os.dataSolicitacao)?.getTime() : valorColuna(os, sort.key);
    const x = valor(a), y = valor(b);
    if (x == null || x === '') return y == null || y === '' ? 0 : 1;
    if (y == null || y === '') return -1;
    const ordem = typeof x === 'number' && typeof y === 'number' ? x - y :
      formatarValor(x).localeCompare(formatarValor(y), 'pt-BR', { numeric: true, sensitivity: 'base' });
    return sort.desc ? -ordem : ordem;
  };
  return [...grupos].sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }))
    .map(([nome, itens]) => ({ nome, itens: [...itens].sort(comparador) }));
}
export function resumirGraficos(linhas, agora = new Date()) {
  const codigos = new Map();
  for (const os of linhas) {
    const etapa = nomeEtapa(os);
    const codigo = Number(os.codEtapa ?? os.codigoEtapa ?? 999999);
    codigos.set(etapa, Math.min(codigos.get(etapa) ?? 999999, Number.isFinite(codigo) ? codigo : 999999));
  }
  const etapas = [...codigos.keys()].sort((a, b) => codigos.get(a) - codigos.get(b) || a.localeCompare(b, 'pt-BR'));
  const porSolicitante = new Map();
  let semData = 0;
  for (const os of linhas) {
    const nome = nomeSolicitante(os), etapa = nomeEtapa(os), dias = diasEmAberto(os.dataSolicitacao, agora);
    if (dias == null) semData++;
    if (!porSolicitante.has(nome)) porSolicitante.set(nome, { nome, contagens: new Map(), dias: new Map(), total: 0, totalDias: 0 });
    const grupo = porSolicitante.get(nome);
    grupo.contagens.set(etapa, (grupo.contagens.get(etapa) || 0) + 1);
    grupo.dias.set(etapa, (grupo.dias.get(etapa) || 0) + (dias ?? 0));
    grupo.total++; grupo.totalDias += dias ?? 0;
  }
  return { etapas, solicitantes: [...porSolicitante.values()], semData,
    servicos: agruparServicos(linhas).map(g => {
      const locais = new Map();
      for (const os of g.itens) {
        const nome = nomeEtapa(os), codigo = Number(os.codEtapa ?? os.codigoEtapa ?? 999999);
        const anterior = locais.get(nome) || { nome, total: 0, codigo: 999999 };
        locais.set(nome, { nome, total: anterior.total + 1,
          codigo: Math.min(anterior.codigo, Number.isFinite(codigo) ? codigo : 999999) });
      }
      return { nome: g.nome, total: g.itens.length,
        etapas: [...locais.values()].sort((a, b) => a.codigo - b.codigo || a.nome.localeCompare(b.nome, 'pt-BR')) };
    }) };
}
const origens = { acto: 'https://os.acto.net.br', homolog: 'https://oshomolog.acto.net.br', manaus: 'https://manaus.acto.net.br',
  ribeiraodasneves: 'https://ribeiraodasneves.acto.net.br', creasp: 'https://creasp.acto.net.br', acto_eicon: 'https://eicon.acto.net.br' };
export function linkOs(os, ambiente) {
  const codigo = os.codCatalogo ?? os.codigoCatalogo ?? os.codFluxo;
  return origens[ambiente] && codigo && os.seqFluxo != null ?
    `${origens[ambiente]}/#/operacao/servicos/fluxo/${encodeURIComponent(os.seqFluxo)}/${encodeURIComponent(codigo)}/0` : null;
}
export function gerarCsvPainel(linhas) {
  const registros = [linhaCsv(['Serviço', 'OS (seqFluxo)', 'Descrição', 'Abertura', 'Dias em aberto', 'Etapa', 'Executor Atual'])];
  for (const grupo of agruparServicos(linhas)) for (const os of grupo.itens) registros.push(linhaCsv([
    grupo.nome, os.seqFluxo, os['24293~451296'] || os.descricao || '', formatarData(os.dataSolicitacao),
    diasEmAberto(os.dataSolicitacao) ?? '—', nomeEtapa(os), os.executorAtual || '',
  ]));
  return '\uFEFF' + registros.join('\r\n') + '\r\n';
}
