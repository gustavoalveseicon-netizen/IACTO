import { etapasDoServico, resumirTotais } from '../utils/consulta.js';
import { extrairMenu, normalizarServicos } from '../utils/servicos.js';

export const ambientes = [
  { key: 'acto', label: 'ACTO (Padrão)', backend: 'https://os.acto.net.br' },
  { key: 'homolog', label: 'ACTO Homologação', backend: 'https://app-actoshared-hom-backsitev1.azurewebsites.net' },
  { key: 'manaus', label: 'Prefeitura Municipal de Manaus', backend: 'https://app-manaus-prd-backsitev1.azurewebsites.net' },
  { key: 'ribeiraodasneves', label: 'Prefeitura Municipal de Ribeirão das Neves', backend: 'https://app-ribeiraodasneves-prd-backsitev1.azurewebsites.net' },
  { key: 'creasp', label: 'CREA-SP', backend: 'https://app-crea-prd-backsitev1.azurewebsites.net' },
  { key: 'acto_eicon', label: 'ACTO (Interno V2)', backend: 'https://app-eicon-prd-backsitev1.azurewebsites.net' },
];

export class ErroApi extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ErroApi';
    this.status = status;
  }
}

export async function request(path, { method = 'GET', body, token, signal, timeoutMs = 30000 } = {}) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const timeout = AbortSignal.timeout(timeoutMs);
  const combinedSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const base = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
      signal: combinedSignal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new ErroApi('O servidor demorou demais para responder.');
    throw new ErroApi('Não foi possível conectar ao servidor do IACTO React.');
  }

  if (response.status === 404) {
    throw new ErroApi(`Rota ${path} não encontrada (HTTP 404). Verifique o servidor do IACTO React.`, 404);
  }

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new ErroApi(`O servidor retornou uma resposta inválida (HTTP ${response.status}).`, response.status);
  }
  if (!response.ok) throw new ErroApi(data?.error || data?.message || `Erro HTTP ${response.status}.`, response.status);
  return data;
}

export async function entrar(username, password, destino, signal) {
  const data = await request('/api/auth/login', { method: 'POST', body: { username, password, destino }, signal });
  if (!data?.token) throw new ErroApi('O servidor não retornou o token da sessão.');
  const ambiente = ambientes.find((item) => item.key === data.envKey);
  if (!ambiente) throw new ErroApi('O servidor retornou um ambiente desconhecido.');
  return {
    token: data.token,
    usuario: data.username || username,
    ambiente: ambiente.key,
    clientes: Array.isArray(data.clientes) ? data.clientes : [],
    preEscopado: Boolean(data.preScoped),
  };
}

export async function selecionarCliente(session, cliente, signal) {
  const clientId = cliente.id || cliente.valor;
  if (clientId === null || clientId === undefined || clientId === '') throw new ErroApi('O cliente não possui um código válido.');
  if (!session.preEscopado) {
    await request('/api/auth/select-client', { method: 'POST', token: session.token, body: { clientId }, signal });
  }
}

export async function sair(session, signal) {
  await request('/api/auth/logout', { method: 'POST', token: session.token, signal, timeoutMs: 4000 });
}

export async function listarServicos(session, signal) {
  const data = await request('/api/acompanhamento/servicos', { token: session.token, signal });
  return normalizarServicos(extrairMenu(data));
}

export async function buscarTotais(session, codCatalogo, signal, pagina = 0) {
  const data = await request('/api/acompanhamento/totais', {
    method: 'POST',
    token: session.token,
    body: { codCatalogo: Number(codCatalogo), pagina },
    signal,
    timeoutMs: 100000,
  });
  const totais = resumirTotais(data, codCatalogo);
  if (totais.abertas > 0 && (!Array.isArray(data.data.totaisStatus) || !Array.isArray(data.data.totaisEtapas))) {
    throw new ErroApi('O ACTO não informou os totais por status e etapa.');
  }
  return { ...totais, solicitacoes: Array.isArray(data.data.solicitacoes) ? data.data.solicitacoes : null };
}

export async function buscarEtapas(session, codCatalogo, signal) {
  const data = await request('/api/acompanhamento/etapas', { token: session.token, signal });
  return etapasDoServico(data, codCatalogo);
}
