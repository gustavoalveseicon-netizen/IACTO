import { ErroActo, lerNoActo } from '../acto.js';
import { criarAutenticacaoIsis, donoIsis } from './isis/autenticacao.js';
import { investigarFluxo } from './isis/investigacao.js';
import { revisarBloco } from './isis/revisaoEtapa.js';
import { lista } from '../../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/original/coleta.js';
import { normalizarCatalogoServico } from '../acoesLote/operacoes.js';

const LEITURAS = new Set([
  '/api/Catalogo/ObterCatalogoServico', '/api/Fluxo/PesquisarServicosFluxoPrimeiros', '/api/Fluxo/PesquisarFluxoPrimeiros',
  '/api/Fluxo/Pesquisar', '/api/Fluxo/ObterCopiaCampo', '/api/Fluxo/ObterAcoes',
  '/api/Etapa/Carregar', '/api/Etapa/ObterEtapaAcoes', '/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo',
  '/api/Formulario/PesquisarFormularioCodigo', '/api/Formulario/PesquisarCamposComValor', '/api/Formulario/PesquisarCampos',
  '/api/Formulario/ObterValorComponete', '/api/Integracao/pesquisarIntegracoesMapeamento',
  '/api/Integracao/pesquisarMapeamentosParametroPorIntegracao', '/api/Estrutura/Pesquisar', '/api/Estrutura/PesquisarEstruturas',
]);
export function criarQaFluxo({ acto, autenticacao: fornecida, biblioteca } = {}) {
  let autenticacao = fornecida;
  const leituras = new WeakMap(), investigacoes = new WeakMap(), modelosRevisao = new WeakMap();
  function contexto(sessao) {
    let c = leituras.get(sessao);
    if (!c || c.cliente !== sessao.clientId) {
      c = { cliente: sessao.clientId, fluxos: new Set() };
      leituras.set(sessao, c);
    }
    return c;
  }
  function registrar(c, caminho, dados) {
    const u = new URL(caminho, 'http://localhost');
    const d = dados?.data ?? dados;
    for (const chave of ['codFluxo', 'codEtapa', 'codFormulario']) {
      if (!u.searchParams.has(chave)) continue;
      const codigo = Number(u.searchParams.get(chave));
      if (!Number.isSafeInteger(codigo) || codigo <= 0) throw new ErroActo(`Parâmetro ${chave} inválido.`, 400);
    }
    if (u.pathname === '/api/Fluxo/Pesquisar' && d && typeof d === 'object') c.fluxos.add(Number(u.searchParams.get('codFluxo')));
  }
  return { async tratar({ req, res, url, sessao, lerJson, enviar }) {
    autenticacao ||= criarAutenticacaoIsis();
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(new Error('Tempo máximo do QA esgotado.')), 10 * 60000);
    res.once('close', () => { if (!res.writableEnded) ctrl.abort(); });
    const dono = donoIsis(sessao), rota = url.pathname.slice('/api/qa-fluxo'.length);
    try {
      if (req.method === 'GET' && rota === '/isis/status') return enviar(res, 200, autenticacao.status(dono));
      if (req.method === 'POST' && rota === '/isis/login') return enviar(res, 200, await autenticacao.iniciar(dono, ctrl.signal));
      if (req.method === 'POST' && rota === '/isis/verificar') {
        const { id } = await lerJson(req);
        if (typeof id !== 'string' || !/^[a-f0-9]{48}$/.test(id)) throw new ErroActo('Código local de login inválido.', 400);
        return enviar(res, 200, await autenticacao.verificar(dono, id, ctrl.signal));
      }
      if (req.method === 'POST' && rota === '/isis/sair') return enviar(res, 200, autenticacao.sair(dono));
      // A Ísis é opcional no QA clássico: a leitura do ACTO não depende dela.
      if (rota !== '/acto') autenticacao.exigir(dono);
      if (req.method === 'GET' && rota === '/isis/modelos') return enviar(res, 200, { modelos: await autenticacao.modelos(dono, ctrl.signal) });
      if (req.method === 'POST' && rota === '/isis/revisar') {
        const { codFluxo, modelo, carga } = await lerJson(req, 2 * 1024 * 1024);
        if (!Number.isSafeInteger(codFluxo) || codFluxo <= 0 || typeof modelo !== 'string' || modelo.length > 100) {
          throw new ErroActo('Informe o fluxo e o modelo da revisão.', 400);
        }
        if (!contexto(sessao).fluxos.has(codFluxo)) throw new ErroActo('Rode o QA deste fluxo no cliente atual antes da revisão.', 403);
        let lista = modelosRevisao.get(sessao);
        if (!lista || lista.dono !== dono || lista.ate < Date.now()) {
          lista = { dono, ate: Date.now() + 5 * 60000, modelos: await autenticacao.modelos(dono, ctrl.signal) };
          modelosRevisao.set(sessao, lista);
        }
        return enviar(res, 200, await revisarBloco({ autenticacao, dono, modelo, carga, codFluxo, biblioteca, modelos: lista.modelos, signal: ctrl.signal }));
      }
      if (req.method === 'GET' && rota === '/isis/progresso') {
        const id = url.searchParams.get('id');
        if (!id || !/^[a-f0-9]{32}$/.test(id)) throw new ErroActo('Identificador de progresso inválido.', 400);
        const atual = investigacoes.get(sessao);
        return enviar(res, 200, atual?.id === id && atual.cliente === sessao.clientId
          ? { ativo: true, progresso: atual.progresso } : { ativo: false });
      }
      if (req.method === 'POST' && rota === '/acto') {
        const { caminho, metodo = 'GET' } = await lerJson(req, 10 * 1024 * 1024);
        if (typeof caminho !== 'string' || !caminho.startsWith('/api/') || caminho.length > 4096) throw new ErroActo('Caminho ACTO inválido.', 400);
        const u = new URL(caminho, 'http://localhost');
        if (u.hash || u.origin !== 'http://localhost' || metodo !== 'GET' || !LEITURAS.has(u.pathname)) {
          throw new ErroActo('Operação ACTO não permitida neste QA.', 403);
        }
        const c = contexto(sessao);
        const dados = await lerNoActo(acto, sessao, `${u.pathname}${u.search}`, metodo, undefined, ctrl.signal);
        if (sessao.clientId !== c.cliente) throw new ErroActo('O cliente mudou durante a operação.', 409);
        registrar(c, caminho, dados);
        if (u.pathname === '/api/Catalogo/ObterCatalogoServico') {
          return enviar(res, 200, { ...dados, data: lista(dados).map(s => ({
            ...s, ...normalizarCatalogoServico([s], { incluirInativos: true })[0],
          })) });
        }
        return enviar(res, 200, dados);
      }
      if (req.method === 'POST' && rota === '/isis/investigar') {
        const { codFluxo, codCatalogo, modelo, expectativa = '', documentos = '', progressoId } = await lerJson(req, 1024 * 1024);
        if (!Number.isSafeInteger(codFluxo) || codFluxo <= 0 || typeof modelo !== 'string' || modelo.length > 100 ||
          (codCatalogo !== undefined && (!Number.isSafeInteger(codCatalogo) || codCatalogo <= 0)) ||
          (progressoId !== undefined && (typeof progressoId !== 'string' || !/^[a-f0-9]{32}$/.test(progressoId))) ||
          typeof expectativa !== 'string' || typeof documentos !== 'string' || expectativa.length > 30000 || documentos.length > 200000) {
          throw new ErroActo('Informe fluxo, modelo e referências dentro dos limites do QA.', 400);
        }
        if (!contexto(sessao).fluxos.has(codFluxo)) throw new ErroActo('Rode o QA deste fluxo no cliente atual antes de investigar.', 403);
        if (investigacoes.has(sessao)) throw new ErroActo('Há uma investigação em andamento nesta sessão.', 409);
        const registro = { id: progressoId, cliente: sessao.clientId, progresso: { fase: 'Iniciando investigação', detalhe: 'Preparando a consulta ao ACTO.' } };
        investigacoes.set(sessao, registro);
        try { return enviar(res, 200, await investigarFluxo({ acto, sessao, codFluxo, codCatalogo, modelo, expectativa, documentos,
          autenticacao, dono, biblioteca, signal: ctrl.signal, progresso: valor => { registro.progresso = valor; } })); }
        finally { investigacoes.delete(sessao); }
      }
      throw new ErroActo('Rota do QA não encontrada.', 404);
    } finally { clearTimeout(timeout); }
  } };
}
