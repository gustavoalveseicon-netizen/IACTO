import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarApp } from '../server/app.js';
import {
  criarLimitador, dirDados, formatarId, lerAnexos, lerRelatos, notificarWebhook, resumirRelato, validarRelato,
} from '../server/inteligencia/relatos.js';
import {
  LIMITES, limparTexto, motivoRecusaAnexo, ocultarSensiveis, validarFormulario,
} from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/relatos.js';
import { enviarRelato } from '../src/features/Modulos/automacao-documentos/inteligencia-organizacional/services/relatosService.js';

const aqui = path.dirname(fileURLToPath(import.meta.url));
let raiz;
let pasta;
let servidor;
let base;

before(async () => {
  raiz = await mkdtemp(path.join(aqui, '.tmp-relatos-'));
  process.env.IACTO_DADOS_DIR = raiz;
  pasta = dirDados();
  const acto = {
    async entrar(usuario) {
      return { ambiente: 'acto', bearerToken: 'token-secreto-do-acto', codUsuario: `U-${usuario}`, clientes: [{ id: 8, valor: 8, chave: 'Cliente de teste' }], preScoped: true, clientId: 8 };
    },
  };
  servidor = createServer(criarApp({ acto }));
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  await new Promise((resolve) => servidor.close(resolve));
  delete process.env.IACTO_DADOS_DIR;
  await rm(raiz, { recursive: true, force: true });
});

const json = (corpo, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(corpo) });
async function entrar(usuario = 'maria') {
  const resposta = await fetch(`${base}/api/auth/login`, json({ username: usuario, password: 'senha-do-login', destino: 'acto' }));
  return (await resposta.json()).token;
}
const relatar = (token, corpo) => fetch(`${base}/api/inteligencia/relatos`, json(corpo, token));
const valido = (extra = {}) => ({ descricao: 'A lista não atualizou depois de trocar o cliente.', contexto: { tela: 'Tela 1 · Estruturas Organizacionais', clienteId: 8 }, ...extra });
const dataUrl = (texto, tipo = 'text/plain') => `data:${tipo};base64,${Buffer.from(texto).toString('base64')}`;
const arquivoRelatos = () => readFile(path.join(pasta, 'relatos.jsonl'), 'utf8');

test('serviço do painel ACTO envia o tipo escolhido', async () => {
  const fetchOriginal = globalThis.fetch;
  let corpo;
  globalThis.fetch = async (url, opcoes) => {
    assert.equal(url, '/api/inteligencia/relatos');
    corpo = JSON.parse(opcoes.body);
    return new Response(JSON.stringify({ id: 'INO-0001' }), { status: 201 });
  };
  try {
    await enviarRelato({ token: 'teste' }, { tipo: 'melhoria', prioridade: 'alta', descricao: 'Sugestão de teste' });
    assert.equal(corpo.tipo, 'melhoria');
    assert.equal(corpo.prioridade, 'alta');
    await enviarRelato({ token: 'teste' }, { descricao: 'Problema de teste' });
    assert.equal(corpo.tipo, 'problema');
  } finally {
    globalThis.fetch = fetchOriginal;
  }
});

test('ocultarSensiveis mascara documentos, contatos e segredos sem tocar em números comuns', () => {
  const entrada = [
    'CPF 529.982.247-25 e 52998224725, CNPJ 11.222.333/0001-81, e-mail ana.souza@empresa.com.br,',
    'fone (11) 98765-4321, senha: Abc12345, token=abcdef1234567890, Authorization: Bearer eyJhbGciOi.eyJzdWIiOiIx.assinatura123,',
    'cartão 4111 1111 1111 1111, chave 0123456789abcdef0123456789abcdef',
  ].join(' ');
  const { texto, total } = ocultarSensiveis(entrada);
  for (const vazado of ['529.982.247-25', '52998224725', '11.222.333/0001-81', 'ana.souza', '98765-4321', 'Abc12345', 'abcdef1234567890', 'eyJhbGciOi', '4111 1111', '0123456789abcdef']) {
    assert.ok(!texto.includes(vazado), `vazou ${vazado}: ${texto}`);
  }
  assert.ok(total >= 9);
  const comum = 'OS 123456 na estrutura 4812, 11111111111 e versão 2026-12-15 às 10:36:01.';
  assert.deepEqual(ocultarSensiveis(comum), { texto: comum, total: 0 });
});

test('limparTexto remove HTML e controles; validarFormulario e anexos aplicam os limites do original', () => {
  assert.equal(limparTexto('<script>alert(1)</script>olá\u0000 <b>mundo</b>'), 'alert(1)olá mundo');
  assert.equal(limparTexto('a\r\nb', { multilinha: true }), 'a\nb');
  assert.equal(validarFormulario({ descricao: '  ' }), 'Descreva o problema.');
  assert.equal(validarFormulario({ descricao: '  ', tipo: 'melhoria' }), 'Descreva a melhoria.');
  assert.match(validarFormulario({ descricao: 'x'.repeat(LIMITES.descricao + 1) }), /muito longa/);
  assert.equal(validarFormulario({ descricao: 'x'.repeat(LIMITES.descricao) }), '');
  const arquivo = (name, size) => ({ name, size });
  assert.equal(motivoRecusaAnexo(arquivo('log.txt', 10)), '');
  assert.match(motivoRecusaAnexo(arquivo('x.exe', 10)), /tipo/);
  assert.match(motivoRecusaAnexo(arquivo('a.png', 0)), /vazio/);
  assert.match(motivoRecusaAnexo(arquivo('a.png', LIMITES.anexoBytes + 1)), /máx/);
  assert.match(motivoRecusaAnexo(arquivo('a.png', 10), Array(5).fill({ tamanho: 1 })), /máx\. 5/);
  assert.match(motivoRecusaAnexo(arquivo('a.png', LIMITES.anexoBytes), [{ tamanho: LIMITES.anexoBytes }, { tamanho: 1 }]), /total/);
});

test('validarRelato normaliza o corpo e usa a sessão para o cliente', () => {
  const sessao = { clientes: [{ id: 8, chave: 'Cliente de teste' }] };
  const dados = validarRelato(valido({
    descricao: 'Erro ao abrir <img src=x onerror=alert(1)> falei com joao@x.com',
    usuario: 'maria', url: 'https://iacto.local/inteligencia?token=abc#h', viewport: '390x800', userAgent: 'Edge',
    contexto: { tela: 'Tela 2', estrutura: 'Financeiro', clienteId: '8' },
  }), sessao);
  assert.equal(dados.modulo, 'Inteligência Organizacional');
  assert.equal(dados.tipo, 'problema');
  assert.equal(dados.prioridade, null);
  assert.equal(resumirRelato({ id: 'INO-0001' }).tipo, 'problema');
  assert.equal(resumirRelato({ id: 'INO-0001' }).prioridade, null);
  for (const prioridade of ['baixa', 'media', 'alta', 'urgente']) {
    assert.equal(validarRelato(valido({ prioridade }), sessao).prioridade, prioridade);
  }
  assert.ok(!/<|joao@/.test(dados.descricao));
  assert.equal(dados.titulo.length > 0, true);
  assert.deepEqual(dados.cliente, { id: '8', nome: 'Cliente de teste' });
  assert.equal(dados.url, 'https://iacto.local/inteligencia');
  assert.equal(dados.ocultados, 1);
  assert.equal(validarRelato(valido({ contexto: { clienteId: 99 } }), sessao).cliente, null);
  assert.equal(validarRelato(valido({ viewport: '<x>' }), sessao).viewport, '');
  for (const ruim of [null, [], { descricao: 1 }, { descricao: '   ' }, valido({ tipo: 'outro' }), valido({ prioridade: null }), valido({ prioridade: 'critica' }), valido({ descricao: 'x'.repeat(5001) }), valido({ titulo: 't'.repeat(121) }), valido({ anexos: 'x' }), valido({ titulo: 5, descricao: 'ok' })]) {
    assert.throws(() => validarRelato(ruim, sessao), (erro) => erro.status === 400, JSON.stringify(ruim)?.slice(0, 60));
  }
});

test('lerAnexos valida tipo, formato, tamanho, quantidade e total', () => {
  assert.deepEqual(lerAnexos([{ nome: 'a:b.txt', dados: dataUrl('oi') }]).map(({ nome, ext }) => [nome, ext]), [['a b.txt', 'txt']]);
  const recusa = (anexos) => assert.throws(() => lerAnexos(anexos), (erro) => erro.status === 400);
  recusa([{ nome: 'virus.exe', dados: dataUrl('x') }]);
  recusa([{ nome: 'a.txt', dados: 'texto-solto' }]);
  recusa([{ nome: 'a.txt', dados: 'data:text/plain;base64,' }]);
  recusa(Array.from({ length: 6 }, () => ({ nome: 'a.txt', dados: dataUrl('x') })));
  recusa([{ nome: 'grande.txt', dados: dataUrl('x'.repeat(LIMITES.anexoBytes + 1)) }]);
  recusa([1, 2].map(() => ({ nome: 'g.txt', dados: dataUrl('x'.repeat(LIMITES.anexoBytes)) })).concat([{ nome: 'h.txt', dados: dataUrl('x') }]));
});

test('limitador de taxa libera até o máximo por janela e informa a espera', () => {
  let agora = 1000;
  const limitador = criarLimitador({ max: 2, janelaMs: 60000, agora: () => agora });
  const sessao = {};
  assert.equal(limitador.consumir(sessao), 0);
  assert.equal(limitador.consumir(sessao), 0);
  assert.equal(limitador.consumir(sessao), 60);
  assert.equal(limitador.consumir({}), 0, 'outra sessão não é afetada');
  agora += 60001;
  assert.equal(limitador.consumir(sessao), 0);
});

test('a rota exige sessão e rejeita corpo que não é JSON', async () => {
  assert.equal((await relatar(undefined, valido())).status, 401);
  assert.equal((await fetch(`${base}/api/inteligencia/relatos`)).status, 401);
  const token = await entrar('sem-json');
  const resposta = await fetch(`${base}/api/inteligencia/relatos`, { method: 'POST', headers: { 'Content-Type': 'text/plain', Authorization: `Bearer ${token}` }, body: 'oi' });
  assert.equal(resposta.status, 415);
});

test('cria o relato com ID do módulo, contexto da sessão e dados sensíveis ocultos', async () => {
  const token = await entrar('maria');
  const resposta = await relatar(token, valido({
    tipo: 'melhoria',
    prioridade: 'urgente',
    titulo: 'Lista antiga',
    descricao: 'Meu CPF é 529.982.247-25, e-mail ana@x.com. senha: Abc12345\nSegunda linha.',
    usuario: 'maria', viewport: '1366x768', userAgent: 'Edge/1', url: 'https://iacto.local/inteligencia?token=zzz',
    contexto: { tela: 'Tela 2 · Editar estrutura', estrutura: 'Financeiro', clienteId: 8 },
    anexos: [{ nome: 'erro.log', dados: dataUrl('linha de log') }],
  }));
  assert.equal(resposta.status, 201);
  const corpo = await resposta.json();
  assert.match(corpo.id, /^INO-\d{4}$/);
  assert.equal(corpo.anexos, 1);
  assert.ok(corpo.ocultados >= 3);

  const gravados = (await lerRelatos(pasta)).relatos;
  const relato = gravados.find((item) => item.id === corpo.id);
  assert.equal(relato.modulo, 'Inteligência Organizacional');
  assert.equal(relato.tipo, 'melhoria');
  assert.equal(relato.prioridade, 'urgente');
  const lista = await (await fetch(`${base}/api/inteligencia/relatos`, { headers: { Authorization: `Bearer ${token}` } })).json();
  assert.equal(lista.relatos.find((item) => item.id === corpo.id).tipo, 'melhoria');
  assert.equal(lista.relatos.find((item) => item.id === corpo.id).prioridade, 'urgente');
  assert.equal(relato.status, 'aberto');
  assert.equal(relato.usuario, 'maria');
  assert.equal(relato.codUsuario, 'U-maria');
  assert.equal(relato.ambiente, 'acto');
  assert.deepEqual(relato.cliente, { id: '8', nome: 'Cliente de teste' });
  assert.equal(relato.tela, 'Tela 2 · Editar estrutura');
  assert.equal(relato.estrutura, 'Financeiro');
  assert.equal(relato.url, 'https://iacto.local/inteligencia');
  assert.ok(!Number.isNaN(Date.parse(relato.criadoEm)));
  assert.ok(relato.descricao.includes('Segunda linha.'));
  const bruto = await arquivoRelatos();
  for (const proibido of ['529.982.247-25', 'ana@x.com', 'Abc12345', 'token-secreto-do-acto', 'senha-do-login', token, 'token=zzz']) {
    assert.ok(!bruto.includes(proibido), `gravou ${proibido}`);
  }
  assert.equal(relato.anexos[0].arquivo, `${corpo.id}-anexo1.log`);
  assert.equal(await readFile(path.join(pasta, 'anexos', relato.anexos[0].arquivo), 'utf8'), 'linha de log');
});

test('recusa relato vazio, grande demais ou com anexo inválido e não grava nada', async () => {
  const token = await entrar('validacoes');
  const antes = (await lerRelatos(pasta)).relatos.length;
  const casos = [
    [{ descricao: '   ' }, 400], [{ descricao: 'x'.repeat(5001) }, 400], [valido({ titulo: 't'.repeat(121) }), 400],
    [valido({ anexos: [{ nome: 'a.exe', dados: dataUrl('x') }] }), 400], [valido({ anexos: Array(6).fill({ nome: 'a.txt', dados: dataUrl('x') }) }), 400],
  ];
  for (const [corpo, status] of casos) assert.equal((await relatar(token, corpo)).status, status, JSON.stringify(corpo).slice(0, 50));
  assert.equal((await relatar(await entrar('tipo-invalido'), valido({ tipo: null }))).status, 400);
  const invalido = await fetch(`${base}/api/inteligencia/relatos`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{quebrado' });
  assert.equal(invalido.status, 400);
  const enorme = await relatar(await entrar('enorme'), valido({ anexos: Array(3).fill({ nome: 'a.txt', dados: dataUrl('x'.repeat(LIMITES.anexoBytes)) }) }));
  assert.equal(enorme.status, 413);
  assert.equal((await lerRelatos(pasta)).relatos.length, antes);
});

test('IDs são sequenciais e únicos mesmo com envios simultâneos; cada usuário lê só os seus', async () => {
  const tokens = await Promise.all(['ana', 'bia', 'caio'].map((nome) => entrar(nome)));
  const respostas = await Promise.all(tokens.flatMap((token) => [1, 2].map((n) => relatar(token, valido({ descricao: `Relato ${n}` })))));
  const ids = await Promise.all(respostas.map(async (resposta) => { assert.equal(resposta.status, 201); return (await resposta.json()).id; }));
  assert.equal(new Set(ids).size, ids.length);
  const numeros = ids.map((id) => Number(id.split('-')[1])).sort((a, b) => a - b);
  assert.deepEqual(numeros, Array.from({ length: numeros.length }, (_, i) => numeros[0] + i));

  const minha = await (await fetch(`${base}/api/inteligencia/relatos`, { headers: { Authorization: `Bearer ${tokens[0]}` } })).json();
  assert.equal(minha.relatos.length, 2);
  assert.ok(minha.relatos.every((item) => ids.includes(item.id) && !('descricao' in item) && !('dono' in item)));
  const outra = await (await fetch(`${base}/api/inteligencia/relatos`, { headers: { Authorization: `Bearer ${await entrar('ninguem')}` } })).json();
  assert.deepEqual(outra.relatos, []);
});

test('arquivo de relatos ou contador corrompido não derruba o servidor nem repete IDs', async () => {
  const token = await entrar('corrompido');
  const { relatos } = await lerRelatos(pasta);
  const maior = Math.max(...relatos.map((item) => Number(item.id.split('-')[1])));
  await writeFile(path.join(pasta, 'contador.json'), '{lixo');
  const bruto = await arquivoRelatos();
  await writeFile(path.join(pasta, 'relatos.jsonl'), `${bruto}{"id":"INO-00\nnão é json\n{"sem":"id"}\n{"id":"INO-0099","descricao":"sem quebra final"}`);
  const resposta = await relatar(token, valido());
  assert.equal(resposta.status, 201);
  assert.equal((await resposta.json()).id, formatarId(99 + 1));
  assert.ok(99 > maior);
  const lido = await lerRelatos(pasta);
  assert.ok(lido.invalidas >= 3);
  assert.ok(lido.relatos.some((item) => item.id === 'INO-0099') && lido.relatos.some((item) => item.id === 'INO-0100'));
  const lista = await fetch(`${base}/api/inteligencia/relatos`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(lista.status, 200);
});

test('falha ao gravar devolve erro genérico sem caminhos e o servidor segue funcionando', async () => {
  assert.deepEqual(await lerRelatos(path.join(raiz, 'nao-existe')), { relatos: [], invalidas: 0 });
  const token = await entrar('disco');
  const caminho = path.join(pasta, 'relatos.jsonl');
  const copia = await arquivoRelatos();
  await rm(caminho);
  await mkdir(caminho);
  const silenciar = console.error;
  console.error = () => {};
  try {
    const falha = await relatar(token, valido());
    assert.equal(falha.status, 500);
    assert.ok(!JSON.stringify(await falha.json()).includes(raiz));
  } finally { console.error = silenciar; }
  await rm(caminho, { recursive: true });
  await writeFile(caminho, copia);
  assert.equal((await relatar(token, valido())).status, 201);
});

test('limita a taxa de relatos por sessão', async () => {
  const token = await entrar('spam');
  const statuses = [];
  for (let i = 0; i < 7; i += 1) statuses.push((await relatar(token, valido({ descricao: `spam ${i}` }))).status);
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 201, 429]);
  const bloqueado = await relatar(token, valido());
  assert.equal(bloqueado.status, 429);
  assert.ok(Number(bloqueado.headers.get('retry-after')) > 0);
  assert.equal((await relatar(await entrar('outra-sessao'), valido())).status, 201);
});

test('o aviso externo só dispara com webhook https configurado e nunca lança erro', async () => {
  const chamadas = [];
  const relato = { id: 'INO-0001', modulo: 'Inteligência Organizacional', tela: 'Tela 1', cliente: { nome: 'C' }, usuario: 'maria', titulo: 'T', descricao: 'D' };
  assert.equal(await notificarWebhook(relato, { url: '', fetchImpl: async () => { throw new Error('não deveria'); } }), false);
  assert.equal(await notificarWebhook(relato, { url: 'http://inseguro.local/hook', fetchImpl: async () => { throw new Error('não deveria'); } }), false);
  const ok = await notificarWebhook(relato, { url: 'https://hooks.local/x', fetchImpl: async (url, opcoes) => { chamadas.push({ url, corpo: JSON.parse(opcoes.body) }); return { ok: true }; } });
  assert.equal(ok, true);
  assert.match(chamadas[0].corpo.text, /INO-0001/);
  assert.match(chamadas[0].corpo.text, /problema reportado/);
  assert.match(chamadas[0].corpo.text, /Prioridade: Não informada/);
  await notificarWebhook({ ...relato, tipo: 'melhoria', prioridade: 'urgente' }, { url: 'https://hooks.local/x', fetchImpl: async (url, opcoes) => { chamadas.push({ url, corpo: JSON.parse(opcoes.body) }); return { ok: true }; } });
  assert.match(chamadas[1].corpo.text, /melhoria reportada/);
  assert.match(chamadas[1].corpo.text, /Prioridade: Urgente/);
  const silenciar = console.warn;
  console.warn = () => {};
  try { assert.equal(await notificarWebhook(relato, { url: 'https://hooks.local/x', fetchImpl: async () => { throw new Error('rede'); } }), false); } finally { console.warn = silenciar; }
});
