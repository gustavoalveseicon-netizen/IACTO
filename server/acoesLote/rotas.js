import { createHash } from 'node:crypto';
import { ErroActo } from '../acto.js';
import { criarArmazenamento } from './armazenamento.js';
import { criarFila, encerrado, publicarTrabalho } from './fila.js';
import { criarOperacoes, codigoUsuario, identificadorValido, chaveItem, validarFiltros, validarItens, validarMotivo } from './operacoes.js';
import { criarRotinas, donoDaSessao, operadorDaSessao } from './rotinas.js';

export function criarAcoesLote({ acto, obterSessao, armazenamento = criarArmazenamento(), delayMs, log, tickMs } = {}) {
  const operacoes = criarOperacoes(acto);
  const fila = criarFila({ operacoes, delayMs, log });
  const rotinas = criarRotinas({ acto, operacoes, fila, armazenamento, log, tickMs });
  const envios = new WeakMap();
  function sessaoVigente(token, escopo) {
    const atual = obterSessao(token);
    if (!atual || atual.expira <= Date.now()) throw new ErroActo('Sessão expirada. Os itens não executados não serão reenviados automaticamente.', 401);
    if (donoDaSessao(atual) !== escopo) throw new ErroActo('O cliente foi trocado durante a execução. Confira o resultado e volte ao cliente original.', 409);
    // O token escopado é copiado: trocar o cliente não altera uma OS já em processamento.
    return { ...atual };
  }
  async function tratar({ req, res, url, token, sessao, lerJson, enviar }) {
    const base = '/api/acoes-lote';
    if (!url.pathname.startsWith(`${base}/`)) return false;
    if (!sessao.clientId) throw new ErroActo('Selecione o cliente ACTO antes de usar Ações em Lote.', 400);
    const owner = donoDaSessao(sessao);
    const caminho = url.pathname.slice(base.length);
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableEnded) controller.abort(); });
    const responder = dados => { enviar(res, 200, dados); return true; };
    if (req.method === 'GET' && caminho === '/servicos') return responder({ servicos: await operacoes.servicos({ ...sessao }, controller.signal) });
    if (req.method === 'POST' && caminho === '/consultar') {
      const dados = validarFiltros(await lerJson(req));
      return responder(await operacoes.consultar({ ...sessao }, dados, controller.signal));
    }
    if (req.method === 'POST' && ['/assumir-avancar', '/cancelar'].includes(caminho)) {
      const dados = await lerJson(req, 131072);
      const itens = validarItens(dados.itens);
      const tipo = caminho.slice(1);
      const motivo = tipo === 'cancelar' ? validarMotivo(dados.motivo) : '';
      if (tipo === 'assumir-avancar') codigoUsuario(sessao);
      if (typeof dados.envioId !== 'string' || !/^[a-f0-9-]{36}$/i.test(dados.envioId)) throw new ErroActo('Identificador do envio inválido.', 400);
      const registros = envios.get(sessao) || new Map();
      const assinatura = createHash('sha256').update(JSON.stringify([owner, tipo, motivo, itens])).digest('hex');
      const anterior = registros.get(dados.envioId);
      if (anterior) {
        if (anterior.assinatura !== assinatura) throw new ErroActo('Este identificador já pertence a outro envio.', 409);
        const lista = fila.listar(owner);
        const trabalhos = anterior.ids.map(id => lista.find(t => t.id === id));
        if (trabalhos.some(t => !t)) throw new ErroActo('Este envio já foi aceito, mas saiu do histórico. Confira as OSs no ACTO; ele não será repetido.', 409);
        return responder({ enfileirado: true, trabalhos: trabalhos.map(t => publicarTrabalho(t)) });
      }
      if (registros.size >= 500) throw new ErroActo('Limite de envios da sessão atingido. Entre novamente após concluir a fila.', 429);
      const ativos = fila.listar(owner).filter(t => !encerrado(t));
      if (itens.some(item => ativos.some(t => t.itens.some(i => chaveItem(i) === chaveItem(item))))) {
        throw new ErroActo('Uma das OSs já está na fila. Aguarde o resultado antes de enviar novamente.', 409);
      }
      const trabalhos = fila.enfileirar({ owner, operador: operadorDaSessao(sessao), itens, tipo, motivo,
        rotulo: tipo === 'cancelar' ? 'Cancelamento' : 'Assumir e avançar',
        obterSessao: async () => sessaoVigente(token, owner) });
      registros.set(dados.envioId, { assinatura, ids: trabalhos.map(t => t.id) });
      envios.set(sessao, registros);
      return responder({ enfileirado: true, trabalhos: trabalhos.map(t => publicarTrabalho(t)) });
    }
    if (req.method === 'GET' && caminho === '/trabalhos') {
      return responder({ trabalhos: fila.listar(owner).map(t => publicarTrabalho(t)), ativos: fila.ativos(owner), maxItensPorLote: 100, maxItensPorEnvio: 1000 });
    }
    const trabalho = /^\/trabalhos\/([a-f0-9-]+)(\/cancelar)?$/i.exec(caminho);
    if (trabalho && req.method === 'GET' && !trabalho[2]) return responder(publicarTrabalho(fila.buscar(owner, trabalho[1]), true));
    if (trabalho && req.method === 'POST' && trabalho[2]) return responder(publicarTrabalho(rotinas.retirarTrabalho(owner, trabalho[1])));
    if (req.method === 'GET' && caminho === '/rotinas') return responder(rotinas.listar(owner));
    if (req.method === 'POST' && caminho === '/rotinas') return responder(await rotinas.salvar(sessao, await lerJson(req)));
    const rotina = /^\/rotinas\/([a-f0-9-]+)(\/executar-agora|\/ativo)?$/i.exec(caminho);
    if (rotina && req.method === 'PUT' && !rotina[2]) return responder(await rotinas.salvar(sessao, await lerJson(req), rotina[1]));
    if (rotina && req.method === 'DELETE' && !rotina[2]) {
      rotinas.excluir(owner, rotina[1]);
      return responder({ ok: true });
    }
    if (rotina && req.method === 'POST' && rotina[2] === '/ativo') return responder(rotinas.definirAtiva(owner, rotina[1], (await lerJson(req)).ativo));
    if (rotina && req.method === 'POST' && rotina[2] === '/executar-agora') {
      return responder({ enfileirado: true, trabalhos: rotinas.executar(owner, rotina[1]).map(t => publicarTrabalho(t)) });
    }
    if (req.method === 'POST' && caminho === '/resolver-pendente') {
      const dados = await lerJson(req);
      if (!identificadorValido(dados.seqFluxo) || !identificadorValido(dados.codCatalogo) || !identificadorValido(dados.codAcao)) {
        throw new ErroActo('OS ou ação inválida.', 400);
      }
      let pendentes;
      let obter;
      let aoTerminar;
      if (dados.trabalhoId) {
        const origem = fila.buscar(owner, dados.trabalhoId);
        if (!encerrado(origem)) throw new ErroActo('Aguarde o lote terminar antes de resolver uma pendência.', 409);
        pendentes = origem.resultado.pendentes;
        if (origem.rotinaId) {
          const rotina = rotinas.buscar(owner, origem.rotinaId);
          if (rotina.actoUsuario !== origem.contaRotina) throw new ErroActo('A conta da rotina foi alterada. Confira a pendência no ACTO.', 409);
          obter = async () => rotinas.autenticar(rotina, rotina.credenciais);
          aoTerminar = async () => {
            const atual = rotinas.buscar(owner, origem.rotinaId);
            if (atual.ultimaExecucao?.id === origem.id) rotinas.atualizar(atual.id, { ultimoResultado: { ...atual.ultimoResultado, ...origem.resultado } });
          };
        } else obter = async () => sessaoVigente(token, owner);
      } else if (dados.rotinaId) {
        const origem = rotinas.buscar(owner, dados.rotinaId);
        pendentes = origem.ultimoResultado?.pendentes || [];
        if (origem.ultimoResultado?.usuario !== origem.actoUsuario) throw new ErroActo('A conta da rotina foi alterada. Confira a pendência no ACTO.', 409);
        obter = async () => rotinas.autenticar(origem, origem.credenciais);
        aoTerminar = async () => { rotinas.atualizar(origem.id, { ultimoResultado: origem.ultimoResultado }); };
      } else throw new ErroActo('Informe o trabalho ou a rotina de origem.', 400);
      const pendente = pendentes.find(p => chaveItem(p) === chaveItem(dados));
      if (!pendente || pendente.estado !== 'pendente' || !pendente.opcoes.some(a => a.codAcao === String(dados.codAcao))) {
        throw new ErroActo('Pendência ou ação indisponível. Atualize o resultado.', 409);
      }
      pendente.estado = 'resolvendo';
      try {
        const trabalhos = fila.enfileirar({ owner, operador: operadorDaSessao(sessao), itens: [{ seqFluxo: String(dados.seqFluxo), codCatalogo: String(dados.codCatalogo) }],
          tipo: 'resolver', pendente, codAcao: String(dados.codAcao), rotulo: `Resolver OS ${dados.seqFluxo}`, obterSessao: obter, aoTerminar });
        return responder({ enfileirado: true, trabalhos: trabalhos.map(t => publicarTrabalho(t)) });
      } catch (erro) {
        pendente.estado = 'pendente';
        throw erro;
      }
    }
    throw new ErroActo('Rota de Ações em Lote não encontrada.', 404);
  }
  return { tratar, fila, rotinas, fechar: () => { rotinas.fechar(); fila.fechar(); } };
}
