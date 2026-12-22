import test from 'node:test';
import assert from 'node:assert/strict';
import { clampScore, normalizeScore, scoreDone, scoreError, scoreText } from '../src/lib/score.ts';

test('placar fica entre 0 e 99', () => {
  assert.equal(clampScore(-3), 0);
  assert.equal(clampScore(120), 99);
  assert.equal(clampScore(4.7), 4);
  assert.equal(clampScore(Number.NaN), 0);
});

test('lê a linha de game_score', () => {
  assert.deepEqual(normalizeScore([{ score_a: 3, score_b: 1 }]), { a: 3, b: 1 });
  assert.equal(normalizeScore([]), null);
  assert.equal(normalizeScore(null), null);
  assert.equal(normalizeScore([{ score_a: null, score_b: null }]), null);
});

test('texto do resultado', () => {
  assert.equal(scoreText({ a: 2, b: 2 }), 'Empate em 2 a 2');
  assert.equal(scoreText({ a: 5, b: 3 }), 'Vermelho venceu por 5 a 3');
  assert.equal(scoreText({ a: 1, b: 4 }), 'Azul venceu por 4 a 1');
  assert.equal(scoreDone(null), 'Placar apagado.');
  assert.match(scoreError('PT409'), /em andamento/);
  assert.match(scoreError('x'), /Tente de novo/);
});

test('resumo da rodada', async () => {
  const { roundSummary } = await import('../src/lib/score.ts');
  assert.equal(
    roundSummary('Pelada', 'sáb, 20/12', { a: 4, b: 2 }, 10, ['Ana']),
    '⚽ Pelada · sáb, 20/12\nVermelho 4 × 2 Azul. Vermelho venceu por 4 a 2.\n10 jogadores em campo.\nMVP: Ana 👑',
  );
  assert.equal(roundSummary('Pelada', 'hoje', { a: 0, b: 0 }, 0, []), '⚽ Pelada · hoje\nVermelho 0 × 0 Azul. Empate em 0 a 0.');
});
