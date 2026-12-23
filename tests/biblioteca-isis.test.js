import { test } from 'node:test';
import assert from 'node:assert/strict';
import { criarBiblioteca } from '../server/bibliotecaIsis/index.js';
import { criarArmazem } from '../server/bibliotecaIsis/armazem.js';
import { revisarBloco } from '../server/qaFluxo/isis/revisaoEtapa.js';

const biblioteca = () => criarBiblioteca({ armazem: criarArmazem({ memoria: true }) });
const carga = (mensagem = 'O campo "OBSERVACAO" não recebe cópia da etapa anterior.') => ({
  etapa: { nome: 'Vistoria', copias: [], campos: [] }, permitirNovos: false,
  apontamentos: [{ id: 'COP-01', tipo: 'copias', severidade: 'media', mensagem }],
});

async function revisar(lib, dados, codFluxo, veredito = 'confirmado') {
  let sistema;
  const resposta = await revisarBloco({ dono: 'd', modelo: 'm', carga: dados, codFluxo, biblioteca: lib,
    modelos: [{ id: 'm', entrada: 100000, saida: 4000 }],
    autenticacao: { conversar: async (_d, _m, mensagens) => {
      sistema = mensagens[0].content;
      return { texto: JSON.stringify({ resultados: [{ id: 'COP-01', veredito, severidade: 'media', motivo: 'Sem cópia configurada.' }] }), uso: {} };
    } } });
  return { resposta, sistema };
}

test('documento enviado vira referência e o veredito fica aprendido para a próxima auditoria', async () => {
  const lib = biblioteca();
  await lib.adicionarDocumento('regras.txt', Buffer.from('Norma interna: a cópia de campo do protocolo de vistoria é sempre obrigatória na etapa seguinte.'), 'ana');
  const primeira = await revisar(lib, carga(), 3);
  assert.match(primeira.sistema, /\[regras\.txt\] Norma interna/);
  assert.deepEqual(primeira.resposta.biblioteca.documentos, ['regras.txt']);
  const segunda = await revisar(lib, carga('O campo "OUTRO" não recebe cópia da etapa anterior.'), 9);
  assert.match(segunda.sistema, /já confirmado 1x e descartado 0x/);
  const [aprendizado] = lib.resumo().aprendizados;
  assert.deepEqual([aprendizado.confirmado, aprendizado.padrao], [2, 'O campo "…" não recebe cópia da etapa anterior.']);
});

test('correção da equipe prevalece no mesmo fluxo e orienta a Ísis nos demais', async () => {
  const lib = biblioteca();
  lib.corrigir({ codFluxo: 3, servico: 'Poda', tipo: 'copias', correto: 'nao-e-erro', explicacao: 'Observação é preenchida pelo vistoriador.',
    mensagem: 'O campo "OBSERVACAO" não recebe cópia da etapa anterior. — Ísis confirmou: falta.' }, 'ana');
  const mesmo = await revisar(lib, carga(), 3);
  assert.deepEqual([mesmo.resposta.resultados[0].veredito, mesmo.resposta.resultados[0].motivo],
    ['descartado', 'Correção da equipe: Observação é preenchida pelo vistoriador.']);
  assert.equal(lib.resumo().aprendizados.length, 0, 'o veredito corrigido não é aprendido');
  const outro = await revisar(lib, carga(), 4);
  assert.equal(outro.resposta.resultados[0].veredito, 'confirmado');
  assert.match(outro.sistema, /NÃO é problema.*Observação é preenchida pelo vistoriador/);
});

test('toda resposta usa o que a biblioteca sabe sobre o assunto', () => {
  const lib = biblioteca();
  lib.corrigir({ explicacao: 'Integração PRUC de pessoa usa valor fixo 1, sem campo do formulário.' }, 'ana');
  for (let i = 0; i < 20; i++) lib.corrigir({ explicacao: `Orientação sobre alertas número ${i}.` }, 'ana');
  lib.aprender({ apontamentos: [{ id: 'a', tipo: 'integracoes', mensagem: 'A integração "X" envia pessoa PRUC com campo.' }] },
    [{ id: 'a', veredito: 'confirmado', motivo: 'Campo no lugar do valor fixo.' }]);
  const texto = lib.paraResposta('Como configurar a integração PRUC de pessoa?');
  assert.match(texto, /PRUC de pessoa usa valor fixo 1/);
  assert.match(texto, /envia pessoa PRUC com campo/);
  const revisao = lib.paraRevisao({ etapa: { nome: 'Visita', integracoes: { 'PRUC pessoa': {} } }, apontamentos: [] });
  assert.match(revisao.correcoes[0], /PRUC/, 'orientação antiga e relevante não some atrás das mais novas');
});

test('chat recebe só trechos das áreas liberadas', () => {
  const lib = biblioteca();
  const fontes = texto => [...texto.matchAll(/\[([^\]]*README\.md)\]/g)].map(m => m[1]);
  const semAcesso = lib.paraResposta('Como funciona o QA do fluxo com a Ísis?', { areas: ['Solicitações'] });
  assert.equal(fontes(semAcesso).some(f => f.includes('qualidade-configuracao')), false);
  const comAcesso = lib.paraResposta('Como funciona o QA do fluxo com a Ísis?', { areas: ['Qualidade & Configuração'] });
  assert(fontes(comAcesso).some(f => f.includes('qa-do-fluxo')));
});
