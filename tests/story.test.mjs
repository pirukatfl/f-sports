import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIRST_TEAMS, MVP, PLAYERS, STEPS, pose, progressAt, sortTeams } from '../src/lib/scene/story.ts';

const all = (step, teams = FIRST_TEAMS) => Array.from({ length: PLAYERS }, (_, i) => pose(step, i, teams));

test('em nenhum passo dois bonecos ocupam o mesmo lugar', () => {
  for (let step = 0; step < STEPS; step++) {
    const list = all(step);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        assert.ok(Math.hypot(list[i].x - list[j].x, list[i].z - list[j].z) > 1.2, `passo ${step}: ${i} e ${j}`);
      }
    }
  }
});

test('resposta: dez com vaga e dois na espera', () => {
  const marks = all(2).map((p) => p.mark);
  assert.equal(marks.filter((m) => m === 'yes').length, 10);
  assert.equal(marks.filter((m) => m === 'wait').length, 2);
});

test('sorteio: cinco de cada lado, um goleiro para cada um e nunca igual ao anterior', () => {
  let teams = FIRST_TEAMS;
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < 200; n++) {
    const next = sortTeams(teams, random);
    assert.equal(next.home.length, 5);
    assert.equal(next.away.length, 5);
    assert.equal(new Set([...next.home, ...next.away]).size, 10);
    assert.deepEqual([next.home[0], next.away[0]].sort(), [0, 1]);
    assert.notDeepEqual([...next.home].sort(), [...teams.home].sort());
    teams = next;
  }
  // Sorte parada (sempre 0) também precisa mudar o resultado.
  const stuck = sortTeams(sortTeams(FIRST_TEAMS, () => 0), () => 0);
  assert.notDeepEqual([...stuck.home].sort(), [...sortTeams(FIRST_TEAMS, () => 0).home].sort());
});

test('MVP sobe no meio; a roda não passa na frente dele', () => {
  const list = all(4);
  assert.equal(list[MVP].y, 1);
  assert.ok(list.every((p, i) => i === MVP || i >= 10 || !(Math.abs(p.x) < 1.5 && p.z > 1)));
});

test('rolagem: começa em 0, termina no último e para em cada passo', () => {
  const centers = [100, 500, 900];
  assert.equal(progressAt(centers, 0), 0);
  assert.equal(progressAt(centers, 150), 0);
  assert.equal(progressAt(centers, 300), 0.5);
  assert.equal(progressAt(centers, 480), 1);
  assert.equal(progressAt(centers, 2000), 2);
  assert.equal(progressAt([], 10), 0);
});
