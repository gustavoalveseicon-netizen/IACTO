import { normalizar } from './texto.js';

// Respostas do ACTO variam: [..], {data:[..]}, {data:{x:[..]}}. Mesma regra da Implantação IA.
export function extrairArray(d) {
  if (Array.isArray(d)) return d;
  if (!d || typeof d !== 'object') return [];
  if (Array.isArray(d.data)) return d.data;
  for (const v of Object.values(d)) {
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') {
      const interno = Object.values(v).find(x => Array.isArray(x));
      if (interno) return interno;
    }
  }
  return [];
}

function texto(v) {
  return v == null ? '' : String(v).trim();
}

// Aceita ISO (2025-09-29T...) e dd/mm/aaaa. Inválida → null (a tela mostra "—").
export function lerData(v) {
  const s = texto(v);
  if (!s) return null;
  const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  const d = br ? new Date(Number(br[3]), Number(br[2]) - 1, Number(br[1])) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

// Código da estrutura superior. O nome do campo no ACTO ainda não foi validado:
// aceita os candidatos conhecidos e devolve null (raiz ou não informado) se nenhum vier.
function lerCodigoPai(e, codigo) {
  const bruto = e.codEstruturaPai ?? e.codEstruturaSuperior ?? e.codEstruturaMae ?? e.codPai
    ?? e.idEstruturaPai ?? e.estruturaPai?.codEstrutura ?? null;
  const pai = texto(bruto);
  return !pai || pai === '0' || pai === String(codigo) ? null : pai;
}

// O ACTO não usa sempre o mesmo nome de campo: pega o primeiro que existir.
export function normalizarEstrutura(e) {
  const codigo = e.codEstrutura ?? e.id ?? e.codigo ?? e.cod ?? null;
  const nome = texto(e.nome ?? e.descricao ?? e.estrutura);
  const descricao = texto(e.nome != null ? (e.descricao ?? e.observacao) : e.observacao);
  return {
    codigo: codigo == null || codigo === '' ? null : String(codigo),
    codigoPai: lerCodigoPai(e, codigo),
    nome: nome || '(sem nome)',
    descricao: descricao || null,
    criadaEm: lerData(e.dataCriacao ?? e.dtCriacao ?? e.dataCadastro ?? e.dtCadastro),
    integrantes: null,   // null = ainda não contado (≠ 0)
    servicos: null
  };
}

// Estruturas repetidas (mesmo código) entram uma vez só.
export function normalizarLista(brutos) {
  const vistos = new Set();
  const saida = [];
  for (const e of brutos) {
    if (!e || typeof e !== 'object') continue;
    const n = normalizarEstrutura(e);
    if (n.codigo != null) {
      if (vistos.has(n.codigo)) continue;
      vistos.add(n.codigo);
    }
    saida.push(n);
  }
  return saida;
}

export function filtrar(itens, busca) {
  const q = normalizar(String(busca || '').trim());
  if (!q) return itens;
  return itens.filter(e => normalizar(e.nome).includes(q) || normalizar(e.descricao || '').includes(q));
}

// Vazios ("—" / não contado) vão sempre para o fim, nos dois sentidos.
export function ordenar(itens, campo, sentido = 'asc') {
  const fator = sentido === 'desc' ? -1 : 1;
  return [...itens].sort((a, b) => {
    const va = a[campo], vb = b[campo];
    const vazioA = va == null || va === '', vazioB = vb == null || vb === '';
    if (vazioA || vazioB) return vazioA === vazioB ? 0 : (vazioA ? 1 : -1);
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * fator;
    return String(va).localeCompare(String(vb), 'pt-BR', { sensitivity: 'base', numeric: true }) * fator;
  });
}

export function paginar(itens, pagina, tamanho) {
  const total = itens.length;
  const paginas = Math.max(1, Math.ceil(total / tamanho));
  const atual = Math.min(Math.max(1, pagina), paginas);
  const inicio = (atual - 1) * tamanho;
  return { itens: itens.slice(inicio, inicio + tamanho), total, pagina: atual, paginas, de: total ? inicio + 1 : 0, ate: Math.min(inicio + tamanho, total) };
}

// Até 5 números em volta da página atual, com a primeira e a última sempre visíveis.
export function janelaPaginas(pagina, paginas) {
  if (paginas <= 7) return Array.from({ length: paginas }, (_, i) => i + 1);
  const ini = Math.max(2, pagina - 2), fim = Math.min(paginas - 1, pagina + 2);
  const r = [1];
  if (ini > 2) r.push('…');
  for (let i = ini; i <= fim; i++) r.push(i);
  if (fim < paginas - 1) r.push('…');
  r.push(paginas);
  return r;
}

export function formatarData(ms) {
  return ms == null ? '—' : new Date(ms).toLocaleDateString('pt-BR');
}

function celulaCsv(v) {
  const s = v == null ? '' : String(v);
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// CSV UTF-8 com BOM e ";" (padrão Excel pt-BR).
export function gerarCsv(itens) {
  const linhas = [['Código', 'Nome da Estrutura', 'Descrição', 'Data de Criação', 'Integrantes', 'Serviços']];
  for (const e of itens) {
    linhas.push([e.codigo ?? '', e.nome, e.descricao ?? '', e.criadaEm == null ? '' : formatarData(e.criadaEm),
      e.integrantes ?? '', e.servicos ?? '']);
  }
  return '\uFEFF' + linhas.map(l => l.map(celulaCsv).join(';')).join('\r\n') + '\r\n';
}
