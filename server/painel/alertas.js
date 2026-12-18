import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ErroActo } from '../acto.js';
import { criarArmazenamento } from '../acoesLote/armazenamento.js';
import { donoDaSessao, proximaExecucao } from '../acoesLote/rotinas.js';
import { consultarPainel, validarCatalogos } from './consulta.js';
import { criarMailer, mensagemAlerta } from './email.js';

export function inicioEtapa(os) {
  const valor = os.dataInicioEtapaAtual?.$date ?? os.dataInicioEtapaAtual;
  const iso = typeof valor === 'string' ? /^(\d{4})-(\d{2})-(\d{2})T/.exec(valor) : null;
  if (iso) {
    const data = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/i.test(valor) ? valor : `${valor}-03:00`);
    const calendario = new Date(Date.UTC(+iso[1], +iso[2] - 1, +iso[3]));
    if (Number.isFinite(data) && calendario.getUTCMonth() + 1 === +iso[2] && calendario.getUTCDate() === +iso[3]) return data;
  }
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(os.dataInicioEtapaAtualFmt || '').trim());
  if (!partes) return null;
  const [, dia, mes, ano, hora, minuto, segundo = '0'] = partes;
  // O formato sem fuso do ACTO representa o horário de Brasília.
  const instante = Date.parse(`${ano}-${mes}-${dia}T${hora}:${minuto}:${segundo.padStart(2, '0')}-03:00`);
  if (!Number.isFinite(instante) || +dia < 1 || +mes < 1 || +mes > 12 || +hora > 23 || +minuto > 59 || +segundo > 59) return null;
  const calendario = new Date(instante - 3 * 3600000);
  return calendario.getUTCDate() === +dia && calendario.getUTCMonth() + 1 === +mes ? instante : null;
}
export function osNaCondicao(alerta, linhas, agora = Date.now()) {
  const norm = v => String(v || '').trim().toLocaleUpperCase('pt-BR');
  const etapas = new Set(alerta.filtros.etapas.map(norm));
  return linhas.map(os => ({ os, inicio: inicioEtapa(os) }))
    .filter(({ os, inicio }) => inicio != null && agora - inicio >= alerta.thresholdMinutes * 60000 &&
      (!etapas.size || etapas.has(norm(os.etapa || os.etapaAtual || '(sem etapa)'))))
    .sort((a, b) => a.inicio - b.inicio);
}
export function publicarAlerta(alerta) {
  const { credenciais, owner, ...publico } = alerta;
  return { ...publico, temSenha: Boolean(credenciais?.password) };
}
export function validarAlerta(dados) {
  if (typeof dados.nome !== 'string' || !dados.nome.trim() || dados.nome.length > 120 || /[\r\n]/.test(dados.nome)) throw new ErroActo('Informe um nome de até 120 caracteres.', 400);
  const codCatalogos = validarCatalogos(dados.codCatalogos);
  if (!Array.isArray(dados.etapas) || dados.etapas.length > 100 || dados.etapas.some(e => typeof e !== 'string' || !e.trim() || e.length > 160)) throw new ErroActo('Etapas do alerta inválidas.', 400);
  if (!Number.isSafeInteger(dados.thresholdMinutes) || dados.thresholdMinutes < 1 || dados.thresholdMinutes > 525600) throw new ErroActo('O tempo limite deve ser de 1 a 525600 minutos.', 400);
  if (!Array.isArray(dados.recipients) || !dados.recipients.length || dados.recipients.length > 20 ||
      dados.recipients.some(e => typeof e !== 'string' || e.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(e))) throw new ErroActo('Informe de 1 a 20 e-mails válidos.', 400);
  if (typeof dados.ativo !== 'boolean') throw new ErroActo('Estado do alerta inválido.', 400);
  if (!Number.isSafeInteger(dados.intervalMinutes) || dados.intervalMinutes < 0 || dados.intervalMinutes > 10080 ||
      !Array.isArray(dados.times) || dados.times.length > 24 || dados.times.some(t => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) throw new ErroActo('Agendamento inválido: intervalo de 0 a 10080 minutos e horários HH:MM.', 400);
  if (!dados.intervalMinutes && !dados.times.length) throw new ErroActo('Defina um intervalo ou ao menos um horário.', 400);
  return { nome: dados.nome.trim(), filtros: { codCatalogos, etapas: [...new Set(dados.etapas.map(e => e.trim()))] },
    thresholdMinutes: dados.thresholdMinutes, recipients: [...new Set(dados.recipients)], ativo: dados.ativo,
    intervalMinutes: dados.intervalMinutes, times: [...new Set(dados.times)].sort() };
}
export function criarAlertas({ acto, armazenamento = criarArmazenamento({
  diretorio: path.join(process.env.IACTO_DADOS_DIR || 'data', 'painel'),
  chave: process.env.IACTO_PAINEL_CHAVE, nomeArquivo: 'alertas.enc', rotulo: 'alertas', variavelChave: 'IACTO_PAINEL_CHAVE',
}), mailer: opcaoMailer, log = console, tickMs = 20000 } = {}) {
  let lista = [];
  let erroInicial = null;
  let erroSmtp = null;
  let mailer = null;
  let fechado = false;
  let execucao = null;
  const tentativas = new Map();
  try { mailer = opcaoMailer === undefined ? criarMailer() : opcaoMailer; }
  catch (e) { erroSmtp = e; log.error('SMTP do painel indisponível:', e.message); }
  if (armazenamento.configurado) {
    try {
      lista = armazenamento.ler();
      for (const a of lista) {
        validarAlerta({ ...a, codCatalogos: a.filtros.codCatalogos, etapas: a.filtros.etapas });
        if (!a.owner || !a.envKey || !a.clientId || !a.credenciais?.username || !a.credenciais.password) throw new ErroActo('Arquivo de alertas em formato inválido.', 503);
      }
      const mudou = lista.some(a => a.ultimaExecucao?.status === 'rodando');
      lista = lista.map(a => a.ultimaExecucao?.status === 'rodando' ? { ...a, ultimaExecucao: { ...a.ultimaExecucao,
        status: 'interrompido', erro: 'O servidor reiniciou. Confira o recebimento antes de testar novamente; não houve reenvio automático.' } } : a);
      if (mudou) armazenamento.gravar(lista);
    } catch (e) { erroInicial = new ErroActo(e.message, 503); log.error('Alertas do painel indisponíveis:', e.message); }
  }
  function exigir() {
    if (fechado) throw new ErroActo('O painel está encerrando.', 503);
    if (erroInicial) throw erroInicial;
    if (!armazenamento.configurado) throw new ErroActo('Configure IACTO_PAINEL_CHAVE (64 dígitos hexadecimais) para salvar alertas cifrados.', 503);
  }
  function persistir(nova) { armazenamento.gravar(nova); lista = nova; }
  function buscar(owner, id) {
    exigir();
    const alerta = lista.find(a => a.owner === owner && a.id === id);
    if (!alerta) throw new ErroActo('Alerta não encontrado para este cliente e conta.', 404);
    return alerta;
  }
  function atualizar(id, campos) { persistir(lista.map(a => a.id === id ? { ...a, ...campos } : a)); }
  async function autenticar(alerta) {
    try {
      const sessao = await acto.entrar(alerta.credenciais.username, alerta.credenciais.password, alerta.envKey);
      if (!sessao.clientes.some(c => String(c.id ?? c.valor) === alerta.clientId)) throw new ErroActo('A conta do alerta não tem acesso ao cliente.', 403);
      if (!sessao.preScoped) await acto.selecionarCliente(sessao, alerta.clientId);
      if (String(sessao.clientId) !== alerta.clientId) throw new ErroActo('O ACTO não confirmou o cliente do alerta.', 403);
      return sessao;
    } catch (e) {
      if (e instanceof ErroActo && [401, 403].includes(e.status)) throw new ErroActo(`Acesso do alerta recusado: ${e.message}`, 422);
      throw e;
    }
  }
  async function salvar(sessao, dados, id) {
    exigir();
    const owner = donoDaSessao(sessao);
    const anterior = id ? buscar(owner, id) : null;
    if (id && execucao?.id === id) throw new ErroActo('Aguarde a execução terminar antes de editar.', 409);
    const campos = validarAlerta(dados);
    const username = typeof dados.actoUsuario === 'string' ? dados.actoUsuario.trim() : '';
    const senha = dados.actoSenha;
    if (!username || username.length > 120 || (senha != null && typeof senha !== 'string') ||
        (!senha && anterior?.credenciais.username !== username)) throw new ErroActo('Informe usuário e senha ACTO do alerta.', 400);
    const password = senha || anterior?.credenciais.password;
    if (!password || password.length > 1000) throw new ErroActo('Senha ACTO do alerta inválida.', 400);
    const agora = Date.now();
    for (const [chave, t] of tentativas) if (t.ate <= agora) tentativas.delete(chave);
    const tentativa = tentativas.get(owner) || { quantidade: 0, ate: agora + 15 * 60000 };
    if (tentativa.quantidade >= 10) throw new ErroActo('Muitas tentativas de acesso de alerta. Aguarde 15 minutos.', 429);
    tentativas.set(owner, { ...tentativa, quantidade: tentativa.quantidade + 1 });
    const alerta = { ...campos, id: anterior?.id || randomUUID(), owner, envKey: sessao.ambiente,
      clientId: String(sessao.clientId), clienteNome: sessao.clientes.find(c => String(c.id ?? c.valor) === String(sessao.clientId))?.chave || String(sessao.clientId),
      actoUsuario: username, credenciais: { username, password }, criadaEm: anterior?.criadaEm || new Date().toISOString(),
      ultimaExecucao: anterior?.ultimaExecucao || null };
    await autenticar(alerta);
    exigir();
    tentativas.delete(owner);
    if (anterior && (buscar(owner, id) !== anterior || execucao?.id === id)) throw new ErroActo('O alerta mudou durante a edição. Recarregue.', 409);
    if (!anterior && (lista.length >= 200 || lista.filter(a => a.owner === owner).length >= 25)) throw new ErroActo('Limite de alertas atingido.', 429);
    alerta.proximaExecucao = alerta.ativo ? proximaExecucao(alerta) : null;
    persistir(anterior ? lista.map(a => a.id === id ? alerta : a) : [...lista, alerta]);
    return publicarAlerta(alerta);
  }
  async function executar(owner, id, agora = Date.now()) {
    const alerta = buscar(owner, id);
    if (execucao) throw new ErroActo('Já existe um alerta em execução. Aguarde para evitar consultas e e-mails duplicados.', 409);
    if (erroSmtp) throw erroSmtp;
    if (!mailer) throw new ErroActo('SMTP não configurado. Nenhum e-mail foi enviado.', 503);
    const controller = new AbortController();
    execucao = { id, controller };
    try {
      // Consome o horário antes da leitura/envio; reinícios não repetem automaticamente este disparo.
      atualizar(id, { proximaExecucao: alerta.ativo ? proximaExecucao(alerta, agora) : null,
        ultimaExecucao: { status: 'rodando', quando: new Date(agora).toISOString() } });
      const sessao = await autenticar(alerta);
      const linhas = [];
      const codigos = alerta.filtros.codCatalogos;
      for (let i = 0; i < codigos.length; i += 3) {
        controller.signal.throwIfAborted();
        const dados = await consultarPainel(acto, sessao, codigos.slice(i, i + 3), codigos, controller.signal);
        if (dados.parcial) throw new ErroActo('Consulta incompleta: um lote ultrapassou o limite do ACTO. Nenhum e-mail foi enviado.');
        linhas.push(...dados.solicitacoes);
      }
      controller.signal.throwIfAborted();
      const itens = osNaCondicao(alerta, linhas);
      const semData = linhas.filter(os => inicioEtapa(os) == null).length;
      let emailEnviado = false;
      if (itens.length) {
        const resultado = await mailer.enviar(mensagemAlerta(alerta, itens));
        if (!Array.isArray(resultado?.accepted) || resultado.accepted.length !== alerta.recipients.length || resultado.rejected?.length) {
          throw new ErroActo('O SMTP não confirmou todos os destinatários. Pode ter havido entrega parcial; confira antes de repetir.', 502);
        }
        emailEnviado = true;
      }
      const resultado = { status: 'concluido', quando: new Date().toISOString(), analisadas: linhas.length, total: itens.length,
        semData, emailEnviado, aviso: semData ? `${semData} OS(s) sem início de etapa válido não puderam ser avaliadas.` : '' };
      atualizar(id, { ultimaExecucao: resultado });
      return resultado;
    } catch (e) {
      atualizar(id, { ultimaExecucao: { status: controller.signal.aborted ? 'interrompido' : 'erro',
        quando: new Date().toISOString(), erro: e instanceof ErroActo ? e.message :
          'Falha na leitura ou envio do e-mail. Pode ter havido entrega; confira antes de repetir.' } });
      if (!(e instanceof ErroActo) && !controller.signal.aborted) log.error(`Falha no alerta ${id}:`, e.message);
      throw e instanceof ErroActo ? e : new ErroActo('Falha no alerta. Confira a última execução e o recebimento antes de repetir.', 502);
    } finally { execucao = null; }
  }
  function definirAtivo(owner, id, ativo) {
    const alerta = buscar(owner, id);
    if (typeof ativo !== 'boolean') throw new ErroActo('Estado do alerta inválido.', 400);
    if (execucao?.id === id) throw new ErroActo('Aguarde o alerta terminar.', 409);
    atualizar(id, { ativo, proximaExecucao: ativo ? proximaExecucao(alerta) : null });
    return publicarAlerta(buscar(owner, id));
  }
  function excluir(owner, id) {
    const alerta = buscar(owner, id);
    if (execucao?.id === id) throw new ErroActo('Aguarde o alerta terminar antes de excluir.', 409);
    persistir(lista.filter(a => a !== alerta));
  }
  function tick(agora = Date.now()) {
    if (fechado || execucao || erroInicial || !armazenamento.configurado || !mailer || erroSmtp) return;
    const alerta = lista.find(a => a.ativo && a.proximaExecucao && Date.parse(a.proximaExecucao) <= agora);
    if (!alerta) return;
    try {
      if (agora - Date.parse(alerta.proximaExecucao) > 2 * 3600000) {
        atualizar(alerta.id, { proximaExecucao: proximaExecucao(alerta, agora),
          ultimaExecucao: { status: 'nao-executado', quando: new Date(agora).toISOString(), erro: 'Horário vencido há mais de duas horas. Nenhum e-mail foi enviado.' } });
      } else executar(alerta.owner, alerta.id, agora).catch(e => log.error(`Alerta agendado ${alerta.id}:`, e.message));
    } catch (e) { log.error('Não foi possível atualizar o agendamento do painel:', e.message); }
  }
  const timer = armazenamento.configurado && !erroInicial ? setInterval(tick, tickMs) : null;
  timer?.unref();
  return { salvar, executar, definirAtivo, excluir, tick,
    listar: owner => ({ configurado: armazenamento.configurado && !erroInicial, smtpConfigurado: Boolean(mailer) && !erroSmtp,
      aviso: erroInicial?.message || (!armazenamento.configurado ? 'Configure IACTO_PAINEL_CHAVE no servidor para habilitar alertas cifrados.' :
        erroSmtp?.message || (!mailer ? 'Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS e SMTP_FROM para enviar e-mails.' : '')),
      alertas: erroInicial ? [] : lista.filter(a => a.owner === owner).map(publicarAlerta) }),
    fechar: () => { fechado = true; clearInterval(timer); execucao?.controller.abort(); mailer?.fechar?.(); } };
}
