import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUICK_SPORTS, parseNames, quickDraw, quickLines, quickIssue, quickShareText } from '../src/lib/quick-draw.ts';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('parseNames limpa numeração e reconhece goleiros', () => {
  const r = parseNames('1. Ana\n2) Beto*\n*Carla\n- Davi (g)\n\n• Edu [GOL]\n  Fabi   Souza  ');
  assert.deepEqual(r, [
    { name: 'Ana', keeper: false },
    { name: 'Beto', keeper: true },
    { name: 'Carla', keeper: true },
    { name: 'Davi', keeper: true },
    { name: 'Edu', keeper: true },
    { name: 'Fabi Souza', keeper: false },
  ]);
});

test('parseNames aceita uma linha separada por vírgula', () => {
  assert.deepEqual(parseNames('Ana, Beto*; Carla').map((p) => p.name), ['Ana', 'Beto', 'Carla']);
});

test('quickIssue', () => {
  const ps = parseNames('a\nb\nc');
  assert.equal(quickIssue(ps, 2), null);
  assert.match(quickIssue(ps, 4), /Faltam nomes/);
  assert.match(quickIssue(ps, 1), /times/);
  assert.match(quickIssue(ps, 9), /times/);
});

test('quickDraw: 3 times, um goleiro por time, tamanhos parecidos, ninguém repetido', () => {
  const ps = parseNames(Array.from({ length: 17 }, (_, i) => `J${i + 1}${i < 3 ? '*' : ''}`).join('\n'));
  for (let seed = 1; seed <= 30; seed++) {
    const r = quickDraw(ps, 3, 5, true, mulberry32(seed));
    assert.equal(r.teams.length, 3);
    for (const t of r.teams) {
      assert.equal(t.filter((p) => p.keeper).length, 1);
      assert.ok(t[0].keeper);
      assert.equal(t.length, 5);
    }
    assert.equal(r.bench.length, 2);
    const all = [...r.teams.flat(), ...r.bench].map((p) => p.name).sort();
    assert.deepEqual(all, ps.map((p) => p.name).sort());
  }
});

test('quickDraw: goleiros a mais jogam na linha; esporte sem goleiro ignora a marca', () => {
  const ps = parseNames('a*\nb*\nc*\nd\ne\nf');
  const r = quickDraw(ps, 2, 3, true, mulberry32(7));
  assert.deepEqual(r.teams.map((t) => t.filter((p) => p.keeper).length), [1, 1]);
  assert.equal(r.teams[0].length + r.teams[1].length, 6);
  const v = quickDraw(ps, 2, 3, false, mulberry32(7));
  assert.equal(v.teams.flat().filter((p) => p.keeper).length, 0);
});

test('quickDraw: poucos nomes dividem igualmente e texto de compartilhar', () => {
  const r = quickDraw(parseNames('a\nb\nc\nd\ne'), 2, 11, false, mulberry32(3));
  assert.deepEqual(r.teams.map((t) => t.length).sort(), [2, 3]);
  assert.match(quickShareText(quickDraw(parseNames('a*\nb'), 2, 5, true, mulberry32(1)), 'Futsal'), /Sorteio de Futsal[\s\S]*🧤 a[\s\S]*Sorteio feito no https:\/\/f-sports\.app\.br$/);
});

test('quickLines: formação do esporte quando bate; senão divide em linhas de até 6 que somam os titulares', () => {
  assert.deepEqual(quickLines(5, true, [1, 2, 1]), [1, 2, 1]);
  assert.deepEqual(quickLines(6, false, [3, 3]), [3, 3]);
  for (const sport of QUICK_SPORTS) {
    assert.equal(quickLines(sport.perTeam, sport.goalkeeper, sport.lines).reduce((a, b) => a + b, 0), sport.perTeam - (sport.goalkeeper ? 1 : 0));
  }
  for (let n = 1; n <= 15; n++)
    for (const gk of [true, false]) {
      const l = quickLines(n, gk);
      if (n - (gk ? 1 : 0) < 1) continue;
      assert.equal(l.reduce((a, b) => a + b, 0) + (gk ? 1 : 0), n);
      assert.ok(l.length <= 5 && l.every((x) => x >= 1 && x <= 6));
    }
});

test('parseNames: vírgula, ponto e vírgula, numeração na mesma linha e mistura com linhas', () => {
  const names = (t) => parseNames(t).map((p) => p.name);
  assert.deepEqual(names('1. Ana 2. Beto* 3. Carla'), ['Ana', 'Beto', 'Carla']);
  assert.deepEqual(names('1) Ana, 2) Beto; 3) Carla'), ['Ana', 'Beto', 'Carla']);
  assert.deepEqual(names('Ana, Beto\nCarla; Davi (g)\n5. Edu 6. Fabi'), ['Ana', 'Beto', 'Carla', 'Davi', 'Edu', 'Fabi']);
  assert.deepEqual(parseNames('Ana,Beto*,,Carla').map((p) => p.keeper), [false, true, false]);
  assert.deepEqual(names('João Pedro 2, Zé'), ['João Pedro 2', 'Zé']);
});
