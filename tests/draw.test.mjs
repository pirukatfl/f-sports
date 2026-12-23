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
  gamePositions,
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
    // Goleiro que só joga no gol e sobrou fica nas reservas: só um deles entra.
    const pure = players.filter((p) => p.position === 'GOL').length;
    assert.equal(onSide(picks, 1).length, Math.min(n - Math.max(0, pure - 1), 5));
    // O melhor goleiro entra no gol qualquer que seja a nota; a regra das notas vale para os outros.
    const lowestIn = Math.min(...onSide(picks, 1).filter((p) => !(p.slot === 1 && players.find((q) => q.id === p.user_id).position === 'GOL')).map((p) => score.get(p.user_id)));
    const highestOut = Math.max(0, ...onSide(picks, null).filter((p) => players.find((q) => q.id === p.user_id).position !== 'GOL').map((p) => score.get(p.user_id)));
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
  assert.equal(DRAW_DONE, 'Sorteio feito e salvo. O time já vê no bloco Sorteio.');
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
  // Quem vai para as reservas fica no banco do time que deixou.
  assert.deepEqual(movePick(picks, 'b', null)[1], { user_id: 'b', side: null, slot: null, bench: 2 });
  assert.deepEqual(movePick(picks, 'x', 1), picks);
});

// ───────── Várias posições: o gol é de quem tem a sigla do goleiro ─────────

const P = (n, score, position, extra) => ({ id: id(n), score, position, ...(extra ? { extra } : {}) });
const where = (picks, n) => picks.find((p) => p.user_id === id(n));

test('goleiro que só joga no gol e sobrou vai para as reservas, em todos os modos', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const players = [P(1, 60, 'GOL'), P(2, 90, 'GOL'), P(3, 80, 'GOL'), ...[50, 55, 60, 65, 70, 75, 85].map((s, i) => P(i + 4, s, 'ALA'))];
    for (const mode of MODES) {
      const picks = draw(players, mode, FUTSAL, mulberry32(seed));
      const gks = [1, 2, 3].map((n) => where(picks, n));
      const inGoal = gks.filter((p) => p.slot === 1);
      assert.equal(inGoal.length, mode === 'melhores' ? 1 : 2, `semente ${seed} ${mode}`);
      // Nenhum goleiro puro na linha: ou no gol, ou nas reservas.
      for (const g of gks) assert.ok(g.slot === 1 || g.side === null, `semente ${seed} ${mode}: goleiro na linha`);
      if (mode !== 'melhores') assert.deepEqual(inGoal.map((p) => p.side).sort(), [1, 2]);
    }
  }
  // Melhores: o goleiro de nota mais alta.
  const best = draw([P(1, 60, 'GOL'), P(2, 90, 'GOL'), P(3, 70, 'ALA'), P(4, 70, 'PIV')], 'melhores', FUTSAL, mulberry32(1));
  assert.deepEqual(where(best, 2), { user_id: id(2), side: 1, slot: 1 });
  assert.deepEqual(where(best, 1), { user_id: id(1), side: null, slot: null });
});

test('goleiro que também joga na linha vai para a linha quando o gol já tem dono', () => {
  for (let seed = 1; seed <= 100; seed++) {
    // 2 goleiros puros, 1 GOL + ALA e 7 de linha: 10 jogadores, todos jogam.
    const players = [P(1, 60, 'GOL'), P(2, 70, 'GOL'), P(3, 99, 'GOL', ['ALA']), ...[50, 55, 60, 65, 70, 75, 85].map((s, i) => P(i + 4, s, 'FIX'))];
    for (const mode of ['equilibrado', 'aleatorio']) {
      const picks = draw(players, mode, FUTSAL, mulberry32(seed));
      assert.deepEqual([where(picks, 1).slot, where(picks, 2).slot], [1, 1], `semente ${seed} ${mode}`);
      assert.notEqual(where(picks, 1).side, where(picks, 2).side);
      const flex = where(picks, 3);
      assert.ok(flex.side !== null && flex.slot !== 1, `semente ${seed} ${mode}: GOL + ALA joga na linha`);
    }
    // Melhores: o goleiro puro no gol, e o GOL + ALA entra pela nota (a mais alta), na linha.
    const best = draw(players, 'melhores', FUTSAL, mulberry32(seed));
    assert.equal(where(best, 2).slot, 1);
    assert.equal(where(best, 1).side, null);
    assert.ok(where(best, 3).side === 1 && where(best, 3).slot !== 1);
  }
  // Na linha, ele vai para a vaga sugerida de uma das outras posições (ALA = vaga 3 ou 4).
  const line = draw([P(1, 50, 'GOL'), P(2, 99, 'GOL', ['ALA']), P(3, 40, 'FIX'), P(4, 40, 'PIV'), P(5, 40, null)], 'melhores', FUTSAL, mulberry32(2));
  assert.equal(where(line, 1).slot, 1);
  assert.ok([3, 4].includes(where(line, 2).slot));
});

test('com 2 ou mais goleiros, um de cada lado em todos os modos de 2 times (principal ou não)', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = mulberry32(seed);
    const n = 4 + Math.floor(rng() * 14);
    const players = Array.from({ length: n }, (_, i) => {
      const score = 40 + Math.floor(rng() * 60);
      if (i === 0) return P(1, score, 'GOL');
      if (i === 1) return P(2, score, 'ALA', ['GOL']); // goleiro só nas outras posições
      if (i === 2 && seed % 2) return P(3, score, 'GOL', ['PIV']);
      return P(i + 1, score, ['FIX', 'ALA', 'PIV', null][Math.floor(rng() * 4)]);
    });
    const keeper = (p) => p.position === 'GOL' || (p.extra ?? []).includes('GOL');
    for (const mode of ['equilibrado', 'aleatorio']) {
      const picks = draw(players, mode, FUTSAL, rng);
      for (const side of [1, 2]) {
        const goal = onSide(picks, side).find((p) => p.slot === 1);
        assert.ok(goal && keeper(players.find((q) => q.id === goal.user_id)), `semente ${seed} ${mode}: lado ${side} sem goleiro no gol`);
      }
    }
  }
});

test('sem goleiro, o gol é de qualquer um; com 1 goleiro, só um lado tem goleiro', () => {
  for (let seed = 1; seed <= 50; seed++) {
    const none = [50, 60, 70, 80, 90, 55, 65, 75, 85, 95].map((s, i) => P(i + 1, s, ['FIX', 'ALA', 'PIV'][i % 3], ['ALA']));
    for (const mode of MODES) {
      const picks = draw(none, mode, FUTSAL, mulberry32(seed));
      for (const side of mode === 'melhores' ? [1] : [1, 2]) assert.ok(onSide(picks, side).some((p) => p.slot === 1), `${mode} lado ${side}`);
    }
    const one = [P(1, 50, 'ALA', ['GOL']), ...[60, 70, 80, 90, 55, 65, 75, 85, 95].map((s, i) => P(i + 2, s, 'FIX'))];
    const picks = draw(one, 'equilibrado', FUTSAL, mulberry32(seed));
    assert.equal(where(picks, 1).slot, 1);
    const other = where(picks, 1).side === 1 ? 2 : 1;
    assert.ok(onSide(picks, other).some((p) => p.slot === 1));
  }
});

test('vagas do lado: a posição sugerida casa primeiro com a principal, depois com as outras', () => {
  const players = [
    P(1, 70, 'GOL'),
    P(2, 99, 'ALA', ['PIV']), // ALA principal: fica com uma vaga de ALA
    P(3, 50, 'FIX', ['PIV']), // FIX principal: a vaga 2, mesmo com PIV vaga nas outras
    P(4, 60, null),
    P(5, 80, 'ALA'),
  ];
  const slots = draw(players, 'melhores', FUTSAL, mulberry32(4)).map((p) => p.slot);
  assert.equal(slots[0], 1);
  assert.equal(slots[2], 2); // FIX principal vence a outra posição dele
  assert.deepEqual([slots[1], slots[4]].sort(), [3, 4]);
  assert.equal(slots[3], 5);
  // Sem FIX principal, a vaga 2 vai para quem tem FIX nas outras, mesmo com nota mais baixa.
  const extras = draw([P(1, 70, 'GOL'), P(2, 40, 'ALA', ['FIX']), P(3, 90, 'ALA'), P(4, 85, 'ALA'), P(5, 80, null)], 'melhores', FUTSAL, mulberry32(4));
  assert.equal(where(extras, 2).slot, 2);
});

test('gamePositions: posições do sorteio de um jogo, a principal primeiro', () => {
  const present = [
    { user_id: 'a', position: 'GOL', extra: ['ALA'] }, // sem resposta: conta como goleiro enquanto faltar
    { user_id: 'b', position: 'ALA', extra: ['GOL'] }, // respondeu linha: o gol sai
    { user_id: 'c', position: 'FIX' }, // confirmou no gol: só o gol, neste jogo
    { user_id: 'd', position: 'PIV', extra: ['GOL', 'PIV'] }, // sem resposta, mas já há 2 goleiros
    { user_id: 'e', position: null },
  ];
  const list = [
    { user_id: 'b', answer: 'line', wait: 0 },
    { user_id: 'c', answer: 'goal', wait: 0 },
  ];
  const got = gamePositions(present, list, 'GOL');
  assert.deepEqual(Object.fromEntries(got), { a: ['GOL', 'ALA'], b: ['ALA'], c: ['GOL'], d: ['PIV'], e: [] });
  // Sem sigla de goleiro: todas, sem mudar nada.
  assert.deepEqual(gamePositions(present, list, null).get('b'), ['ALA', 'GOL']);
  // Na espera do gol: não tem vaga no gol, conta pelas posições enquanto faltar goleiro.
  const wait = gamePositions([{ user_id: 'x', position: 'ALA', extra: ['GOL'] }], [{ user_id: 'x', answer: 'goal', wait: 1 }], 'GOL');
  assert.deepEqual(wait.get('x'), ['ALA', 'GOL']);
});

// ───────── Reservas no sorteio e jogo clássico ─────────

const SETUP5 = { starters: 3, gkKey: null, suggest: {}, neutral: 70 };
const crew = (n) => Array.from({ length: n }, (_, i) => ({ id: id(i + 1), score: 50 + i * 3, position: null }));

test('2 times: cada reserva ganha o banco de um time, e os bancos dividem o excedente', () => {
  for (const mode of ['equilibrado', 'aleatorio']) {
    for (let seed = 1; seed <= 10; seed++) {
      const picks = draw(crew(10), mode, SETUP5, mulberry32(seed));
      const reserves = picks.filter((p) => p.side === null);
      assert.equal(reserves.length, 4);
      assert.ok(reserves.every((p) => p.bench === 1 || p.bench === 2));
      const a = reserves.filter((p) => p.bench === 1).length;
      assert.ok(Math.abs(a - (reserves.length - a)) <= 2);
      assert.ok(parsePicks(picks) !== null);
    }
  }
});

test('1 time com os melhores: as reservas não são banco de ninguém', () => {
  const picks = draw(crew(8), 'melhores', SETUP5, mulberry32(3));
  assert.ok(picks.filter((p) => p.side === null).every((p) => p.bench === undefined));
});

test('clássico: torcedor de cada time joga no lado dele e o banco segue o time do coração', () => {
  const fans = { [id(1)]: 1, [id(2)]: 1, [id(3)]: 2, [id(4)]: 2, [id(9)]: 1, [id(10)]: 2 };
  for (const mode of ['equilibrado', 'aleatorio']) {
    for (let seed = 1; seed <= 10; seed++) {
      const picks = draw(crew(10), mode, { ...SETUP5, fans }, mulberry32(seed));
      for (const p of picks) {
        const f = fans[p.user_id];
        if (!f) continue;
        // Titular ou banco, o torcedor está do lado do time dele.
        assert.equal(p.side ?? p.bench, f, `${p.user_id} no lado ${p.side ?? p.bench}`);
      }
    }
  }
});

test('splitSides separa o banco de cada time e a lista livre', () => {
  const players = ['a', 'b', 'c', 'd'].map((n) => ({ user_id: n, name: n }));
  const r = splitSides(
    [
      { user_id: 'a', side: 1, slot: 1 },
      { user_id: 'b', side: null, slot: null, bench: 1 },
      { user_id: 'c', side: null, slot: null, bench: 2 },
      { user_id: 'd', side: null, slot: null },
    ],
    players,
  );
  assert.deepEqual(r.benchA.map((p) => p.user_id), ['b']);
  assert.deepEqual(r.benchB.map((p) => p.user_id), ['c']);
  assert.deepEqual(r.free.map((p) => p.user_id), ['d']);
  assert.equal(r.out.length, 3);
});

test('toSavedDraw e parsePicks guardam o banco', () => {
  const saved = toSavedDraw(
    { mode: 'equilibrado', formation: '1-2-1', has_goalkeeper: true, created_at: '2026-12-21T10:00:00Z' },
    [{ user_id: id(1), side: 1, slot: 1 }, { user_id: id(2), side: null, slot: null, bench: 2 }],
  );
  assert.deepEqual(saved.picks[1], { user_id: id(2), side: null, slot: null, bench: 2 });
  assert.deepEqual(parsePicks([{ user_id: id(1), side: 1, slot: 1 }, { user_id: id(2), side: null, slot: null, bench: 2 }])[1].bench, 2);
});

test('movePick: toBench escolhe o banco do time de quem vai para as reservas', () => {
  const picks = [
    { user_id: 'a', side: 1, slot: 1 },
    { user_id: 'b', side: 2, slot: 1 },
  ];
  assert.deepEqual(movePick(picks, 'a', null, 2)[0], { user_id: 'a', side: null, slot: null, bench: 2 });
  // Sem toBench, fica no banco do time que deixou.
  assert.deepEqual(movePick(picks, 'a', null)[0], { user_id: 'a', side: null, slot: null, bench: 1 });
});
