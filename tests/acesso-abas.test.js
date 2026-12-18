import { test } from 'node:test';
import assert from 'node:assert/strict';
import { abasDoUsuario, podeAbrir } from '../src/app/autenticacao/acessoAbas.js';
import { usuarioPorId, exigeSenha, senhaConfere } from '../src/app/autenticacao/usuariosTeste.js';

test('Gustavo e Isis pedem a senha de teste; Douglas entra sem senha', () => {
  assert.equal(exigeSenha('gustavo-berreto') && exigeSenha('isis-almeida'), true);
  assert.equal(senhaConfere('gustavo-berreto', '4321'), true);
  assert.equal(senhaConfere('isis-almeida', '1234'), false);
  assert.equal(senhaConfere('isis-almeida', ''), false);
  assert.equal(exigeSenha('douglas'), false);
  assert.equal(senhaConfere('douglas', ''), true);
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
