// Regras puras do "Reportar problema", compartilhadas entre o painel (navegador) e o servidor.
// Os limites espelham os do original (siga-report.js / POST /api/siga/issues); quem decide é sempre o servidor.

export const MODULO_RELATOS = 'Inteligência Organizacional';
export const SIGLA_MODULO = 'INO';
export const TIPOS_RELATO = Object.freeze(['problema', 'melhoria']);
export const PRIORIDADES_RELATO = Object.freeze([
  ['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta'], ['urgente', 'Urgente'],
]);

export function rotuloPrioridade(prioridade) {
  if (prioridade == null) return 'Não informada';
  return PRIORIDADES_RELATO.find(([valor]) => valor === prioridade)?.[1] ?? String(prioridade);
}

export const LIMITES = Object.freeze({
  descricao: 5000,
  titulo: 120,
  tela: 120,
  estrutura: 200,
  usuario: 120,
  userAgent: 300,
  anexoBytes: 3 * 1024 * 1024,
  anexosTotalBytes: 6 * 1024 * 1024,
  anexosQtd: 5,
});

export const EXTENSOES_ANEXO = Object.freeze(['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'txt', 'log', 'csv', 'json', 'xml', 'zip']);

const CONTROLES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const TAGS_HTML = /<\/?[a-z!][^>]*>/gi;

export function extensaoDe(nome) {
  const m = String(nome || '').toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : '';
}

export function formatarTamanho(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1048576).toFixed(1).replace('.', ',')} MB`;
}

// Texto livre vira texto puro: sem caracteres de controle e sem marcação HTML.
export function limparTexto(valor, { multilinha = false } = {}) {
  let texto = String(valor ?? '').replace(/\r\n?/g, '\n').replace(CONTROLES, '').replace(TAGS_HTML, '');
  if (!multilinha) texto = texto.replace(/\s+/g, ' ');
  return texto.trim();
}

function cpfValido(digitos) {
  if (digitos.length !== 11 || /^(\d)\1+$/.test(digitos)) return false;
  for (const tamanho of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < tamanho; i += 1) soma += Number(digitos[i]) * (tamanho + 1 - i);
    if ((soma * 10) % 11 % 10 !== Number(digitos[tamanho])) return false;
  }
  return true;
}

function cnpjValido(digitos) {
  if (digitos.length !== 14 || /^(\d)\1+$/.test(digitos)) return false;
  for (const tamanho of [12, 13]) {
    let soma = 0;
    let peso = tamanho - 7;
    for (let i = 0; i < tamanho; i += 1) {
      soma += Number(digitos[i]) * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    if ((resto < 2 ? 0 : 11 - resto) !== Number(digitos[tamanho])) return false;
  }
  return true;
}

function cartaoValido(digitos) {
  if (digitos.length < 13 || digitos.length > 19 || /^(\d)\1+$/.test(digitos)) return false;
  let soma = 0;
  [...digitos].reverse().forEach((c, i) => {
    let n = Number(c);
    if (i % 2) { n *= 2; if (n > 9) n -= 9; }
    soma += n;
  });
  return soma % 10 === 0;
}

// Ordem importa: segredos primeiro (podem conter números/e-mails), depois documentos, contatos e cartões.
const REGRAS = [
  ['segredo', /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g],
  ['segredo', /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{4,}\b/g],
  ['segredo', /\b(?:Bearer|Basic)\s+[\w.~+/=-]{8,}/gi],
  ['segredo', /\b(?:ghp|gho|ghs|github_pat|glpat|xox[abprs]|sk|pk|AKIA)[-_][\w-]{12,}\b/g],
  ['segredo', /\bAKIA[0-9A-Z]{16}\b/g],
  ['segredo', /(?<=[?&;])(?:access_token|refresh_token|id_token|token|api[_-]?key|apikey|key|secret|senha|password|passwd|pwd|sig|signature)=[^&\s#]+/gi, (m) => `${m.slice(0, m.indexOf('=') + 1)}[segredo oculto]`],
  ['segredo', /\b((?:senha|password|passwd|pwd|secret|segredo|token|api[_ -]?key|chave(?: de acesso)?|authorization|client[_-]?secret|refresh[_-]?token)\s*(?:[:=]|é|eh|era)\s*)(?!\[)["']?[^\s"',;]{3,}["']?/gi, (m, prefixo) => `${prefixo}[segredo oculto]`],
  ['segredo', /\b[a-f0-9]{32,}\b/gi],
  ['e-mail', /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi],
  ['cpf', /(?<![\d.-])\d{3}\.\d{3}\.\d{3}-\d{2}(?![\d-])/g],
  ['cnpj', /(?<![\d.-])\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}(?![\d-])/g],
  ['cpf', /(?<![\d/-])(?<!\d[.,])\d{11}(?![\d/-])(?![.,]\d)/g, null, cpfValido],
  ['cnpj', /(?<![\d/-])(?<!\d[.,])\d{14}(?![\d/-])(?![.,]\d)/g, null, cnpjValido],
  ['cartão', /(?<![\d-])(?:\d[ -]?){12,18}\d(?![\d-])/g, null, (m) => cartaoValido(m.replace(/\D/g, ''))],
  ['telefone', /(?<![\w.-])(?:\+?55[\s.-]?)?(?:\(\s*\d{2}\s*\)|\b\d{2})[\s.-]?9?\d{4}[\s.-]?\d{4}(?![\w-])/g, null, (m) => /[\s().+-]/.test(m.trim())],
];

// Substitui por marcadores e conta quantos trechos foram ocultados.
export function ocultarSensiveis(valor) {
  let total = 0;
  let texto = String(valor ?? '');
  for (const [rotulo, padrao, substituir, validar] of REGRAS) {
    texto = texto.replace(padrao, (...args) => {
      const achado = args[0];
      if (validar && !validar(achado)) return achado;
      total += 1;
      if (substituir) return substituir(...args);
      return `[${rotulo} oculto]`;
    });
  }
  return { texto, total };
}

export function validarFormulario({ titulo = '', descricao = '', tipo = 'problema' } = {}) {
  const texto = String(descricao).trim();
  if (!texto) return tipo === 'melhoria' ? 'Descreva a melhoria.' : 'Descreva o problema.';
  if (texto.length > LIMITES.descricao) return `Descrição muito longa (máx. ${LIMITES.descricao} caracteres).`;
  if (String(titulo).trim().length > LIMITES.titulo) return `Título muito longo (máx. ${LIMITES.titulo} caracteres).`;
  return '';
}

// Devolve o motivo da recusa ou '' quando o arquivo cabe. `atuais`: anexos já escolhidos ({ nome, tamanho }).
export function motivoRecusaAnexo(arquivo, atuais = []) {
  if (atuais.length >= LIMITES.anexosQtd) return `máx. ${LIMITES.anexosQtd} arquivos`;
  if (!EXTENSOES_ANEXO.includes(extensaoDe(arquivo.name))) return 'tipo não aceito';
  if (arquivo.size === 0) return 'arquivo vazio';
  if (arquivo.size > LIMITES.anexoBytes) return `${formatarTamanho(arquivo.size)}, máx. ${formatarTamanho(LIMITES.anexoBytes)}`;
  const soma = atuais.reduce((total, item) => total + item.tamanho, 0);
  if (soma + arquivo.size > LIMITES.anexosTotalBytes) return `total passaria de ${formatarTamanho(LIMITES.anexosTotalBytes)}`;
  return '';
}

// Linhas do "contexto automático" mostradas ao usuário antes de enviar.
export function linhasContexto({ contexto, usuario, ambiente, cliente, viewport, agora = new Date() }) {
  return [
    ['Módulo', contexto?.modulo || MODULO_RELATOS],
    ['Tela', contexto?.tela],
    ['Cliente', contexto?.cliente || cliente?.chave],
    ['Estrutura aberta', contexto?.estrutura],
    ['Usuário ACTO', usuario],
    ['Ambiente', ambiente],
    ['Janela', viewport],
    ['Data e hora', agora.toLocaleString('pt-BR')],
  ].filter(([, valor]) => valor != null && String(valor).trim() !== '').map(([rotulo, valor]) => ({ rotulo, valor: String(valor) }));
}
