import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarApp } from '../server/app.js';
import { criarActo, ErroActo } from '../server/acto.js';
import { criarArmazenamento } from '../server/acoesLote/armazenamento.js';
import { donoDaSessao } from '../server/acoesLote/rotinas.js';
import { corpoPainel, extrairPainel, consultarPainel } from '../server/painel/consulta.js';
import { criarAlertas, inicioEtapa, osNaCondicao, validarAlerta } from '../server/painel/alertas.js';
import { mensagemAlerta } from '../server/painel/email.js';
import { carregarSolicitacoes } from '../src/features/Modulos/solicitacoes/painel-acompanhamento/services/painelService.js';
import { agruparServicos, descobrirColunas, diasEmAberto, filtrarResultados, filtrarTexto, gerarCsvPainel, linkOs, resumirGraficos } from '../src/features/Modulos/solicitacoes/painel-acompanhamento/lib/resultados.js';

const log = { error() {} };
const sessao = () => ({ username: 'operador', ambiente: 'acto', clientId: '8', clientes: [{ id: 8, chave: 'Cliente' }, { id: 9, chave: 'Outro' }] });
const dadosAlerta = () => ({ nome: 'OSs paradas', codCatalogos: [7], etapas: ['Análise'], thresholdMinutes: 60,
  recipients: ['destinatario@example.com'], ativo: true, intervalMinutes: 15, times: ['08:00'],
  actoUsuario: 'conta-alerta', actoSenha: 'senha-ficticia' });
const osTeste = (dados = {}) => ({ seqFluxo: 10, codCatalogo: 7, servico: 'Serviço', solicitante: 'Pessoa', etapa: 'Análise',
  dataSolicitacao: { $date: '2026-12-15T12:00:00Z' }, dataInicioEtapaAtual: { $date: '2026-12-16T12:00:00Z' }, ...dados });
function actoTeste(opcoes = {}) {
  const chamadas = [];
  return { chamadas, async entrar(username, password, ambiente) {
    if (password === 'recusada') throw new ErroActo('Credencial recusada.', 401);
    return { ...sessao(), username, ambiente, clientId: null, preScoped: false };
  }, async selecionarCliente(s, codigo) { s.clientId = String(codigo); },
  async consultar(s, caminho, method, body, signal) {
    signal?.throwIfAborted(); chamadas.push({ clientId: s.clientId, caminho, method, body });
    if (opcoes.consultar) return opcoes.consultar(s, caminho, method, body, signal);
    if (caminho.includes('ObterCatalogoServico')) return { result: true, data: [{ catalogo: 7, nome: 'Serviço' }, { codCatalogo: 8, nome: 'Outro' }] };
    return { result: true, data: { solicitacoes: [osTeste()], totalRegistros: opcoes.parcial ? 20 : 1,
      colunas: [{ col: '900~100', tit: 'Número de processo:' }] } };
  } };
}
function cofre(t) {
  const diretorio = mkdtempSync(path.join(os.tmpdir(), 'iacto-painel-'));
  t.after(() => rmSync(diretorio, { recursive: true, force: true }));
  return { diretorio, ...criarArmazenamento({ diretorio, chave: 'ab'.repeat(32), nomeArquivo: 'alertas.enc',
    rotulo: 'alertas', variavelChave: 'IACTO_PAINEL_CHAVE' }) };
}
function engine(t, opcoes = {}) {
  const armazenamento = opcoes.armazenamento || cofre(t);
  const enviados = [];
  const mailer = opcoes.mailer === undefined ? { async enviar(m) { enviados.push(m); return { accepted: ['destinatario@example.com'], rejected: [] }; } } : opcoes.mailer;
  const alertas = criarAlertas({ acto: opcoes.acto || actoTeste(), armazenamento, mailer, log });
  t.after(alertas.fechar);
  return { alertas, armazenamento, enviados };
}
test('consulta usa o contrato original: várias seleções, lote de três e OSs abertas', async () => {
  const acto = actoTeste();
  const dados = await consultarPainel(acto, sessao(), [7, 8], [7, 8, 9]);
  assert.deepEqual(acto.chamadas[0].body, { seqFluxo: 0, codStatus: -1, atrasado: false, todasAtividades: 1, catalogoAtivo: 1,
    router: 'root.operacao.acompanhamento', solicitacoesTerceiros: 0, CodCatalogos: [7, 8], CodCatalogosTodos: [7, 8, 9],
    filtroEtapas: [], tamanhoPagina: 9999, paginaAtual: 0, campoFiltro: [{ campo: '', col: '' }], Id: 0 });
  assert.equal(dados.colunas[0].tit, 'Número de processo');
  assert.equal(dados.solicitacoes[0].servico, 'Serviço');
  assert.throws(() => corpoPainel([7, 8, 9, 10], [7, 8, 9, 10]), /1 a 3/);
  assert.throws(() => corpoPainel([7], [8]), /fora da seleção/);
  assert.throws(() => corpoPainel([], []), /serviços/);
});
test('resposta inválida não vira consulta vazia; cortes e segredos são tratados explicitamente', () => {
  assert.throws(() => extrairPainel({ result: false, data: [] }), /não confirmou/);
  assert.throws(() => extrairPainel({ result: true, data: {} }), /lista/);
  assert.throws(() => extrairPainel({ result: true, data: { solicitacoes: [{}] } }), /identificação/);
  assert.throws(() => extrairPainel({ result: true, data: { solicitacoes: [], totalRegistros: 'abc' } }), /total/);
  const dados = extrairPainel({ result: true, data: { totalRegistros: 20, solicitacoes: [
    osTeste({ senha: 'nao-expor', access_token: 'nao-expor', extra: { password: 'nao-expor', nome: 'permitido' } }),
  ] } });
  assert.equal(dados.parcial, true);
  assert.equal(dados.solicitacoes[0].extra.nome, 'permitido');
  assert.equal(JSON.stringify(dados).includes('nao-expor'), false);
  assert.equal(extrairPainel({ result: true, data: [] }).solicitacoes.length, 0);
  assert.equal(extrairPainel({ result: true, data: Array.from({ length: 9999 }, (_, i) => ({ seqFluxo: i + 1 })) }).parcial, true);
});
test('trocar cliente não muda uma leitura de painel que já começou', async () => {
  let liberar;
  const espera = new Promise(resolve => { liberar = resolve; });
  const original = sessao();
  let clienteLido;
  const pendente = consultarPainel({ async consultar(s) {
    await espera; clienteLido = s.clientId; return { result: true, data: [] };
  } }, original, [7], [7]);
  original.clientId = '9'; liberar(); await pendente;
  assert.equal(clienteLido, '8');
});
test('painel renova bearer recusado uma única vez e compartilha a renovação entre lotes', async () => {
  const s = { ...sessao(), bearerToken: 'velho-ficticio', refreshToken: 'renovavel-ficticio' };
  let renovacoes = 0;
  const tokens = [];
  const acto = {
    async selecionarCliente(contexto) {
      renovacoes++; await new Promise(resolve => setTimeout(resolve, 5)); contexto.bearerToken = 'novo-ficticio';
    },
    async consultar(contexto) {
      tokens.push(contexto.bearerToken);
      if (contexto.bearerToken === 'velho-ficticio') throw new ErroActo('Sessão recusada.', 401);
      return { result: true, data: [] };
    },
  };
  await Promise.all([consultarPainel(acto, s, [7], [7, 8]), consultarPainel(acto, s, [8], [7, 8])]);
  assert.equal(renovacoes, 1); assert.deepEqual(tokens, ['velho-ficticio', 'velho-ficticio', 'novo-ficticio', 'novo-ficticio']);
  assert.equal(s.bearerToken, 'novo-ficticio');
  let chamadas = 0;
  await assert.rejects(consultarPainel({ ...acto, async consultar() { chamadas++; throw new ErroActo('Recusada.', 401); } }, s, [7], [7]), e => e.status === 401);
  assert.equal(chamadas, 2);
});
test('renovação do painel reconhece 401 sem JSON e o Message de autorização do ACTO', async () => {
  for (const status of [401, 400]) {
    const s = { ...sessao(), codUsuario: '42', bearerToken: 'velho-ficticio', refreshToken: 'renovavel-ficticio' };
    let renovou = 0, leituras = 0;
    const acto = criarActo(async (url, opcoes) => {
      if (url.includes('/token')) { renovou++; return Response.json({ access_token: 'novo-ficticio' }); }
      leituras++;
      if (opcoes.headers.Authorization === 'Bearer velho-ficticio') return status === 401 ?
        new Response('Authorization has been denied', { status }) :
        Response.json({ Message: 'Authorization has been denied for this request.' }, { status });
      return Response.json({ result: true, data: [] });
    });
    const dados = await consultarPainel(acto, s, [7], [7]);
    assert.equal(dados.solicitacoes.length, 0); assert.equal(renovou, 1); assert.equal(leituras, 2);
    assert.equal(s.bearerToken, 'novo-ficticio');
  }
});
test('cliente consulta lotes com concorrência máxima dois, preserva seleção completa e sinaliza falhas', async () => {
  let ativas = 0, maximo = 0;
  const corpos = [];
  const codigos = Array.from({ length: 10 }, (_, i) => i + 1);
  const resultado = await carregarSolicitacoes({}, codigos, { consultar: async (_s, _p, { body }) => {
    corpos.push(body); maximo = Math.max(maximo, ++ativas);
    await new Promise(resolve => setTimeout(resolve, 5)); ativas--;
    if (body.codCatalogos[0] === 4) throw new ErroActo('ACTO indisponível', 502);
    return { solicitacoes: [osTeste({ seqFluxo: body.codCatalogos[0] })], colunas: [], parcial: false };
  } });
  assert.equal(maximo, 2); assert.equal(corpos.length, 4);
  assert.ok(corpos.every(c => c.todos === codigos && c.codCatalogos.length <= 3));
  assert.equal(resultado.parcial, true); assert.deepEqual(resultado.erros[0].codigos, [4, 5, 6]);
  assert.equal(resultado.solicitacoes.length, 3);
  await assert.rejects(carregarSolicitacoes({}, [1], { consultar: async () => { throw new ErroActo('expirada', 401); } }), e => e.status === 401);
  const controller = new AbortController(); controller.abort();
  await assert.rejects(carregarSolicitacoes({}, [1], { signal: controller.signal }), { name: 'AbortError' });
});
test('gráficos e lista seguem serviço, etapa, solicitante e soma de dias do original', () => {
  const linhas = [osTeste({ seqFluxo: 12, codEtapa: 2 }), osTeste({ seqFluxo: 2, etapa: 'Abertura', codEtapa: 1 }),
    osTeste({ seqFluxo: 5, servico: 'Outro', solicitante: 'Outra', dataSolicitacao: null })];
  const graficos = resumirGraficos(linhas, new Date('2026-12-17T12:00:00Z'));
  assert.deepEqual(graficos.etapas, ['Abertura', 'Análise']);
  const locais = resumirGraficos([osTeste({ servico: 'Um', etapa: 'Primeira', codEtapa: 10 }),
    osTeste({ servico: 'Um', etapa: 'Segunda', codEtapa: 5 }), osTeste({ servico: 'Dois', etapa: 'Primeira', codEtapa: 1 })]);
  assert.deepEqual(locais.servicos.find(s => s.nome === 'Um').etapas.map(e => e.nome), ['Segunda', 'Primeira']);
  assert.equal(graficos.solicitantes.find(s => s.nome === 'Pessoa').totalDias, 4);
  assert.equal(graficos.semData, 1);
  assert.deepEqual(agruparServicos(linhas).map(g => [g.nome, g.itens.map(os => os.seqFluxo)]), [['Outro', [5]], ['Serviço', [2, 12]]]);
  assert.equal(filtrarTexto(linhas, 'pessoa analise').length, 1);
  assert.equal(filtrarResultados(linhas, new Set(['Análise']), 'Pessoa').length, 1);
  assert.equal(diasEmAberto(null), null);
  assert.equal(diasEmAberto('2026-12-20T12:00:00Z', new Date('2026-12-17T12:00:00Z')), 0);
  assert.match(linkOs(linhas[0], 'manaus'), /^https:\/\/manaus\.acto\.net\.br\/#\/operacao\/servicos\/fluxo\/12\/7\/0$/);
});
test('colunas dinâmicas preservam nomes/ordem; CSV inclui todas as OSs e protege fórmulas', () => {
  const linhas = [osTeste({ '900~100': '=formula', '24293~451296': 'Descrição; com "aspas"' })];
  const colunas = descobrirColunas(linhas, [{ col: '900~100', tit: 'Processo' }], [
    { key: 'raw:900~100', visible: false, personalizado: 'Meu processo' }, { key: 'os', visible: true },
  ]);
  assert.equal(colunas[0].label, 'Processo'); assert.equal(colunas[0].personalizado, 'Meu processo');
  assert.equal(colunas[0].visible, false); assert.equal(colunas[1].key, 'os');
  const csv = gerarCsvPainel([osTeste({ servico: '=formula', '24293~451296': 'Descrição; com "aspas"' })]);
  assert.ok(csv.startsWith('\uFEFFServiço;OS'));
  assert.match(csv, /'=\s*formula/); assert.match(csv, /"Descrição; com ""aspas"""/);
});
test('servidor fornece catálogo original e restauração sem bearer; isola clientes e valida lotes', async t => {
  const acto = actoTeste();
  const app = criarApp({ acto, acoesLote: { armazenamento: { configurado: false } }, painel: { armazenamento: { configurado: false }, mailer: null } });
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.fechar(); return new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (body, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  assert.equal((await fetch(`${base}/api/painel/servicos`)).status, 401);
  const { token } = await (await fetch(`${base}/api/auth/login`, post({ username: 'operador', password: 'teste', destino: 'acto' }))).json();
  assert.equal((await fetch(`${base}/api/painel/servicos`, { headers: { Authorization: `Bearer ${token}` } })).status, 400);
  await fetch(`${base}/api/auth/select-client`, post({ clientId: 8 }, token));
  const headers = { Authorization: `Bearer ${token}` };
  const status = await (await fetch(`${base}/api/auth/status`, { headers })).json();
  assert.equal(status.clientId, '8'); assert.equal(JSON.stringify(status).includes('bearer'), false);
  const catalogo = await (await fetch(`${base}/api/painel/servicos`, { headers })).json();
  assert.equal(catalogo.servicos.length, 2); assert.equal(catalogo.servicos.find(s => s.nome === 'Serviço').codCatalogo, 7);
  assert.equal((await fetch(`${base}/api/painel/consultar`, post({ codCatalogos: [7], todos: [8] }, token))).status, 400);
  const resultado = await (await fetch(`${base}/api/painel/consultar`, post({ codCatalogos: [7], todos: [7, 8] }, token))).json();
  assert.equal(resultado.solicitacoes[0].seqFluxo, 10);
  await fetch(`${base}/api/auth/logout`, post({}, token));
  assert.equal((await fetch(`${base}/api/auth/status`, { headers })).status, 401);
});
test('alerta considera início da etapa (não abertura), fuso de Brasília e limite exato', () => {
  const agora = Date.parse('2026-12-17T13:00:00-03:00');
  assert.equal(inicioEtapa({ dataInicioEtapaAtualFmt: '17/12/2026 12:00' }), agora - 3600000);
  assert.equal(inicioEtapa({ dataInicioEtapaAtual: { $date: '2026-12-17T12:00:00' } }), agora - 3600000);
  assert.equal(inicioEtapa({ dataInicioEtapaAtualFmt: '30/02/2026 12:00' }), null);
  assert.equal(inicioEtapa({ dataInicioEtapaAtual: '2026-02-30T12:00:00Z' }), null);
  const alerta = { filtros: { etapas: [' ANÁLISE '] }, thresholdMinutes: 60 };
  const linhas = [osTeste({ dataInicioEtapaAtualFmt: '17/12/2026 12:00', dataInicioEtapaAtual: null }),
    osTeste({ seqFluxo: 11, dataInicioEtapaAtual: '2026-12-17T12:01:00-03:00' }),
    osTeste({ seqFluxo: 12, etapa: 'Abertura' }), osTeste({ seqFluxo: 13, dataInicioEtapaAtual: null })];
  assert.deepEqual(osNaCondicao(alerta, linhas, agora).map(i => i.os.seqFluxo), [10]);
  assert.throws(() => validarAlerta({ ...dadosAlerta(), recipients: ['a@b.com\r\nBcc: x@y.com'] }), /e-mails/);
  assert.throws(() => validarAlerta({ ...dadosAlerta(), times: ['25:00'] }), /Agendamento/);
});
test('alertas persistem cifrados, preservam senha na edição e isolam conta/cliente/ambiente', async t => {
  const { alertas, armazenamento } = engine(t);
  const salvo = await alertas.salvar(sessao(), dadosAlerta());
  assert.equal(salvo.temSenha, true); assert.equal(JSON.stringify(salvo).includes('senha-ficticia'), false);
  assert.equal(readFileSync(path.join(armazenamento.diretorio, 'alertas.enc'), 'utf8').includes('senha-ficticia'), false);
  await alertas.salvar(sessao(), { ...dadosAlerta(), nome: 'Editado', actoSenha: '' }, salvo.id);
  assert.equal(armazenamento.ler()[0].credenciais.password, 'senha-ficticia');
  assert.equal(alertas.listar(donoDaSessao({ ...sessao(), clientId: '9' })).alertas.length, 0);
  assert.equal(alertas.listar(donoDaSessao({ ...sessao(), username: 'outra' })).alertas.length, 0);
  await assert.rejects(alertas.salvar({ ...sessao(), ambiente: 'manaus' }, dadosAlerta(), salvo.id), e => e.status === 404);
  await assert.rejects(alertas.salvar(sessao(), { ...dadosAlerta(), actoSenha: 'recusada' }), e => e.status === 422);
});
test('alertas enviam snapshot agrupado e planilha, sem repetir o slot agendado', async t => {
  const { alertas, enviados } = engine(t);
  const salvo = await alertas.salvar(sessao(), dadosAlerta());
  const owner = donoDaSessao(sessao());
  const resultado = await alertas.executar(owner, salvo.id);
  assert.equal(resultado.status, 'concluido'); assert.equal(resultado.total, 1); assert.equal(resultado.emailEnviado, true);
  assert.equal(enviados.length, 1); assert.match(enviados[0].html, /Análise \(1\)/); assert.match(enviados[0].attachments[0].filename, /\.xls$/);
  const proxima = alertas.listar(owner).alertas[0].proximaExecucao;
  alertas.tick(Date.parse(proxima));
  for (let i = 0; i < 50 && enviados.length < 2; i++) await new Promise(resolve => setTimeout(resolve, 2));
  assert.equal(enviados.length, 2);
  alertas.tick(Date.parse(proxima));
  assert.equal(enviados.length, 2);
});
test('SMTP ausente, entrega incerta e consulta parcial não viram sucesso', async t => {
  const semSmtp = engine(t, { mailer: null });
  const salvo = await semSmtp.alertas.salvar(sessao(), dadosAlerta());
  await assert.rejects(semSmtp.alertas.executar(donoDaSessao(sessao()), salvo.id), e => e.status === 503);
  const parcial = engine(t, { acto: actoTeste({ parcial: true }) });
  const outro = await parcial.alertas.salvar(sessao(), dadosAlerta());
  await assert.rejects(parcial.alertas.executar(donoDaSessao(sessao()), outro.id), /Consulta incompleta/);
  assert.equal(parcial.enviados.length, 0);
  const incerto = engine(t, { mailer: { async enviar() { return { accepted: [], rejected: ['destinatario@example.com'] }; } } });
  const id = await incerto.alertas.salvar(sessao(), dadosAlerta());
  await assert.rejects(incerto.alertas.executar(donoDaSessao(sessao()), id.id), /entrega parcial/);
  assert.equal(incerto.alertas.listar(donoDaSessao(sessao())).alertas[0].ultimaExecucao.status, 'erro');
});
test('alertas serializam execução, impedem edição concorrente e não retomam envio após reinício', async t => {
  let liberar;
  const espera = new Promise(resolve => { liberar = resolve; });
  const { alertas, armazenamento } = engine(t, { acto: actoTeste({ consultar: async () => {
    await espera; return { result: true, data: { solicitacoes: [osTeste()], totalRegistros: 1 } };
  } }) });
  const salvo = await alertas.salvar(sessao(), dadosAlerta()), owner = donoDaSessao(sessao());
  const rodando = alertas.executar(owner, salvo.id);
  await assert.rejects(alertas.executar(owner, salvo.id), e => e.status === 409);
  await assert.rejects(alertas.salvar(sessao(), dadosAlerta(), salvo.id), e => e.status === 409);
  const reinicio = engine(t, { armazenamento });
  assert.equal(reinicio.alertas.listar(owner).alertas[0].ultimaExecucao.status, 'interrompido');
  assert.equal(reinicio.enviados.length, 0);
  liberar(); await rodando;
});
test('cofre inválido é bloqueado sem sobrescrever; e-mail escapa HTML e fórmulas', async t => {
  const { alertas, armazenamento } = engine(t);
  await alertas.salvar(sessao(), dadosAlerta());
  const antes = readFileSync(path.join(armazenamento.diretorio, 'alertas.enc'), 'utf8');
  const errado = criarArmazenamento({ diretorio: armazenamento.diretorio, chave: 'cd'.repeat(32), nomeArquivo: 'alertas.enc', rotulo: 'alertas' });
  const bloqueado = engine(t, { armazenamento: errado });
  assert.equal(bloqueado.alertas.listar(donoDaSessao(sessao())).configurado, false);
  await assert.rejects(bloqueado.alertas.salvar(sessao(), dadosAlerta()), /não será sobrescrito/);
  assert.equal(readFileSync(path.join(armazenamento.diretorio, 'alertas.enc'), 'utf8'), antes);
  const mensagem = mensagemAlerta({ ...dadosAlerta(), id: 'teste', clienteNome: '<script>' },
    [{ os: osTeste({ solicitante: '=formula', servico: '<script>' }), inicio: Date.now() - 3600000 }]);
  assert.equal(mensagem.html.includes('<script>'), false);
  assert.match(mensagem.attachments[0].content, /&#39;=formula/);
});
test('API de alertas cria, edita, pausa, testa e exclui, sem conceder acesso a outra conta', async t => {
  const enviados = [];
  const app = criarApp({ acto: actoTeste(), acoesLote: { armazenamento: { configurado: false } },
    painel: { armazenamento: cofre(t), log, mailer: { async enviar(m) { enviados.push(m); return { accepted: ['destinatario@example.com'], rejected: [] }; } } } });
  const server = createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { app.fechar(); return new Promise(resolve => server.close(resolve)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function api(caminho, token, body, method = body === undefined ? 'GET' : 'POST') {
    const response = await fetch(`${base}${caminho}`, { method, headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, dados: await response.json() };
  }
  async function login(username) {
    const r = await api('/api/auth/login', null, { username, password: 'teste', destino: 'acto' });
    await api('/api/auth/select-client', r.dados.token, { clientId: 8 }); return r.dados.token;
  }
  const token = await login('operador'), outra = await login('outra');
  const criado = await api('/api/painel/alertas', token, dadosAlerta());
  assert.equal(criado.status, 201);
  const rota = `/api/painel/alertas/${criado.dados.id}`;
  assert.equal((await api('/api/painel/alertas', token)).dados.alertas.length, 1);
  assert.equal((await api('/api/painel/alertas', outra)).dados.alertas.length, 0);
  assert.equal((await api(`${rota}/testar`, outra, {})).status, 404);
  assert.equal((await api(rota, token, { ...dadosAlerta(), nome: 'Editado', actoSenha: '' }, 'PUT')).dados.nome, 'Editado');
  assert.equal((await api(`${rota}/ativo`, token, { ativo: false })).dados.ativo, false);
  assert.equal((await api(`${rota}/testar`, token, {})).dados.emailEnviado, true); assert.equal(enviados.length, 1);
  assert.equal((await api('/api/painel/alertas', token, { ...dadosAlerta(), actoSenha: 'recusada' })).status, 422);
  assert.equal((await api('/api/auth/status', token)).status, 200);
  assert.equal((await api(rota, token, undefined, 'DELETE')).status, 200);
  assert.equal((await api('/api/painel/alertas', token)).dados.alertas.length, 0);
});
