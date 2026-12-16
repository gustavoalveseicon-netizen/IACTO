import { lerLinhasSse } from '../lib/isis.js';

// Chamadas do navegador às rotas da Ísis no servidor do IACTO React. O navegador só envia o token da sessão ACTO
// (Bearer); o token do GitHub vive na memória do servidor e nunca chega aqui. Cada função devolve { ok, status, d };
// `d.cancelado` quando quem chamou abortou. Status 401 = sessão ACTO expirada; 409 = conta do GitHub não conectada.
const BASE = '/api/inteligencia/isis';
const ERRO_REDE = 'Não consegui falar com o servidor do IACTO. Verifique sua conexão e tente de novo; se persistir, o serviço pode estar fora do ar.';
const SILENCIO_MS = 90000;

const prefixo = () => (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');

async function chamar(sessao, metodo, rota, corpo, sinal) {
  const limite = AbortSignal.timeout(45000);
  try {
    const resposta = await fetch(`${prefixo()}${BASE}${rota}`, {
      method: metodo,
      headers: { Accept: 'application/json', Authorization: `Bearer ${sessao.token}`, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
      signal: sinal ? AbortSignal.any([sinal, limite]) : limite,
    });
    const dados = await resposta.json().catch(() => ({}));
    return { ok: resposta.ok, status: resposta.status, d: dados };
  } catch (e) {
    if (sinal?.aborted) return { ok: false, status: 0, d: { cancelado: true } };
    const demorou = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return { ok: false, status: 0, d: { error: demorou ? 'O servidor do IACTO não respondeu em 45s. Tente de novo.' : ERRO_REDE } };
  }
}

export const consultarStatus = (sessao, sinal) => chamar(sessao, 'GET', '/status', undefined, sinal);
export const iniciarConexao = (sessao, sinal) => chamar(sessao, 'POST', '/conexao/iniciar', {}, sinal);
export const consultarAutorizacao = (sessao, sinal) => chamar(sessao, 'POST', '/conexao/consultar', {}, sinal);
export const desconectar = (sessao, sinal) => chamar(sessao, 'POST', '/desconectar', {}, sinal);
export const listarModelos = (sessao, sinal) => chamar(sessao, 'GET', '/modelos', undefined, sinal);

// Resposta em streaming: o texto chega aos poucos e o teto passa a ser o silêncio (90s), não o tamanho da resposta.
// Só o marcador `{fim}` prova que a resposta terminou: conexão cortada no meio é erro, com o que chegou em `d.parcial`.
export async function conversar(sessao, corpo, { aoTexto, sinal } = {}) {
  const ctrl = new AbortController();
  const cancelar = () => ctrl.abort();
  if (sinal) {
    if (sinal.aborted) return { ok: false, status: 0, d: { cancelado: true } };
    sinal.addEventListener('abort', cancelar, { once: true });
  }
  let ocioso = null;
  let parouPorSilencio = false;
  const rearmar = () => {
    clearTimeout(ocioso);
    ocioso = setTimeout(() => { parouPorSilencio = true; ctrl.abort(); }, SILENCIO_MS);
  };
  rearmar();
  let texto = '';
  try {
    const r = await fetch(`${prefixo()}${BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessao.token}` },
      body: JSON.stringify({ ...corpo, stream: true }),
      signal: ctrl.signal,
    });
    // O servidor só vira SSE depois que o GitHub aceita o pedido: erro de verdade (401, 409, 413, 429) chega como JSON.
    if (!r.ok || !(r.headers.get('content-type') || '').includes('text/event-stream')) {
      const d = await r.json().catch(() => ({}));
      return { ok: false, status: r.status, d };
    }
    const leitor = r.body.getReader();
    const decodificador = new TextDecoder();
    let buffer = '';
    let cortado = false;
    let usage = {};
    let erro = null;
    let viuFim = false;
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      rearmar();
      buffer += decodificador.decode(value, { stream: true });
      const lido = lerLinhasSse(buffer);
      buffer = lido.resto;
      for (const ev of lido.eventos) {
        if (ev.t) { texto += ev.t; if (aoTexto) aoTexto(texto); }
        else if (ev.erro) erro = ev.erro;
        else if (ev.fim) { viuFim = true; cortado = !!ev.cortado; usage = ev.usage || {}; }
      }
    }
    if (erro) return { ok: false, status: 0, d: { error: erro, parcial: texto } };
    if (!viuFim) {
      return { ok: false, status: 0, d: { parcial: texto, error: 'A conexão com a Ísis caiu antes de a resposta terminar'
        + (texto.length ? ` (recebi ${texto.length.toLocaleString('pt-BR')} caracteres).` : ' — nada chegou.') + ' Tente de novo.' } };
    }
    return { ok: true, status: 200, d: { text: texto, cortado, usage } };
  } catch (e) {
    if (e && e.name === 'AbortError') {
      if (!parouPorSilencio) return { ok: false, status: 0, d: { cancelado: true, parcial: texto } };
      return { ok: false, status: 0, d: { parcial: texto, error: 'A Ísis ficou 90s sem enviar nada e o pedido foi interrompido. Tente de novo; se repetir, escolha outro modelo.' } };
    }
    return { ok: false, status: 0, d: { parcial: texto, error: ERRO_REDE } };
  } finally {
    clearTimeout(ocioso);
    if (sinal) sinal.removeEventListener('abort', cancelar);
  }
}
