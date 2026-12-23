import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revisarRelatorio, aplicarVereditos } from '../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/isis/revisao.js';
import { qaAnalisar } from '../src/features/Modulos/qualidade-configuracao/auditoria/qa-do-fluxo/original/analise.js';
import { revisarBloco } from '../server/qaFluxo/isis/revisaoEtapa.js';

const etapa = (codEtapa, nome, dados = {}) => ({ codEtapa, nome, sequencia: codEtapa, campos: [{ nome: 'CAMPO', codCampo: 2 }],
  integracoes: {}, alertas: [], eventos: [], estruturaAdm: { encontrada: true, vazia: false }, estruturaExe: { encontrada: true, vazia: false },
  estruturaCon: { encontrada: false }, acoes: [], ...dados });
function relatorio() {
  const etapas = [etapa(1, 'Abertura', { estruturaAdm: { encontrada: true, vazia: true },
    acoes: [{ nome: 'Avançar', destinos: [2], regras: [] }] }),
  etapa(2, 'Vistoria', { acoes: [{ nome: 'Concluir', destinos: [], regras: [], etapaSeguinteFim: true }] })];
  return { svc: { nome: 'Serviço fictício', codFluxo: 3 }, etapas, copias: [], achados: qaAnalisar(etapas, [], []) };
}

test('a Ísis revisa uma etapa por vez, em blocos, e o veredito dela é o resultado oficial', async () => {
  const chamadas = [], andamento = [];
  const resultado = await revisarRelatorio(relatorio(), { modelo: 'm', progresso: etapas => andamento.push(etapas),
    chamar: async carga => {
      chamadas.push(carga);
      const resultados = carga.apontamentos.map(a => a.id.startsWith('ISI-') ? { id: a.id, veredito: 'confirmado', severidade: 'alta', motivo: 'Comprovado.' }
        : a.tipo === 'estruturas' ? { id: a.id, veredito: 'descartado', motivo: 'Estrutura herdada.' }
          : { id: a.id, veredito: 'confirmado', severidade: 'baixa', motivo: 'Confere.' });
      const novos = carga.etapa.nome === 'Vistoria' && carga.permitirNovos
        ? [{ tipo: 'campos', severidade: 'alta', referencia: 'CAMPO', mensagem: 'Sem legenda.' },
          { tipo: 'copias', severidade: 'alta', referencia: 'CAMPO', mensagem: 'Falta cópia.' }] : [];
      return { resultados, novos, uso: { total: 1 } };
    } });
  assert.deepEqual(chamadas.map(c => [c.etapa.nome, c.apontamentos.map(a => a.tipo)]),
    [['Abertura', ['estruturas']], ['Abertura', []], ['Vistoria', ['copias']], ['Vistoria', []], ['Vistoria', ['campos']]],
    'uma etapa por vez: blocos com apontamentos, restante e confirmação do que a Ísis levantou');
  assert.equal(resultado.achados.some(a => a.tipo === 'estruturas'), false);
  assert.equal(resultado.isis.descartados.length, 1);
  const copia = resultado.achados.find(a => a.tipo === 'copias' && !a.id.startsWith('ISI-'));
  assert.equal(copia.severidade, 'baixa');
  assert.match(copia.mensagem, /Ísis confirmou: Confere/);
  const novos = resultado.achados.filter(a => a.id.startsWith('ISI-'));
  assert.equal(novos.length, 1, 'cópia nova da Ísis é ignorada e o restante só entra confirmado');
  assert.equal(novos[0].severidade, 'alta');
  assert.deepEqual(resultado.isis.etapas.map(e => [e.confirmados, e.descartados, e.novos, e.naoVerificados]), [[0, 1, 0, 0], [1, 0, 1, 0]]);
  assert(andamento.at(-1).every(e => e.estado === 'concluida'));
  assert.deepEqual(aplicarVereditos(qaAnalisar(relatorio().etapas, [], []), resultado.isis).achados.map(a => a.id), resultado.achados.map(a => a.id));
});

test('a Ísis recebe os manuais do assunto do bloco, até onde o modelo comporta', async () => {
  const sistema = [];
  const revisar = (carga, entrada) => revisarBloco({ dono: 'd', modelo: 'm', carga, modelos: [{ id: 'm', entrada, saida: 4000 }],
    autenticacao: { conversar: async (_dono, _modelo, mensagens) => {
      sistema.push(mensagens[0].content);
      return { texto: '{"resultados":[]}', uso: {} };
    } } });
  const estruturas = { etapa: { nome: 'Abertura', estruturaExecucao: { vazia: false } }, apontamentos: [] };
  const completo = await revisar(estruturas, 100000);
  assert.match(sistema[0], /uma estrutura administradora e uma executora/);
  assert.doesNotMatch(sistema[0], /CEP: entrada/);
  assert.equal(completo.manuais.completo, true);
  assert(completo.manuais.nomes.includes('Primeiros passos ACTO'));
  const pequeno = await revisar(estruturas, Buffer.byteLength(sistema[0]) - 100);
  assert.equal(pequeno.manuais.completo, false, 'modelo pequeno revisa mesmo sem caber todas as regras');
  assert(sistema[1].length < sistema[0].length);
});

test('bloco que falha é dividido e o que não der para verificar fica marcado', async () => {
  const etapas = [etapa(1, 'Abertura', { acoes: [], estruturaAdm: { encontrada: true, vazia: true }, estruturaExe: { encontrada: true, vazia: true },
    integracoes: { A: { parametros: [] }, B: { parametros: [] } } })];
  const base = { svc: { nome: 'S', codFluxo: 3 }, etapas, copias: [], achados: qaAnalisar(etapas, [], []) };
  const tamanhos = [];
  const resultado = await revisarRelatorio(base, { modelo: 'm', chamar: async carga => {
    tamanhos.push(carga.apontamentos.length);
    if (carga.apontamentos.length > 1 || carga.apontamentos[0]?.mensagem.includes('"B"')) throw Object.assign(new Error('Resposta truncada'), { status: 502 });
    return { resultados: carga.apontamentos.map(a => ({ id: a.id, veredito: 'verificar', severidade: a.severidade, motivo: 'Sem dados.' })), novos: [] };
  } });
  assert(tamanhos.includes(2) && tamanhos.includes(1));
  assert.equal(resultado.isis.etapas[0].naoVerificados, 1);
  assert.match(resultado.achados.find(a => a.mensagem.includes('"B"')).mensagem, /Não verificado pela Ísis/);
  const expirada = await revisarRelatorio(base, { modelo: 'm', chamar: async () => { throw Object.assign(new Error('Conecte a Ísis.'), { status: 428 }); } });
  assert.equal(expirada.isis.erro, 'Conecte a Ísis.');
  assert(expirada.achados.every(a => a.isis.veredito === 'nao-verificado'));
});
