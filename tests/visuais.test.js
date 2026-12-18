import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolverVisualInicial, VISUAL_BASICO, VISUAL_CLARO_MODERNO, VISUAL_ESCURO_MODERNO, VISUAL_ESCURO_CLASSICO } from '../src/app/tema/visuais.js';

test('sem escolha explícita o visual inicial é Básico', () => {
  assert.equal(resolverVisualInicial(null), VISUAL_BASICO);
  assert.equal(resolverVisualInicial(undefined), VISUAL_BASICO);
});

test('a escolha salva mantém qualquer um dos quatro visuais', () => {
  assert.equal(resolverVisualInicial(VISUAL_BASICO), VISUAL_BASICO);
  assert.equal(resolverVisualInicial(VISUAL_CLARO_MODERNO), VISUAL_CLARO_MODERNO);
  assert.equal(resolverVisualInicial(VISUAL_ESCURO_MODERNO), VISUAL_ESCURO_MODERNO);
  assert.equal(resolverVisualInicial(VISUAL_ESCURO_CLASSICO), VISUAL_ESCURO_CLASSICO);
});

test('preferência desconhecida ou antiga retorna ao Básico', () => {
  assert.equal(resolverVisualInicial('visual-removido'), VISUAL_BASICO);
  assert.equal(resolverVisualInicial('escuro'), VISUAL_BASICO);
  assert.equal(resolverVisualInicial(''), VISUAL_BASICO);
});
