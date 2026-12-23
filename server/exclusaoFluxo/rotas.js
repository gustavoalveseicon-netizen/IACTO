// Exclusão de Fluxo em lote: lista, análise de impacto e exclusão conferida, um fluxo por vez.
import { ErroActo, lerNoActo } from '../acto.js';
import { corpoConsulta, resumirTotais } from '../../src/shared/utils/consulta.js';
import {
  classificarResultado, MOTIVO_MAXIMO, MOTIVO_MINIMO, normalizarFluxo,
} from '../../src/features/Modulos/automacao-documentos/automacao/exclusao-fluxo-lote/analise.js';

const LIMITE_SERVICOS = 30;
const CONCORRENCIA_OS = 3;

function extrairLista(dados, rotulo) {
  const conteudo = dados?.data ?? dados?.value ?? dados;
  if (Array.isArray(conteudo)) return conteudo;
  if (conteudo && typeof conteudo === 'object') {
    const lista = Object.values(conteudo).find(Array.isArray);
    if (lista) return lista;
  }
  throw new ErroActo(`O ACTO não retornou uma lista válida de ${rotulo}.`);
}

const fluxosDaLista = (dados) => extrairLista(dados, 'fluxos').map(normalizarFluxo).filter((fluxo) => fluxo.codFluxo > 0);
const rotaBusca = (termo) => `/api/Fluxo/PesquisarFluxo?fluxoServico=${encodeURIComponent(termo)}&dataCriacaoIni=&dataCriacaoFim=`;

export function criarExclusaoFluxo({ acto }) {
  const estados = new WeakMap();

  // Fluxos já exibidos e analisados, por sessão e cliente: só se exclui o que foi analisado.
  function estadoDe(sessao) {
    let estado = estados.get(sessao);
    if (!estado || estado.cliente !== sessao.clientId) {
      estado = { cliente: sessao.clientId, vistos: new Map(), analisados: new Set(), ocupado: false };
      estados.set(sessao, estado);
    }
    return estado;
  }

  const ler = (sessao, caminho, signal, method = 'GET', corpo) => lerNoActo(acto, sessao, caminho, method, corpo, signal);

  async function tentar(trabalho) {
    try { return { ok: true, valor: await trabalho() }; }
    catch (erro) {
      if (erro instanceof ErroActo && erro.status === 401) throw erro;
      return { ok: false };
    }
  }

  // Procura o fluxo antes e depois da exclusão. `null` = não existe mais; erro = não deu para conferir.
  async function localizar(sessao, fluxo) {
    const procurar = async (caminho) => fluxosDaLista(await ler(sessao, caminho)).find((item) => item.codFluxo === fluxo.codFluxo);
    const busca = await tentar(() => procurar(rotaBusca(fluxo.nome)));
    if (busca.valor) return busca.valor;
    const iniciais = await tentar(() => procurar('/api/Fluxo/PesquisarFluxoPrimeiros'));
    if (iniciais.valor) return iniciais.valor;
    try {
      const detalhe = (await ler(sessao, `/api/Fluxo/Pesquisar?codFluxo=${fluxo.codFluxo}`))?.data;
      if (detalhe && Number(detalhe.codFluxo) === fluxo.codFluxo) return normalizarFluxo(detalhe);
    } catch (erro) {
      // Recusa explícita do ACTO (422) significa que o fluxo não existe; outras falhas não provam nada.
      if (!(erro instanceof ErroActo) || erro.status !== 422) throw erro;
    }
    // "Não existe mais" só é afirmado quando as duas consultas responderam.
    if (!busca.ok || !iniciais.ok) throw new ErroActo('Não foi possível conferir o fluxo na consulta do ACTO.');
    return null;
  }

  async function analisar(sessao, fluxo, inativosNaLista, signal) {
    const detalhe = (await ler(sessao, `/api/Fluxo/Pesquisar?codFluxo=${fluxo.codFluxo}`, signal))?.data;
    if (!detalhe || typeof detalhe !== 'object') throw new ErroActo('O ACTO não retornou os dados do fluxo.');
    const lista = async (caminho, rotulo) => extrairLista(await ler(sessao, caminho, signal), rotulo);

    const [vinculos, catalogo, alertas, copias] = await Promise.all([
      tentar(() => lista('/api/Fluxo/PesquisarServicosFluxoPrimeiros', 'serviços por fluxo')),
      tentar(() => lista('/api/Catalogo/PesquisarServicoFilho?nome=', 'serviços')),
      tentar(() => lista(`/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?ativo=1&codFluxo=${fluxo.codFluxo}`, 'alertas')),
      tentar(() => lista(`/api/Fluxo/ObterCopiaCampo?codFluxo=${fluxo.codFluxo}`, 'cópias de campo')),
    ]);

    // Os serviços vêm de três fontes, porque nenhuma delas é garantidamente completa.
    const servicos = new Map();
    const juntar = (item) => {
      const codCatalogo = Number(item?.codCatalogo);
      if (!(codCatalogo > 0)) return;
      const atual = servicos.get(codCatalogo) || { codCatalogo, nome: '', ativo: null };
      servicos.set(codCatalogo, {
        codCatalogo,
        nome: atual.nome || String(item.nome || item.descricao || ''),
        ativo: atual.ativo ?? (item.ativo === undefined ? null : ![false, 0, '0'].includes(item.ativo)),
      });
    };
    (Array.isArray(detalhe.servicos) ? detalhe.servicos : []).forEach(juntar);
    (vinculos.valor || []).filter((item) => Number(item.codFluxo) === fluxo.codFluxo)
      .forEach((item) => (Array.isArray(item.servicos) ? item.servicos : [item]).forEach(juntar));
    (catalogo.valor || []).filter((item) => Number(item.codFluxo) === fluxo.codFluxo).forEach(juntar);

    const todos = [...servicos.values()].map((servico) => ({ ...servico, nome: servico.nome || `Serviço ${servico.codCatalogo}` }));
    const consultados = todos.slice(0, LIMITE_SERVICOS);
    let proximo = 0;
    await Promise.all(Array.from({ length: Math.min(CONCORRENCIA_OS, consultados.length) }, async () => {
      while (proximo < consultados.length) {
        const servico = consultados[proximo++];
        const total = await tentar(async () => resumirTotais(await ler(sessao, '/api/Solicitacao/PesquisarAcompanhamentoSolicitacoesCatalogo',
          signal, 'POST', corpoConsulta(servico.codCatalogo)), servico.codCatalogo).abertas);
        servico.osAbertas = total.ok ? total.valor : null;
      }
    }));

    const etapas = Array.isArray(detalhe.etapas) ? detalhe.etapas : [];
    return {
      fluxo,
      etapas: etapas.map((etapa) => String(etapa?.nome || `Etapa ${etapa?.codEtapa}`)),
      servicos: consultados,
      servicosOmitidos: todos.length - consultados.length,
      // Sem nenhuma fonte confiável de vínculos, "nenhum serviço" não pode ser afirmado.
      servicosVerificados: todos.length > 0 || (catalogo.ok && vinculos.ok),
      alertas: alertas.ok ? alertas.valor.length : null,
      copias: copias.ok ? copias.valor.length : null,
      inativosNaLista,
    };
  }

  return async function tratar({ req, res, url, sessao, lerJson, enviar }) {
    const rota = url.pathname.slice('/api/exclusao-fluxo'.length);
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    const estado = estadoDe(sessao);
    const conferirCliente = () => {
      if (sessao.clientId !== estado.cliente) throw new ErroActo('O cliente mudou durante a operação.', 409);
    };

    if (req.method === 'GET' && rota === '/fluxos') {
      const busca = String(url.searchParams.get('busca') || '').trim().slice(0, 100);
      const caminho = busca.length >= 3 ? rotaBusca(busca) : '/api/Fluxo/PesquisarFluxoPrimeiros';
      const fluxos = fluxosDaLista(await ler(sessao, caminho, controller.signal));
      conferirCliente();
      fluxos.forEach((fluxo) => estado.vistos.set(fluxo.codFluxo, fluxo));
      return enviar(res, 200, { fluxos });
    }

    if (req.method === 'GET' && rota === '/analise') {
      const fluxo = estado.vistos.get(Number(url.searchParams.get('codFluxo')));
      if (!fluxo) throw new ErroActo('Atualize a lista e selecione o fluxo novamente.', 409);
      estado.analisados.delete(fluxo.codFluxo);
      const inativos = [...estado.vistos.values()].filter((item) => item.ativo === false && item.codFluxo !== fluxo.codFluxo).length;
      const analise = await analisar(sessao, fluxo, inativos, controller.signal);
      conferirCliente();
      estado.analisados.add(fluxo.codFluxo);
      return enviar(res, 200, analise);
    }

    if (req.method === 'POST' && rota === '/excluir') {
      const { codFluxo, motivo } = await lerJson(req);
      const texto = typeof motivo === 'string' ? motivo.trim() : '';
      if (!Number.isSafeInteger(codFluxo) || codFluxo <= 0) throw new ErroActo('Código de fluxo inválido.', 400);
      if (texto.length < MOTIVO_MINIMO || texto.length > MOTIVO_MAXIMO) {
        throw new ErroActo(`O motivo deve ter entre ${MOTIVO_MINIMO} e ${MOTIVO_MAXIMO} caracteres.`, 400);
      }
      conferirCliente();
      const fluxo = estado.vistos.get(codFluxo);
      if (!fluxo || !estado.analisados.has(codFluxo)) throw new ErroActo('Analise o impacto deste fluxo antes de excluí-lo.', 409);
      if (estado.ocupado) throw new ErroActo('Já há uma exclusão em andamento nesta sessão.', 409);
      estado.ocupado = true;
      try {
        const antes = await localizar(sessao, fluxo);
        if (!antes) throw new ErroActo('O fluxo não existe mais no ACTO. Atualize a lista.', 409);
        conferirCliente();
        estado.analisados.delete(codFluxo);

        let mensagemActo = '';
        let erro = '';
        try {
          // Mesmo pedido da tela oficial. Sem AbortSignal: depois de enviado, o resultado precisa ser conferido.
          const resposta = await ler(sessao, '/api/Fluxo/Excluir', undefined, 'DELETE', { id: codFluxo, motivo: texto });
          mensagemActo = typeof resposta?.message === 'string' ? resposta.message : '';
        } catch (falha) {
          if (!(falha instanceof ErroActo)) throw falha;
          erro = falha.message;
        }

        const depois = await localizar(sessao, fluxo).catch(() => undefined);
        const conclusao = classificarResultado({ antes, depois, erro });
        if (depois) estado.vistos.set(codFluxo, depois);
        else if (depois === null) estado.vistos.delete(codFluxo);
        return enviar(res, 200, { codFluxo, nome: fluxo.nome, ...conclusao, mensagemActo });
      } finally {
        estado.ocupado = false;
      }
    }

    throw new ErroActo('Rota da exclusão de fluxo não encontrada.', 404);
  };
}
