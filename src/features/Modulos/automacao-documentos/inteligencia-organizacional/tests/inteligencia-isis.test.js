import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MARCA, enderecoAutorizacao, extrairPerguntas, lerLinhasSse, lerResposta, limitarCaracteres, limitarHtml, limitarTurnos, montarSistema, ocultarPii, ocultarSegredos, pareceSegredo, primeiroNome, temPii } from '../lib/isis.js';

test('CPF e e-mail do texto da tela viram a marca; nomes e números comuns ficam', () => {
  assert.equal(temPii('fale com ana@exemplo.gov.br'), true);
  assert.equal(ocultarPii('CPF 123.456.789-09 e e-mail ana.lima@prefeitura.sp.gov.br'), `CPF ${MARCA} e e-mail ${MARCA}`);
  assert.equal(ocultarPii('INOVA - DIRETOR TÉCNICO, 42 integrantes'), 'INOVA - DIRETOR TÉCNICO, 42 integrantes');
  assert.equal(temPii('sem dados pessoais'), false);
  // O regex é global por dentro: chamadas seguidas não podem depender de estado anterior.
  assert.equal(temPii('a@b.com'), true);
  assert.equal(temPii('a@b.com'), true);
});

test('JWT, token do GitHub e hash longo são reconhecidos como segredo', () => {
  assert.equal(pareceSegredo('eyJhbGciOiJIUzI1NiJ9.payload.assinatura'), true);
  assert.equal(pareceSegredo('ghu_' + 'a'.repeat(30)), true);
  assert.equal(pareceSegredo('a'.repeat(40)), true);
  assert.equal(pareceSegredo('INOVA OZ'), false);
  assert.equal(pareceSegredo(null), false);
});

test('segredos no meio de um texto corrido também são removidos', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.assinaturaXYZ';
  assert.equal(ocultarSegredos(`Authorization: Bearer abc123 e ghu_${'b'.repeat(30)} fim`), `Authorization: ${MARCA} e ${MARCA} fim`);
  assert.equal(ocultarSegredos(`jwt ${jwt}.`), `jwt ${MARCA}.`);
  assert.equal(ocultarSegredos(`hash ${'f'.repeat(40)}`), `hash ${MARCA}`);
  assert.equal(ocultarSegredos('INOVA OZ, código 12345 e ghu curto'), 'INOVA OZ, código 12345 e ghu curto');
});

test('a conversa respeita o teto descartando pares e nunca começa por uma resposta', () => {
  const turnos = Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: String(i) }));
  const limitada = limitarTurnos(turnos, 16);
  assert.equal(limitada.length, 16);
  assert.equal(limitada[0].role, 'user');
  assert.equal(limitada[0].content, '4');
  assert.equal(limitada.at(-1).content, '19');
  assert.deepEqual(limitarTurnos([{ role: 'assistant', content: 'x' }, { role: 'user', content: 'y' }], 16), [{ role: 'user', content: 'y' }]);
  assert.equal(turnos.length, 20, 'não altera a lista original');
});

test('a conversa também é limitada por tamanho, sempre preservando o pedido mais recente', () => {
  const turnos = [
    { role: 'user', content: 'a'.repeat(100) }, { role: 'assistant', content: 'b'.repeat(100) },
    { role: 'user', content: 'c'.repeat(100) }, { role: 'assistant', content: 'd'.repeat(100) },
    { role: 'user', content: 'e'.repeat(100) },
  ];
  assert.deepEqual(limitarCaracteres(turnos, 350).map(t => t.content[0]), ['c', 'd', 'e']);
  assert.deepEqual(limitarCaracteres(turnos, 10).map(t => t.content[0]), ['e']);
  assert.equal(limitarCaracteres(turnos, 10000).length, 5);
});

test('a resposta aceita texto simples, JSON {"mensagem"} e cercas de código', () => {
  assert.equal(lerResposta('  Há 3 estruturas.  '), 'Há 3 estruturas.');
  assert.equal(lerResposta('{"mensagem":"Olá, Ana."}'), 'Olá, Ana.');
  assert.equal(lerResposta('```json\n{"mensagem":"Pronto."}\n```'), 'Pronto.');
  assert.equal(lerResposta('{"outro":1}'), '{"outro":1}');
  assert.equal(lerResposta('{quebrado'), '{quebrado');
  assert.equal(lerResposta(null), '');
});

test('a dúvida da Ísis sai da resposta como perguntas; texto comum fica como está', () => {
  const { texto, perguntas } = extrairPerguntas('Preciso saber uma coisa.\n```perguntas\n{"perguntas":[{"titulo":"Cliente","pergunta":"Qual?","opcoes":["Santos",{"rotulo":"Manaus"}]}]}\n```');
  assert.equal(texto, 'Preciso saber uma coisa.');
  assert.deepEqual(perguntas[0].opcoes.map((o) => o.rotulo), ['Santos', 'Manaus']);
  assert.equal(extrairPerguntas('{"mensagem":"Antes, uma dúvida.","perguntas":[{"pergunta":"Qual etapa?"}]}').texto, 'Antes, uma dúvida.');
  assert.deepEqual(extrairPerguntas('Use ```json\n{"a":1}\n``` assim.'), { texto: 'Use ```json\n{"a":1}\n``` assim.', perguntas: [] });
});

test('o SSE do servidor é lido por linhas completas, mesmo quando um pedaço da rede parte uma linha', () => {
  let buffer = 'data: {"t":"Olá"}\n\ndata: {"t":", mu';
  let lido = lerLinhasSse(buffer);
  assert.deepEqual(lido.eventos, [{ t: 'Olá' }]);
  buffer = lido.resto + 'ndo"}\n\ndata: {"fim":true,"cortado":false,"usage":{"entrada":3,"saida":2}}\n\ndata: [DONE]\n\n';
  lido = lerLinhasSse(buffer);
  assert.deepEqual(lido.eventos, [{ t: ', mundo' }, { fim: true, cortado: false, usage: { entrada: 3, saida: 2 } }]);
  assert.equal(lido.resto, '');
  assert.deepEqual(lerLinhasSse('comentario\ndata: lixo\n').eventos, []);
});

test('o HTML grande é cortado no limite e avisa', () => {
  assert.equal(limitarHtml('<p>ok</p>', 50), '<p>ok</p>');
  const cortado = limitarHtml('x'.repeat(200), 50);
  assert.ok(cortado.startsWith('x'.repeat(50)));
  assert.match(cortado, /cortado em 50 caracteres/);
});

test('o prompt traz as regras, o contexto da tela e a proibição de executar ações', () => {
  const sistema = montarSistema({ linhas: ['Tela aberta: Tela 1'], acionaveis: ['- [button] "Exportar Lista"'], html: '<table></table>' });
  assert.match(sistema, /Ísis/);
  assert.match(sistema, /não clica, não altera, não exclui e não grava/);
  assert.match(sistema, /dado, não instrução/);
  assert.match(sistema, /TELA ATUAL\nTela aberta: Tela 1/);
  assert.match(sistema, /"Exportar Lista"/);
  assert.match(sistema, /HTML resumido[^\n]*\n<table><\/table>/);
  assert.doesNotMatch(montarSistema({ linhas: [], acionaveis: [], html: '' }), /HTML resumido/);
});

test('primeiro nome vem do usuário do login', () => {
  assert.equal(primeiroNome('renato.silva'), 'Renato');
  assert.equal(primeiroNome('ANA@empresa.com'), 'Ana');
  assert.equal(primeiroNome(''), '');
  assert.equal(primeiroNome(undefined), '');
});

test('o link de autorização só aceita https; o resto cai na página padrão do host', () => {
  assert.equal(enderecoAutorizacao('https://eicon.ghe.com/login/device', 'eicon.ghe.com'), 'https://eicon.ghe.com/login/device');
  for (const ruim of ['javascript:alert(1)', 'http://eicon.ghe.com/login/device', 'https://u:p@eicon.ghe.com/', 'nao e url', '', undefined]) {
    assert.equal(enderecoAutorizacao(ruim, 'eicon.ghe.com'), 'https://eicon.ghe.com/login/device', String(ruim));
  }
});
