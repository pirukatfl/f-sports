import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAW_CLEARED,
  DRAW_DONE,
  DRAW_FEW,
  DRAW_MODES,
  DRAW_SAVED,
  DRAW_PRESENCE,
  DRAW_STALE,
  balanceText,
  draw,
  movePick,
  drawDate,
  drawStale,
  leftText,
  parseMode,
  parsePicks,
  presenceIssue,
  shuffle,
  sideAverage,
  splitSides,
  toSavedDraw,
} from '../src/lib/draw.ts';
import { goalkeeperKey } from '../src/lib/formation.ts';

/** Aleatório com semente fixa: o teste dá sempre o mesmo resultado. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const SUGGEST = { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' };
const FUTSAL = { starters: 5, gkKey: 'GOL', suggest: SUGGEST, neutral: 70 };
const MODES = ['equilibrado', 'melhores', 'aleatorio'];

/** n jogadores com notas de 40 a 99 (1 em 8 sem nota) e `gks` goleiros. */
function group(n, gks, rng) {
  return Array.from({ length: n }, (_, i) => ({
    id: id(i + 1),
    score: rng() < 0.125 ? null : 40 + Math.floor(rng() * 60),
    position: i < gks ? 'GOL' : [null, 'FIX', 'ALA', 'PIV'][Math.floor(rng() * 4)],
  }));
}

const onSide = (picks, side) => picks.filter((p) => p.side === side);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

function gapOf(picks, players) {
  const s = new Map(players.map((p) => [p.id, p.score ?? 70]));
  return Math.abs(mean(onSide(picks, 1).map((p) => s.get(p.user_id))) - mean(onSide(picks, 2).map((p) => s.get(p.user_id))));
}

/** Menor diferença de médias possível com os mesmos tamanhos e os dois goleiros separados. */
function bruteForce(players) {
  const n = players.length;
  const size = Math.ceil(n / 2);
  const gks = players.filter((p) => p.position === 'GOL').length;
  let best = Infinity;
  for (let mask = 0; mask < 1 << n; mask++) {
    const a = players.filter((_, i) => mask & (1 << i));
    if (a.length !== size) continue;
    if (gks === 2 && a.filter((p) => p.position === 'GOL').length !== 1) continue;
    const b = players.filter((_, i) => !(mask & (1 << i)));
    best = Math.min(best, Math.abs(mean(a.map((p) => p.score ?? 70)) - mean(b.map((p) => p.score ?? 70))));
  }
  return best;
}

/** O que vale para qualquer resultado, em qualquer modo. */
function checkShape(picks, players, starters, label) {
  assert.deepEqual(picks.map((p) => p.user_id).sort(), players.map((p) => p.id).sort(), `${label}: cada presente uma vez`);
  for (const p of picks) {
    assert.equal(p.side === null, p.slot === null, `${label}: lado e vaga andam juntos`);
    if (p.slot !== null) assert.ok(Number.isInteger(p.slot) && p.slot >= 1 && p.slot <= starters, `${label}: vaga ${p.slot}`);
  }
  for (const side of [1, 2]) {
    const slots = onSide(picks, side).map((p) => p.slot);
    assert.equal(new Set(slots).size, slots.length, `${label}: vaga repetida`);
  }
  assert.deepEqual(parsePicks(picks), picks, `${label}: parsePicks aceita`);
}

test('shuffle mantém os elementos e não muda a lista original', () => {
  const xs = [1, 2, 3, 4, 5];
  const out = shuffle(xs, mulberry32(1));
  assert.deepEqual(xs, [1, 2, 3, 4, 5]);
  assert.deepEqual([...out].sort(), xs);
});

test('todo resultado tem cada presente uma vez e passa em parsePicks', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = mulberry32(seed);
    const n = 2 + Math.floor(rng() * 20);
    const players = group(n, Math.floor(rng() * 4) % (n + 1), rng);
    const starters = 1 + Math.floor(rng() * 11);
    const setup = { ...FUTSAL, starters, suggest: rng() < 0.5 ? SUGGEST : {} };
    for (const mode of MODES) checkShape(draw(players, mode, setup, rng), players, starters, `semente ${seed} ${mode}`);
  }
});

test('2 times: tamanhos com diferença de no máximo 1 e só o excedente de 2T fica de fora', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rng = mulberry32(seed);
    const n = 2 + Math.floor(rng() * 18);
    const players = group(n, seed % 3, rng);
    for (const mode of ['equilibrado', 'aleatorio']) {
      const picks = draw(players, mode, FUTSAL, rng);
      assert.ok(Math.abs(onSide(picks, 1).length - onSide(picks, 2).length) <= 1);
      assert.equal(onSide(picks, null).length, Math.max(0, n - 10));
    }
  }
});

test('quem fica de fora é sorteado, não são sempre os de nota mais baixa', () => {
  const players = Array.from({ length: 12 }, (_, i) => ({ id: id(i + 1), score: 50 + i * 4, position: null }));
  const out = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    for (const p of onSide(draw(players, 'equilibrado', FUTSAL, mulberry32(seed)), null)) out.add(p.user_id);
  }
  assert.ok(out.has(id(12)), 'o de nota mais alta também pode ficar de fora');
  assert.ok(out.size >= 10);
});

test('dois goleiros ficam em lados diferentes, os dois na vaga 1', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rng = mulberry32(seed);
    const players = group(2 + Math.floor(rng() * 14), 2, rng);
    for (const mode of ['equilibrado', 'aleatorio']) {
      const picks = draw(players, mode, FUTSAL, rng);
      const gks = picks.filter((p) => p.user_id === id(1) || p.user_id === id(2));
      assert.deepEqual(gks.map((p) => p.side).sort(), [1, 2], `semente ${seed} ${mode}`);
      assert.deepEqual(gks.map((p) => p.slot), [1, 1]);
    }
  }
});

test('equilibrado nunca é pior que 1 ponto ou que o melhor resultado possível (força bruta)', () => {
  let groups = 0;
  for (let seed = 1; seed <= 30; seed++) {
    for (let n = 2; n <= 10; n++) {
      const rng = mulberry32(seed * 100 + n);
      const players = group(n, seed % 3, rng);
      const got = gapOf(draw(players, 'equilibrado', FUTSAL, rng), players);
      const best = bruteForce(players);
      assert.ok(got <= Math.max(1, best) + 1e-9, `semente ${seed}, ${n} jogadores: ${got} > ${best}`);
      groups++;
    }
  }
  assert.ok(groups >= 200);
});

test('melhores: só o lado 1, com as T notas mais altas', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const rng = mulberry32(seed);
    const n = 1 + Math.floor(rng() * 16);
    const players = group(n, Math.min(n, seed % 3), rng);
    const score = new Map(players.map((p) => [p.id, p.score ?? 70]));
    const picks = draw(players, 'melhores', FUTSAL, rng);
    assert.equal(onSide(picks, 2).length, 0);
    assert.equal(onSide(picks, 1).length, Math.min(n, 5));
    // O melhor goleiro entra no gol qualquer que seja a nota; a regra das notas vale para os outros.
    const lowestIn = Math.min(...onSide(picks, 1).filter((p) => !(p.slot === 1 && players.find((q) => q.id === p.user_id).position === 'GOL')).map((p) => score.get(p.user_id)));
    const highestOut = Math.max(0, ...onSide(picks, null).map((p) => score.get(p.user_id)));
    assert.ok(lowestIn >= highestOut);
  }
});

test('melhores: o goleiro entra no gol mesmo com nota baixa, e empate é sorteado', () => {
  const players = [
    { id: id(1), score: 40, position: 'GOL' },
    ...[90, 88, 86, 84, 82].map((score, i) => ({ id: id(i + 2), score, position: 'ALA' })),
  ];
  const picks = draw(players, 'melhores', FUTSAL, mulberry32(7));
  assert.deepEqual(picks[0], { user_id: id(1), side: 1, slot: 1 });
  assert.deepEqual(picks[5], { user_id: id(6), side: null, slot: null });

  const tied = Array.from({ length: 8 }, (_, i) => ({ id: id(i + 1), score: 80, position: null }));
  const results = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    results.add(onSide(draw(tied, 'melhores', FUTSAL, mulberry32(seed)), 1).map((p) => p.user_id).sort().join());
  }
  assert.ok(results.size > 1);
});

test('vagas do lado: goleiro na 1, depois a posição sugerida, depois a nota', () => {
  const players = [
    { id: id(1), score: 60, position: 'PIV' },
    { id: id(2), score: 70, position: 'GOL' },
    { id: id(3), score: 80, position: 'ALA' },
    { id: id(4), score: 90, position: null },
    { id: id(5), score: 50, position: 'FIX' },
  ];
  const slots = draw(players, 'melhores', FUTSAL, mulberry32(3)).map((p) => p.slot);
  assert.deepEqual(slots, [5, 1, 3, 4, 2]);
});

test('"Sortear de novo" varia: 20 sementes com 14 jogadores dão 5 ou mais divisões', () => {
  const players = group(14, 2, mulberry32(99));
  const splits = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const picks = draw(players, 'equilibrado', { ...FUTSAL, starters: 7 }, mulberry32(seed));
    // Mesma divisão com os lados trocados conta uma vez só.
    splits.add([1, 2].map((s) => onSide(picks, s).map((p) => p.user_id).sort().join()).sort().join('|'));
  }
  assert.ok(splits.size >= 5, `${splits.size} divisões`);
});

test('aleatório não olha as notas', () => {
  const players = group(12, 2, mulberry32(5));
  const flat = players.map((p) => ({ ...p, score: null }));
  const teams = (ps, seed) => draw(ps, 'aleatorio', FUTSAL, mulberry32(seed)).map((p) => p.side);
  for (let seed = 1; seed <= 30; seed++) assert.deepEqual(teams(players, seed), teams(flat, seed));
});

test('sem nota nenhuma, com 2 jogadores e com 1 jogador', () => {
  const setups = [FUTSAL, { starters: 5, gkKey: null, suggest: {}, neutral: 70 }, { ...FUTSAL, starters: 1 }];
  for (let seed = 1; seed <= 20; seed++) {
    const rng = mulberry32(seed);
    const none = group(9, 1, rng).map((p) => ({ ...p, score: null }));
    const two = group(2, seed % 3, rng);
    for (const setup of setups) {
      for (const mode of MODES) {
        checkShape(draw(none, mode, setup, rng), none, setup.starters, `sem nota ${mode}`);
        checkShape(draw(two, mode, setup, rng), two, setup.starters, `2 jogadores ${mode}`);
      }
    }
    const one = group(1, 0, rng);
    assert.deepEqual(draw(one, 'melhores', FUTSAL, rng).map((p) => p.side), [1]);
    checkShape(draw(one, 'melhores', FUTSAL, rng), one, 5, '1 jogador');
  }
  // Quem não tem nota conta como 70: fica atrás de 71 e na frente de 69.
  const ps = [{ id: id(1), score: 69, position: null }, { id: id(2), score: null, position: null }, { id: id(3), score: 71, position: null }];
  const best2 = draw(ps, 'melhores', { ...FUTSAL, starters: 2 }, mulberry32(1));
  assert.deepEqual(best2.map((p) => p.side), [null, 1, 1]);
});

test('parsePicks aceita o formato certo e descarta chaves extras', () => {
  const ok = [
    { user_id: id(1), side: 1, slot: 1 },
    { user_id: id(2), side: 2, slot: 1 },
    { user_id: id(3), side: 1, slot: 15 },
    { user_id: id(4), side: null, slot: null },
    { user_id: id(5), side: null, slot: null },
  ];
  assert.deepEqual(parsePicks(ok), ok);
  assert.deepEqual(parsePicks([{ ...ok[0], team_id: id(9), role: 'owner' }]), [ok[0]]);
  const hundred = Array.from({ length: 100 }, (_, i) => ({ user_id: id(i + 1), side: i ? null : 1, slot: i ? null : 1 }));
  assert.equal(parsePicks(hundred).length, 100);
});

test('parsePicks recusa o que o banco recusaria', () => {
  const a = { user_id: id(1), side: 1, slot: 1 };
  const upper = 'ABCDEF00-0000-4000-8000-000000000001';
  const bad = {
    'não é lista': { 0: a, length: 1 },
    nulo: null,
    texto: JSON.stringify([a]),
    vazia: [],
    '101 itens': Array.from({ length: 101 }, (_, i) => ({ user_id: id(i + 1), side: i ? null : 1, slot: i ? null : 1 })),
    'item nulo': [a, null],
    'item texto': [a, 'x'],
    'id inválido': [{ ...a, user_id: 'x' }],
    'sem id': [{ side: 1, slot: 1 }],
    'lado 3': [a, { user_id: id(2), side: 3, slot: 2 }],
    'lado em texto': [{ ...a, side: '1' }],
    'vaga 0': [{ ...a, slot: 0 }],
    'vaga 16': [{ ...a, slot: 16 }],
    'vaga quebrada': [{ ...a, slot: 1.5 }],
    'vaga em texto': [{ ...a, slot: '1' }],
    'lado sem vaga': [a, { user_id: id(2), side: 2, slot: null }],
    'vaga sem lado': [a, { user_id: id(2), side: null, slot: 2 }],
    'jogador repetido': [a, { user_id: id(1), side: null, slot: null }],
    'jogador repetido em maiúsculas': [{ ...a, user_id: upper }, { user_id: upper.toLowerCase(), side: null, slot: null }],
    'lado e vaga repetidos': [a, { user_id: id(2), side: 1, slot: 1 }],
    'ninguém no lado 1': [{ user_id: id(1), side: 2, slot: 1 }],
    'todos de fora': [{ user_id: id(1), side: null, slot: null }],
  };
  for (const [name, v] of Object.entries(bad)) assert.equal(parsePicks(v), null, name);
});

test('parseMode e DRAW_MODES', () => {
  for (const m of MODES) assert.equal(parseMode(m), m);
  for (const bad of ['__proto__', 'constructor', 'Equilibrado', '', null, undefined, 1, ['melhores']]) assert.equal(parseMode(bad), null);
  assert.deepEqual(DRAW_MODES.map((m) => [m.key, m.name, m.help(5)]), [
    ['equilibrado', '2 times equilibrados', 'Divide pelas notas para os dois times ficarem parecidos.'],
    ['melhores', '1 time com os melhores', 'Os 5 de nota mais alta formam o time; os outros ficam nas reservas.'],
    ['aleatorio', 'Aleatório', '2 times na sorte, sem olhar as notas.'],
  ]);
  assert.equal(DRAW_MODES[1].help(1), 'O jogador de nota mais alta forma o time; os outros ficam nas reservas.');
});

test('toSavedDraw', () => {
  const row = { mode: 'melhores', formation: '2-2', has_goalkeeper: true, created_at: '2026-12-11T23:30:00+00:00' };
  const players = [
    { user_id: id(1), side: 1, slot: 1 },
    { user_id: id(2), side: null, slot: null },
  ];
  assert.deepEqual(toSavedDraw(row, players), {
    mode: 'melhores',
    formation: '2-2',
    goalkeeper: true,
    createdAt: '2026-12-11T23:30:00+00:00',
    picks: players,
  });
  assert.equal(toSavedDraw(null, players), null);
  assert.equal(toSavedDraw({ ...row, mode: '__proto__' }, players), null);
  // Quem saiu do time some do sorteio: a lista pode chegar vazia.
  assert.deepEqual(toSavedDraw(row, []).picks, []);
});

test('splitSides ordena cada lado pela vaga, "de fora" pelo nome, e ignora quem saiu do time', () => {
  const players = [
    { user_id: id(1), name: 'Zeca', score: 80 },
    { user_id: id(2), name: 'Ana', score: 70 },
    { user_id: id(3), name: 'Bia', score: 60 },
    { user_id: id(4), name: 'Érica', score: 60 },
    { user_id: id(5), name: 'Fábio', score: 60 },
    { user_id: id(6), name: 'Ausente', score: 60 },
  ];
  const picks = [
    { user_id: id(1), side: 1, slot: 3 },
    { user_id: id(2), side: 1, slot: 1 },
    { user_id: id(3), side: 2, slot: 2 },
    { user_id: id(5), side: null, slot: null },
    { user_id: id(4), side: null, slot: null },
    { user_id: id(99), side: 2, slot: 1 },
  ];
  const { a, b, out } = splitSides(picks, players);
  assert.deepEqual(a.map((p) => [p.name, p.slot, p.score]), [['Ana', 1, 70], ['Zeca', 3, 80]]);
  assert.deepEqual(b.map((p) => [p.name, p.slot]), [['Bia', 2]]);
  assert.deepEqual(out.map((p) => p.name), ['Érica', 'Fábio']);
});

test('sideAverage e balanceText usam os números que aparecem na tela', () => {
  assert.equal(sideAverage([80, null], 70), 75);
  assert.equal(sideAverage([], 70), null);
  assert.equal(balanceText(82.6, 82.4), 'Diferença de média: 1 ponto');
  assert.equal(balanceText(83, 83.2), 'Mesma média.');
  assert.equal(balanceText(80, 83), 'Diferença de média: 3 pontos');
  assert.equal(balanceText(null, 83), null);
  assert.equal(balanceText(83, null), null);
});

test('esporte sem sugestão na vaga 1: os dois goleiros ainda ficam em times diferentes, cada um na vaga 1', () => {
  const gkKey = goalkeeperKey({ goalkeeper: true, suggest: { 1: null }, positions: [{ key: 'GOL', label: 'Goleiro' }] });
  const setup = { starters: 5, gkKey, suggest: {}, neutral: 70 };
  for (let seed = 1; seed <= 200; seed++) {
    const rng = mulberry32(seed);
    const players = group(10, 2, rng);
    for (const mode of ['equilibrado', 'aleatorio']) {
      const gks = draw(players, mode, setup, rng).filter((p) => p.user_id === id(1) || p.user_id === id(2));
      assert.deepEqual(gks.map((p) => p.side).sort(), [1, 2]);
      assert.deepEqual(gks.map((p) => p.slot), [1, 1]);
    }
  }
});

test('drawStale: só a mesma formação e o mesmo goleiro da prévia podem ser salvos', () => {
  assert.equal(drawStale({ formation: '1-2-1', goalkeeper: true }, '1-2-1', true), false);
  assert.equal(drawStale({ formation: '1-2-1', goalkeeper: true }, '2-2', true), true); // mesmos titulares
  assert.equal(drawStale({ formation: '1-2-1', goalkeeper: true }, '1-2-1', false), true);
  for (const bad of [undefined, null, '1-2-1', 1, [], {}, { formation: '1-2-1' }]) assert.equal(drawStale(bad, '1-2-1', true), true);
});

test('presenceIssue', () => {
  const two = 'Marque pelo menos 2 jogadores para sortear 2 times.';
  assert.equal(presenceIssue(1, 'equilibrado'), two);
  assert.equal(presenceIssue(0, 'aleatorio'), two);
  assert.equal(presenceIssue(2, 'equilibrado'), null);
  assert.equal(presenceIssue(0, 'melhores'), 'Marque pelo menos 1 jogador para sortear.');
  assert.equal(presenceIssue(1, 'melhores'), null);
  for (const mode of MODES) {
    assert.equal(presenceIssue(100, mode), null); // o teto de parsePicks e do banco
    assert.equal(presenceIssue(101, mode), 'Marque no máximo 100 jogadores para sortear.');
  }
});

test('drawDate sai no horário de São Paulo', () => {
  assert.equal(drawDate('2026-12-11T23:30:00Z'), '11/12 às 20:30');
  assert.equal(drawDate('2026-12-12T03:05:00Z'), '12/12 às 00:05');
  assert.equal(drawDate('2026-12-11T23:30:00.123456+00:00'), '11/12 às 20:30'); // como o Supabase devolve
});

test('textos fixos', () => {
  assert.equal(DRAW_DONE, 'Sorteio feito e salvo. O time já vê na aba Jogo.');
  assert.equal(DRAW_SAVED, 'Sorteio salvo. O time já pode ver.');
  assert.equal(DRAW_STALE, 'A formação do time mudou. Sorteie de novo.');
  assert.equal(DRAW_PRESENCE, 'A lista de presença mudou. Sorteie de novo.');
  assert.equal(DRAW_CLEARED, 'Sorteio apagado.');
  assert.equal(DRAW_FEW, 'Chame mais gente: o sorteio precisa de pelo menos 2 jogadores no elenco.');
  assert.equal(leftText('Caio'), 'Caio saiu do time. Sorteie de novo.');
});

test('movePick: leva para a vaga, troca com quem estava e manda para as reservas', () => {
  const picks = [
    { user_id: 'a', side: 1, slot: 1 },
    { user_id: 'b', side: 2, slot: 2 },
    { user_id: 'c', side: null, slot: null },
  ];
  assert.deepEqual(movePick(picks, 'a', 102), [
    { user_id: 'a', side: 2, slot: 2 },
    { user_id: 'b', side: 1, slot: 1 },
    { user_id: 'c', side: null, slot: null },
  ]);
  assert.deepEqual(movePick(picks, 'c', 1)[0], { user_id: 'a', side: null, slot: null });
  assert.deepEqual(movePick(picks, 'c', 3)[2], { user_id: 'c', side: 1, slot: 3 });
  assert.deepEqual(movePick(picks, 'b', null)[1], { user_id: 'b', side: null, slot: null });
  assert.deepEqual(movePick(picks, 'x', 1), picks);
});
