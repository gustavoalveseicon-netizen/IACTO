import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  adicionarNavegacaoAoHistorico,
  inicializarHistorico,
  lerNavegacaoDaUrl,
  lerNavegacaoDoHistorico,
  obterNavegacaoInicial,
} from '../src/app/navigationHistory.js';

function criarHistorico(state = null, href = 'http://example.test/') {
  return {
    state,
    href,
    entradas: [state],
    replaceState(novoEstado, _titulo, url) {
      this.state = novoEstado;
      this.entradas[0] = novoEstado;
      this.href = new URL(url, this.href).href;
    },
    pushState(novoEstado, _titulo, url) {
      this.state = novoEstado;
      this.entradas.push(novoEstado);
      this.href = new URL(url, this.href).href;
    },
  };
}

test('inicializa a tela atual sem apagar dados preexistentes do estado do navegador', () => {
  const history = criarHistorico({ outraAplicacao: 'preservado' });

  inicializarHistorico(history, { current: 'Home', parentCategory: null }, history.href);

  assert.deepEqual(history.state, {
    outraAplicacao: 'preservado',
    iactoNavigation: { current: 'Home', parentCategory: null },
  });
  inicializarHistorico(history, { current: 'Home', parentCategory: null }, history.href);
  assert.equal(history.entradas.length, 1);
  assert.equal(history.href, 'http://example.test/');
});

test('cada tela interna vira uma entrada recuperável pelo botão Voltar do navegador', () => {
  const history = criarHistorico();
  inicializarHistorico(history, { current: 'Home', parentCategory: null }, history.href);

  adicionarNavegacaoAoHistorico(history, { current: 'Automação & Documentos', parentCategory: null }, history.href);
  const telaCategoria = history.state;
  assert.equal(history.href, 'http://example.test/automacao&documentos');
  adicionarNavegacaoAoHistorico(history, { current: 'Verificação de Cadastro', parentCategory: 'Automação' }, history.href);

  assert.deepEqual(lerNavegacaoDoHistorico(telaCategoria), {
    current: 'Automação & Documentos',
    parentCategory: null,
  });
  assert.deepEqual(lerNavegacaoDoHistorico(history.state), {
    current: 'Verificação de Cadastro',
    parentCategory: 'Automação',
  });
  assert.deepEqual(lerNavegacaoDaUrl(history.href), {
    current: 'Verificação de Cadastro',
    parentCategory: 'Automação',
  });
  assert.equal(history.href, 'http://example.test/automacao&documentos/automacao/verificacao-de-cadastro');
});

test('não cria entradas repetidas e ignora estados que não representam navegação do app', () => {
  const history = criarHistorico({ outroEstado: true });

  assert.equal(lerNavegacaoDoHistorico(history.state), null);
  inicializarHistorico(history, { current: 'Home', parentCategory: null }, history.href);
  adicionarNavegacaoAoHistorico(history, { current: 'Home', parentCategory: null }, history.href);

  assert.equal(history.entradas.length, 1);
});

test('abre telas e categorias por caminhos legíveis mesmo sem estado anterior do navegador', () => {
  const history = criarHistorico(null, 'http://example.test/automacao&documentos/inteligencia-organizacional');

  assert.deepEqual(lerNavegacaoDaUrl(history.href), {
    current: 'Inteligência Organizacional',
    parentCategory: 'Automação & Documentos',
  });
  assert.deepEqual(obterNavegacaoInicial(history, history.href), {
    current: 'Inteligência Organizacional',
    parentCategory: 'Automação & Documentos',
  });

  const categoria = 'http://example.test/automacao&documentos';
  assert.deepEqual(lerNavegacaoDaUrl(categoria), {
    current: 'Automação & Documentos',
    parentCategory: null,
  });
});

test('continua aceitando links antigos com parâmetros de tela', () => {
  assert.deepEqual(lerNavegacaoDaUrl('http://example.test/?tela=Automação%20%26%20Documentos'), {
    current: 'Automação & Documentos',
    parentCategory: null,
  });

});

test('a rota do Editor de Formulários retirado não abre mais uma tela', () => {
  const href = 'http://example.test/qualidade&configuracao/editor-de-formularios-com-ia';
  assert.equal(lerNavegacaoDaUrl(href), null);
  assert.deepEqual(obterNavegacaoInicial(criarHistorico(null, href), href), {
    current: 'Home',
    parentCategory: null,
  });
});
