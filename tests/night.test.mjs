import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEvents, goalText, nightScorers, balanceTeams, clockText, dueReason, elapsedMs, maxSides, nextMatch, nightSummaryText, rulesText, standings, DEFAULT_RULES } from '../src/lib/night.ts';

const at = (s) => new Date(Date.UTC(2027, 0, 1, 20, 0, s)).toISOString();
const sides = (n) => Array.from({ length: n }, (_, i) => ({ side: i + 1, name: `T${i + 1}`, color: '#000000', players: [] }));
const state = (n = 3) => ({ sides: sides(n), matches: [], rules: DEFAULT_RULES });
const match = (seq, a, b, sa, sb) => ({ id: `m${seq}`, seq, side_a: a, side_b: b, ended_at: at(seq), score_a: sa, score_b: sb, winner: sa === sb ? null : sa > sb ? a : b, goals: [] });
const rules = { tie: 'both', max_wins: 0 };
/** Joga a sugestão com o placar dado e devolve a próxima. */
const play = (n, results, r = rules) => {
  const done = [];
  for (const [sa, sb] of results) {
    const [a, b] = nextMatch(sides(n), done, r);
    done.push(match(done.length + 1, a, b, sa, sb));
  }
  return nextMatch(sides(n), done, r);
};

test('placar: gol, desfazer fora de ordem, toque repetido', () => {
  const start = { id: 's', kind: 'start', match_id: 'm', side: 1, other: 2, at: at(0) };
  const g1 = { id: 'g1', kind: 'goal', match_id: 'm', side: 1, at: at(1) };
  const g2 = { id: 'g2', kind: 'goal', match_id: 'm', side: 2, at: at(2) };
  const s = applyEvents(state(), [start, { id: 'v', kind: 'void', ref: 'g2', at: at(3) }, g1, g1, g2]);
  assert.deepEqual([s.matches[0].score_a, s.matches[0].score_b, s.matches[0].winner], [1, 0, null]);
  const end = applyEvents(s, [{ id: 'e', kind: 'end', match_id: 'm', reason: 'manual', at: at(4) }]);
  assert.equal(end.matches[0].winner, 1);
  assert.equal(applyEvents(end, [start]).matches.length, 1);
});

test('cronômetro: pausa não conta e o fim congela', () => {
  const s = applyEvents(state(), [
    { id: 's', kind: 'start', match_id: 'm', side: 1, other: 2, at: at(0) },
    { id: 'p', kind: 'pause', match_id: 'm', at: at(60) },
    { id: 'r', kind: 'resume', match_id: 'm', at: at(180) },
  ]);
  assert.equal(elapsedMs(s.matches[0], Date.parse(at(240))), 120_000);
  assert.equal(clockText(120_000), '02:00');
  const ended = applyEvents(s, [{ id: 'e', kind: 'end', match_id: 'm', reason: 'time', at: at(300) }]);
  assert.equal(elapsedMs(ended.matches[0], Date.parse(at(999))), 180_000);
});

test('fim pela regra: gols e tempo', () => {
  const s = applyEvents(state(), [
    { id: 's', kind: 'start', match_id: 'm', side: 1, other: 2, at: at(0) },
    { id: 'a', kind: 'goal', match_id: 'm', side: 1, at: at(1) },
    { id: 'b', kind: 'goal', match_id: 'm', side: 1, at: at(2) },
  ]);
  assert.equal(dueReason(s.matches[0], DEFAULT_RULES, Date.parse(at(10))), 'goals');
  assert.equal(dueReason(s.matches[0], { ...DEFAULT_RULES, goals: 0 }, Date.parse(at(10))), null);
  assert.equal(dueReason(s.matches[0], { ...DEFAULT_RULES, goals: 0 }, Date.parse(at(600))), 'time');
});

test('fila: vencedor fica', () => {
  assert.deepEqual(nextMatch(sides(3), [], rules), [1, 2]);
  assert.deepEqual(play(3, [[1, 0]]), [1, 3]);
  assert.deepEqual(play(3, [[1, 0], [0, 1]]), [3, 2]);
  assert.deepEqual(play(4, [[0, 2]]), [2, 3]);
  assert.deepEqual(play(2, [[1, 0]]), [1, 2]);
});

test('fila: empate', () => {
  assert.deepEqual(play(4, [[1, 1]]), [3, 4]);
  assert.deepEqual(play(8, [[0, 0], [0, 0]]), [5, 6]);
  // 3 times: sai quem está há mais tempo (o 1, que já vinha em quadra)
  assert.deepEqual(play(3, [[1, 0], [0, 0]]), [3, 2]);
  assert.deepEqual(play(3, [[1, 0], [0, 0]], { tie: 'champion', max_wins: 0 }), [1, 2]);
});

test('fila: limite de vitórias tira o vencedor', () => {
  assert.deepEqual(play(4, [[1, 0], [1, 0]], { tie: 'both', max_wins: 2 }), [4, 2]);
});

test('times: um goleiro por time, tamanhos parecidos', () => {
  const players = Array.from({ length: 16 }, (_, i) => ({ id: String(i), score: 50 + i, keeper: i < 3 }));
  const teams = balanceTeams(players, 3, () => 0.5);
  assert.deepEqual(teams.map((t) => t.length).sort(), [5, 5, 6]);
  assert.deepEqual(teams.map((t) => t.filter((p) => p.keeper).length), [1, 1, 1]);
  assert.equal(new Set(teams.flat().map((p) => p.id)).size, 16);
  assert.deepEqual([maxSides(3), maxSides(15), maxSides(40)], [1, 7, 8]);
});

test('tabela, resumo e regras em texto', () => {
  const s = { sides: sides(3), matches: [match(1, 1, 2, 2, 0), match(2, 1, 3, 1, 1)] };
  assert.deepEqual(standings(s).map((x) => [x.side, x.wins, x.draws]), [[1, 1, 1], [3, 0, 1], [2, 0, 0]]);
  assert.match(nightSummaryText('Time', 'qui', s), /2 partidas[\s\S]*T1: 1 vitória[\s\S]*T1 2 × 0 T2/);
  assert.equal(rulesText(DEFAULT_RULES), '10 min ou 2 gols, vencedor fica, empate sai');
});

test('autor do gol: vale o último toque e o placar não muda', () => {
  const at = '2026-01-01T20:00:00.000Z';
  const sides = [{ side: 1, name: 'Preto', color: '#000000', players: [{ id: 'a', name: 'Ana', keeper: false }, { id: 'b', name: 'Bia', keeper: false }] }, { side: 2, name: 'Branco', color: '#ffffff', players: [] }];
  const state = { sides, matches: [] };
  const events = [
    { id: 's', kind: 'start', match_id: 'm', side: 1, other: 2, at },
    { id: 'g', kind: 'goal', match_id: 'm', side: 1, at },
    { id: 'x', kind: 'author', ref: 'g', scorer: 'a', assist: null, own_goal: false, at },
    { id: 'y', kind: 'author', ref: 'g', scorer: 'a', assist: 'b', own_goal: false, at },
  ];
  const m = applyEvents(state, events).matches[0];
  assert.equal(m.score_a, 1);
  assert.equal(goalText(sides, m.goals[0]), 'Ana, passe de Bia');
  assert.equal(goalText(sides, { own_goal: true, scorer: null }), 'Gol contra');
  assert.equal(goalText(sides, {}), 'Sem autor');
});

test('artilheiro da noite ignora gol contra e junta os empatados', () => {
  const sides = [{ side: 1, players: [{ id: 'a', name: 'Bia' }, { id: 'b', name: 'Ana' }] }];
  const goals = [{ scorer: 'a' }, { scorer: 'b' }, { scorer: 'c', own_goal: true }, { scorer: null }];
  assert.deepEqual(nightScorers({ sides, matches: [{ goals }] }), { goals: 1, names: ['Ana', 'Bia'] });
  assert.equal(nightScorers({ sides, matches: [] }), null);
});
