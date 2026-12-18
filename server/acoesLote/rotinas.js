import { randomUUID } from 'node:crypto';
import { ErroActo } from '../acto.js';
import { codigoUsuario, validarFiltros, validarMotivo } from './operacoes.js';

export const donoDaSessao = sessao => JSON.stringify([sessao.ambiente, sessao.username, String(sessao.clientId)]);
export const operadorDaSessao = sessao => JSON.stringify([sessao.ambiente, sessao.username]);
const ativa = r => ['na-fila', 'rodando'].includes(r.ultimaExecucao?.status);
export function publicarRotina(r) {
  const { credenciais, owner, operador, ...publica } = r;
  return { ...publica, temSenha: Boolean(credenciais?.password) };
}

export function proximaExecucao(rotina, agora = Date.now()) {
  const candidatos = [];
  if (rotina.intervalMinutes) candidatos.push(agora + rotina.intervalMinutes * 60000);
  const diaBrasilia = new Date(agora - 3 * 3600000).toISOString().slice(0, 10);
  for (let dia = 0; dia < 2; dia++) {
    const data = new Date(Date.parse(`${diaBrasilia}T00:00:00Z`) + dia * 86400000).toISOString().slice(0, 10);
    for (const hora of rotina.times) {
      const instante = Date.parse(`${data}T${hora}:00-03:00`);
      if (instante > agora) candidatos.push(instante);
    }
  }
  return candidatos.length ? new Date(Math.min(...candidatos)).toISOString() : null;
}

export function criarRotinas({ acto, operacoes, fila, armazenamento, log = console, tickMs = 30000 }) {
  let rotinas = [];
  let erroInicial = null;
  const tentativas = new Map();
  if (armazenamento.configurado) {
    try {
      rotinas = armazenamento.ler();
      let mudou = false;
      for (const rotina of rotinas) if (ativa(rotina)) {
        rotina.ultimaExecucao = { ...rotina.ultimaExecucao, status: 'interrompido',
          erro: 'O servidor reiniciou durante a execução. Confira as OSs no ACTO; não houve retomada automática.' };
        mudou = true;
      }
      if (mudou) armazenamento.gravar(rotinas);
    } catch (erro) {
      erroInicial = erro;
      log.error('Rotinas de Ações em Lote indisponíveis:', erro.message);
    }
  }
  function exigir() {
    if (erroInicial) throw erroInicial;
    if (!armazenamento.configurado) throw new ErroActo('Configure IACTO_LOTE_CHAVE no servidor para habilitar as rotinas cifradas.', 503);
  }
  function persistir(lista) {
    armazenamento.gravar(lista);
    rotinas = lista;
  }
  function buscar(owner, id) {
    exigir();
    const rotina = rotinas.find(r => r.owner === owner && r.id === id);
    if (!rotina) throw new ErroActo('Rotina não encontrada.', 404);
    return rotina;
  }
  function atualizar(id, campos) {
    const lista = rotinas.map(r => r.id === id ? { ...r, ...campos } : r);
    persistir(lista);
    return lista.find(r => r.id === id);
  }
  async function autenticar(rotina, credenciais) {
    const sessao = await acto.entrar(credenciais.username, credenciais.password, rotina.envKey);
    const permitido = sessao.clientes.some(c => String(c.id ?? c.valor) === rotina.clientId);
    if (!permitido) throw new ErroActo('A conta da rotina não possui acesso ao cliente selecionado.', 403);
    if (!sessao.preScoped) await acto.selecionarCliente(sessao, rotina.clientId);
    if (String(sessao.clientId) !== rotina.clientId) throw new ErroActo('O ACTO não confirmou o cliente da rotina.', 403);
    if (rotina.acao === 'assumir-avancar') codigoUsuario(sessao);
    return sessao;
  }
  async function salvar(sessao, dados, id) {
    exigir();
    const owner = donoDaSessao(sessao);
    const anterior = id ? buscar(owner, id) : null;
    if (anterior && ativa(anterior)) throw new ErroActo('Aguarde a execução da rotina terminar antes de editar.', 409);
    if (!anterior && (rotinas.filter(r => r.owner === owner).length >= 25 || rotinas.length >= 200)) throw new ErroActo('Limite de rotinas atingido.', 429);
    if (typeof dados.nome !== 'string' || !dados.nome.trim() || dados.nome.length > 120) throw new ErroActo('Informe um nome com até 120 caracteres.', 400);
    if (!['assumir-avancar', 'cancelar'].includes(dados.acao)) throw new ErroActo('Ação da rotina inválida.', 400);
    if (typeof dados.ativo !== 'boolean') throw new ErroActo('Estado da rotina inválido.', 400);
    if (!Number.isSafeInteger(dados.intervalMinutes) || dados.intervalMinutes < 0 || dados.intervalMinutes > 10080) throw new ErroActo('Informe um intervalo de 0 a 10080 minutos.', 400);
    if (!Array.isArray(dados.times) || dados.times.length > 24 || dados.times.some(h => typeof h !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h))) {
      throw new ErroActo('Informe horários válidos em HH:MM, no horário de Brasília.', 400);
    }
    if (!dados.intervalMinutes && !dados.times.length) throw new ErroActo('Defina um intervalo ou ao menos um horário.', 400);
    const username = typeof dados.actoUsuario === 'string' ? dados.actoUsuario.trim() : '';
    if (!username || username.length > 120 || (dados.actoSenha != null && typeof dados.actoSenha !== 'string')) throw new ErroActo('Usuário ou senha da rotina inválidos.', 400);
    if (anterior && username !== anterior.credenciais.username && !dados.actoSenha) throw new ErroActo('Informe a senha da nova conta ACTO.', 400);
    const password = dados.actoSenha || anterior?.credenciais.password;
    if (!password || password.length > 1000) throw new ErroActo('Informe a senha ACTO da rotina.', 400);
    const rotina = { id: anterior?.id || randomUUID(), owner, operador: operadorDaSessao(sessao), nome: dados.nome.trim(), filtros: validarFiltros(dados.filtros || {}),
      acao: dados.acao, motivo: dados.acao === 'cancelar' ? validarMotivo(dados.motivo) : '',
      ativo: dados.ativo, intervalMinutes: dados.intervalMinutes, times: [...new Set(dados.times)].sort(),
      envKey: sessao.ambiente, clientId: String(sessao.clientId), actoUsuario: username,
      credenciais: { username, password }, criadaEm: anterior?.criadaEm || new Date().toISOString(),
      ultimaExecucao: anterior?.ultimaExecucao || null, ultimoResultado: anterior?.ultimoResultado || null };
    const agora = Date.now();
    for (const [chave, registro] of tentativas) if (registro.ate <= agora) tentativas.delete(chave);
    const tentativa = tentativas.get(owner) || { quantidade: 0, ate: agora + 15 * 60000 };
    if (tentativa.quantidade >= 10) throw new ErroActo('Muitas tentativas de login de rotina. Aguarde 15 minutos.', 429);
    tentativa.quantidade++;
    tentativas.set(owner, tentativa);
    try { await autenticar(rotina, rotina.credenciais); }
    catch (erro) {
      if (erro instanceof ErroActo && [401, 403].includes(erro.status)) throw new ErroActo(`Credenciais da rotina recusadas: ${erro.message}`, 422);
      throw erro;
    }
    tentativas.delete(owner);
    if (anterior && buscar(owner, id) !== anterior) throw new ErroActo('A rotina mudou durante a edição. Recarregue e tente novamente.', 409);
    rotina.proximaExecucao = rotina.ativo ? proximaExecucao(rotina) : null;
    persistir(anterior ? rotinas.map(r => r.id === id ? rotina : r) : [...rotinas, rotina]);
    return publicarRotina(rotina);
  }

  function executar(owner, id, agendada = false, agora = Date.now()) {
    const rotina = buscar(owner, id);
    if (ativa(rotina)) throw new ErroActo('Esta rotina já tem uma execução em andamento.', 409);
    let sessao;
    const criados = fila.enfileirar({ owner, operador: rotina.operador, itens: [], tipo: rotina.acao, motivo: rotina.motivo, rotinaId: id, contaRotina: rotina.actoUsuario, rotulo: `Rotina: ${rotina.nome}`,
      obterSessao: async () => sessao,
      aoIniciar: async trabalho => {
        const atual = buscar(owner, id);
        if (agendada && (!atual.ativo || Date.now() - Date.parse(trabalho.criadoEm) > 2 * 3600000)) {
          throw new ErroActo('Execução agendada retirada: rotina desativada ou atrasada mais de duas horas.', 409);
        }
        atualizar(id, { ultimaExecucao: { id: trabalho.id, status: 'rodando', quando: trabalho.iniciadoEm } });
      },
      preparar: async trabalho => {
        sessao = await autenticar(rotina, rotina.credenciais);
        const consulta = await operacoes.consultar(sessao, rotina.filtros);
        trabalho.truncado = consulta.truncado || consulta.mudou || consulta.linhas.length > 200;
        trabalho.itens = consulta.linhas.slice(0, 200).map(l => ({ seqFluxo: String(l.seqFluxo), codCatalogo: String(l.codCatalogo) }));
        trabalho.total = trabalho.itens.length;
      },
      aoTerminar: async trabalho => {
        atualizar(id, { ultimaExecucao: { id: trabalho.id, status: trabalho.status, quando: trabalho.concluidoEm, erro: trabalho.erro },
          ultimoResultado: { ...trabalho.resultado, usuario: rotina.actoUsuario, total: trabalho.total, feito: trabalho.feito, truncado: trabalho.truncado || false } });
      },
    });
    try {
      // Consome o horário antes de o worker iniciar, inclusive para sobreviver a um reinício.
      atualizar(id, { ultimaExecucao: { id: criados[0].id, status: 'na-fila', quando: criados[0].criadoEm },
        proximaExecucao: rotina.ativo ? proximaExecucao(rotina, agora) : null });
    } catch (erro) {
      fila.cancelar(owner, criados[0].id);
      throw erro;
    }
    return criados;
  }
  function definirAtiva(owner, id, valor) {
    if (typeof valor !== 'boolean') throw new ErroActo('Estado da rotina inválido.', 400);
    const rotina = buscar(owner, id);
    if (ativa(rotina)) throw new ErroActo('Aguarde a execução terminar ou retire o trabalho da fila antes de alterar a rotina.', 409);
    return publicarRotina(atualizar(id, { ativo: valor, proximaExecucao: valor ? proximaExecucao(rotina) : null }));
  }
  function excluir(owner, id) {
    const rotina = buscar(owner, id);
    if (ativa(rotina)) throw new ErroActo('Aguarde a execução terminar antes de excluir.', 409);
    persistir(rotinas.filter(r => r !== rotina));
  }
  function retirarTrabalho(owner, id) {
    const trabalho = fila.cancelar(owner, id);
    if (trabalho.rotinaId) atualizar(trabalho.rotinaId, { ultimaExecucao: { id, status: 'cancelado', quando: trabalho.concluidoEm } });
    return trabalho;
  }
  function tick(agora = Date.now()) {
    if (erroInicial || !armazenamento.configurado) return;
    for (const rotina of rotinas.slice()) {
      if (!rotina.ativo || ativa(rotina) || !rotina.proximaExecucao || Date.parse(rotina.proximaExecucao) > agora) continue;
      try {
        if (agora - Date.parse(rotina.proximaExecucao) > 2 * 3600000) {
          atualizar(rotina.id, { proximaExecucao: proximaExecucao(rotina, agora),
            ultimaExecucao: { status: 'nao-executado', quando: new Date(agora).toISOString(), erro: 'Horário vencido há mais de duas horas. Execute manualmente se ainda fizer sentido.' } });
          log.warn(`Rotina ${rotina.id}: horário expirado; nenhuma escrita executada.`);
        } else executar(rotina.owner, rotina.id, true, agora);
      } catch (erro) { log.error(`Rotina ${rotina.id}: ${erro.message}`); }
    }
  }
  const timer = armazenamento.configurado && !erroInicial ? setInterval(tick, tickMs) : null;
  timer?.unref();
  return { salvar, executar, definirAtiva, excluir, retirarTrabalho, buscar, autenticar, atualizar, tick,
    listar: owner => ({ configurado: armazenamento.configurado && !erroInicial,
      aviso: erroInicial?.message || (!armazenamento.configurado ? 'Rotinas indisponíveis: configure IACTO_LOTE_CHAVE no servidor.' : ''),
      rotinas: rotinas.filter(r => r.owner === owner).map(publicarRotina) }),
    fechar: () => clearInterval(timer) };
}
