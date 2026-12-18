import { test } from 'node:test';
import assert from 'node:assert/strict';
import { responderIsis } from '../src/features/organizacao-tarefas/lib/isis.js';
import { estadoInicial } from '../src/features/organizacao-tarefas/lib/modelo.js';
import { reduzir } from '../src/features/organizacao-tarefas/lib/reducer.js';

const HOJE = '2026-12-16';
const gustavo = { id: 'gustavo-berreto', nome: 'Gustavo Barreto' };
let relogio = 0;
const acao = (extra) => ({ autor: gustavo.id, autorNome: gustavo.nome, agora: new Date(Date.UTC(2026, 11, 16, 12, 0, relogio++)).toISOString(), ...extra });

function cenario() {
  let estado = reduzir(estadoInicial(), acao({ tipo: 'QUADRO_CRIAR', dados: { nome: 'Projeto', tipo: 'pessoal' } }));
  const quadro = estado.quadros[0];
  const [aFazer, , , concluido] = quadro.etapas;
  const nova = (titulo, dados) => {
    estado = reduzir(estado, acao({ tipo: 'TAREFA_CRIAR', quadroId: quadro.id, dados: { titulo, etapaId: aFazer.id, responsaveis: [gustavo.id], ...dados } }));
  };
  nova('Revisar contrato', { prazo: '2026-12-10', prioridade: 'alta' });
  nova('Enviar relatório', { prazo: HOJE });
  nova('Planejar o próximo mês', {});
  nova('Tarefa de outra pessoa', { responsaveis: [] });
  nova('Já concluída', { etapaId: concluido.id });
  return { estado, quadros: estado.quadros };
}

test('Ísis responde demandas, atrasadas, vencimentos de hoje e resumo com base nos quadros', () => {
  const { quadros } = cenario();
  const contexto = { quadros, usuario: gustavo, hoje: HOJE, convites: [] };
  const demandas = responderIsis('Quais são minhas demandas?', contexto);
  assert.match(demandas.texto, /Gustavo, você tem 3 demandas abertas/);
  assert.deepEqual(demandas.itens.map((i) => i.titulo), ['Revisar contrato', 'Enviar relatório', 'Planejar o próximo mês']);
  assert.equal(demandas.itens[0].tom, 'erro');

  const atrasadas = responderIsis('o que está atrasado?', contexto);
  assert.deepEqual(atrasadas.itens.map((i) => i.titulo), ['Revisar contrato']);
  assert.deepEqual(responderIsis('O que vence hoje', contexto).itens.map((i) => i.titulo), ['Enviar relatório']);
  assert.deepEqual(responderIsis('tarefas de prioridade alta', contexto).itens.map((i) => i.titulo), ['Revisar contrato']);

  const resumo = responderIsis('Resumo dos quadros', contexto);
  assert.equal(resumo.itens[0].titulo, 'Projeto');
  assert.match(resumo.itens[0].detalhe, /5 tarefas · 1 concluída · 1 atrasada/);
});

test('Ísis fala de convites, avisa quando não entende e não inventa demandas', () => {
  const { quadros } = cenario();
  const outro = { id: 'isis-almeida', nome: 'Isis Almeida' };
  const vazio = responderIsis('quais são minhas demandas?', { quadros, usuario: outro, hoje: HOJE });
  assert.match(vazio.texto, /não tem demandas abertas/);
  assert.equal(vazio.itens.length, 0);
  assert.match(responderIsis('convites', { quadros, usuario: gustavo, hoje: HOJE, convites: [] }).texto, /não tem convites pendentes/);
  const convite = responderIsis('tenho convite?', { quadros, usuario: gustavo, hoje: HOJE, convites: [{ quadro: quadros[0], convidadoPor: 'Marina' }] });
  assert.match(convite.texto, /1 convite pendente/);
  assert.match(responderIsis('xyzzy', { quadros, usuario: gustavo, hoje: HOJE }).texto, /Não entendi bem/);
});
