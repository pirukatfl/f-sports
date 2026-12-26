import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periods, scorerText, topKeepers, topScorers } from '../src/lib/scorers.ts';
import { vibeAverageText } from '../src/lib/vibes.ts';

const row = (id, goals, assists = 0, games = 2, keeper_matches = 0, clean_sheets = 0) => ({ user_id: id, name: id, games, goals, assists, keeper_matches, clean_sheets });

test('empate divide a posição e só aparecem os cinco primeiros e quem olha', () => {
  const rows = [row('a', 5), row('b', 3), row('c', 3), row('d', 2), row('e', 1, 1), row('f', 1), row('g', 0, 1), row('h', 0)];
  assert.deepEqual(topScorers(rows, 'g').map((r) => [r.user_id, r.rank]), [['a', 1], ['b', 2], ['c', 2], ['d', 4], ['e', 5], ['g', 7]]);
  assert.deepEqual(topScorers(rows, 'h').map((r) => r.user_id), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(scorerText(row('a', 1, 2, 2)), '1 gol · 2 passes · 0,5 por jogo');
});

test('Paredão exige 3 partidas no gol', () => {
  const rows = [row('a', 0, 0, 1, 2, 2), row('b', 0, 0, 1, 4, 1), row('c', 0, 0, 1, 3, 2)];
  assert.deepEqual(topKeepers(rows, null).map((r) => r.user_id), ['c', 'b']);
});

test('mês e ano de Brasília viram o ano em dezembro', () => {
  assert.equal(periods('2026-12-31T23:00').month.to, '2027-01-01T00:00:00-03:00');
  assert.equal(periods('2026-03-10T10:00').year.from, '2026-01-01T00:00:00-03:00');
});

test('média da nota rápida em texto', () => {
  assert.equal(vibeAverageText(2.7, 3), 'Como te viram no último jogo: voou (2,7 de 3, em 3 votos).');
});
