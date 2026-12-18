import { ErroActo } from '../acto.js';
import { corpoConsulta, normalizarTexto } from '../../src/features/Modulos/monitoracao-saude-ambiente/acompanhamento-os/utils/consulta.js';

export const identificadorValido = valor => ['string', 'number'].includes(typeof valor) && /^[1-9]\d{0,19}$/.test(String(valor));
export const chaveItem = item => `${item.codCatalogo}:${item.seqFluxo}`;

function texto(valor, nome, max = 120) {
  if (valor == null) return '';
  if (typeof valor !== 'string' || valor.length > max) throw new ErroActo(`${nome} inválido.`, 400);
  return valor.trim();
}

function dataFiltro(valor, nome) {
  const data = texto(valor, nome, 10);
  if (data && (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !Number.isFinite(Date.parse(data)) || new Date(data).toISOString().slice(0, 10) !== data)) {
    throw new ErroActo(`${nome} inválida.`, 400);
  }
  return data;
}

export function validarFiltros(dados) {
  if (!Array.isArray(dados.codCatalogos) || !dados.codCatalogos.length || dados.codCatalogos.length > 10 ||
      dados.codCatalogos.some(c => !Number.isSafeInteger(c) || c <= 0)) {
    throw new ErroActo('Selecione de 1 a 10 serviços com códigos válidos.', 400);
  }
  const dataDe = dataFiltro(dados.dataDe, 'Data inicial');
  const dataAte = dataFiltro(dados.dataAte, 'Data final');
  if (dataDe && dataAte && dataDe > dataAte) throw new ErroActo('A data inicial deve vir antes da final.', 400);
  const horasParadas = dados.horasParadas == null || dados.horasParadas === '' ? null : dados.horasParadas;
  if (horasParadas !== null && (typeof horasParadas !== 'number' || !Number.isFinite(horasParadas) || horasParadas < 0)) {
    throw new ErroActo('Horas paradas inválidas.', 400);
  }
  const status = dados.status ?? -1;
  if (![-1, 0, 1, 2, 3].includes(status)) throw new ErroActo('Status inválido.', 400);
  return { codCatalogos: [...new Set(dados.codCatalogos)], dataDe, dataAte, horasParadas, status,
    etapa: texto(dados.etapa, 'Etapa'), executorAtual: texto(dados.executorAtual, 'Executor') };
}

export function validarItens(itens) {
  if (!Array.isArray(itens) || !itens.length || itens.length > 1000) throw new ErroActo('Selecione de 1 a 1000 OSs por envio.', 400);
  const vistos = new Set();
  return itens.map(item => {
    if (!item || !identificadorValido(item.seqFluxo) || !identificadorValido(item.codCatalogo)) throw new ErroActo('OS sem identificação válida. Refaça a consulta.', 400);
    const chave = chaveItem(item);
    if (vistos.has(chave)) throw new ErroActo('O envio contém OSs repetidas.', 400);
    vistos.add(chave);
    return { seqFluxo: String(item.seqFluxo), codCatalogo: String(item.codCatalogo) };
  });
}

export function validarMotivo(motivo) {
  const valor = texto(motivo, 'Motivo do cancelamento', 500);
  if (!valor) throw new ErroActo('Informe o motivo do cancelamento.', 400);
  return valor;
}

export function codigoUsuario(sessao) {
  const codigo = Number(sessao.codUsuario);
  if (!Number.isSafeInteger(codigo) || codigo <= 0) throw new ErroActo('O ACTO não devolveu o código do executor. Entre novamente com uma conta habilitada.', 422);
  return codigo;
}

export function normalizarCatalogoServico(lista, { incluirInativos = false } = {}) {
  if (!Array.isArray(lista)) throw new ErroActo('O ACTO não devolveu a lista de serviços.');
  return lista.filter(s => s && (incluirInativos || s.ativo !== false)).map(s => {
    const codigo = Number(s.catalogo ?? s.codCatalogo);
    if (!Number.isSafeInteger(codigo) || codigo <= 0 || typeof s.nome !== 'string') throw new ErroActo('Serviço em formato inválido.');
    return { codCatalogo: codigo, nome: s.nome };
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export function criarOperacoes(acto) {
  let ativas = 0;
  const esperando = [];
  const circuitos = new Map();

  async function chamar(sessao, caminho, metodo = 'GET', corpo, signal, escrita = false) {
    const chave = `${sessao.ambiente}:${caminho.split('?')[0]}`;
    const circuito = circuitos.get(chave);
    if (!escrita && circuito?.ate > Date.now()) throw new ErroActo('ACTO instável: consulta temporariamente suspensa. Aguarde um minuto.');
    if (ativas >= 2) await new Promise(resolve => esperando.push(resolve));
    else ativas++;
    try {
      signal?.throwIfAborted();
      const resposta = await acto.consultar(sessao, caminho, metodo, corpo, signal, escrita ? 110000 : 30000);
      if (resposta && typeof resposta === 'object' && Object.hasOwn(resposta, 'result')) {
        if (resposta.result !== true) throw new ErroActo(resposta.message || 'O ACTO recusou a operação.', 422);
        circuitos.delete(chave);
        if (escrita && /\/(?:AtribuirSolicitacao|AvancarFormulario)$/.test(caminho)) return true;
        return resposta.data;
      }
      circuitos.delete(chave);
      return resposta;
    } catch (erro) {
      if (!signal?.aborted && (!(erro instanceof ErroActo) || erro.status >= 500)) {
        const falhas = (circuitos.get(chave)?.falhas || 0) + 1;
        circuitos.set(chave, { falhas, ate: falhas >= 5 ? Date.now() + 60000 : 0 });
      }
      throw erro;
    } finally {
      const proxima = esperando.shift();
      if (proxima) proxima();
      else ativas--;
    }
  }

  async function servicos(sessao, signal) {
    const dados = await chamar(sessao, '/api/Catalogo/ObterCatalogoServico', 'GET', undefined, signal);
    const lista = Array.isArray(dados) ? dados : dados?.data;
    return normalizarCatalogoServico(lista);
  }

  async function consultar(sessao, filtros, signal) {
    const linhas = [];
    const vistos = new Set();
    let totalRegistros = null;
    let lidas = 0;
    let paginas = 0;
    let mudou = false;
    for (; paginas < 20; paginas++) {
      const corpo = { ...corpoConsulta(filtros.codCatalogos[0], paginas), CodCatalogos: filtros.codCatalogos,
        CodCatalogosTodos: filtros.codCatalogos, codStatus: filtros.status, tamanhoPagina: 200 };
      const dados = await chamar(sessao, '/api/Solicitacao/PesquisarAcompanhamentoSolicitacoesCatalogo', 'POST', corpo, signal);
      if (!dados || !Array.isArray(dados.solicitacoes) || !['string', 'number'].includes(typeof dados.totalRegistros) ||
          String(dados.totalRegistros).trim() === '' || !Number.isSafeInteger(Number(dados.totalRegistros)) || Number(dados.totalRegistros) < 0) {
        throw new ErroActo('O ACTO não informou lista e total válidos para a consulta.');
      }
      const total = Number(dados.totalRegistros);
      if (totalRegistros !== null && total !== totalRegistros) mudou = true;
      totalRegistros = total;
      lidas += dados.solicitacoes.length;
      if (!dados.solicitacoes.length && paginas * 200 < total) throw new ErroActo('O ACTO devolveu uma página vazia antes do fim. Refaça a consulta.');
      for (const row of dados.solicitacoes) {
        if (!row || !identificadorValido(row.seqFluxo) || !identificadorValido(row.codCatalogo) ||
            !filtros.codCatalogos.includes(Number(row.codCatalogo))) throw new ErroActo('O ACTO devolveu uma OS sem identificação válida ou de outro serviço.');
        const chave = chaveItem(row);
        if (vistos.has(chave)) { mudou = true; continue; }
        vistos.add(chave);
        const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(row.dataCriacaoFmt || '');
        const data = match ? `${match[3]}-${match[2]}-${match[1]}` : '';
        if (filtros.dataDe && (!data || data < filtros.dataDe)) continue;
        if (filtros.dataAte && (!data || data > filtros.dataAte)) continue;
        if (filtros.etapa && !normalizarTexto(row.etapa).includes(normalizarTexto(filtros.etapa))) continue;
        if (filtros.executorAtual && !normalizarTexto(row.executorAtual).includes(normalizarTexto(filtros.executorAtual))) continue;
        if (filtros.horasParadas !== null) {
          const inicio = row.dataInicioEtapaAtual?.$date ?? row.dataInicioEtapaAtual;
          const instante = inicio ? Date.parse(inicio) : NaN;
          if (!Number.isFinite(instante) || (Date.now() - instante) / 3600000 < filtros.horasParadas) continue;
        }
        linhas.push(Object.fromEntries(['seqFluxo', 'codCatalogo', 'servico', 'etapa', 'executorAtual', 'status', 'dataCriacaoFmt', 'dataInicioEtapaAtualFmt']
          .map(c => [c, ['string', 'number'].includes(typeof row[c]) ? row[c] : ''])));
      }
      if ((paginas + 1) * 200 >= total) { paginas++; break; }
      if (dados.solicitacoes.length < 200 && !mudou) throw new ErroActo('O ACTO devolveu uma página incompleta. Refaça a consulta.');
    }
    return { linhas, totalRegistros, lidas, truncado: paginas * 200 < totalRegistros, mudou };
  }

  async function obterEtapa(sessao, item) {
    const query = `seqFluxo=${encodeURIComponent(item.seqFluxo)}&codCatalogo=${encodeURIComponent(item.codCatalogo)}`;
    const [lista, formularios] = await Promise.all([
      chamar(sessao, `/api/Atividade/GetEtapasFluxo?${query}`),
      chamar(sessao, `/api/atividade/GetFormulariosFluxo?${query}`),
    ]);
    if (!Array.isArray(lista) || !Array.isArray(formularios?.fluxoEtapaAtual)) throw new ErroActo('Etapas da OS em formato inválido.');
    const atuais = lista.filter(e => e?.atual === true || e?.atual === 1);
    const forms = formularios.fluxoEtapaAtual.filter(e => e?.atual === true || e?.atual === 1);
    if (atuais.length !== 1 || forms.length > 1) throw new ErroActo('Não foi possível identificar uma única etapa atual.', 422);
    const etapa = { ...atuais[0], ...(forms[0] || {}) };
    if (!identificadorValido(etapa.seqEtapa) || !identificadorValido(etapa.codEtapa) || !identificadorValido(etapa.codFormulario)) {
      throw new ErroActo('A etapa atual não possui os códigos necessários.');
    }
    if (!Array.isArray(etapa.formularioCampos) || !etapa.formularioCampos.length) {
      const detalhes = await chamar(sessao, '/api/Atividade/ObterValoresEtapa', 'POST', etapa);
      if (!Array.isArray(detalhes?.formularioCampos)) throw new ErroActo('O ACTO não devolveu os valores atuais do formulário.');
      etapa.formularioCampos = detalhes.formularioCampos;
    }
    if (!Array.isArray(etapa.acoes)) throw new ErroActo('O ACTO não devolveu as ações da etapa.');
    return etapa;
  }

  const opcoes = etapa => etapa.acoes.map(a => {
    if (!a || !identificadorValido(a.codAcao)) throw new ErroActo('Ação da etapa sem código válido.');
    return { codAcao: String(a.codAcao), nome: String(a.nome || a.descricao || `Ação ${a.codAcao}`) };
  });

  async function avancar(sessao, item, etapa, codAcao) {
    const valores = etapa.formularioCampos.filter(c => c.tipo !== 'SPACE' && c.tipo !== 'FILE').map(c => ({
      chave: c.codFormularioCampo, nomeCampo: c.nome, codCampo: c.codCampo, mask: c.mask || '0',
      valor: c.valor ?? c.valorPadrao ?? '', ...(c.valor ? { pesqMult: c.pesqMult || 0, datatype: c.datatype } : {}),
    }));
    const resultado = await chamar(sessao, '/api/Atividade/AvancarFormulario', 'POST', {
      CodCatalogo: item.codCatalogo, CodFormulario: etapa.codFormulario, CodAcao: Number(codAcao),
      SeqFluxo: item.seqFluxo, SeqEtapa: etapa.seqEtapa, Origem: 0, ValoresFormulario: valores, Anexos: [],
    }, undefined, true);
    if (resultado !== true) throw new ErroActo('O ACTO não confirmou o avanço. Confira a OS antes de repetir.');
  }

  async function executar(sessao, item, tipo, motivo) {
    const etapa = await obterEtapa(sessao, item);
    if (tipo === 'cancelar') {
      if (etapa.podeCancelar === false) throw new ErroActo('Esta etapa não permite cancelar a OS.', 422);
      if (!identificadorValido(etapa.codFluxo)) throw new ErroActo('O ACTO não informou o fluxo necessário para cancelar a OS.');
      const resultado = await chamar(sessao, '/api/Solicitacao/CancelarSolicitacao', 'POST', {
        seqFluxo: item.seqFluxo, codFluxo: etapa.codFluxo, codEtapa: etapa.codEtapa, seqEtapa: etapa.seqEtapa,
        codCatalogo: item.codCatalogo, codFormulario: etapa.codFormulario, observacaoCancelamento: motivo,
      }, undefined, true);
      if (resultado !== true) throw new ErroActo('O ACTO não confirmou o cancelamento. Confira a OS antes de repetir.');
      return { tipo: 'ok', ...item };
    }
    const codUsuario = codigoUsuario(sessao);
    const opcoesAtuais = opcoes(etapa);
    const resultado = await chamar(sessao, '/api/DistribuirSolicitacao/AtribuirSolicitacao', 'POST', {
      solicitacoes: [{ CodUsuario: codUsuario, OrdemExecucao: '9999', SeqEtapa: etapa.seqEtapa, SeqFluxo: item.seqFluxo, CodEtapa: etapa.codEtapa }],
      etapasAtribuicao: [{ CodUsuario: codUsuario, SeqEtapa: etapa.seqEtapa, SeqFluxo: item.seqFluxo, CodEtapa: etapa.codEtapa, CodBeneficiario: 0 }],
    }, undefined, true);
    if (resultado !== true) throw new ErroActo('O ACTO não confirmou a atribuição. Confira a OS antes de repetir.');
    const primarias = etapa.acoes.filter(a => /\bsuccess\b/.test(String(a.class || '')));
    const acao = etapa.acoes.length === 1 ? etapa.acoes[0] : primarias.length === 1 ? primarias[0] : null;
    const pendente = { tipo: 'pendente', ...item, seqEtapa: String(etapa.seqEtapa), codEtapa: String(etapa.codEtapa),
      etapaNome: String(etapa.nome || etapa.etapa || ''), opcoes: opcoesAtuais, estado: 'pendente' };
    if (!acao) return { ...pendente, motivo: 'OS assumida. Escolha a ação de avanço; nenhuma rota foi escolhida automaticamente.' };
    try {
      await avancar(sessao, item, etapa, acao.codAcao);
      return { tipo: 'ok', ...item };
    } catch (erro) {
      if (erro instanceof ErroActo && erro.status === 422) return { ...pendente, motivo: `OS assumida, mas o avanço foi recusado: ${erro.message}` };
      throw new ErroActo(`OS assumida; resultado do avanço incerto. Confira no ACTO antes de repetir. ${erro.message}`, erro.status || 502);
    }
  }

  async function resolver(sessao, pendente, codAcao) {
    const etapa = await obterEtapa(sessao, pendente);
    if (String(etapa.seqEtapa) !== pendente.seqEtapa || String(etapa.codEtapa) !== pendente.codEtapa) {
      throw new ErroActo('A etapa mudou desde a execução. Confira a OS no ACTO; não será avançada automaticamente.', 409);
    }
    if (!opcoes(etapa).some(a => a.codAcao === String(codAcao))) throw new ErroActo('A ação escolhida não está mais disponível na etapa.', 409);
    await avancar(sessao, pendente, etapa, codAcao);
  }
  return { servicos, consultar, executar, resolver };
}
