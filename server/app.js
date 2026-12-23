import { randomBytes } from 'node:crypto';
import { criarActo, ErroActo } from './acto.js';
import { tratarInteligencia } from './inteligencia/rotas.js';
import { tratarVerificacao } from './verificacaoCadastro/rotas.js';
import { criarAcoesLote } from './acoesLote/rotas.js';
import { criarPainel } from './painel/rotas.js';
import { criarQaFluxo } from './qaFluxo/rotas.js';
import { criarRotasAviso } from './avisoPrevio/rotas.js';
import { criarRotasRelatos } from './reportarProblema/rotas.js';
import { criarDocumentacaoProcesso } from './documentacaoProcesso/rotas.js';
import { criarExclusaoFluxo } from './exclusaoFluxo/rotas.js';
import { criarBiblioteca } from './bibliotecaIsis/index.js';
import { criarRotasBiblioteca } from './bibliotecaIsis/rotas.js';
import { criarImplantacaoIa } from '../src/features/Modulos/qualidade-configuracao/implantacao-ia/servidor/rotas.js';
import { corpoConsulta } from '../src/shared/utils/consulta.js';
import { statusOs } from '../src/features/Modulos/automacao-documentos/automacao/verificacao-os-duplicada/statusOs.js';

const DURACAO_SESSAO = 8 * 60 * 60 * 1000;
const LIMITE_TENTATIVAS = 10;
const JANELA_TENTATIVAS = 15 * 60 * 1000;

async function lerJson(req, limite = 32768) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new ErroActo('A requisição deve conter JSON.', 415);
  }
  const partes = [];
  let tamanho = 0;
  for await (const parte of req) {
    const bytes = Buffer.isBuffer(parte) ? parte : Buffer.from(parte);
    tamanho += bytes.length;
    if (tamanho > limite) throw new ErroActo('Requisição muito grande.', 413);
    partes.push(bytes);
  }
  try {
    const dados = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new Error('objeto esperado');
    return dados;
  } catch {
    throw new ErroActo('JSON inválido.', 400);
  }
}

function enviar(res, status, dados) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(dados));
}

function resumirSolicitacao(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new ErroActo('O ACTO retornou uma OS em formato inválido.');
  }
  const campo = (valor) => typeof valor === 'string' || typeof valor === 'number' ? valor : null;
  const dataInformada = item.dataSolicitacao || item.dataCriacaoFmt;
  const data = dataInformada && typeof dataInformada === 'object' ? dataInformada.$date : dataInformada;
  return {
    seqFluxo: campo(item.seqFluxo),
    solicitante: campo(item.solicitante),
    dataSolicitacao: campo(data),
    status: campo(item.status || item.descStatus),
    etapa: campo(item.etapa || item.etapaAtual),
    executorAtual: campo(item.executorAtual),
  };
}

export function criarApp({ acto = criarActo(), acoesLote: opcoesLote = {}, painel: opcoesPainel = {}, qaFluxo: opcoesQa = {}, implantacaoIa: opcoesImplantacao = {},
  biblioteca = criarBiblioteca() } = {}) {
  const sessoes = new Map();
  const tentativas = new Map();
  const acoesLote = criarAcoesLote({ ...opcoesLote, acto, obterSessao: token => sessoes.get(token) });
  const painel = criarPainel({ ...opcoesPainel, acto });
  const qaFluxo = criarQaFluxo({ ...opcoesQa, acto, biblioteca });
  const rotasBiblioteca = criarRotasBiblioteca({ biblioteca });
  const avisoPrevio = criarRotasAviso();
  const relatos = criarRotasRelatos();
  const documentacaoProcesso = criarDocumentacaoProcesso({ acto });
  const exclusaoFluxo = criarExclusaoFluxo({ acto });
  const implantacaoIa = criarImplantacaoIa({ ...opcoesImplantacao, acto, biblioteca });

  const handler = async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      // A tela portada da Implantação IA usa o mesmo login e sessão do servidor.
      if (url.pathname.startsWith('/api/implantacao-ia/api/auth/')) url.pathname = url.pathname.slice('/api/implantacao-ia'.length);
      const agora = Date.now();
      for (const [token, sessao] of sessoes) if (sessao.expira <= agora) sessoes.delete(token);
      for (const [ip, registro] of tentativas) if (registro.ate <= agora) tentativas.delete(ip);

      if (url.pathname.startsWith('/api/aviso-previo/')) {
        return await avisoPrevio({ req, res, url, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/reportar-problema/')) {
        return await relatos({ req, res, url, lerJson, enviar });
      }

      if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const ip = req.socket.remoteAddress || 'local';
        const registro = tentativas.get(ip) || { quantidade: 0, ate: agora + JANELA_TENTATIVAS };
        if (registro.quantidade >= LIMITE_TENTATIVAS) throw new ErroActo('Muitas tentativas de login. Aguarde 15 minutos.', 429);
        registro.quantidade += 1;
        tentativas.set(ip, registro);
        const dados = await lerJson(req);
        if (typeof dados.username !== 'string' || !dados.username.trim() || typeof dados.password !== 'string' || !dados.password || typeof dados.destino !== 'string') {
          throw new ErroActo('Informe usuário, senha e ambiente ACTO.', 400);
        }
        const sessao = await acto.entrar(dados.username.trim(), dados.password, dados.destino);
        tentativas.delete(ip);
        const token = randomBytes(32).toString('hex');
        sessoes.set(token, { ...sessao, username: dados.username.trim(), ambiente: dados.destino, expira: agora + DURACAO_SESSAO });
        return enviar(res, 200, { token, username: dados.username.trim(), envKey: dados.destino, clientes: sessao.clientes, preScoped: sessao.preScoped });
      }

      const token = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
      const sessao = token && sessoes.get(token);
      if (!sessao) throw new ErroActo('Sessão ACTO inválida ou expirada.', 401);

      if (req.method === 'GET' && url.pathname === '/api/auth/status') {
        return enviar(res, 200, { username: sessao.username, envKey: sessao.ambiente, clientes: sessao.clientes,
          preScoped: sessao.preScoped, clientId: sessao.clientId, hasSession: true, hasClient: Boolean(sessao.clientId) });
      }
      if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
        sessoes.delete(token);
        return enviar(res, 200, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/api/auth/select-client') {
        const { clientId } = await lerJson(req);
        if ((typeof clientId !== 'string' && typeof clientId !== 'number') || String(clientId).trim() === '') {
          throw new ErroActo('Código de cliente inválido.', 400);
        }
        const permitido = sessao.clientes.some((cliente) => String(cliente.id || cliente.valor) === String(clientId));
        if (!permitido) throw new ErroActo('Cliente não disponível para esta conta.', 403);
        if (!sessao.preScoped) await acto.selecionarCliente(sessao, clientId);
        return enviar(res, 200, { ok: true });
      }
      if (url.pathname.startsWith('/api/verificacao-cadastro/')) {
        if (await tratarVerificacao({ req, res, url, token, sessao, acto, lerJson, enviar })) return;
      }
      if (url.pathname.startsWith('/api/acoes-lote/')) {
        return await acoesLote.tratar({ req, res, url, token, sessao, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/painel/')) {
        return await painel.tratar({ req, res, url, sessao, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/biblioteca-isis')) {
        return await rotasBiblioteca({ req, res, url, sessao, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/qa-fluxo/')) {
        return await qaFluxo.tratar({ req, res, url, sessao, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/documentacao-processo/')) {
        return await documentacaoProcesso({ req, res, url, sessao, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/exclusao-fluxo/')) {
        return await exclusaoFluxo({ req, res, url, sessao, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/implantacao-ia/')) {
        return await implantacaoIa({ req, res, url, sessao, lerJson, enviar });
      }
      if (url.pathname.startsWith('/api/inteligencia/')) {
        if (await tratarInteligencia({ req, res, url, token, sessao, acto, lerJson, enviar })) return;
      }
      if (req.method === 'GET' && url.pathname === '/api/acompanhamento/servicos') {
        return enviar(res, 200, await acto.consultar(sessao, '/api/Catalogo/CarregarMenuFiltro'));
      }
      if (req.method === 'GET' && url.pathname === '/api/acompanhamento/etapas') {
        return enviar(res, 200, await acto.consultar(sessao, '/api/Solicitacao/CarregarCatalogosEtapa?catalogoAtivo=1&router=root.operacao.acompanhamento'));
      }
      if (req.method === 'POST' && url.pathname === '/api/acompanhamento/totais') {
        const { codCatalogo, pagina = 0 } = await lerJson(req);
        if (!Number.isSafeInteger(codCatalogo) || codCatalogo <= 0) throw new ErroActo('Código de serviço inválido.', 400);
        if (!Number.isSafeInteger(pagina) || pagina < 0) throw new ErroActo('Página inválida.', 400);
        const controller = new AbortController();
        res.once('close', () => { if (!res.writableEnded) controller.abort(); });
        const resultado = await acto.consultar(sessao, '/api/Solicitacao/PesquisarAcompanhamentoSolicitacoesCatalogo', 'POST', corpoConsulta(codCatalogo, pagina), controller.signal);
        if (!resultado?.data || typeof resultado.data !== 'object' || Array.isArray(resultado.data)) {
          throw new ErroActo('O ACTO não devolveu os totais das OSs.');
        }
        const { totalRegistros, totaisStatus, totaisEtapas, solicitacoes } = resultado.data;
        const registros = Array.isArray(solicitacoes) ? solicitacoes.map(resumirSolicitacao) : null;
        return enviar(res, 200, { data: { totalRegistros, totaisStatus, totaisEtapas, solicitacoes: registros } });
      }
      if (req.method === 'POST' && url.pathname === '/api/automacao/os-duplicadas/grid') {
        const { codCatalogo, codCatalogos, pagina = 0, codStatus = -2 } = await lerJson(req);
        const catalogos = codCatalogos === undefined ? [codCatalogo] : codCatalogos;
        if (!Array.isArray(catalogos) || !catalogos.length || catalogos.some(cod => !Number.isSafeInteger(cod) || cod <= 0)) {
          throw new ErroActo('Selecione ao menos um serviço com código válido.', 400);
        }
        const codigos = [...new Set(catalogos)];
        if (!Number.isSafeInteger(pagina) || pagina < 0) throw new ErroActo('Página inválida.', 400);
        if (!statusOs.some(status => status.codigo === codStatus)) throw new ErroActo('Status de OS inválido.', 400);
        const controller = new AbortController();
        res.once('close', () => { if (!res.writableEnded) controller.abort(); });
        const corpo = { ...corpoConsulta(codigos[0], pagina), CodCatalogos: codigos, CodCatalogosTodos: codigos, codStatus, tamanhoPagina: 100 };
        const resultado = await acto.consultar(sessao, '/api/Solicitacao/PesquisarAcompanhamentoSolicitacoesCatalogo', 'POST', corpo, controller.signal);
        const dados = resultado?.data;
        if (!dados || typeof dados !== 'object' || Array.isArray(dados)) throw new ErroActo('O ACTO não devolveu os dados paginados do grid.');
        if (!Array.isArray(dados.solicitacoes)) throw new ErroActo('O ACTO não informou a lista de OSs da página.');
        if (!['string', 'number'].includes(typeof dados.totalRegistros) || !String(dados.totalRegistros).trim() ||
            !Number.isSafeInteger(Number(dados.totalRegistros)) || Number(dados.totalRegistros) < 0) {
          throw new ErroActo('O ACTO não informou um total válido de OSs para a paginação.');
        }
        if (dados.colunas != null && !Array.isArray(dados.colunas)) throw new ErroActo('O ACTO devolveu as colunas do grid em formato inválido.');
        const colunasInformadas = Array.isArray(dados.colunas);
        const colunas = (dados.colunas || [])
          .filter(c => c && typeof c.col === 'string' && c.col && !['__proto__', 'prototype', 'constructor'].includes(c.col))
          .map(c => ({ col: c.col, tit: typeof c.tit === 'string' ? c.tit : c.col }));
        const camposDinamicos = [...new Set(dados.solicitacoes.flatMap(item =>
          item && typeof item === 'object' && !Array.isArray(item)
            ? Object.keys(item).filter(c => /^(?:\d+~\d+|col\d+)$/i.test(c)) : []))];
        if (!colunasInformadas) {
          colunas.push(...camposDinamicos.map(col => ({ col, tit: `Campo ${col}` })));
        }
        const campos = [...new Set(['solicitante', 'status', 'etapa', 'executorAtual', ...colunas.map(c => c.col), ...camposDinamicos])];
        const solicitacoes = dados.solicitacoes.map(item => {
          if (!item || typeof item !== 'object' || Array.isArray(item) ||
              (typeof item.seqFluxo !== 'string' && typeof item.seqFluxo !== 'number') || !String(item.seqFluxo).trim()) {
            throw new ErroActo('O ACTO retornou uma OS sem identificação válida.');
          }
          const limitarValor = valor => valor == null || ['string', 'number', 'boolean'].includes(typeof valor) ? valor : { tipoNaoSuportado: true };
          const valores = Object.fromEntries(campos.filter(c => Object.hasOwn(item, c)).map(c => [c, limitarValor(item[c])]));
          if ((item.status == null || item.status === '') && item.descStatus != null) valores.status = limitarValor(item.descStatus);
          if (!Object.hasOwn(valores, 'etapa') && item.etapaAtual != null) valores.etapa = limitarValor(item.etapaAtual);
          const servico = typeof item.servico === 'string' ? item.servico : null;
          const codigoServico = ['string', 'number'].includes(typeof item.codCatalogo) ? item.codCatalogo : null;
          return {
            seqFluxo: item.seqFluxo,
            ...(codigoServico != null ? { codCatalogo: codigoServico, servico } : {}),
            dataAbertura: typeof item.dataCriacaoFmt === 'string' ? item.dataCriacaoFmt : null,
            valores,
          };
        });
        return enviar(res, 200, { totalRegistros: Number(dados.totalRegistros), colunas, colunasInformadas, solicitacoes });
      }
      throw new ErroActo('Rota não encontrada.', 404);
    } catch (error) {
      if (res.destroyed) return;
      if (!(error instanceof ErroActo)) console.error('Erro no servidor ACTO React:', error);
      if (!res.headersSent) enviar(res, error instanceof ErroActo ? error.status : 500, { error: error instanceof ErroActo ? error.message : 'Erro interno no servidor.' });
    }
  };
  handler.fechar = () => { acoesLote.fechar(); painel.fechar(); };
  return handler;
}
