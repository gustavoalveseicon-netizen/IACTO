import { ErroActo, lerNoActo } from '../acto.js';
import { normalizarCatalogoServico } from '../acoesLote/operacoes.js';
import { criarColetor } from '../../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/original/coleta.js';
import { fluxoAchatarServicos, qaFlagOn } from '../../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/original/analise.js';

const LIMITE_SERVICOS = 5;
const LIMITE_ETAPAS = 100;
const CONCORRENCIA_ETAPAS = 2;
const ROTAS_DE_LISTA = new Set([
  '/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo',
  '/api/Etapa/ObterEtapaAcoes',
  '/api/Fluxo/ObterCopiaCampo',
  '/api/Formulario/PesquisarCamposComValor',
  '/api/Formulario/PesquisarCampos',
  '/api/Integracao/pesquisarIntegracoesMapeamento',
  '/api/Integracao/pesquisarMapeamentosParametroPorIntegracao',
]);

async function mapearLimitado(itens, limite, trabalho) {
  const resultados = new Array(itens.length);
  let proxima = 0;
  let falha;
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, async () => {
    while (proxima < itens.length && !falha) {
      const indice = proxima++;
      try {
        resultados[indice] = await trabalho(itens[indice], indice);
      } catch (error) {
        falha ||= error;
      }
    }
  }));
  if (falha) throw falha;
  return resultados;
}

function extrairLista(dados, rotulo) {
  const conteudo = dados?.data ?? dados?.value ?? dados?.result ?? dados;
  if (Array.isArray(conteudo)) return conteudo;
  if (conteudo && typeof conteudo === 'object') {
    const array = Object.values(conteudo).find(Array.isArray);
    if (array) return array;
  }
  throw new ErroActo(`O ACTO não retornou uma lista válida de ${rotulo}.`);
}

function codigo(valor) {
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : 0;
}

function valorAtivo(valor) {
  return valor !== false && valor !== 0 && valor !== '0';
}

function obrigatoriedadeCampo(campo) {
  const possuiFlagsSeparadas = campo.mandatoryActo !== undefined || campo.mandatoryPortal !== undefined;
  if (possuiFlagsSeparadas) {
    return {
      acto: qaFlagOn(campo.mandatoryActo),
      portal: qaFlagOn(campo.mandatoryPortal),
    };
  }
  const mandatory = Number(campo.mandatory ?? campo.Mandatory);
  if (Number.isFinite(mandatory)) return { acto: Boolean(mandatory & 1), portal: Boolean(mandatory & 2) };
  return { acto: qaFlagOn(campo.mandatory ?? campo.Mandatory ?? campo.obrigatorio), portal: false };
}

function categoriasDaArvore(arvore) {
  const categorias = new Map();
  function percorrer(nos, ancestrais = []) {
    for (const no of nos) {
      if (!no || typeof no !== 'object') continue;
      const id = no.codCatalogo ?? no.id;
      const nome = String(no.label || no.description || '');
      if (Number(no.tipo) === 1 && id != null) {
        const n1 = ancestrais[0];
        const n2 = ancestrais[1];
        categorias.set(String(id), {
          n1: n1 ? { id: String(n1.id), nome: n1.nome } : null,
          n2: n2 ? { id: String(n2.id), nome: n2.nome } : null,
        });
      }
      if (Array.isArray(no.children)) {
        percorrer(no.children, [...ancestrais, { id, nome }]);
      }
    }
  }
  percorrer(arvore);
  return categorias;
}

function sanitizarEtapa(etapa) {
  return {
    codEtapa: etapa.codEtapa,
    nome: etapa.nome,
    sequencia: etapa.sequencia,
    codFormulario: etapa.codFormulario,
    nomeFormulario: etapa.nomeFormulario,
    estruturaAdm: etapa.estruturaAdm,
    estruturaExe: etapa.estruturaExe,
    estruturaCon: etapa.estruturaCon,
    colecoesEtapa: etapa.colecoesEtapa,
    configuracoesIndisponiveis: Boolean(etapa.configuracoesIndisponiveis),
    acoesIndisponiveis: Boolean(etapa.acoesIndisponiveis),
    campos: etapa.campos.map((campo) => {
      const obrigatorio = obrigatoriedadeCampo(campo);
      return {
        codFormularioCampo: campo.codFormularioCampo,
        codCampo: campo.codCampo,
        nome: campo.nome || '',
        legenda: campo.legenda || '',
        tipo: campo.tipo || campo.tipoCampo || '',
        obrigatorio: obrigatorio.acto || obrigatorio.portal,
        obrigatorioActo: obrigatorio.acto,
        obrigatorioPortal: obrigatorio.portal,
        habilitado: campo.habilitado == null || Number(campo.habilitado) !== 0,
        secao: codigo(campo.codFormularioCampoPai),
        ordenacao: Number(campo.ordenacao) || 0,
        mascara: campo.mask && campo.mask !== '0' ? String(campo.mask) : '',
        comprimentoMinimo: Number(campo.minlength ?? campo.minLength) || 0,
        comprimentoMaximo: Number(campo.maxlength ?? campo.maxLength) || 0,
        ocultarNoPdf: qaFlagOn(campo.ocultarPdf),
        preenchimentoAutomatico: Number(campo.tipoObterValor) > 0,
        tipoPreenchimentoAutomatico: Number(campo.tipoObterValor) || 0,
        tipoValorInicial: Number(campo.tipoValorInicial) || 0,
        possuiValorInicial: Boolean(String(campo.valorInicial ?? campo.valorPadrao ?? '').trim()),
        possuiCriterio: Boolean(String(campo.propriedade ?? '').trim()),
      };
    }),
    acoes: etapa.acoes.map((acao) => ({
      nome: acao.nome,
      destinos: acao.destinos,
      finalizaFluxo: Boolean(acao.etapaSeguinteFim),
      condicaoTexto: formatarCondicoes(acao.regras),
      regras: acao.regras.map((regra) => ({
        campo: regra.formularioCampo?.nome || regra.nome || '',
        resposta: String(regra.formularioCampo?.descValor ?? regra.descValor ?? regra.valor ?? ''),
        condicao: Number(regra.condicao) || 1,
      })),
    })),
    integracoes: Object.entries(etapa.integracoes).map(([nome, integracao]) => ({
      nome,
      tipoExecucao: Number(integracao.tipoExecucao) || 0,
      parametros: integracao.parametros.map((parametro) => ({
        parametro: parametro.parametro,
        campo: parametro.campo,
        direcao: qaFlagOn(parametro.entrada) && qaFlagOn(parametro.saida) ? 'ambos' : qaFlagOn(parametro.entrada) ? 'entrada' : 'saída',
        possuiValorFixo: Boolean(String(parametro.valorFixo ?? '').trim()),
      })),
    })),
    alertas: etapa.alertas,
    eventos: etapa.eventos,
  };
}

function formatarCondicoes(regras) {
  const grupos = new Map();
  for (const regra of regras || []) {
    const valor = regra.formularioCampo?.descValor ?? regra.descValor ?? regra.resposta ?? regra.valor;
    if (valor === undefined || valor === null || valor === '') continue;
    const condicao = String(regra.condicao ?? 1);
    if (!grupos.has(condicao)) grupos.set(condicao, []);
    const valores = grupos.get(condicao);
    if (!valores.includes(String(valor))) valores.push(String(valor));
  }
  const partes = [...grupos.keys()].sort().map((condicao) => grupos.get(condicao).join(' E '));
  return partes.length > 1 ? `(${partes.join(') OU (')})` : partes[0] || '';
}

function normalizarAcoes(linhas) {
  const grupos = new Map();
  for (const linha of linhas) {
    const id = String(linha.codGrupoRegra || `${linha.codAcao || 0}-${linha.ordem || 0}`);
    if (!grupos.has(id)) grupos.set(id, {
      nome: linha.nome || 'Ação',
      destinos: new Set(),
      regras: new Map(),
      finalizaFluxo: false,
    });
    const grupo = grupos.get(id);
    if (codigo(linha.codEtapaDestino)) grupo.destinos.add(codigo(linha.codEtapaDestino));
    grupo.finalizaFluxo ||= qaFlagOn(linha.etapaSeguinteFim);
    for (const regra of Array.isArray(linha.regras) ? linha.regras : []) {
      const campo = regra.codFormularioCampo ?? regra.formularioCampo?.codFormularioCampo ?? '';
      const valor = regra.formularioCampo?.descValor ?? regra.descValor ?? regra.valor ?? '';
      const chave = String(regra.codRegra || `${campo}|${valor}|${regra.condicao}|${regra.codEtapaDestino}`);
      if (!grupo.regras.has(chave)) grupo.regras.set(chave, regra);
    }
  }
  return [...grupos.values()].map((grupo) => {
    const regras = [...grupo.regras.values()].map((regra) => ({
      campo: regra.formularioCampo?.nome || regra.nome || '',
      resposta: String(regra.formularioCampo?.descValor ?? regra.descValor ?? regra.valor ?? ''),
      condicao: Number(regra.condicao) || 1,
      codEtapaDestino: codigo(regra.codEtapaDestino ?? regra.codEtapa),
    }));
    return {
      nome: grupo.nome,
      destinos: [...grupo.destinos],
      finalizaFluxo: grupo.finalizaFluxo,
      regras,
      condicaoTexto: formatarCondicoes(regras),
    };
  });
}

function nomeCliente(sessao) {
  const cliente = sessao.clientes?.find((item) => String(item.id ?? item.valor) === String(sessao.clientId));
  return cliente?.nome || cliente?.chave || String(sessao.clientId);
}

export function criarDocumentacaoProcesso({ acto }) {
  async function consultar(sessao, caminho, signal) {
    const dados = await lerNoActo(acto, sessao, caminho, 'GET', undefined, signal);
    if (dados?.result === false) throw new ErroActo(dados.message || 'O ACTO recusou a consulta.', 422);
    if (ROTAS_DE_LISTA.has(new URL(caminho, 'http://localhost').pathname)) {
      extrairLista(dados, 'configurações');
    }
    return dados;
  }

  async function carregarCatalogo(sessao, signal) {
    const [brutoCatalogo, brutoArvore, brutoFluxos] = await Promise.all([
      consultar(sessao, '/api/Catalogo/ObterCatalogoServico', signal),
      consultar(sessao, '/api/Catalogo/PesquisarCatalogosTreeView', signal),
      consultar(sessao, '/api/Fluxo/PesquisarServicosFluxoPrimeiros', signal),
    ]);
    const catalogo = normalizarCatalogoServico(
      extrairLista(brutoCatalogo, 'serviços').filter((servico) => valorAtivo(servico?.ativo)),
    );
    const fluxos = fluxoAchatarServicos(extrairLista(brutoFluxos, 'fluxos'));
    const categorias = categoriasDaArvore(extrairLista(brutoArvore, 'categorias'));
    const fluxoPorServico = new Map();
    for (const fluxo of fluxos) {
      for (const servico of fluxo.servicos) {
        const codCatalogo = codigo(servico.catalogo);
        if (codCatalogo && !fluxoPorServico.has(codCatalogo)) fluxoPorServico.set(codCatalogo, fluxo.codFluxo);
      }
    }
    const servicos = catalogo.map((servico) => ({
      ...servico,
      codFluxo: fluxoPorServico.get(servico.codCatalogo) || 0,
      ...(categorias.has(String(servico.codCatalogo)) ? categorias.get(String(servico.codCatalogo)) : { n1: null, n2: null }),
    }));
    return {
      cliente: nomeCliente(sessao),
      servicos,
      categorias: [...new Map([...categorias.values()].filter((item) => item.n1).map(({ n1 }) => [n1.id, n1])).values()]
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      subcategorias: [...new Map([...categorias.values()].filter((item) => item.n2).map(({ n1, n2 }) => [`${n1?.id}:${n2.id}`, { ...n2, n1Id: n1?.id }])).values()]
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
      fluxos: fluxos.map((fluxo) => ({
        codFluxo: fluxo.codFluxo,
        nome: fluxo.nome,
        descricao: fluxo.descricao,
        servicos: fluxo.servicos.filter((servico) => codigo(servico.catalogo)).map((servico) => ({
          codCatalogo: codigo(servico.catalogo),
          nome: servico.nome,
        })),
      })),
    };
  }

  async function coletarDocumentacao(sessao, servico, tipo, signal) {
    let dadosFluxo;
    const leiturasParciais = [];
    const coletor = criarColetor({
      consultar: async (caminho) => {
        try {
          const dados = await consultar(sessao, caminho, signal);
          if (new URL(caminho, 'http://localhost').pathname === '/api/Fluxo/Pesquisar') dadosFluxo = dados?.data ?? dados;
          return new Response(JSON.stringify(dados), { status: 200 });
        } catch (error) {
          if (!signal.aborted) leiturasParciais.push(caminho);
          throw error;
        }
      },
    });
    const codFluxo = servico.codFluxo;
    const etapasBase = await coletor.qaObterEtapasFluxo(codFluxo);
    if (!etapasBase.length) throw new ErroActo(`O fluxo ${codFluxo} não retornou etapas.`, 422);
    if (etapasBase.length > LIMITE_ETAPAS) {
      throw new ErroActo(`O fluxo "${servico.nome}" excede o limite de ${LIMITE_ETAPAS} etapas para geração.`, 413);
    }
    const fluxo = dadosFluxo || {};
    let alertasEventos = [];
    let alertasDisponiveis = true;
    try {
      alertasEventos = extrairLista(await consultar(
        sessao, `/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?codFluxo=${codFluxo}&ativo=1`, signal,
      ), 'alertas e eventos');
    } catch (error) {
      if (signal.aborted || error.status === 401 || error.status === 409) throw error;
      alertasDisponiveis = false;
      leiturasParciais.push(`/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?codFluxo=${codFluxo}&ativo=1`);
    }

    const etapas = await mapearLimitado(etapasBase, CONCORRENCIA_ETAPAS, async (etapa) => {
      try {
        return sanitizarEtapa(await coletor.qaCarregarEtapa(codFluxo, etapa, alertasEventos));
      } catch (error) {
        if (signal.aborted || error.status === 401 || error.status === 409) throw error;
        const caminhoAcoes = `/api/Etapa/ObterEtapaAcoes?codEtapa=${etapa.codEtapa}&codFluxo=${codFluxo}`;
        let acoes = [];
        let acoesIndisponiveis = false;
        try {
          acoes = normalizarAcoes(extrairLista(await consultar(sessao, caminhoAcoes, signal), 'ações da etapa'));
        } catch (erroAcoes) {
          if (signal.aborted || erroAcoes.status === 401 || erroAcoes.status === 409) throw erroAcoes;
          acoesIndisponiveis = true;
          leiturasParciais.push(caminhoAcoes);
        }
        return sanitizarEtapa({
          ...etapa,
          nomeFormulario: '',
          campos: [],
          integracoes: {},
          acoes,
          alertas: alertasEventos.filter((item) => Number(item.qtdAlertaEtapa) > 0 && String(item.codEtapa) === String(etapa.codEtapa)).map((item) => item.nome || 'Alerta'),
          eventos: alertasEventos.filter((item) => Number(item.qtdEventoEtapa) > 0 && String(item.codEtapa) === String(etapa.codEtapa)).map((item) => item.nome || 'Evento'),
          colecoesEtapa: {},
          estruturaAdm: { encontrada: false, vazia: null, nomes: [] },
          estruturaExe: { encontrada: false, vazia: null, nomes: [] },
          estruturaCon: { encontrada: false, vazia: null, nomes: [] },
          configuracoesIndisponiveis: true,
          acoesIndisponiveis,
        });
      }
    });

    let copias = [];
    let copiasDisponiveis = true;
    try {
      copias = extrairLista(await consultar(
        sessao, `/api/Fluxo/ObterCopiaCampo?codFluxo=${codFluxo}`, signal,
      ), 'cópias de campos').map((copia) => ({
        etapaFonte: copia.etapaFonte || '',
        nomeFonte: copia.nomeFonte || '',
        etapaDestino: copia.etapaDestino || '',
        nomeDestino: copia.nomeDestino || '',
      }));
    } catch (error) {
      if (signal.aborted || error.status === 401 || error.status === 409) throw error;
      copiasDisponiveis = false;
      leiturasParciais.push(`/api/Fluxo/ObterCopiaCampo?codFluxo=${codFluxo}`);
    }

    let carta = null;
    if (tipo === 'documentacao') {
      try {
        const resposta = await consultar(sessao,
          `/api/CartaServico/ObterCartaServico?codCatalogo=${servico.codCatalogo}&codCliente=${sessao.clientId}`, signal);
        const conteudo = resposta?.data ?? resposta;
        carta = {
          disponivel: Boolean(conteudo?.codCarta),
          campos: (Array.isArray(conteudo?.cartaServico) ? conteudo.cartaServico : [])
            .filter((campo) => campo?.campo && !/CPF|_RG\b|EMAIL|TELEFONE/i.test(campo.campo))
            .filter((campo) => String(campo.valor ?? '').trim() && String(campo.valor) !== '[]')
            .sort((a, b) => (Number(a.ordem) || 0) - (Number(b.ordem) || 0))
            .map((campo) => ({ nome: campo.legenda || campo.campo, valor: String(campo.valor) })),
        };
      } catch (error) {
        if (signal.aborted || error.status === 401 || error.status === 409) throw error;
        carta = { disponivel: false, erro: 'Não foi possível consultar a carta de serviço.' };
      }
    }

    return {
      codCatalogo: servico.codCatalogo,
      nome: servico.nome,
      codFluxo,
      nomeFluxo: fluxo.nome || `Fluxo ${codFluxo}`,
      descricaoFluxo: fluxo.descricao || '',
      cliente: nomeCliente(sessao),
      geradoEm: new Date().toISOString(),
      etapas,
      copias,
      copiasDisponiveis,
      alertasDisponiveis,
      leiturasParciais: [...new Set(leiturasParciais)],
      carta,
    };
  }

  return async function tratar({ req, res, url, sessao, lerJson, enviar }) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(new Error('Tempo máximo da geração excedido.')), 10 * 60 * 1000);
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    try {
      if (req.method === 'GET' && url.pathname === '/api/documentacao-processo/catalogo') {
        return enviar(res, 200, await carregarCatalogo(sessao, controller.signal));
      }
      if (req.method === 'POST' && url.pathname === '/api/documentacao-processo/gerar') {
        const { servicos, tipo } = await lerJson(req);
        if (!['documentacao', 'processo'].includes(tipo)) throw new ErroActo('Tipo de geração inválido.', 400);
        if (!Array.isArray(servicos) || !servicos.length || servicos.length > LIMITE_SERVICOS) {
          throw new ErroActo(`Selecione de 1 a ${LIMITE_SERVICOS} serviços por geração.`, 400);
        }
        const vistos = new Set();
        const selecionados = servicos.map((item) => {
          const codCatalogo = codigo(item?.codCatalogo);
          const codFluxo = codigo(item?.codFluxo);
          if (!codCatalogo || !codFluxo) throw new ErroActo('Cada serviço precisa de código de catálogo e fluxo válidos.', 400);
          if (vistos.has(codCatalogo)) throw new ErroActo('A seleção contém serviços repetidos.', 400);
          vistos.add(codCatalogo);
          if (item.nome !== undefined && (typeof item.nome !== 'string' || item.nome.length > 200)) {
            throw new ErroActo('Nome de serviço inválido.', 400);
          }
          return { codCatalogo, codFluxo, nome: item.nome || `Serviço ${codCatalogo}` };
        });
        const mapeamento = fluxoAchatarServicos(extrairLista(
          await consultar(sessao, '/api/Fluxo/PesquisarServicosFluxoPrimeiros', controller.signal), 'fluxos',
        ));
        const confirmados = selecionados.map((servico) => {
          const fluxo = mapeamento.find((item) => item.codFluxo === servico.codFluxo &&
            item.servicos.some((vinculo) => codigo(vinculo.catalogo) === servico.codCatalogo));
          if (!fluxo) throw new ErroActo('O ACTO não confirmou o vínculo do serviço ao fluxo selecionado.', 422);
          const nome = fluxo.servicos.find((item) => codigo(item.catalogo) === servico.codCatalogo)?.nome;
          return { ...servico, nome: nome || servico.nome };
        });
        const resultados = [];
        for (let inicio = 0; inicio < confirmados.length; inicio += 2) {
          controller.signal.throwIfAborted();
          const lote = confirmados.slice(inicio, inicio + 2);
          const coletados = await Promise.allSettled(lote.map((servico) =>
            coletarDocumentacao(sessao, servico, tipo, controller.signal)));
          const falha = coletados.find((item) => item.status === 'rejected');
          if (falha) throw falha.reason;
          resultados.push(...coletados.map((item) => item.value));
        }
        return enviar(res, 200, { resultados });
      }
      throw new ErroActo('Rota de documentação não encontrada.', 404);
    } catch (error) {
      if (controller.signal.aborted && !res.destroyed) {
        throw new ErroActo('A geração excedeu o tempo limite ou foi cancelada.', 504);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  };
}
