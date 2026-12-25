import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUICK_SPORTS, parseNames, quickDraw, quickLines, quickIssue, quickShareText, parseSaved } from '../src/lib/quick-draw.ts';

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
    const r = quickDraw(ps, 3, 5, true, 0, mulberry32(seed));
    assert.equal(r.teams.length, 3);
    for (const t of r.teams) {
      assert.equal(t.filter((p) => p.keeper).length, 1);
      assert.ok(t[0].keeper);
      assert.equal(t.length, 5);
    }
    assert.equal(r.benches.flat().length, 2);
    const all = [...r.teams.flat(), ...r.benches.flat()].map((p) => p.name).sort();
    assert.deepEqual(all, ps.map((p) => p.name).sort());
  }
});

test('quickDraw: goleiros a mais jogam na linha; esporte sem goleiro ignora a marca', () => {
  const ps = parseNames('a*\nb*\nc*\nd\ne\nf');
  const r = quickDraw(ps, 2, 3, true, 0, mulberry32(7));
  assert.deepEqual(r.teams.map((t) => t.filter((p) => p.keeper).length), [1, 1]);
  assert.equal(r.teams[0].length + r.teams[1].length, 6);
  const v = quickDraw(ps, 2, 3, false, 0, mulberry32(7));
  assert.equal(v.teams.flat().filter((p) => p.keeper).length, 0);
});

test('quickDraw: poucos nomes dividem igualmente e texto de compartilhar', () => {
  const r = quickDraw(parseNames('a\nb\nc\nd\ne'), 2, 11, false, 0, mulberry32(3));
  assert.deepEqual(r.teams.map((t) => t.length).sort(), [2, 3]);
  assert.match(quickShareText(quickDraw(parseNames('a*\nb'), 2, 5, true, 0, mulberry32(1)), 'Futsal'), /Sorteio de Futsal[\s\S]*🧤 a[\s\S]*Sorteio feito no https:\/\/f-sports\.app\.br$/);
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

test('quickDraw: reservas informadas são separadas entre os times', () => {
  const ps = parseNames(Array.from({ length: 16 }, (_, i) => `J${i + 1}${i < 2 ? '*' : ''}`).join('\n'));
  for (let seed = 1; seed <= 30; seed++) {
    // 3 times de 5: 15 vagas, mas 4 ficam de reserva → 12 titulares (4 por time), reservas 1-2 por time.
    const r = quickDraw(ps, 3, 5, true, 4, mulberry32(seed));
    assert.deepEqual(r.teams.map((t) => t.length), [4, 4, 4]);
    assert.equal(r.benches.flat().length, 4);
    const sizes = r.benches.map((b) => b.length);
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1);
    assert.deepEqual([...r.teams.flat(), ...r.benches.flat()].map((p) => p.name).sort(), ps.map((p) => p.name).sort());
  }
  // Quem passa das vagas também vira reserva, repartida entre os times.
  const over = quickDraw(parseNames('a\nb\nc\nd\ne\nf\ng'), 2, 2, false, 0, mulberry32(5));
  assert.deepEqual(over.teams.map((t) => t.length), [2, 2]);
  assert.equal(over.benches.flat().length, 3);
  const text = quickShareText(over, 'Vôlei');
  assert.doesNotMatch(text, /Reserva/);
  // Cada time lista titulares + reservas sob o próprio nome.
  const blocks = text.split('\n\n').slice(1, 3);
  assert.deepEqual(blocks.map((b) => b.split('\n').length - 1), over.teams.map((t, i) => t.length + over.benches[i].length));
});

test('quickIssue com reservas', () => {
  const ps = parseNames('a\nb\nc\nd');
  assert.equal(quickIssue(ps, 2, 2), null);
  assert.match(quickIssue(ps, 2, 3), /sobram poucos/);
  assert.match(quickIssue(ps, 2, -1), /Reservas/);
});

test('parseNames: GK, gol e goleiro como palavra inteira marcam o goleiro e saem do nome', () => {
  const r = parseNames('Ana GK\ngol Beto\nCarla (goleiro)\nDavi - Goleiro\nEdu [gk]\nGui (GOL) Silva\nGolias\nGabriel\nGoleiro Fabi');
  assert.deepEqual(r.map((p) => p.name), ['Ana', 'Beto', 'Carla', 'Davi', 'Edu', 'Gui Silva', 'Golias', 'Gabriel', 'Fabi']);
  assert.deepEqual(r.map((p) => p.keeper), [true, true, true, true, true, true, false, false, true]);
  assert.deepEqual(parseNames('1. Zé gk, 2. Leo; Gol').map((p) => [p.name, p.keeper]), [['Zé', true], ['Leo', false]]);
});

test('parseSaved: só aceita a lista guardada no formato e nos limites', () => {
  const ok = { sport: 'futsal', perTeam: '5', teams: '2', reserves: '0', text: 'Ana\nBeto' };
  assert.deepEqual(parseSaved(JSON.stringify(ok)), ok);
  for (const raw of [null, '', 'lixo', '1', 'null', '[]', JSON.stringify({ lista: 'Ana' })]) assert.equal(parseSaved(raw), null);
  for (const bad of [{ sport: 'xadrez' }, { perTeam: '0' }, { perTeam: '16' }, { teams: '9' }, { teams: 2 }, { reserves: '-1' }, { text: 'a'.repeat(20001) }])
    assert.equal(parseSaved(JSON.stringify({ ...ok, ...bad })), null);
});
