import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarMensagem } from '../src/features/assistente/navegacao.js';
import { montarGuiaIacto, montarSistemaGeral } from '../src/features/assistente/conhecimento.js';

test('identifica perguntas de navegação e mantém o caminho correto do QA', () => {
  const resultado = interpretarMensagem('Onde eu faço o QA do fluxo?');
  assert.equal(resultado.tipo, 'navegacao');
  assert.equal(resultado.destino.atual, 'QA do fluxo');
  assert.equal(resultado.destino.pai, 'Auditoria');
  assert.equal(resultado.destino.aba, 'Qualidade & Configuração');
  assert.equal(interpretarMensagem('Onde ficam minhas tarefas?').destino.atual, 'Organização de Tarefas');
});

test('confirmação e cancelamento só se aplicam a um destino pendente', () => {
  const destino = interpretarMensagem('Onde fica a Auditoria?').destino;
  assert.equal(interpretarMensagem('sim', destino).destino, destino);
  assert.equal(interpretarMensagem('Sim, me leve!', destino).destino, destino);
  assert.equal(interpretarMensagem('não, obrigado', destino).tipo, 'cancelar');
  assert.equal(interpretarMensagem('sim').tipo, 'avancada');
});

test('oferece navegação para verificação de OS duplicada após perguntas de localização', () => {
  const resultado = interpretarMensagem('Como vou para Verificação de OS duplicada?');
  assert.equal(resultado.tipo, 'navegacao');
  assert.deepEqual(
    { atual: resultado.destino.atual, pai: resultado.destino.pai, aba: resultado.destino.aba, caminho: resultado.destino.caminho },
    { atual: 'Verificação de OS duplicada', pai: 'Automação', aba: 'Automação & Documentos', caminho: 'Automação & Documentos → Automação → Verificação de OS duplicada' },
  );
  assert.equal(interpretarMensagem('Onde ficam as OS duplicadas?').tipo, 'navegacao');
  assert.equal(interpretarMensagem('Como vou analisar OS duplicadas?').tipo, 'avancada');
  assert.equal(interpretarMensagem('sim', resultado.destino).tipo, 'confirmar');
});

test('perguntas sem intenção de navegação seguem para a Ísis', () => {
  assert.equal(interpretarMensagem('Analise o QA do fluxo e explique os erros').tipo, 'avancada');
  assert.equal(interpretarMensagem('Qual é o clima hoje?').tipo, 'avancada');
  assert.equal(interpretarMensagem('Olá!').tipo, 'saudacao');
});

test('guia da Ísis respeita abas e administração da conta', () => {
  const restrito = montarGuiaIacto({ abas: ['Qualidade & Configuração'], admin: false });
  assert.match(restrito, /Qualidade & Configuração → Auditoria → QA do fluxo/);
  assert.doesNotMatch(restrito, /Ações em Lote|Inteligência Organizacional|Administração|Organização de Tarefas/);
  assert.match(restrito, /Reportar/);
  const admin = montarGuiaIacto({ abas: [], admin: true });
  assert.match(admin, /Administração fica no botão/);
  assert.doesNotMatch(admin, /QA do fluxo|Acompanhamento de OSs/);
  assert.match(montarSistemaGeral(admin), /GUIA DE FUNCIONALIDADES DO IACTO:/);
});
