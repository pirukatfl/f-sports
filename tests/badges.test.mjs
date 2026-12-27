import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BADGES, earnedBadges, nextBadge, progressText } from '../src/lib/badges.ts';
import { chosen, mineItems, season, teamItems } from '../src/lib/recap.ts';

const row = (badge, progress, target, earned_at = null) => ({ badge, progress, target, earned_at });

test('conquistas: cada uma tem nome e uma frase', () => {
  assert.equal(Object.keys(BADGES).length, 6);
  for (const b of Object.values(BADGES)) assert.match(b.how, /^[^.]+\.$/);
});

test('próxima: a mais perto, sem as ganhas nem chaves desconhecidas', () => {
  const rows = [row('seguidos', 3, 5), row('primeiro', 1, 1, '2026-01-01'), row('cinquenta', 40, 50), row('outra', 1, 1)];
  assert.equal(nextBadge(rows).badge, 'cinquenta');
  assert.deepEqual(earnedBadges(rows).map((r) => r.badge), ['primeiro']);
  assert.equal(nextBadge([row('seguidos', 5, 5, 'x')]), null);
  assert.equal(nextBadge([row('primeiro', 0, 1), row('fechou', 0, 1)]).badge, 'primeiro');
  assert.equal(progressText(row('seguidos', 3, 5)), '3 de 5');
  assert.equal(progressText(row('fechou', 0, 1)), '');
});

test('retrospectiva: dezembro, aniversário e o resto do ano', () => {
  assert.equal(season('2026-12-27T10:00', '2026-05-01T12:00:00Z').title, '2026');
  const year = season('2027-05-10T10:00', '2026-05-20T12:00:00Z');
  assert.deepEqual([year.title, year.from], ['1 ano de time', '2026-05-10T10:00:00-03:00']);
  assert.equal(season('2028-05-10T10:00', '2026-05-20T12:00:00Z').title, '2 anos de time');
  // primeiro mês do time não é aniversário
  assert.equal(season('2026-05-10T10:00', '2026-05-01T12:00:00Z'), null);
  assert.equal(season('2027-06-10T10:00', '2026-05-20T12:00:00Z'), null);
  // 1º de junho às 01:00 UTC ainda é maio em Brasília
  assert.ok(season('2027-05-31T23:00', '2026-06-01T01:00:00Z'));
});

test('retrospectiva: número zerado não é oferecido e a pessoa escolhe', () => {
  const mine = mineItems({ games: 10, goals: 1, assists: 0, clean_sheets: 0, mvps: 2, badges: ['seguidos', 'nada'] }, BADGES);
  assert.deepEqual(mine.map((i) => `${i.value} ${i.label}`), ['10 jogos', '1 gol', '2 vezes MVP', '1 conquista: 5 seguidos']);
  const team = teamItems({ games: 9, players: 12, matches: 0, goals: 0, top_name: 'Ana', top_games: 8 });
  assert.deepEqual(team.map((i) => i.key), ['jogos', 'gente', 'presenca']);
  assert.deepEqual(chosen(team, 'presenca,jogos,x').map((i) => i.key), ['jogos', 'presenca']);
  assert.deepEqual(chosen(team, ''), []);
  assert.equal(chosen(team, null).length, 3);
});
