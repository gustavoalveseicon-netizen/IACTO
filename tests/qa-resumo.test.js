import { test } from 'node:test';
import assert from 'node:assert/strict';
import { organizarDiagnostico } from '../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/isis/resumo.js';

function resultado(classificacao, severidade = null, impactoCliente = null) {
  return { parcial: false, itens: [{ id: 'campo:3:42', titulo: 'Análise / TXT_SERVICO', evidencias: ['E2'] }],
    evidencias: [{ id: 'E1', tipo: 'etapa', etapa: 3, dados: { nome: 'Análise', sequencia: 3 } },
      { id: 'E2', tipo: 'campo', etapa: 3, dados: {} }],
    resultados: [{ id: 'campo:3:42', classificacao, severidade, impactoCliente }] };
}

test('nota considera impacto do defeito e localiza a etapa', () => {
  const casos = [['critica', 70], ['alta', 85], ['media', 95], ['baixa', 98], ['informativa', 100]];
  for (const [sev, nota] of casos) {
    const r = organizarDiagnostico(resultado('defeito-confirmado', sev, 'nao'));
    assert.equal(r.percentual, nota);
    assert.equal(r.situacao, nota >= 95 ? 'Aprovado na configuração avaliada' : 'Não aprovado');
    assert.deepEqual(r.linhas[0].locais, ['Etapa 3 · Análise']);
    assert.equal(r.categorias.find(c => c.id === 'campos').estado, 'Com defeito');
    assert.equal(r.categorias.find(c => c.id === 'alertas').estado, 'Não avaliado');
  }
});

test('impacto no cliente bloqueia aprovação mesmo com nota alta', () => {
  const r = organizarDiagnostico(resultado('defeito-confirmado', 'baixa', 'sim'));
  assert.equal(r.percentual, 98);
  assert.equal(r.situacao, 'Não aprovado');
  assert.equal(r.bloqueioCliente, true);
});

test('pendências, coleta parcial e dados insuficientes não são aprovados', () => {
  for (const classificacao of ['investigar', 'inconclusivo']) {
    assert.equal(organizarDiagnostico(resultado(classificacao)).situacao, 'Em investigação');
  }
  assert.equal(organizarDiagnostico({ ...resultado('correto'), parcial: true }).situacao, 'Em investigação');
  assert.equal(organizarDiagnostico(resultado('defeito-confirmado', 'baixa', 'incerto')).situacao, 'Em investigação');
  assert.equal(organizarDiagnostico({ ...resultado('correto'), itens: [] }).situacao, 'Em investigação');
  assert.equal(organizarDiagnostico(resultado('correto')).situacao, 'Aprovado na configuração avaliada');
});

test('categorias de fontes e achados clássicos preservam etapas e contexto geral', () => {
  const r = resultado('correto');
  r.evidencias.push({ id: 'E3', tipo: 'etapa', etapa: 4, dados: { nome: 'Comunicação', sequencia: 4 } },
    { id: 'E4', tipo: 'achado-qa', dados: { tipo: 'copias', etapas: [{ codEtapa: 3 }, { codEtapa: 4 }] } },
    { id: 'E5', tipo: 'responsabilidades', dados: {} });
  r.itens.push({ id: 'qa:1', titulo: 'Cópia de campo', evidencias: ['E4'] },
    { id: 'fonte:responsabilidades:geral', titulo: 'Serviço / Responsabilidades', evidencias: ['E5'] });
  r.resultados.push({ id: 'qa:1', classificacao: 'investigar' },
    { id: 'fonte:responsabilidades:geral', classificacao: 'correto' });
  const resumo = organizarDiagnostico(r);
  assert.deepEqual(resumo.linhas[1].locais, ['Etapa 3 · Análise', 'Etapa 4 · Comunicação']);
  assert.equal(resumo.linhas[1].categoria, 'copias');
  assert.equal(resumo.linhas[2].contextoGeral, true);
  assert.equal(resumo.categorias.find(c => c.id === 'responsabilidades').estado, 'Aprovado');
  assert.equal(resumo.categorias.find(c => c.id === 'copias').estado, 'Em investigação');
});
