import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abasDoUsuario, paginaInicialDoUsuario, podeAbrir } from '../src/app/autenticacao/acessoAbas.js';
import { usuarioPorId, exigeSenha, senhaConfere } from '../src/app/autenticacao/usuariosTeste.js';

test('Gustavo e Isis pedem senha; Douglas e Matheus entram sem senha de teste', () => {
  assert.equal(exigeSenha('gustavo-berreto') && exigeSenha('isis-almeida'), true);
  assert.equal(senhaConfere('gustavo-berreto', '4321'), true);
  assert.equal(senhaConfere('isis-almeida', '1234'), false);
  assert.equal(senhaConfere('isis-almeida', ''), false);
  assert.equal(exigeSenha('douglas'), false);
  assert.equal(senhaConfere('douglas', ''), true);
  assert.equal(exigeSenha('matheus-arsenes'), false);
  assert.equal(senhaConfere('matheus-arsenes', ''), true);
});

test('Douglas vê só Home e Automação & Documentos; os demais usuários veem todas as abas', () => {
  const douglas = usuarioPorId('douglas');
  assert.deepEqual(abasDoUsuario(douglas).map((aba) => aba.label), ['Home', 'Automação & Documentos']);
  assert.equal(podeAbrir(douglas, 'Organização de Tarefas'), false);
  assert.equal(podeAbrir(douglas, 'Solicitações'), false);
  assert.equal(podeAbrir(douglas, 'Automação & Documentos'), true);
  assert.equal(podeAbrir(douglas, 'Verificação de Cadastro'), true);
  assert.equal(abasDoUsuario(usuarioPorId('gustavo-berreto')).length, 6);
  assert.equal(podeAbrir(usuarioPorId('isis-almeida'), 'Organização de Tarefas'), true);
  assert.equal(podeAbrir(usuarioPorId('gustavo-berreto'), 'Administração'), true);
  assert.equal(podeAbrir(douglas, 'Administração'), false);
});

test('Matheus acessa Home e Auditoria, sem acesso aos demais módulos', () => {
  const matheus = usuarioPorId('matheus-arsenes');
  assert.deepEqual(abasDoUsuario(matheus).map((aba) => aba.label), ['Home', 'Qualidade & Configuração']);
  assert.deepEqual(paginaInicialDoUsuario(matheus), {
    current: 'Auditoria',
    parentCategory: 'Qualidade & Configuração',
  });
  assert.equal(podeAbrir(matheus, 'Home'), true);
  assert.equal(podeAbrir(matheus, 'Auditoria'), true);
  assert.equal(podeAbrir(matheus, 'QA do fluxo'), true);
  assert.equal(podeAbrir(matheus, 'Qualidade & Configuração'), true);
  assert.equal(podeAbrir(matheus, 'Implantação IA'), false);
  assert.equal(podeAbrir(matheus, 'Solicitações'), false);
  assert.equal(podeAbrir(matheus, 'Automação & Documentos'), false);
  assert.equal(podeAbrir(matheus, 'Configuração da conta'), false);
});
