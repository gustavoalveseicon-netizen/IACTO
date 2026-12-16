import { ErroActo } from '../acto.js';
import { validarCriterio } from '../../src/features/Modulos/automacao-documentos/verificacao-cadastro/lib/validacao.js';
import { consultarAmbiente, listarAcessos } from './consulta.js';

const MAX_FALHAS_ACESSO = 3;
const BLOQUEIO_MS = 15 * 60 * 1000;
const MAX_CONSULTAS = 60;
const JANELA_MS = 10 * 60 * 1000;
const MAX_TEXTO = 256;

const texto = (valor) => typeof valor === 'string' ? valor : '';

// Contadores só em memória, na sessão local: nada de CPF, nome ou credencial é guardado.
function controlar(sessao, ambiente, agora = Date.now()) {
  const estado = sessao.verificacao ||= { consultas: [], acesso: new Map() };
  estado.consultas = estado.consultas.filter((hora) => agora - hora < JANELA_MS);
  const falhas = estado.acesso.get(ambiente);
  if (falhas && falhas.ate > agora && falhas.quantidade >= MAX_FALHAS_ACESSO) {
    throw new ErroActo('Muitas credenciais recusadas neste ambiente. Aguarde 15 minutos antes de tentar de novo.', 429);
  }
  if (estado.consultas.length >= MAX_CONSULTAS) throw new ErroActo('Muitas consultas em pouco tempo. Aguarde alguns minutos.', 429);
  estado.consultas.push(agora);
  return estado;
}

function registrarAcesso(estado, ambiente, resultadoEstado, agora = Date.now()) {
  if (resultadoEstado === 'acesso_necessario') {
    const atual = estado.acesso.get(ambiente);
    const quantidade = atual && atual.ate > agora ? atual.quantidade + 1 : 1;
    estado.acesso.set(ambiente, { quantidade, ate: agora + BLOQUEIO_MS });
  } else if (resultadoEstado !== 'nao_verificado' && resultadoEstado !== 'indisponivel') {
    estado.acesso.delete(ambiente);
  }
}

function credenciaisDe(dados) {
  const ambiente = texto(dados.ambiente);
  const usuario = texto(dados.usuario).trim();
  const senha = texto(dados.senha);
  if (!ambiente || ambiente.length > 40 || !usuario || !senha || usuario.length > MAX_TEXTO || senha.length > MAX_TEXTO) {
    throw new ErroActo('Informe ambiente, usuário e senha.', 400);
  }
  return { ambiente, usuario, senha };
}

// POST /api/verificacao-cadastro/acessos — tenta o login em UM ambiente e lista os clientes disponíveis.
async function tratarAcessos({ req, res, sessao, acto, lerJson, enviar }) {
  const { ambiente, usuario, senha } = credenciaisDe(await lerJson(req));
  const estado = controlar(sessao, ambiente);
  const controller = new AbortController();
  res.once('close', () => { if (!res.writableEnded) controller.abort(); });
  const resultado = await listarAcessos({ acto, ambiente, usuario, senha, signal: controller.signal });
  registrarAcesso(estado, ambiente, resultado.estado);
  enviar(res, 200, resultado);
}

// POST /api/verificacao-cadastro/consultar — NDJSON: `clientes`, `progresso`, `cliente` (um por cliente) e `resultado` final.
async function tratarConsulta({ req, res, sessao, acto, lerJson }) {
  const dados = await lerJson(req);
  const { ambiente, usuario, senha } = credenciaisDe(dados);
  const criterio = validarCriterio({ tipo: dados.tipo, valor: texto(dados.valor) });
  if (!criterio.ok) throw new ErroActo(criterio.erro, 400);
  const clienteId = dados.clienteId == null ? null : String(dados.clienteId).slice(0, 40);
  const estado = controlar(sessao, ambiente);

  const controller = new AbortController();
  res.once('close', () => { if (!res.writableEnded) controller.abort(); });
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Accel-Buffering': 'no' });
  const linha = (objeto) => { if (!res.writableEnded && !res.destroyed) res.write(`${JSON.stringify(objeto)}\n`); };
  const ultimo = new Map();
  try {
    const resultado = await consultarAmbiente({
      acto, ambiente, usuario, senha, criterio, clienteId,
      incluirEstruturas: dados.incluirEstruturas === true, incluirGrupos: dados.incluirGrupos === true,
      signal: controller.signal,
      aoClientes: (clientes) => linha({ tipo: 'clientes', clientes }),
      aoCliente: (cliente) => linha({ tipo: 'cliente', cliente }),
      aoProgresso: (progresso) => {
        const agora = Date.now();
        const chave = progresso.clienteId ?? '';
        if (agora - (ultimo.get(chave) || 0) < 150 && progresso.feitas !== progresso.total) return;
        ultimo.set(chave, agora);
        linha({ tipo: 'progresso', ...progresso });
      },
    });
    registrarAcesso(estado, ambiente, resultado.estado);
    linha({ tipo: 'resultado', resultado: { ...resultado, concluidoEm: new Date().toISOString() } });
  } catch (erro) {
    if (!controller.signal.aborted) {
      linha({ tipo: 'erro', mensagem: erro instanceof ErroActo ? erro.message : 'Não foi possível concluir a consulta deste ambiente.' });
    }
  } finally {
    if (!res.writableEnded) res.end();
  }
}

export async function tratarVerificacao(ctx) {
  const { req, url } = ctx;
  if (req.method !== 'POST') return false;
  if (url.pathname === '/api/verificacao-cadastro/acessos') { await tratarAcessos(ctx); return true; }
  if (url.pathname === '/api/verificacao-cadastro/consultar') { await tratarConsulta(ctx); return true; }
  return false;
}
