// Regras puras da Verificação de Cadastro, compartilhadas entre a interface e o servidor.

export const TIPOS_BUSCA = [
  { id: 'cpf', rotulo: 'CPF', placeholder: '000.000.000-00' },
  { id: 'email', rotulo: 'E-mail', placeholder: 'nome@dominio.gov.br' },
  { id: 'nome', rotulo: 'Nome completo', placeholder: 'Nome e sobrenome' },
];

export const NOME_MIN = 3;
export const NOME_MAX = 120;

export const somenteDigitos = (valor) => String(valor ?? '').replace(/\D/g, '');

export function cpfValido(valor) {
  const d = somenteDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  for (const tamanho of [9, 10]) {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) soma += Number(d[i]) * (tamanho + 1 - i);
    const digito = ((soma * 10) % 11) % 10;
    if (digito !== Number(d[tamanho])) return false;
  }
  return true;
}

export function formatarCpf(valor) {
  const d = somenteDigitos(valor).slice(0, 11);
  let texto = d.slice(0, 3);
  if (d.length > 3) texto += `.${d.slice(3, 6)}`;
  if (d.length > 6) texto += `.${d.slice(6, 9)}`;
  if (d.length > 9) texto += `-${d.slice(9, 11)}`;
  return texto;
}

// Só os dois últimos dígitos aparecem; o restante nunca sai do servidor.
export function mascararCpf(valor) {
  const d = somenteDigitos(valor);
  return d.length === 11 ? `•••.•••.•••-${d.slice(9)}` : '—';
}

export const emailValido = (valor) => /^[^\s@]{1,64}@[^\s@.]+(?:\.[^\s@.]+)+$/.test(String(valor ?? '').trim()) && String(valor).trim().length <= 254;

export function mascararEmail(valor) {
  const texto = String(valor ?? '').trim();
  const arroba = texto.lastIndexOf('@');
  return arroba > 0 ? `${texto[0]}•••${texto.slice(arroba)}` : '—';
}

export function normalizarNome(valor) {
  return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Devolve { ok, tipo, valor } com o valor já normalizado para comparação, ou { ok:false, erro }.
export function validarCriterio({ tipo, valor }) {
  if (tipo === 'cpf') {
    return cpfValido(valor) ? { ok: true, tipo, valor: somenteDigitos(valor) } : { ok: false, erro: 'Informe um CPF válido, com 11 dígitos.' };
  }
  if (tipo === 'email') {
    return emailValido(valor) ? { ok: true, tipo, valor: String(valor).trim().toLowerCase() } : { ok: false, erro: 'Informe um e-mail válido.' };
  }
  if (tipo === 'nome') {
    const nome = normalizarNome(valor);
    if (nome.length < NOME_MIN) return { ok: false, erro: `Informe pelo menos ${NOME_MIN} letras do nome.` };
    if (nome.length > NOME_MAX) return { ok: false, erro: `O nome deve ter no máximo ${NOME_MAX} caracteres.` };
    return { ok: true, tipo, valor: nome };
  }
  return { ok: false, erro: 'Escolha o tipo de busca.' };
}

// Texto seguro para lembrar na tela o que foi pesquisado (nunca o valor completo de CPF/e-mail).
export function resumirCriterio(tipo, valor) {
  if (tipo === 'cpf') return `CPF · ${mascararCpf(valor)}`;
  if (tipo === 'email') return `E-mail · ${mascararEmail(valor)}`;
  return `Nome · ${String(valor ?? '').trim()}`;
}

// Compara um integrante devolvido pelo ACTO com o critério já validado.
// 'exata' = identificador forte ou nome completo igual; 'parcial' = nome que apenas contém os termos.
export function correspondencia(criterio, usuario) {
  if (!usuario || typeof usuario !== 'object') return null;
  if (criterio.tipo === 'cpf') return somenteDigitos(usuario.cpf) === criterio.valor ? 'exata' : null;
  if (criterio.tipo === 'email') {
    const emails = [usuario.email, usuario.emailConcatenado].filter((v) => typeof v === 'string');
    return emails.some((e) => e.trim().toLowerCase() === criterio.valor) ? 'exata' : null;
  }
  const completo = normalizarNome(`${usuario.nome ?? ''} ${usuario.sobrenome ?? ''}`);
  if (!completo) return null;
  if (completo === criterio.valor) return 'exata';
  return criterio.valor.split(' ').every((termo) => completo.includes(termo)) ? 'parcial' : null;
}

export const ESTADOS = {
  encontrado: { rotulo: 'Encontrado', tom: 'ok' },
  nao_encontrado: { rotulo: 'Não encontrado', tom: 'neutro' },
  revisar: { rotulo: 'Revisar correspondências', tom: 'aviso' },
  nao_verificado: { rotulo: 'Não foi possível verificar', tom: 'erro' },
  acesso_necessario: { rotulo: 'Acesso necessário', tom: 'erro' },
};

// Contagens do resumo. Ambientes ainda sem resposta ficam em `pendentes`.
export function resumirResultados(ambientes, resultados) {
  const resumo = { encontrados: 0, naoEncontrados: 0, naoVerificados: 0, revisar: 0, pendentes: 0 };
  for (const ambiente of ambientes) {
    const estado = resultados[ambiente]?.estado;
    if (!estado) resumo.pendentes++;
    else if (estado === 'encontrado') resumo.encontrados++;
    else if (estado === 'nao_encontrado') resumo.naoEncontrados++;
    else if (estado === 'revisar') resumo.revisar++;
    else resumo.naoVerificados++;
  }
  return resumo;
}
