import { createHash } from 'node:crypto';
import { appendFile, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ErroActo } from '../acto.js';
import {
  EXTENSOES_ANEXO, LIMITES, MODULO_RELATOS, PRIORIDADES_RELATO, SIGLA_MODULO, TIPOS_RELATO, extensaoDe, limparTexto, ocultarSensiveis, rotuloPrioridade,
} from '../../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/relatos.js';

// Rotas /api/inteligencia/relatos (Reportar problema). Os relatos ficam em arquivo local, sem banco:
//   relatos.jsonl  (um relato por linha) · contador.json (sequência do ID) · anexos/<ID>-anexoN.<ext>
const ROTA = '/api/inteligencia/relatos';
const LIMITE_CORPO = 9 * 1024 * 1024; // 6 MB de anexos em base64 + texto
const ARQUIVO_RELATOS = 'relatos.jsonl';
const ARQUIVO_CONTADOR = 'contador.json';
const PASTA_ANEXOS = 'anexos';
const ROTACAO_BYTES = 40 * 1024 * 1024;
const ANEXOS_TETO_BYTES = 1024 * 1024 * 1024;
const PADRAO_ID = /^[A-Z]{2,4}-\d{4,}$/;

export const LIMITE_TAXA = Object.freeze({ max: 6, janelaMs: 10 * 60 * 1000 });

export function dirDados(env = process.env) {
  if (env.IACTO_DADOS_DIR && env.IACTO_DADOS_DIR.trim()) return path.resolve(env.IACTO_DADOS_DIR.trim(), 'relatos');
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'relatos');
}

export function formatarId(numero, sigla = SIGLA_MODULO) {
  return `${sigla}-${String(numero).padStart(4, '0')}`;
}

// ── limite de taxa por sessão ───────────────────────────────────────────
export function criarLimitador({ max = LIMITE_TAXA.max, janelaMs = LIMITE_TAXA.janelaMs, agora = Date.now } = {}) {
  const porSessao = new WeakMap();
  return {
    // Devolve 0 quando liberado; caso contrário, os segundos até poder tentar de novo.
    consumir(chave) {
      const t = agora();
      const recentes = (porSessao.get(chave) || []).filter((momento) => t - momento < janelaMs);
      if (recentes.length >= max) {
        porSessao.set(chave, recentes);
        return Math.max(1, Math.ceil((recentes[0] + janelaMs - t) / 1000));
      }
      recentes.push(t);
      porSessao.set(chave, recentes);
      return 0;
    },
  };
}
const limitador = criarLimitador();

// ── validação ───────────────────────────────────────────────────────────
function textoOpcional(valor, limite, nome, multilinha = false) {
  if (valor == null || valor === '') return '';
  if (typeof valor !== 'string') throw new ErroActo(`${nome} em formato inesperado.`, 400);
  return limparTexto(valor, { multilinha }).slice(0, limite);
}

// Nome só para exibição: o arquivo em disco nunca usa o nome que veio do navegador.
export function nomeAnexoSeguro(nome) {
  return limparTexto(nome).replace(/[|<>/\\:*?"]/g, ' ').replace(/[^\w .()\-À-ſ]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120) || 'anexo';
}

export function lerAnexos(bruto) {
  if (bruto == null) return [];
  if (!Array.isArray(bruto)) throw new ErroActo('Anexos em formato inesperado.', 400);
  if (bruto.length > LIMITES.anexosQtd) throw new ErroActo(`Máximo de ${LIMITES.anexosQtd} anexos por relato.`, 400);
  const lista = [];
  let total = 0;
  for (const item of bruto) {
    const nome = nomeAnexoSeguro(item?.nome);
    const ext = extensaoDe(nome);
    if (!EXTENSOES_ANEXO.includes(ext)) throw new ErroActo(`Tipo de arquivo não aceito: ${nome}`, 400);
    const encontrado = typeof item?.dados === 'string' && /^data:([\w.+-]+\/[\w.+-]+)?;base64,([A-Za-z0-9+/=]+)$/.exec(item.dados);
    if (!encontrado) throw new ErroActo(`Anexo inválido: ${nome}`, 400);
    const buf = Buffer.from(encontrado[2], 'base64');
    if (!buf.length) throw new ErroActo(`Anexo vazio: ${nome}`, 400);
    if (buf.length > LIMITES.anexoBytes) throw new ErroActo(`${nome} passa de ${LIMITES.anexoBytes / 1048576} MB.`, 400);
    total += buf.length;
    if (total > LIMITES.anexosTotalBytes) throw new ErroActo(`Os anexos somam mais de ${LIMITES.anexosTotalBytes / 1048576} MB.`, 400);
    lista.push({ nome, ext, buf });
  }
  return lista;
}

function urlSemSegredos(valor) {
  if (typeof valor !== 'string' || !valor) return '';
  try {
    const url = new URL(valor);
    return /^https?:$/.test(url.protocol) ? `${url.origin}${url.pathname}`.slice(0, 300) : '';
  } catch { return ''; }
}

// Normaliza o corpo recebido. Ambiente e cliente vêm da sessão do servidor; o que o navegador informa
// (tela, estrutura, navegador) é só contexto e passa por limpeza e ocultação de dados sensíveis.
export function validarRelato(corpo, sessao = {}) {
  if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ErroActo('Corpo do relato inválido.', 400);
  const tipo = corpo.tipo === undefined ? 'problema' : corpo.tipo;
  if (!TIPOS_RELATO.includes(tipo)) throw new ErroActo('Tipo de relato inválido.', 400);
  const prioridade = corpo.prioridade === undefined ? null : corpo.prioridade;
  if (corpo.prioridade !== undefined && !PRIORIDADES_RELATO.some(([valor]) => valor === prioridade)) throw new ErroActo('Prioridade inválida.', 400);
  if (typeof corpo.descricao !== 'string') throw new ErroActo(tipo === 'melhoria' ? 'Descreva a melhoria.' : 'Descreva o problema.', 400);
  const descricaoBruta = limparTexto(corpo.descricao, { multilinha: true });
  if (!descricaoBruta) throw new ErroActo(tipo === 'melhoria' ? 'Descreva a melhoria.' : 'Descreva o problema.', 400);
  if (descricaoBruta.length > LIMITES.descricao) throw new ErroActo(`Descrição muito longa (máx. ${LIMITES.descricao} caracteres).`, 400);
  if (typeof corpo.titulo === 'string' && limparTexto(corpo.titulo).length > LIMITES.titulo) {
    throw new ErroActo(`Título muito longo (máx. ${LIMITES.titulo} caracteres).`, 400);
  }
  const contexto = corpo.contexto && typeof corpo.contexto === 'object' && !Array.isArray(corpo.contexto) ? corpo.contexto : {};
  const anexos = lerAnexos(corpo.anexos);

  let ocultados = 0;
  const ocultar = (texto) => { const r = ocultarSensiveis(texto); ocultados += r.total; return r.texto; };

  const descricao = ocultar(descricaoBruta);
  const primeiraLinha = descricaoBruta.split('\n').find((linha) => linha.trim()) || '';
  const tituloInformado = textoOpcional(corpo.titulo, LIMITES.titulo, 'Título');
  // Sem título, a primeira linha da descrição já oculta serve de resumo (sem contar a ocultação duas vezes).
  const titulo = tituloInformado ? ocultar(tituloInformado) : ocultarSensiveis(primeiraLinha.replace(/\s+/g, ' ').slice(0, 80)).texto;

  const clienteId = contexto.clienteId ?? corpo.clienteId;
  const cliente = (Array.isArray(sessao.clientes) ? sessao.clientes : [])
    .find((item) => clienteId != null && String(item.id ?? item.valor) === String(clienteId));
  const viewport = typeof corpo.viewport === 'string' && /^\d{2,5}x\d{2,5}$/.test(corpo.viewport) ? corpo.viewport : '';

  return {
    tipo,
    prioridade,
    titulo,
    descricao,
    ocultados,
    anexos,
    modulo: MODULO_RELATOS,
    tela: ocultar(textoOpcional(contexto.tela, LIMITES.tela, 'Tela')),
    estrutura: ocultar(textoOpcional(contexto.estrutura, LIMITES.estrutura, 'Estrutura')),
    cliente: cliente ? { id: String(cliente.id ?? cliente.valor), nome: limparTexto(cliente.chave || '').slice(0, 120) } : null,
    usuario: textoOpcional(corpo.usuario, LIMITES.usuario, 'Usuário'),
    url: urlSemSegredos(corpo.url),
    viewport,
    userAgent: textoOpcional(corpo.userAgent, LIMITES.userAgent, 'Navegador'),
  };
}

export function identificarDono(sessao, token) {
  const base = sessao?.codUsuario ? `${sessao.ambiente || ''}|${sessao.codUsuario}` : `sessao|${token || ''}`;
  return createHash('sha256').update(base).digest('hex').slice(0, 32);
}

// ── armazenamento ───────────────────────────────────────────────────────
const filas = new Map();
function serializar(dir, tarefa) {
  const anterior = filas.get(dir) || Promise.resolve();
  const proxima = anterior.catch(() => {}).then(tarefa);
  const marca = proxima.catch(() => {}).finally(() => { if (filas.get(dir) === marca) filas.delete(dir); });
  filas.set(dir, marca);
  return proxima;
}

async function arquivosDeRelatos(dir) {
  try {
    return (await readdir(dir)).filter((nome) => /^relatos(?:-[\w.-]+)?\.jsonl$/.test(nome)).sort();
  } catch (erro) {
    if (erro.code === 'ENOENT') return [];
    throw erro;
  }
}

function interpretarLinhas(texto) {
  const relatos = [];
  let invalidas = 0;
  for (const linha of texto.split('\n')) {
    if (!linha.trim()) continue;
    try {
      const item = JSON.parse(linha);
      if (item && typeof item === 'object' && PADRAO_ID.test(String(item.id))) relatos.push(item);
      else invalidas += 1;
    } catch { invalidas += 1; }
  }
  return { relatos, invalidas };
}

// Lê todos os relatos gravados; linhas ou arquivos ilegíveis são ignorados e contados.
export async function lerRelatos(dir) {
  const relatos = [];
  let invalidas = 0;
  for (const nome of await arquivosDeRelatos(dir).catch(() => [])) {
    try {
      const lido = interpretarLinhas(await readFile(path.join(dir, nome), 'utf8'));
      relatos.push(...lido.relatos);
      invalidas += lido.invalidas;
    } catch { invalidas += 1; }
  }
  return { relatos, invalidas };
}

// No Windows, antivírus/indexador podem segurar o arquivo por instantes e o rename falha com EPERM/EBUSY.
async function renomear(origem, destino) {
  for (let tentativa = 0; ; tentativa += 1) {
    try {
      return await rename(origem, destino);
    } catch (erro) {
      if (tentativa >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(erro.code)) throw erro;
      await new Promise((resolve) => setTimeout(resolve, 20 * (tentativa + 1)));
    }
  }
}

async function proximoNumero(dir) {
  const arquivo = path.join(dir, ARQUIVO_CONTADOR);
  let atual = 0;
  try {
    const salvo = JSON.parse(await readFile(arquivo, 'utf8'))?.[SIGLA_MODULO];
    if (Number.isSafeInteger(salvo) && salvo >= 0) atual = salvo;
  } catch { /* ausente ou corrompido: o maior ID gravado reconstrói a sequência */ }
  const { relatos } = await lerRelatos(dir);
  for (const { id } of relatos) {
    const numero = Number(String(id).split('-')[1]);
    if (String(id).startsWith(`${SIGLA_MODULO}-`) && numero > atual) atual = numero;
  }
  const proximo = atual + 1;
  const temporario = `${arquivo}.${process.pid}.tmp`;
  await writeFile(temporario, JSON.stringify({ [SIGLA_MODULO]: proximo }), { mode: 0o600 });
  await renomear(temporario, arquivo);
  return proximo;
}

async function tamanhoAnexos(dir) {
  try {
    let total = 0;
    for (const nome of await readdir(dir)) total += (await stat(path.join(dir, nome))).size;
    return total;
  } catch { return 0; }
}

async function rotacionar(dir) {
  const arquivo = path.join(dir, ARQUIVO_RELATOS);
  try {
    if ((await stat(arquivo)).size < ROTACAO_BYTES) return;
    await renomear(arquivo, path.join(dir, `relatos-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`));
  } catch (erro) {
    if (erro.code !== 'ENOENT') throw erro;
  }
}

// Grava o relato (e os anexos) e devolve o registro salvo. Chamadas ao mesmo diretório são serializadas,
// então dois relatos simultâneos nunca recebem o mesmo ID.
export function gravarRelato(dir, dados, { dono, agora = new Date() } = {}) {
  return serializar(dir, async () => {
    await mkdir(path.join(dir, PASTA_ANEXOS), { recursive: true, mode: 0o700 });
    if (dados.anexos.length && (await tamanhoAnexos(path.join(dir, PASTA_ANEXOS))) > ANEXOS_TETO_BYTES) {
      throw new ErroActo('Armazenamento de anexos cheio. Tente novamente sem anexos.', 507);
    }
    const id = formatarId(await proximoNumero(dir));
    const gravados = [];
    try {
      for (const [indice, anexo] of dados.anexos.entries()) {
        const arquivo = `${id}-anexo${indice + 1}.${anexo.ext}`;
        await writeFile(path.join(dir, PASTA_ANEXOS, arquivo), anexo.buf, { mode: 0o600 });
        gravados.push({ nome: anexo.nome, arquivo, tamanho: anexo.buf.length });
      }
      const { anexos: _anexos, ...resto } = dados;
      const registro = { id, criadoEm: agora.toISOString(), status: 'aberto', ...resto, anexos: gravados, dono };
      await rotacionar(dir);
      const caminho = path.join(dir, ARQUIVO_RELATOS);
      let prefixo = '';
      try {
        const existente = await readFile(caminho);
        if (existente.length && existente[existente.length - 1] !== 0x0a) prefixo = '\n';
      } catch { /* ainda não existe */ }
      await appendFile(caminho, `${prefixo}${JSON.stringify(registro)}\n`, { mode: 0o600 });
      return registro;
    } catch (erro) {
      await Promise.all(gravados.map((g) => rm(path.join(dir, PASTA_ANEXOS, g.arquivo), { force: true })));
      throw erro;
    }
  });
}

export function resumirRelato(relato) {
  return {
    id: relato.id,
    tipo: relato.tipo ?? 'problema',
    prioridade: relato.prioridade ?? null,
    titulo: String(relato.titulo || ''),
    criadoEm: relato.criadoEm,
    tela: String(relato.tela || ''),
    status: String(relato.status || 'aberto'),
    anexos: Array.isArray(relato.anexos) ? relato.anexos.length : 0,
  };
}

// ── notificação opcional ────────────────────────────────────────────────
// Só liga com IACTO_RELATOS_WEBHOOK_URL (https, ex.: webhook do Teams). Falha vira aviso no log, nunca erro do relato.
export async function notificarWebhook(relato, { url = process.env.IACTO_RELATOS_WEBHOOK_URL, fetchImpl = fetch } = {}) {
  if (!url || !/^https:\/\//i.test(url.trim())) return false;
  const linhas = [
    `${relato.id} — ${relato.tipo === 'melhoria' ? 'melhoria reportada' : 'problema reportado'} em ${relato.modulo}`,
    `Prioridade: ${rotuloPrioridade(relato.prioridade)}`,
    `Tela: ${relato.tela || '—'} · Cliente: ${relato.cliente?.nome || '—'} · Usuário: ${relato.usuario || '—'}`,
    relato.titulo,
    String(relato.descricao).slice(0, 500),
  ];
  try {
    const resposta = await fetchImpl(url.trim(), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: linhas.join('\n') }),
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    return true;
  } catch (erro) {
    console.warn(`Relato ${relato.id} gravado, mas o aviso externo falhou: ${erro.message}`);
    return false;
  }
}

// ── HTTP ────────────────────────────────────────────────────────────────
function corpoGrande(req) {
  // Corpo grande demais: responde e fecha a conexão depois, em vez de destruir o socket no meio da resposta.
  req.res?.setHeader('Connection', 'close');
  req.res?.once('finish', () => req.destroy());
  return new ErroActo('Requisição muito grande.', 413);
}

async function lerCorpo(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw new ErroActo('A requisição deve conter JSON.', 415);
  if (Number(req.headers['content-length']) > LIMITE_CORPO) throw corpoGrande(req);
  const bruto = await new Promise((resolve, reject) => {
    const partes = [];
    let tamanho = 0;
    req.on('data', (parte) => {
      tamanho += parte.length;
      if (tamanho > LIMITE_CORPO) {
        req.pause();
        req.removeAllListeners('data');
        reject(corpoGrande(req));
        return;
      }
      partes.push(parte);
    });
    req.once('end', () => resolve(Buffer.concat(partes)));
    req.once('error', reject);
  });
  try {
    const dados = JSON.parse(bruto.toString('utf8'));
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('objeto esperado');
    return dados;
  } catch {
    throw new ErroActo('JSON inválido.', 400);
  }
}
export async function tratarRelatos(ctx) {
  const { req, res, url, token, sessao, enviar } = ctx;
  if (url.pathname !== ROTA) return false;
  const dir = dirDados();

  if (req.method === 'GET') {
    const dono = identificarDono(sessao, token);
    const { relatos } = await lerRelatos(dir);
    enviar(res, 200, { relatos: relatos.filter((relato) => relato.dono === dono).reverse().slice(0, 20).map(resumirRelato) });
    return true;
  }
  if (req.method !== 'POST') throw new ErroActo('Método não permitido.', 405);

  const espera = limitador.consumir(sessao);
  if (espera) {
    res.setHeader('Retry-After', String(espera));
    throw new ErroActo(`Muitos relatos em pouco tempo. Tente novamente em ${espera < 90 ? `${espera} segundos` : `${Math.ceil(espera / 60)} minutos`}.`, 429);
  }
  const dados = validarRelato(await lerCorpo(req), sessao);
  const base = { ...dados, ambiente: sessao.ambiente || '', codUsuario: sessao.codUsuario || '' };
  let registro;
  try {
    registro = await gravarRelato(dir, base, { dono: identificarDono(sessao, token) });
  } catch (erro) {
    if (erro instanceof ErroActo) throw erro;
    console.error('Falha ao gravar relato:', erro.code || erro.message);
    throw new ErroActo('Não foi possível registrar o relato. Tente novamente em instantes.', 500);
  }
  enviar(res, 201, { ok: true, id: registro.id, criadoEm: registro.criadoEm, ocultados: dados.ocultados, anexos: registro.anexos.length });
  notificarWebhook(registro);
  return true;
}
