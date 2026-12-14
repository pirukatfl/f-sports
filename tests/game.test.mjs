import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GOAL_ANSWER,
  MAX_RESERVES,
  RESERVES_ERROR,
  addDays,
  checkGame,
  dayOptions,
  drawPositions,
  gameBlocks,
  gameDate,
  gameSpots,
  hourGroups,
  lineShift,
  localValue,
  nextWhen,
  parseReserves,
  parseWhen,
  recentPlaces,
  sameWeekday,
} from '../src/lib/game.ts';
import { draw } from '../src/lib/draw.ts';

const SOURCE = readFileSync(new URL('../src/lib/game.ts', import.meta.url), 'utf8');

test('game.ts não tem import de runtime nem lê o relógio: a fase do jogo vem do banco', () => {
  assert.doesNotMatch(SOURCE, /^import (?!type)/m);
  assert.doesNotMatch(SOURCE, /Date\.now|new Date\(\)|Math\.random|-03:00/);
});

// ───────── vagas e fila ─────────

test('gameSpots: titulares dos dois times + reservas na linha, 2 no gol só com goleiro', () => {
  assert.deepEqual(gameSpots(5, true, 4), { line: 12, goal: 2 });
  assert.deepEqual(gameSpots(6, false, 4), { line: 16, goal: 0 });
  assert.deepEqual(gameSpots(2, true, 0), { line: 2, goal: 2 });
});

/** Linhas de team_game_list: `answer` com colocação e espera calculadas para `spots` vagas. */
const queue = (answer, ids, spots) =>
  ids.map((user_id, i) => ({ user_id, answer, place: i + 1, wait: Math.max(0, i + 1 - spots) }));
const out = (...ids) => ids.map((user_id) => ({ user_id, answer: 'out', place: null, wait: null }));
const seq = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);

test('lineShift: quem vai para a espera e quem sobe, na ordem da fila', () => {
  const twelve = [...queue('goal', ['g1', 'g2', 'g3'], 2), ...queue('line', seq('l', 12), 12), ...out('x')];
  assert.deepEqual(lineShift(twelve, 10), { down: ['l11', 'l12'], up: [] });
  assert.deepEqual(lineShift(twelve, 12), { down: [], up: [] });
  const fifteen = [...queue('goal', ['g1', 'g2', 'g3'], 2), ...queue('line', seq('l', 15), 12), ...out('x')];
  assert.deepEqual(lineShift(fifteen, 14), { down: [], up: ['l13', 'l14'] });
  assert.deepEqual(lineShift(fifteen, 30), { down: [], up: ['l13', 'l14', 'l15'] });
  assert.deepEqual(lineShift([], 0), { down: [], up: [] });
});

test('recentPlaces: até 5, do mais recente para o mais antigo, sem repetir', () => {
  assert.deepEqual(recentPlaces(['Quadra do Zé', 'SESC', 'quadra do zé', 'Arena', 'Clube', 'Praça', 'Ginásio']), [
    'Quadra do Zé',
    'SESC',
    'Arena',
    'Clube',
    'Praça',
  ]);
  assert.deepEqual(recentPlaces([]), []);
});

// ───────── datas ─────────

test('localValue e gameDate usam o relógio de São Paulo', () => {
  assert.equal(localValue(new Date('2027-01-20T23:30:00Z')), '2027-01-20T20:30');
  assert.equal(localValue(new Date('2027-01-21T02:30:00Z')), '2027-01-20T23:30');
  assert.equal(localValue(new Date('2027-01-21T03:00:00Z')), '2027-01-21T00:00');
  assert.equal(gameDate('2027-01-20T23:30:00Z'), 'qua, 20/01 às 20:30');
  assert.equal(gameDate('2027-01-21T02:30:00+00:00'), 'qua, 20/01 às 23:30');
  assert.equal(gameDate('2026-12-19T13:00:00Z'), 'sáb, 19/12 às 10:00');
});

test('gameDate lê o texto sem fuso do formulário como hora de São Paulo, em qualquer fuso do navegador', () => {
  assert.equal(gameDate('2026-12-17T20:00'), 'qui, 17/12 às 20:00');
  assert.equal(gameDate('2026-12-17T00:00'), 'qui, 17/12 às 00:00');
});

test('addDays e sameWeekday atravessam mês e ano', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(sameWeekday('2026-12-10', '2026-12-13'), '2026-12-17');
  assert.equal(sameWeekday('2026-12-10', '2026-12-17'), '2026-12-17');
  assert.equal(sameWeekday('2026-12-31', '2026-12-13'), '2026-12-17');
});

const NOW = '2026-12-13T14:00'; // domingo

test('parseWhen aceita só data real, sem fuso nem segundos, do próximo minuto até 1 ano', () => {
  assert.deepEqual(parseWhen('2026-12-17', '20:00', NOW), { local: '2026-12-17T20:00' });
  assert.deepEqual(parseWhen('2026-12-13', '14:01', NOW), { local: '2026-12-13T14:01' });
  for (const day of ['', '2027-02-30', '2027-13-01', '17/12/2026', '2026-12-17T20:00', '2026-12-17 ', null, undefined, 20261217]) {
    assert.deepEqual(parseWhen(day, '20:00', NOW), { issue: 'dia' }, String(day));
  }
  for (const time of ['', '24:00', '20:60', '20:00:00', '20:00Z', '20:00-03:00', '8:00', null, undefined, 20]) {
    assert.deepEqual(parseWhen('2026-12-17', time, NOW), { issue: 'hora' }, String(time));
  }
  assert.deepEqual(parseWhen('2026-12-13', '14:00', NOW), { issue: 'passou' });
  assert.deepEqual(parseWhen('2026-12-12', '20:00', NOW), { issue: 'passou' });
  assert.deepEqual(parseWhen('2027-12-13', '14:00', NOW), { local: '2027-12-13T14:00' });
  assert.deepEqual(parseWhen('2027-12-13', '14:01', NOW), { issue: 'longe' }); // o banco também recusa mais de 1 ano
  assert.deepEqual(parseWhen('2027-12-14', '08:00', NOW), { issue: 'longe' });
});

test('nextWhen: próximo dia com o mesmo dia da semana, e hoje só se a hora ainda não passou', () => {
  const last = '2026-12-10T20:00'; // quinta
  assert.deepEqual(nextWhen(last, '2026-12-17T19:00'), { day: '2026-12-17', time: '20:00' });
  assert.deepEqual(nextWhen(last, '2026-12-17T20:00'), { day: '2026-12-24', time: '20:00' });
  assert.deepEqual(nextWhen(last, '2026-12-17T21:00'), { day: '2026-12-24', time: '20:00' });
  assert.deepEqual(nextWhen(last, NOW), { day: '2026-12-17', time: '20:00' });
  assert.deepEqual(nextWhen('2026-12-30T09:10', '2026-12-30T21:00'), { day: '2027-01-06', time: '09:10' });
});

test('dayOptions: 14 dias a partir de hoje, atravessando o ano', () => {
  const days = dayOptions(NOW);
  assert.equal(days.length, 14);
  assert.deepEqual(days.slice(0, 3), [
    { value: '2026-12-13', label: 'Hoje, dom 13/12' },
    { value: '2026-12-14', label: 'Amanhã, seg 14/12' },
    { value: '2026-12-15', label: 'Ter, 15/12' },
  ]);
  assert.deepEqual(dayOptions('2026-12-25T23:59').slice(6, 9), [
    { value: '2026-12-31', label: 'Qui, 31/12' },
    { value: '2027-01-01', label: 'Sex, 01/01' },
    { value: '2027-01-02', label: 'Sáb, 02/01' },
  ]);
});

test('hourGroups: de 06:00 a 23:30, de 30 em 30 minutos, sem repetir nem faltar', () => {
  const groups = hourGroups();
  assert.deepEqual(groups.map((g) => g.label), ['Manhã', 'Tarde', 'Noite']);
  assert.deepEqual(groups.map((g) => [g.values[0], g.values.at(-1)]), [
    ['06:00', '11:30'],
    ['12:00', '17:30'],
    ['18:00', '23:30'],
  ]);
  const expected = [];
  for (let m = 6 * 60; m < 24 * 60; m += 30) {
    expected.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  assert.deepEqual(groups.flatMap((g) => g.values), expected);
});

// ───────── formulário ─────────

const FORM = { day: '2026-12-17', time: '20:00', place: 'Quadra do Zé', reserves: '4' };
const bad = (change, now = NOW, current = null) => checkGame({ ...FORM, ...change }, now, current);

test('parseReserves aceita só de 0 a 30', () => {
  assert.equal(MAX_RESERVES, 30);
  assert.equal(RESERVES_ERROR, 'Reservas vão de 0 a 30.');
  assert.equal(parseReserves('0'), 0);
  assert.equal(parseReserves(' 3 '), 3);
  assert.equal(parseReserves('30'), 30);
  for (const v of ['', ' ', '31', '99', '100', '-1', '3.5', '3,5', '03x', '1e1', '٣', null, undefined, 3]) {
    assert.equal(parseReserves(v), undefined, String(v));
  }
});

test('checkGame devolve o valor pronto para o banco', () => {
  assert.deepEqual(checkGame(FORM, NOW, null), { value: { local: '2026-12-17T20:00', place: 'Quadra do Zé', reserves: 4 } });
  assert.deepEqual(bad({ place: '  Quadra \n  do\tZé ' }), {
    value: { local: '2026-12-17T20:00', place: 'Quadra do Zé', reserves: 4 },
  });
});

test('checkGame: o primeiro campo errado, na ordem dia, hora, local, reservas', () => {
  const DAY = { field: 'dia', msg: 'Escolha o dia do jogo.' };
  const HOUR = { field: 'hora', msg: 'Escolha a hora do jogo.' };
  const PLACE = { field: 'local', msg: 'Diga onde é o jogo.' };
  const RESERVES = { field: 'reservas', msg: 'Reservas vão de 0 a 30.' };
  assert.deepEqual(bad({ day: '', time: '', place: '', reserves: '' }), DAY);
  assert.deepEqual(bad({ time: '', place: '', reserves: '' }), HOUR);
  assert.deepEqual(bad({ place: '  ', reserves: '' }), PLACE);
  assert.deepEqual(bad({ reserves: '' }), RESERVES);
  assert.deepEqual(bad({ reserves: '31' }), RESERVES);
  assert.deepEqual(bad({ day: '2027-02-30' }), DAY);
  assert.deepEqual(bad({ time: '20:00-03:00' }), HOUR);
  // O navegador pode mandar qualquer coisa: o que não é texto conta como vazio.
  for (const v of [null, undefined, 'x', 3, [], {}, { day: 1, time: 2, place: 3, reserves: 4 }]) {
    assert.deepEqual(checkGame(v, NOW, null), DAY, JSON.stringify(v));
  }
  assert.deepEqual(bad({ place: ['Quadra'] }), PLACE);
  assert.deepEqual(bad({ reserves: 4 }), RESERVES);
});

test('checkGame: passado e mais de 1 ano dizem qual campo corrigir', () => {
  const PAST = 'Escolha um dia e uma hora que ainda não passaram.';
  const FAR = 'Escolha uma data de até 1 ano.';
  assert.deepEqual(bad({ day: '2026-12-12' }), { field: 'dia', msg: PAST });
  assert.deepEqual(bad({ day: '2026-12-12', time: '' }), { field: 'dia', msg: PAST });
  assert.deepEqual(bad({ day: '2026-12-13', time: '13:59' }), { field: 'hora', msg: PAST });
  assert.deepEqual(bad({ day: '2027-12-14' }), { field: 'dia', msg: FAR });
  assert.deepEqual(bad({ day: '2027-12-14', time: '' }), { field: 'dia', msg: FAR });
});

test('checkGame: local de 2 a 60 letras, contadas por code point', () => {
  const SIZE = { field: 'local', msg: 'O local vai de 2 a 60 letras.' };
  assert.deepEqual(bad({ place: 'A' }), SIZE);
  assert.equal(bad({ place: 'Zé' }).value.place, 'Zé');
  assert.equal(bad({ place: 'a'.repeat(60) }).value.place.length, 60);
  assert.deepEqual(bad({ place: 'a'.repeat(61) }), SIZE);
  assert.equal(bad({ place: '⚽'.repeat(60) }).value.place, '⚽'.repeat(60));
  assert.equal(bad({ place: '🏟'.repeat(60) }).value.place, '🏟'.repeat(60)); // 120 unidades UTF-16, 60 letras
  assert.deepEqual(bad({ place: '🏟' }), SIZE);
  assert.equal(bad({ place: 'Arena\u0000 X' }).value.place, 'Arena X'); // o banco recusaria o caractere de controle
});

test('checkGame: o dia e a hora que o jogo já tinha valem mesmo depois do começo', () => {
  const current = '2026-12-13T09:00';
  const started = { day: '2026-12-13', time: '09:00' };
  assert.equal(bad(started, NOW, current).value.local, current);
  assert.equal(bad(started, NOW, null).field, 'hora');
  assert.equal(bad({ ...started, time: '09:30' }, NOW, current).field, 'hora');
  assert.equal(bad({ ...started, time: '15:00' }, NOW, current).value.local, '2026-12-13T15:00');
  // Jogo de ontem à noite, já na madrugada: só o local muda.
  const night = '2026-12-12T23:00';
  assert.equal(bad({ day: '2026-12-12', time: '23:00' }, '2026-12-13T01:00', night).value.local, night);
  assert.deepEqual(bad({ day: '2026-12-12', time: '' }, '2026-12-13T01:00', night), {
    field: 'hora',
    msg: 'Escolha a hora do jogo.',
  });
  assert.equal(bad({ place: 'A', day: '2026-12-12', time: '23:00' }, '2026-12-13T01:00', night).field, 'local');
});

// ───────── "Quem vai" ─────────

const person = (user_id, name, position = null) => ({ user_id, name, position, avatar_url: null });
const ROSTER = [
  person('a', 'Ana', 'GOL'),
  person('b', 'Bruno'),
  person('c', 'Caio'),
  person('d', 'Davi'),
  person('e', 'Érica'),
  person('f', 'Zeca'),
  person('g', 'Fábio'),
];
const brief = (blocks) => blocks.map((b) => [b.key, b.title, b.label, b.waiting, b.people.map((p) => p.name)]);

test('gameBlocks com goleiro: ordem, contagens e filas', () => {
  const list = [
    { user_id: 'c', answer: 'line', place: 2, wait: 1 }, // fora de ordem de propósito
    { user_id: 'b', answer: 'line', place: 1, wait: 0 },
    { user_id: 'a', answer: 'goal', place: 1, wait: 0 },
    { user_id: 'saiu', answer: 'line', place: 3, wait: 2 },
    ...out('d'),
  ];
  const blocks = gameBlocks(ROSTER, list, { line_spots: 1, goal_spots: 2 });
  assert.deepEqual(brief(blocks), [
    ['goal', 'Gol · 1 de 2', 'Gol, 1 de 2', false, ['Ana']],
    ['line', 'Linha · 1 de 1', 'Linha, 1 de 1', false, ['Bruno']],
    ['line-wait', 'Espera da linha · 1', 'Espera da linha, 1', true, ['Caio']],
    ['none', 'Sem resposta · 3', 'Sem resposta, 3', false, ['Érica', 'Fábio', 'Zeca']],
    ['out', 'Não vão · 1', 'Não vão, 1', false, ['Davi']],
  ]);
  assert.deepEqual(blocks[2].people[0], { ...person('c', 'Caio'), wait: 1 });
  const full = gameBlocks(ROSTER, [...queue('goal', ['g', 'f', 'e', 'd'], 2), ...queue('line', ['b'], 12)], {
    line_spots: 12,
    goal_spots: 2,
  });
  assert.deepEqual(brief(full)[2], ['goal-wait', 'Espera do gol · 2', 'Espera do gol, 2', true, ['Érica', 'Davi']]);
});

test('gameBlocks: gol e linha aparecem vazios; os outros só com gente', () => {
  assert.deepEqual(brief(gameBlocks([], [], { line_spots: 12, goal_spots: 2 })), [
    ['goal', 'Gol · 0 de 2', 'Gol, 0 de 2', false, []],
    ['line', 'Linha · 0 de 12', 'Linha, 0 de 12', false, []],
  ]);
});

test('gameBlocks sem goleiro: uma lista e uma espera', () => {
  const game = { line_spots: 2, goal_spots: 0 };
  assert.deepEqual(brief(gameBlocks(ROSTER.slice(0, 3), queue('line', ['c', 'a', 'b'], 2), game)), [
    ['line', 'Confirmados · 2 de 2', 'Confirmados, 2 de 2', false, ['Caio', 'Ana']],
    ['line-wait', 'Lista de espera · 1', 'Lista de espera, 1', true, ['Bruno']],
  ]);
  // Lista lida um instante antes de o esporte perder o goleiro: ninguém some da tela.
  assert.deepEqual(brief(gameBlocks(ROSTER.slice(0, 1), queue('goal', ['a'], 2), game)), [
    ['line', 'Confirmados · 1 de 2', 'Confirmados, 1 de 2', false, ['Ana']],
  ]);
});

// ───────── sorteio com jogo, no draw.ts de verdade ─────────

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SUGGEST = { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' };
const two = (seed) => (seed % 2 ? 'equilibrado' : 'aleatorio');

/** 600 sorteios com a posição de drawPositions; `check` recebe quem ficou na vaga 1 de cada lado e as escolhas. */
function draws(people, list, gkKey, check) {
  const positions = drawPositions(people, list, gkKey);
  const setup = { starters: 5, gkKey, suggest: gkKey === 'GOL' ? SUGGEST : {}, neutral: 70 };
  for (let seed = 1; seed <= 600; seed++) {
    const rng = mulberry32(seed);
    const players = people.map((p) => ({
      id: p.user_id,
      score: 40 + Math.floor(rng() * 60),
      position: positions.get(p.user_id) ?? null,
    }));
    const picks = draw(players, two(seed), setup, rng, 10);
    check(new Set(picks.filter((p) => p.slot === 1).map((p) => p.user_id)), picks, seed);
  }
}
const people = (prefix, n, position) => seq(prefix, n).map((user_id) => ({ user_id, position }));

test('sorteio: quem confirmou no gol fica no gol, e o goleiro que confirmou na linha nunca toma a vaga', () => {
  const present = [{ user_id: 'piv', position: 'PIV' }, { user_id: 'gk', position: 'GOL' }, { user_id: 'gkLinha', position: 'GOL' }, ...people('l', 11, 'ALA')];
  const list = [...queue('goal', ['piv', 'gk'], 2), ...queue('line', ['gkLinha', ...seq('l', 11)], 12)];
  draws(present, list, 'GOL', (goals, _, seed) => assert.deepEqual(goals, new Set(['piv', 'gk']), `semente ${seed}`));
});

test('sorteio: só um confirmado no gol e um goleiro confirmado na linha', () => {
  const present = [{ user_id: 'piv', position: 'PIV' }, { user_id: 'gkLinha', position: 'GOL' }, ...people('l', 10, null)];
  const list = [...queue('goal', ['piv'], 2), ...queue('line', ['gkLinha', ...seq('l', 10)], 12)];
  assert.equal(drawPositions(present, list, 'GOL').get('gkLinha'), null);
  draws(present, list, 'GOL', (goals, _, seed) => assert.ok(goals.has('piv'), `semente ${seed}`));
});

test('sorteio: dois goleiros marcados à mão não tiram os dois confirmados', () => {
  const present = [...people('mao', 2, 'GOL'), ...people('g', 2, null), ...people('l', 10, 'FIX')];
  const list = [...queue('goal', ['g1', 'g2'], 2), ...queue('line', seq('l', 10), 12)];
  draws(present, list, 'GOL', (goals, _, seed) => assert.deepEqual(goals, new Set(['g1', 'g2']), `semente ${seed}`));
});

test('sorteio: com um confirmado, um marcado à mão pode pegar o outro gol', () => {
  const present = [...people('mao', 2, 'GOL'), ...people('g', 1, null), ...people('l', 7, 'FIX')];
  const list = [...queue('goal', ['g1'], 2), ...queue('line', seq('l', 7), 12), ...out('mao1')];
  draws(present, list, 'GOL', (goals, _, seed) => assert.deepEqual(goals, new Set(['g1', 'mao1']), `semente ${seed}`));
});

test('drawPositions: quem está na espera do gol só entra marcado à mão, pela posição cadastrada', () => {
  const present = [{ user_id: 'g3', position: 'ALA' }, { user_id: 'g1', position: 'PIV' }];
  const positions = drawPositions(present, queue('goal', ['g1', 'g2', 'g3'], 2), 'GOL');
  assert.deepEqual([...positions], [['g3', 'ALA'], ['g1', 'GOL']]);
});

test('drawPositions sem goleiro no esporte: vale a posição cadastrada', () => {
  const present = [{ user_id: 'a', position: 'LEV' }, { user_id: 'b', position: null }];
  assert.deepEqual([...drawPositions(present, queue('line', ['a', 'b'], 12), null)], [['a', 'LEV'], ['b', null]]);
});

test('sorteio: com GOAL_ANSWER no lugar da sigla, a resposta "gol" continua decidindo', () => {
  assert.doesNotMatch(GOAL_ANSWER, /^[A-Z]{2,4}$/); // formato de positions.key
  const present = [...people('x', 2, 'GOL'), ...people('g', 2, 'PIV'), ...people('l', 10, 'ALA')];
  const list = [...queue('goal', ['g1', 'g2'], 2), ...queue('line', seq('l', 10), 12)];
  draws(present, list, GOAL_ANSWER, (goals, _, seed) => assert.deepEqual(goals, new Set(['g1', 'g2']), `semente ${seed}`));
});

test('sorteio: 14 confirmados dão sempre 10 titulares e 4 sem lado', () => {
  const present = [...people('g', 2, 'PIV'), ...people('l', 12, 'ALA')];
  const list = [...queue('goal', ['g1', 'g2'], 2), ...queue('line', seq('l', 12), 12)];
  draws(present, list, 'GOL', (_, picks, seed) => {
    const sides = [1, 2, null].map((s) => picks.filter((p) => p.side === s).length);
    assert.deepEqual(sides, [5, 5, 4], `semente ${seed}`);
  });
});
