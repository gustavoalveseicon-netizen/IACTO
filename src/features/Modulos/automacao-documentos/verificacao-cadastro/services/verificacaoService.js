import { ErroApi, request } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

const SILENCIO_MS = 120000;

// Tenta o login em UM ambiente com a conta do operador e devolve { estado, motivo, clientes }.
// estado: 'ok' | 'acesso_necessario' | 'indisponivel'. 401 = sessão local expirada.
export function listarAcessos(session, params, { signal } = {}) {
  return request('/api/verificacao-cadastro/acessos', { method: 'POST', token: session.token, body: params, signal, timeoutMs: 60000 });
}

// Consulta UM ambiente. O servidor devolve NDJSON: linhas `progresso` e uma última linha `resultado`.
// Usuário e senha seguem só neste pedido; o servidor não os guarda. Lança ErroApi (401 = sessão local expirada).
export async function consultarAmbiente(session, params, { signal, aoEvento = () => {} } = {}) {
  const base = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
  const interno = new AbortController();
  const cancelar = () => interno.abort();
  if (signal?.aborted) interno.abort();
  else signal?.addEventListener('abort', cancelar, { once: true });
  let silencio = null;
  let porSilencio = false;
  const armar = () => {
    clearTimeout(silencio);
    silencio = setTimeout(() => { porSilencio = true; interno.abort(); }, SILENCIO_MS);
  };
  armar();
  try {
    let resposta;
    try {
      resposta = await fetch(`${base}/api/verificacao-cadastro/consultar`, {
        method: 'POST',
        headers: { Accept: 'application/x-ndjson', 'Content-Type': 'application/json', Authorization: `Bearer ${session.token}` },
        body: JSON.stringify(params),
        credentials: 'same-origin',
        signal: interno.signal,
      });
    } catch (erro) {
      if (signal?.aborted) throw erro;
      throw new ErroApi(porSilencio ? 'O ambiente ficou muito tempo sem responder.' : 'Não foi possível conectar ao servidor do IACTO React.');
    }
    if (!resposta.ok) {
      const dados = await resposta.json().catch(() => null);
      throw new ErroApi(dados?.error || `Erro HTTP ${resposta.status}.`, resposta.status);
    }
    const leitor = resposta.body.getReader();
    const decodificador = new TextDecoder();
    let resto = '';
    let resultado = null;
    const tratar = (linha) => {
      if (!linha.trim()) return;
      let evento;
      try { evento = JSON.parse(linha); } catch { return; }
      if (evento.tipo === 'resultado') resultado = evento.resultado;
      else if (evento.tipo === 'erro') throw new ErroApi(evento.mensagem || 'A consulta deste ambiente falhou.');
      else aoEvento(evento);
    };
    try {
      for (;;) {
        const { value, done } = await leitor.read();
        if (done) break;
        armar();
        resto += decodificador.decode(value, { stream: true });
        const linhas = resto.split('\n');
        resto = linhas.pop();
        linhas.forEach(tratar);
      }
    } catch (erro) {
      if (signal?.aborted || erro instanceof ErroApi) throw erro;
      throw new ErroApi(porSilencio ? 'O ambiente ficou muito tempo sem responder.' : 'A conexão caiu antes do resultado.');
    }
    tratar(resto);
    if (!resultado) throw new ErroApi('A conexão caiu antes do resultado deste ambiente.');
    return resultado;
  } finally {
    clearTimeout(silencio);
    signal?.removeEventListener('abort', cancelar);
  }
}
