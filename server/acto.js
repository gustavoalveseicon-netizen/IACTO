const APP_ID = '86BF9FC6-78AD-4A65-89E8-8C91F8EAC43D';
const renovacoes = new WeakMap();

export async function lerNoActo(acto, sessao, caminho, method, corpo, signal) {
  const contexto = { ...sessao };
  try { return await acto.consultar(contexto, caminho, method, corpo, signal); }
  catch (e) {
    const recusouBearer = e instanceof ErroActo && (e.status === 401 ||
      (e.status === 422 && /Authorization has been denied/i.test(e.message)));
    if (!recusouBearer || !contexto.refreshToken || !contexto.clientId || signal?.aborted) throw e;
    const mesmoCliente = () => sessao.ambiente === contexto.ambiente && String(sessao.clientId) === String(contexto.clientId);
    const tokenAnterior = contexto.bearerToken;
    if (mesmoCliente() && sessao.bearerToken && sessao.bearerToken !== tokenAnterior) {
      contexto.bearerToken = sessao.bearerToken;
    } else {
      let mapa = renovacoes.get(sessao);
      if (!mapa) { mapa = new Map(); renovacoes.set(sessao, mapa); }
      const chave = JSON.stringify([contexto.ambiente, contexto.clientId, tokenAnterior]);
      let renovacao = mapa.get(chave);
      if (!renovacao) {
        renovacao = (async () => {
          await acto.selecionarCliente(contexto, contexto.clientId);
          return contexto.bearerToken;
        })().finally(() => mapa.delete(chave));
        mapa.set(chave, renovacao);
      }
      contexto.bearerToken = await renovacao;
      if (mesmoCliente() && sessao.bearerToken === tokenAnterior) sessao.bearerToken = contexto.bearerToken;
    }
    signal?.throwIfAborted();
    return await acto.consultar(contexto, caminho, method, corpo, signal);
  }
}

// Ambientes ACTO (login, backend e origem). Também usados pelo proxy da Implantação IA.
export const ambientes = {
  acto: {
    tokenUrl: 'https://app-shared-prd-apiloginunico-002.codeciphers.com/ccloginunico/v2/token',
    backend: 'https://os.acto.net.br',
    origin: 'https://os.acto.net.br',
  },
  // homologação (oshomolog): endereços lidos da própria tela do ACTO; o backend responde sem /api
  homolog: {
    tokenUrl: 'https://app-shared-hml-apiloginunico-001.codeciphers.com/CCLoginUnico/v2/token',
    backend: 'https://app-actoshared-hom-backsitev1.azurewebsites.net',
    origin: 'https://oshomolog.acto.net.br',
    stripApiPrefix: true,
  },
  manaus: {
    tokenUrl: 'https://app-manaus-prd-apiloginunico.azurewebsites.net/token',
    backend: 'https://app-manaus-prd-backsitev1.azurewebsites.net',
    origin: 'https://manaus.acto.net.br',
    paramLogin: '281',
    stripApiPrefix: true,
  },
  ribeiraodasneves: {
    tokenUrl: 'https://app-ribeiraodasneves-prd-apiloginunico.azurewebsites.net/token',
    backend: 'https://app-ribeiraodasneves-prd-backsitev1.azurewebsites.net',
    origin: 'https://ribeiraodasneves.acto.net.br',
    paramLogin: '2711',
    stripApiPrefix: true,
  },
  creasp: {
    tokenUrl: 'https://app-crea-prd-apiloginunico.azurewebsites.net/token',
    backend: 'https://app-crea-prd-backsitev1.azurewebsites.net',
    origin: 'https://creasp.acto.net.br',
    paramLogin: '2713',
    stripApiPrefix: true,
  },
  acto_eicon: {
    tokenUrl: 'https://app-eicon-prd-apiloginunico.azurewebsites.net/token',
    backend: 'https://app-eicon-prd-backsitev1.azurewebsites.net',
    origin: 'https://eicon.acto.net.br',
    paramLogin: '282',
    stripApiPrefix: true,
  },
  osasco: {
    tokenUrl: 'https://app-shared-prd-apiloginunico-002.codeciphers.com/ccloginunico/v2/token',
    backend: 'https://app-osascocidadeinteligente-backsitev1.azurewebsites.net',
    origin: 'https://osasco.acto.net.br',
    paramLogin: '4861',
    stripApiPrefix: true,
  },
};

export class ErroActo extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

async function respostaJson(response) {
  const texto = await response.text();
  if (response.status === 401 || response.status === 403) throw new ErroActo('Sessão ACTO inválida ou expirada.', 401);
  let dados;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new ErroActo(`O ACTO retornou uma resposta inválida (HTTP ${response.status}).`);
  }
  if (!response.ok) {
    // 4xx é recusa explícita do ACTO (422); 5xx é incerto e permanece 502.
    const mensagem = typeof dados?.message === 'string' ? dados.message : typeof dados?.Message === 'string' ? dados.Message : '';
    const motivo = response.status < 500 && mensagem ? ` ${mensagem.trim().slice(0, 200)}` : '';
    throw new ErroActo(`O ACTO recusou a operação (HTTP ${response.status}).${motivo}`, response.status < 500 ? 422 : 502);
  }
  return dados;
}

export function criarActo(fetchImpl = fetch) {
  async function chamar(url, options, timeoutMs = 30000) {
    try {
      const limite = AbortSignal.timeout(timeoutMs);
      const signal = options.signal ? AbortSignal.any([options.signal, limite]) : limite;
      return await fetchImpl(url, { ...options, redirect: 'error', signal });
    } catch (error) {
      if (options.signal?.aborted) throw error;
      if (error instanceof ErroActo) throw error;
      throw new ErroActo('Não foi possível conectar ao ACTO. Verifique a conexão e tente novamente.');
    }
  }

  async function entrar(usuario, senha, destino) {
    if (!Object.hasOwn(ambientes, destino)) throw new ErroActo('Ambiente ACTO inválido.', 400);
    const ambiente = ambientes[destino];
    const headers = {
      'Content-Type': 'application/json',
      app_id: destino === 'acto' ? (process.env.ACTO_APP_ID || APP_ID) : destino === 'ribeiraodasneves' ? (process.env.ACTO_APP_ID_RNEVES || APP_ID) : APP_ID,
      param_priv: '1',
      param_user: 'CodCliente',
      Referer: `${ambiente.origin}/`,
      Origin: ambiente.origin,
    };
    if (ambiente.paramLogin) headers.param_login = ambiente.paramLogin;
    const body = `username=${encodeURIComponent(usuario)}&password=${encodeURIComponent(senha)}&grant_type=password&tipoLogin=0&adicional=undefined`;
    const response = await chamar(ambiente.tokenUrl, { method: 'POST', headers, body });
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new ErroActo('Usuário ou senha ACTO inválidos, ou acesso recusado.', 401);
    }
    const dados = await respostaJson(response);
    if (!dados.access_token) throw new ErroActo('O ACTO não retornou o token de acesso.');
    let parametros;
    try {
      parametros = JSON.parse(dados.PARAM_USER || '[]');
    } catch {
      throw new ErroActo('O ACTO retornou uma lista de clientes inválida.');
    }
    if (!Array.isArray(parametros)) throw new ErroActo('O ACTO retornou uma lista de clientes inválida.');
    let clientes = parametros.filter((item) => item && item.tipo === 'CodCliente');
    if (ambiente.paramLogin && !clientes.length) {
      clientes = [{ chave: destino, valor: ambiente.paramLogin }];
    }
    return {
      ambiente: destino,
      refreshToken: dados.access_token,
      bearerToken: dados.access_token,
      codUsuario: dados.CODIGO_USUARIO || '',
      clientes,
      clientId: ambiente.paramLogin || null,
      preScoped: Boolean(ambiente.paramLogin),
    };
  }

  async function selecionarCliente(sessao, clientId) {
    const ambiente = ambientes[sessao.ambiente];
    const headers = {
      'Content-Type': 'application/json',
      app_id: sessao.ambiente === 'acto' ? (process.env.ACTO_APP_ID || APP_ID) : sessao.ambiente === 'ribeiraodasneves' ? (process.env.ACTO_APP_ID_RNEVES || APP_ID) : APP_ID,
      codigo_usuario: sessao.codUsuario,
      param_login: String(clientId),
      param_priv: '1',
      Referer: `${ambiente.origin}/`,
      Origin: ambiente.origin,
    };
    const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: sessao.refreshToken });
    const dados = await respostaJson(await chamar(ambiente.tokenUrl, { method: 'POST', headers, body: body.toString() }));
    if (!dados.access_token) throw new ErroActo('O ACTO não retornou o acesso ao cliente selecionado.');
    sessao.bearerToken = dados.access_token;
    sessao.clientId = String(clientId);
  }

  async function consultar(sessao, caminho, method = 'GET', body, signal, timeoutMs = 100000) {
    if (!sessao.clientId) throw new ErroActo('Selecione um cliente antes de consultar o ACTO.', 400);
    const ambiente = ambientes[sessao.ambiente];
    const rota = ambiente.stripApiPrefix ? caminho.replace(/^\/api\//, '/') : caminho;
    const headers = {
      Accept: 'application/json',
      Authorization: `Bearer ${sessao.bearerToken}`,
      Referer: `${ambiente.origin}/`,
      Origin: ambiente.origin,
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await chamar(`${ambiente.backend}${rota}`, {
      method,
      headers,
      signal,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }, timeoutMs);
    const dados = await respostaJson(response);
    if (dados?.result === false) throw new ErroActo(dados.message || 'O ACTO recusou a consulta.', 422);
    return dados;
  }

  return { entrar, selecionarCliente, consultar };
}
