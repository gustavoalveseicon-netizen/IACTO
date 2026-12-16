import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deslocarMes, diaLocal, rotuloDia, tempoRelativo, tituloDiaLongo, tituloMes } from '../src/features/organizacao-tarefas/components/quadro/tempo.js';

const agora = new Date(2026, 11, 16, 14, 30, 0);
const antes = (ms) => new Date(agora.getTime() - ms).toISOString();

test('tempoRelativo descreve a distância em português', () => {
  assert.equal(tempoRelativo(antes(10 * 1000), agora), 'agora mesmo');
  assert.equal(tempoRelativo(antes(5 * 60 * 1000), agora), 'há 5 min');
  assert.equal(tempoRelativo(antes(3 * 3600 * 1000), agora), 'há 3 h');
  assert.equal(tempoRelativo(antes(24 * 3600 * 1000), agora), 'há 1 dia');
  assert.equal(tempoRelativo(antes(3 * 24 * 3600 * 1000), agora), 'há 3 dias');
  assert.equal(tempoRelativo(new Date(2026, 11, 1, 9, 0).toISOString(), agora), '01/12/2026');
  assert.equal(tempoRelativo('lixo', agora), '');
  assert.equal(tempoRelativo(new Date(agora.getTime() + 60000).toISOString(), agora), 'agora mesmo');
});

test('rótulos de dia e de mês', () => {
  assert.equal(diaLocal(new Date(2026, 11, 16, 23, 59).toISOString()), '2026-12-16');
  assert.equal(rotuloDia('2026-12-16', '2026-12-16'), 'Hoje');
  assert.equal(rotuloDia('2026-12-15', '2026-12-16'), 'Ontem');
  assert.equal(rotuloDia('2026-12-11', '2026-12-16'), 'Sexta-feira, 11/12/2026');
  assert.equal(tituloDiaLongo('2026-12-16'), 'Quarta-feira, 16 de dezembro de 2026');
  assert.equal(tituloMes(2026, 11), 'Dezembro de 2026');
});

test('deslocarMes atravessa o ano', () => {
  assert.deepEqual(deslocarMes(2026, 11, 1), { ano: 2027, mes: 0 });
  assert.deepEqual(deslocarMes(2026, 0, -1), { ano: 2025, mes: 11 });
  assert.deepEqual(deslocarMes(2026, 5, 0), { ano: 2026, mes: 5 });
});
