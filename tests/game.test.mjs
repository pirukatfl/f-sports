import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  GAME_STARTED,
  GOAL_ANSWER,
  MAX_RESERVES,
  RESERVES_ERROR,
  addDays,
  buttonNote,
  cancelQuestion,
  weekAfter,
  cancelledText,
  checkGame,
  everyWeek,
  nextOnWeekday,
  weekdayOf,
  presenceText,
  weeklyTag,
  closeQuestion,
  confirmedText,
  dayOptions,
  drawHeader,
  drawPositions,
  fullNotice,
  fullTag,
  gameBlocks,
  gameDate,
  gameDay,
  gameError,
  gameSpots,
  gameTitle,
  goneText,
  hourGroups,
  lastGameNote,
  leaveNote,
  lineShift,
  localValue,
  loseQuestion,
  mySituation,
  myStatus,
  cheerText,
  nextWhen,
  parseReserves,
  parseWhen,
  placesChange,
  drawFrom,
  presenceKey,
  presenceStale,
  placesTotal,
  recentPlaces,
  reserveOptions,
  reservesNote,
  sameWeekday,
  savedText,
  shiftText,
  teamGameTag,
  theirSituation,
  theirStatus,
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
  assert.deepEqual(checkGame(FORM, NOW, null), { value: { local: '2026-12-17T20:00', place: 'Quadra do Zé', reserves: 4, weekly: false, pin: null } });
  assert.deepEqual(bad({ place: '  Quadra \n  do\tZé ' }), {
    value: { local: '2026-12-17T20:00', place: 'Quadra do Zé', reserves: 4, weekly: false, pin: null },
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

test('drawPositions: quem respondeu linha, com vaga ou na espera, nunca é goleiro, mesmo marcado à mão', () => {
  const present = [{ user_id: 'l1', position: 'GOL' }, { user_id: 'l13', position: 'GOL' }];
  const list = queue('line', ['x', 'l1', ...seq('y', 10), 'l13'], 12); // 13 na linha: o último espera
  assert.equal(list.find((p) => p.user_id === 'l13').wait, 1); // na espera da linha
  const positions = drawPositions(present, list, 'GOL');
  assert.equal(positions.get('l1'), null); // linha com vaga
  assert.equal(positions.get('l13'), null); // linha na espera, com os dois gols ainda livres
});

test('drawPositions: quem está na espera do gol e foi marcado à mão conta como marcado à mão, só enquanto falta goleiro', () => {
  const present = [{ user_id: 'g3', position: 'GOL' }, { user_id: 'g4', position: 'ALA' }];
  const list = queue('goal', ['g1', 'g2', 'g3', 'g4'], 2);
  // g1 e g2 não estão entre os presentes: faltam dois goleiros confirmados, então g3 (posição GOL) joga no gol
  assert.deepEqual([...drawPositions(present, list, 'GOL')], [['g3', 'GOL'], ['g4', 'ALA']]);
  // com g1 e g2 presentes, os dois gols estão confirmados: g3 joga na linha
  const full = [{ user_id: 'g1', position: 'PIV' }, { user_id: 'g2', position: 'PIV' }, ...present];
  assert.equal(drawPositions(full, list, 'GOL').get('g3'), null);
  // com um só presente confirmado, sobra um gol para quem foi marcado à mão
  const one = [{ user_id: 'g1', position: 'PIV' }, ...present];
  const positions = drawPositions(one, list, 'GOL');
  assert.equal(positions.get('g1'), 'GOL');
  assert.equal(positions.get('g3'), 'GOL');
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

// Prévia de sorteio e lista de presença (WR-02): só quem está confirmado, e no gol, conta.

test('presenceKey: só confirmados entram, com a lista (gol ou linha) de cada um, em qualquer ordem', () => {
  const list = [...queue('goal', ['g1', 'g2', 'g3'], 2), ...queue('line', ['a', 'b', 'c'], 2), ...out('x')];
  assert.equal(presenceKey(list), 'a:l,b:l,g1:g,g2:g');
  assert.equal(presenceKey([...list].reverse()), presenceKey(list));
  assert.equal(presenceKey([]), '');
});

test('presenceStale: sem `from` (prévia sem jogo) nada é comparado, mesmo que um jogo exista agora', () => {
  const now = { id: 'g', list: queue('line', ['a'], 12) };
  for (const from of [undefined, null]) {
    assert.equal(presenceStale(from, now), false);
    assert.equal(presenceStale(from, null), false);
  }
});

test('presenceStale: a mesma lista de confirmados no mesmo jogo não é velha', () => {
  const list = [...queue('goal', ['g1'], 2), ...queue('line', ['a', 'b', 'c'], 2), ...out('x')];
  const from = { id: 'g', key: presenceKey(list) };
  assert.equal(presenceStale(from, { id: 'g', list }), false);
  // quem está na espera ou não vai muda sem tocar no sorteio
  const idle = [...queue('goal', ['g1'], 2), ...queue('line', ['a', 'b', 'c', 'd'], 2), ...out('x', 'y')];
  assert.equal(presenceStale(from, { id: 'g', list: idle }), false);
});

test('presenceStale: sai um confirmado, entra um da espera, troca de lista ou de jogo, ou o jogo acaba', () => {
  const list = [...queue('goal', ['g1'], 2), ...queue('line', ['a', 'b', 'c'], 2)];
  const from = { id: 'g', key: presenceKey(list) };
  const left = [...queue('goal', ['g1'], 2), ...queue('line', ['a', 'c'], 2)]; // b saiu, c subiu
  assert.equal(presenceStale(from, { id: 'g', list: left }), true);
  const more = [...queue('goal', ['g1'], 2), ...queue('line', ['a', 'b', 'c'], 3)]; // c subiu sem ninguém sair
  assert.equal(presenceStale(from, { id: 'g', list: more }), true);
  const moved = [...queue('goal', ['g1', 'a'], 2), ...queue('line', ['b', 'c'], 2)]; // a passou da linha para o gol
  assert.equal(presenceStale(from, { id: 'g', list: moved }), true);
  assert.equal(presenceStale(from, { id: 'outro', list }), true);
  assert.equal(presenceStale(from, null), true);
});

const U1 = '0b7a3c52-1d4e-4f6a-9b8c-0123456789ab';
const U2 = 'ffffffff-ffff-4fff-8fff-ffffffffffff';

test('drawFrom: sem `from` (prévia sem jogo) é null', () => {
  assert.equal(drawFrom(undefined), null);
  assert.equal(drawFrom(null), null);
});

test('drawFrom: formato certo devolve o mesmo id e a mesma chave, também com a chave vazia', () => {
  assert.deepEqual(drawFrom({ id: U1, key: '' }), { id: U1, key: '' });
  assert.deepEqual(drawFrom({ id: U1, key: `${U1}:g` }), { id: U1, key: `${U1}:g` });
  assert.deepEqual(drawFrom({ id: U1, key: `${U1}:l,${U2}:g` }), { id: U1, key: `${U1}:l,${U2}:g` });
});

test('drawFrom: formato errado é undefined', () => {
  const many = Array.from({ length: 101 }, () => `${U1}:l`).join(',');
  const ok100 = Array.from({ length: 100 }, () => `${U1}:l`).join(',');
  assert.deepEqual(drawFrom({ id: U1, key: ok100 }), { id: U1, key: ok100 });
  const bad = [
    'texto',
    7,
    [],
    {},
    { id: U1 },
    { key: '' },
    { id: 'g', key: '' },
    { id: 1, key: '' },
    { id: U1, key: 1 },
    { id: U1, key: `${U1}:x` },
    { id: U1, key: `${U1}:l,` },
    { id: U1, key: `,${U1}:l` },
    { id: U1, key: `${U1}:l,,${U2}:g` },
    { id: U1, key: 'a:l' },
    { id: U1, key: `${U1}` },
    { id: U1, key: many },
  ];
  for (const from of bad) assert.equal(drawFrom(from), undefined, JSON.stringify(from));
});

test('drawFrom: o que presenceKey produz com uuids sempre passa', () => {
  const list = [
    { user_id: U2, answer: 'goal', wait: 0 },
    { user_id: U1, answer: 'line', wait: 0 },
    { user_id: '11111111-1111-4111-8111-111111111111', answer: 'line', wait: 2 },
  ];
  const key = presenceKey(list);
  assert.deepEqual(drawFrom({ id: U1, key }), { id: U1, key });
  assert.deepEqual(drawFrom({ id: U1, key: presenceKey([]) }), { id: U1, key: '' });
});

test('presenceStale: `from` malformado vindo do navegador conta como velho', () => {
  const now = { id: 'g', list: [] };
  for (const bad of ['g', 1, [], {}, { id: 'g' }, { key: '' }, { id: 1, key: '' }]) assert.equal(presenceStale(bad, now), true);
});

// ───────── textos ─────────

const THU = '2026-12-17T23:00:00+00:00'; // quinta, 20:00 em São Paulo
const game = (over = {}) => ({
  team_id: 't',
  game_id: 'g',
  starts_at: THU,
  place: 'Quadra do Zé',
  reserves: 4,
  phase: 'open',
  line_spots: 12,
  goal_spots: 2,
  line_in: 7,
  goal_in: 1,
  my_answer: null,
  my_wait: null,
  ...over,
});
const single = (over = {}) => game({ line_spots: 16, goal_spots: 0, line_in: 9, goal_in: 0, ...over }); // sem goleiro
const NAMES = new Map([['a', 'Ana Paula'], ['b', 'Bruno Reis'], ['c', 'Caio'], ['d', 'Davi'], ['e', 'Eduardo Lima']]);

test('data do jogo: no título e no meio da frase', () => {
  assert.equal(gameTitle('2026-12-13T23:00:00Z', NOW), 'Hoje, 13/12 às 20:00');
  assert.equal(gameTitle('2026-12-14T23:00:00Z', NOW), 'Amanhã, 14/12 às 20:00');
  assert.equal(gameTitle(THU, NOW), 'Qui, 17/12 às 20:00');
  assert.equal(gameTitle('2026-12-12T23:00:00Z', NOW), 'Sáb, 12/12 às 20:00');
  assert.equal(gameTitle('2027-01-01T13:00:00Z', '2026-12-31T22:30'), 'Amanhã, 01/01 às 10:00');
  assert.equal(gameDate(THU), 'qui, 17/12 às 20:00');
  assert.equal(gameDay(THU), 'qui, 17/12');
});

test('placesTotal: as versões com e sem goleiro, reservas e plural', () => {
  assert.equal(placesTotal(5, true, 4), '14 vagas: 2 no gol + 12 na linha (8 titulares + 4 reservas)');
  assert.equal(placesTotal(5, true, 1), '11 vagas: 2 no gol + 9 na linha (8 titulares + 1 reserva)');
  assert.equal(placesTotal(5, true, 0), '10 vagas: 2 no gol + 8 na linha, sem reservas');
  assert.equal(placesTotal(6, false, 4), '16 vagas: 12 titulares + 4 reservas');
  assert.equal(placesTotal(6, false, 1), '13 vagas: 12 titulares + 1 reserva');
  assert.equal(placesTotal(6, false, 0), '12 vagas: 12 titulares, sem reservas');
});

test('reserveOptions: de 0 a 30, já com o total', () => {
  const options = reserveOptions(5, true);
  assert.equal(options.length, 31);
  assert.deepEqual(options[0], { value: '0', label: 'Sem reservas · 10 vagas' });
  assert.deepEqual(options[1], { value: '1', label: '1 reserva · 11 vagas' });
  assert.deepEqual(options[4], { value: '4', label: '4 reservas · 14 vagas' });
  assert.deepEqual(options[30], { value: '30', label: '30 reservas · 40 vagas' });
  assert.equal(reserveOptions(6, false)[4].label, '4 reservas · 16 vagas');
  assert.equal(reservesNote('1-2-1'), 'Reservas valem para o jogo inteiro. Titulares seguem a formação do time, 1-2-1.');
});

test('confirmedText soma gol e linha', () => {
  assert.equal(confirmedText(game({ line_in: 7, goal_in: 2 })), '9 de 14 confirmados');
  assert.equal(confirmedText(single({ line_in: 0 })), '0 de 16 confirmados');
});

test('buttonNote: vagas livres, lista de espera e, na lista da pessoa, a situação dela', () => {
  assert.equal(buttonNote(game(), 'line', null), '5 vagas livres');
  assert.equal(buttonNote(game(), 'goal', null), '1 vaga livre');
  const full = game({ line_in: 12, goal_in: 2 });
  assert.equal(buttonNote(full, 'line', null), 'Lista de espera');
  assert.equal(buttonNote(full, 'line', { answer: 'line', wait: 2 }), 'Em 2º na espera');
  assert.equal(buttonNote(full, 'goal', { answer: 'line', wait: 2 }), 'Lista de espera');
  assert.equal(buttonNote(full, 'line', { answer: 'line', wait: 0 }), 'Vaga confirmada');
  assert.equal(buttonNote(full, 'goal', { answer: 'line', wait: 0 }), 'Lista de espera');
  assert.equal(buttonNote(game(), 'line', { answer: 'line', wait: 0 }), '5 vagas livres');
  assert.equal(buttonNote(full, 'line', { answer: 'out', wait: null }), 'Lista de espera');
  assert.equal(buttonNote(single(), 'line', null), '7 vagas livres');
});

test('fullTag e fullNotice', () => {
  const line = game({ line_in: 12 });
  const goal = game({ goal_in: 2 });
  const both = game({ line_in: 12, goal_in: 2 });
  const one = single({ line_in: 16 });
  assert.deepEqual([game(), line, goal, both, single(), one].map(fullTag), [
    null,
    'Linha cheia',
    'Gol cheio',
    'Vagas cheias',
    null,
    'Vagas cheias',
  ]);
  assert.deepEqual([game(), line, goal, both, single(), one].map(fullNotice), [
    null,
    'As vagas da linha encheram: quem confirmar agora entra na lista de espera.',
    'As vagas do gol encheram: quem confirmar agora entra na lista de espera.',
    'As vagas da linha e do gol encheram: quem confirmar agora entra na lista de espera.',
    null,
    'As vagas encheram: quem confirmar agora entra na lista de espera.',
  ]);
});

test('mySituation', () => {
  const mine = (my_answer, my_wait, make = game, phase = 'open') => mySituation(make({ my_answer, my_wait, phase }));
  assert.equal(mine(null, null), 'Você vai?');
  assert.equal(mine(null, null, game, 'started'), 'Você não respondeu.');
  assert.equal(mine('line', 0), 'Presença confirmada na linha.');
  assert.equal(mine('goal', 0), 'Presença confirmada no gol.');
  assert.equal(mine('line', 0, single), 'Presença confirmada.');
  assert.equal(mine('line', 2), 'Você está em 2º na lista de espera da linha.');
  assert.equal(mine('goal', 1), 'Você está em 1º na lista de espera do gol.');
  assert.equal(mine('line', 12, single), 'Você está em 12º na lista de espera.');
  assert.equal(mine('out', null), 'Você avisou que não vai.');
  assert.equal(mine('out', null, single, 'started'), 'Você avisou que não vai.');
});

test('theirSituation', () => {
  assert.equal(theirSituation({ answer: 'line', wait: 0 }, true), 'Presença confirmada na linha.');
  assert.equal(theirSituation({ answer: 'goal', wait: 0 }, true), 'Presença confirmada no gol.');
  assert.equal(theirSituation({ answer: 'line', wait: 0 }, false), 'Presença confirmada.');
  assert.equal(theirSituation({ answer: 'line', wait: 2 }, true), 'Em 2º na lista de espera da linha.');
  assert.equal(theirSituation({ answer: 'goal', wait: 1 }, true), 'Em 1º na lista de espera do gol.');
  assert.equal(theirSituation({ answer: 'line', wait: 3 }, false), 'Em 3º na lista de espera.');
  assert.equal(theirSituation({ answer: 'out', wait: null }, true), 'Avisou que não vai.');
  assert.equal(theirSituation(null, true), 'Sem resposta.');
});

test('myStatus: confirmado, espera, corrida perdida, não vai e quem subiu', () => {
  const full = game({ line_in: 12, goal_in: 2 });
  assert.equal(myStatus(game(), 'line', 0, []), 'Presença confirmada na linha.');
  assert.equal(myStatus(game(), 'goal', 0, []), 'Presença confirmada no gol.');
  assert.equal(myStatus(single(), 'line', 0, []), 'Presença confirmada.');
  assert.equal(myStatus(full, 'line', 2, []), 'Você está em 2º na lista de espera da linha.');
  assert.equal(myStatus(full, 'goal', 1, []), 'Você está em 1º na lista de espera do gol.');
  assert.equal(myStatus(single({ line_in: 16 }), 'line', 1, []), 'Você está em 1º na lista de espera.');
  // A tela mostrava vaga e o banco respondeu espera.
  assert.equal(myStatus(game(), 'line', 1, []), 'As vagas acabaram de encher. Você está em 1º na lista de espera da linha.');
  assert.equal(myStatus(single(), 'line', 1, []), 'As vagas acabaram de encher. Você está em 1º na lista de espera.');
  assert.equal(myStatus(full, 'out', null, []), 'Resposta salva: você não vai.');
  assert.equal(myStatus(full, 'out', null, ['Bruno Reis']), 'Resposta salva: você não vai. Bruno subiu da lista de espera.');
  assert.equal(
    myStatus(full, 'out', null, ['Bruno Reis', 'Caio']),
    'Resposta salva: você não vai. Bruno e Caio subiram da lista de espera.',
  );
  assert.equal(
    myStatus(full, 'out', null, ['Bruno Reis', 'Caio', 'Davi']),
    'Resposta salva: você não vai. Bruno, Caio e Davi subiram da lista de espera.',
  );
});

test('theirStatus: o dono marcou', () => {
  assert.equal(theirStatus('Ana Paula', 'line', 0, [], true), 'Ana: presença confirmada na linha.');
  assert.equal(theirStatus('Ana Paula', 'goal', 0, [], true), 'Ana: presença confirmada no gol.');
  assert.equal(theirStatus('Ana Paula', 'line', 0, [], false), 'Ana: presença confirmada.');
  assert.equal(theirStatus('Ana Paula', 'line', 2, [], true), 'Ana: em 2º na lista de espera da linha.');
  assert.equal(theirStatus('Ana Paula', 'line', 2, [], false), 'Ana: em 2º na lista de espera.');
  assert.equal(theirStatus('Ana Paula', 'out', null, [], true), 'Ana: não vai.');
  assert.equal(theirStatus('Ana Paula', null, null, ['Caio'], true), 'Ana: sem resposta. Caio subiu da lista de espera.');
});

test('loseQuestion: só quando a pessoa perde a vaga', () => {
  const release = {
    question: 'Sua vaga vai para Bruno, o próximo da lista de espera. Se mudar de ideia, você entra no fim da fila.',
    confirm: 'Liberar minha vaga',
  };
  const toGoal = {
    question: 'As vagas do gol encheram. Você perde a vaga na linha e entra na lista de espera do gol.',
    confirm: 'Ir para a espera do gol',
  };
  const toLine = {
    question: 'As vagas da linha encheram. Você perde a vaga no gol e entra na lista de espera da linha.',
    confirm: 'Ir para a espera da linha',
  };
  const ask = (over, list, user, next) => loseQuestion(game({ line_spots: 1, ...over }), list, user, next, NAMES);
  const waiting = queue('line', ['a', 'b'], 1);
  const alone = queue('line', ['a'], 1);
  assert.equal(ask({ line_in: 1, goal_in: 0 }, alone, 'a', 'out'), null); // ninguém esperando
  assert.equal(ask({ line_in: 1, goal_in: 0 }, alone, 'a', 'goal'), null); // há vaga no gol
  assert.deepEqual(ask({ line_in: 1, goal_in: 0 }, waiting, 'a', 'out'), release);
  assert.deepEqual(ask({ line_in: 1, goal_in: 0 }, waiting, 'a', 'goal'), release);
  assert.deepEqual(ask({ line_in: 1, goal_in: 2 }, alone, 'a', 'goal'), toGoal);
  assert.deepEqual(ask({ line_in: 1, goal_in: 2 }, waiting, 'a', 'goal'), toGoal); // valem as duas: só esta
  assert.deepEqual(ask({ line_in: 1, goal_in: 1 }, queue('goal', ['a'], 2), 'a', 'line'), toLine);
  assert.equal(ask({ line_in: 1, goal_in: 2 }, waiting, 'a', 'line'), null); // a mesma resposta
  assert.equal(ask({ line_in: 1, goal_in: 2 }, waiting, 'b', 'goal'), null); // já estava na espera
  assert.equal(ask({ line_in: 1, goal_in: 2 }, waiting, 'b', 'out'), null);
  assert.equal(ask({ line_in: 1, goal_in: 2 }, waiting, 'c', 'line'), null); // não respondeu
  assert.equal(ask({ line_in: 1, goal_in: 2 }, [...waiting, ...out('c')], 'c', 'goal'), null); // tinha dito não vou
  // Gente esperando na outra lista não muda nada.
  assert.equal(ask({ line_in: 1, goal_in: 2 }, [...alone, ...queue('goal', ['c', 'd', 'b'], 2)], 'a', 'out'), null);
  // Sem goleiro, e com um próximo que ainda não está no elenco carregado.
  const one = single({ line_spots: 1, line_in: 1 });
  assert.deepEqual(loseQuestion(one, waiting, 'a', 'out', NAMES), release);
  assert.equal(
    loseQuestion(one, waiting, 'a', 'out', new Map()).question,
    'Sua vaga vai para o próximo da lista de espera. Se mudar de ideia, você entra no fim da fila.',
  );
});

test('leaveNote: quem fica com a vaga, no painel do dono', () => {
  const list = [...queue('line', ['a', 'b', 'c'], 1), ...queue('goal', ['d'], 2)];
  assert.equal(leaveNote(list, 'a', NAMES), 'Se Ana sair, a vaga vai para Bruno.');
  assert.equal(leaveNote(list, 'b', NAMES), null);
  assert.equal(leaveNote(list, 'd', NAMES), null);
  assert.equal(leaveNote(list, 'e', NAMES), null);
});

test('mudança de vagas: quem vai, quem sobe e o total', () => {
  assert.equal(shiftText({ down: ['c', 'e'], up: [] }, NAMES), 'Vão para a lista de espera: Caio, Eduardo.');
  assert.equal(shiftText({ down: ['c'], up: [] }, NAMES), 'Vai para a lista de espera: Caio.');
  assert.equal(shiftText({ down: [], up: ['b', 'd'] }, NAMES), 'Sobem da lista de espera: Bruno, Davi.');
  assert.equal(shiftText({ down: [], up: ['b'] }, NAMES), 'Sobe da lista de espera: Bruno.');
  assert.equal(shiftText({ down: [], up: [] }, NAMES), null);
  assert.equal(shiftText({ down: ['saiu'], up: [] }, NAMES), null);
  assert.equal(placesChange(14, 12), 'O jogo aberto passa de 14 para 12 vagas.');
  assert.equal(placesChange(14, 14), null);
});

test('textos do jogo: último, aberto, atualizado, cancelado e encerrado', () => {
  const last = '2026-12-10T23:00:00Z';
  assert.equal(lastGameNote(last, 12), 'Último jogo: qui, 10/12, com 12 confirmados. Abrir o próximo começa uma lista nova.');
  assert.equal(lastGameNote(last, 1), 'Último jogo: qui, 10/12, com 1 confirmado. Abrir o próximo começa uma lista nova.');
  assert.equal(lastGameNote(last, 0), 'Último jogo: qui, 10/12. Abrir o próximo começa uma lista nova.');
  assert.equal(savedText('aberto', THU, 14), 'Jogo aberto: qui, 17/12 às 20:00, 14 vagas.');
  assert.equal(savedText('atualizado', '2026-12-17T20:00', 14), 'Jogo atualizado: qui, 17/12 às 20:00, 14 vagas.');
  assert.equal(cancelledText(THU), 'Jogo de qui, 17/12 às 20:00 cancelado.');
  assert.equal(
    cancelQuestion(THU, false, '2026-12-16T12:00'),
    'Cancelar o jogo de qui, 17/12 às 20:00? A lista de presença é apagada e o time vê que foi cancelado.',
  );
  assert.equal(
    closeQuestion(THU),
    'Encerrar o jogo de qui, 17/12? A lista de presença sai da tela e você pode abrir o próximo.',
  );
});

test('teamGameTag: "Seus times"', () => {
  assert.equal(teamGameTag(game()), 'Responder');
  assert.equal(teamGameTag(game({ my_answer: 'goal', my_wait: 0 })), 'Você vai');
  assert.equal(teamGameTag(game({ my_answer: 'line', my_wait: 2 })), 'Espera: 2º');
  assert.equal(teamGameTag(game({ my_answer: 'out' })), 'Não vai');
});

test('drawHeader', () => {
  assert.equal(drawHeader(THU, 9), 'Jogo de qui, 17/12 às 20:00: 9 confirmados.');
  assert.equal(drawHeader(THU, 1), 'Jogo de qui, 17/12 às 20:00: 1 confirmado.');
  assert.equal(drawHeader(THU, 0), 'Jogo de qui, 17/12 às 20:00: ninguém confirmou ainda.');
});

test('sem goleiro, nenhum texto fala em gol ou linha', () => {
  const texts = [];
  for (const line_in of [0, 8, 15, 16]) {
    for (const phase of ['open', 'started']) {
      for (const [my_answer, my_wait] of [[null, null], ['line', 0], ['line', 1], ['out', null]]) {
        const g = single({ line_in, phase, my_answer, my_wait });
        const me = my_answer && { answer: my_answer, wait: my_wait };
        texts.push(mySituation(g), teamGameTag(g), confirmedText(g), fullTag(g), fullNotice(g), buttonNote(g, 'line', me));
        texts.push(theirSituation(me, false), theirStatus('Ana', my_answer, my_wait, ['Caio'], false));
        if (my_answer) texts.push(myStatus(g, my_answer, my_wait, ['Caio', 'Davi']));
        for (const next of ['line', 'out']) {
          for (const user of ['a', 'b', 'c', 'd']) {
            const list = [...queue('line', ['a', 'b', 'c'], 2), ...out('d')];
            const asked = loseQuestion(g, list, user, next, NAMES);
            texts.push(asked?.question, asked?.confirm, leaveNote(list, user, NAMES));
          }
        }
      }
    }
  }
  for (const reserves of [0, 1, 4]) texts.push(placesTotal(6, false, reserves));
  texts.push(...reserveOptions(6, false).map((o) => o.label));
  texts.push(...gameBlocks(ROSTER, [...queue('line', ['a', 'b', 'c'], 2), ...out('d')], single()).flatMap((b) => [b.title, b.label]));
  const said = texts.filter((t) => typeof t === 'string');
  assert.ok(said.length > 200);
  for (const t of said) assert.doesNotMatch(t, /gol|linha/i);
});

// ───────── erros do banco ─────────

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
const WHO = ['jogador', 'dono', 'admin'];

test('gameError: texto fixo por código, quem agiu e o que fez', () => {
  const OPEN = 'Já existe um jogo aberto neste time. Recarregue a página.';
  const OVER = 'Este jogo foi cancelado ou encerrado. Recarregue a página.';
  const STARTED = 'O jogo já começou. Só o dono e os administradores do time mudam a lista agora.';
  const DATE = 'Escolha um dia e uma hora que ainda não passaram.';
  const NO_GOAL = 'Este esporte não tem mais goleiro. Recarregue a página.';
  const LEFT = 'Você não está mais neste time.';
  const OWNER = 'Só o dono e os administradores do time podem mudar o jogo.';
  const ADMIN = 'Só o admin pode mudar este time.';
  // código, textos de 'jogo' e de 'presenca', cada um para jogador, dono e admin
  const table = [
    ['PT409', [OPEN, OPEN, OPEN], [GENERIC, GENERIC, GENERIC]],
    ['23505', [OPEN, OPEN, OPEN], [GENERIC, GENERIC, GENERIC]],
    ['PT410', [OVER, OVER, OVER], [OVER, OVER, OVER]],
    ['PT423', [GENERIC, GENERIC, GENERIC], [STARTED, STARTED, STARTED]],
    ['42501', [OWNER, OWNER, ADMIN], [LEFT, OWNER, ADMIN]],
    ['22023', [DATE, DATE, DATE], [NO_GOAL, NO_GOAL, NO_GOAL]],
    ['P0002', [GENERIC, GENERIC, GENERIC], [LEFT, GENERIC, GENERIC]],
    ['23503', [GENERIC, GENERIC, GENERIC], [LEFT, GENERIC, GENERIC]],
    ...['23514', '23502', '22007', '22008', 'XX000', '', undefined, '__proto__', 'constructor'].map((code) => [
      code,
      [GENERIC, GENERIC, GENERIC],
      [GENERIC, GENERIC, GENERIC],
    ]),
  ];
  for (const [code, games, presences] of table) {
    WHO.forEach((who, i) => {
      assert.equal(gameError(code, who, 'jogo'), games[i], `${code} ${who} jogo`);
      assert.equal(gameError(code, who, 'presenca'), presences[i], `${code} ${who} presenca`);
    });
  }
  assert.equal(GAME_STARTED, 'O jogo já começou. Só o dono e os administradores do time mudam a lista agora.');
});

test('goneText: quem saiu do time enquanto o dono marcava', () => {
  assert.equal(goneText('Ana Paula'), 'Ana saiu do time. Recarregue a página.');
});

test('jogo semanal: textos pelo dia da semana e checkGame só aceita true', () => {
  assert.equal(everyWeek('2026-12-15'), 'toda terça');
  assert.equal(everyWeek('2026-12-19'), 'todo sábado');
  // 01:00 UTC de quarta ainda é terça à noite em São Paulo.
  assert.equal(weeklyTag('2026-12-16T01:00:00+00:00'), 'Toda terça');
  assert.equal(everyWeek(''), 'toda semana');
  const form = { day: '2026-12-29', time: '20:00', place: 'Quadra do Zé', reserves: '4' };
  assert.equal(checkGame({ ...form, weekly: true }, '2026-12-16T12:00', null).value.weekly, true);
  assert.equal(checkGame({ ...form, weekly: 'true' }, '2026-12-16T12:00', null).value.weekly, false);
  assert.match(cancelQuestion('2026-12-15T20:00', true, '2026-12-16T12:00'), /semana seguinte/);
  // Cancelar antes do jogo: abre a semana seguinte, nunca a própria data; depois de várias semanas, pula até passar de agora.
  assert.equal(weekAfter('2026-12-15T20:00', '2026-12-15T10:00'), '2026-12-22T20:00');
  assert.equal(weekAfter('2026-12-15T20:00', '2026-12-30T12:00'), '2027-01-05T20:00');
  assert.match(cancelQuestion('2026-12-15T20:00', true, '2026-12-15T10:00'), /semana seguinte, .*22\/12.*20:00, já fica aberto, com a lista vazia/);
  assert.doesNotMatch(cancelQuestion('2026-12-15T20:00', false, '2026-12-15T10:00'), /semana seguinte/);
  assert.match(closeQuestion('2026-12-15T20:00', true), /lista vazia/);
  assert.equal(
    presenceText('Os Boleiros', null, 'https://x/times/1/jogo'),
    'Jogo do Os Boleiros. Confirma presença: https://x/times/1/jogo',
  );
});

test('nextOnWeekday: próxima data no dia escolhido, hoje só antes da hora', () => {
  assert.equal(nextOnWeekday(2, '20:00', '2026-12-16T12:00'), '2026-12-22');
  assert.equal(nextOnWeekday(3, '20:00', '2026-12-16T12:00'), '2026-12-16');
  assert.equal(nextOnWeekday(3, '09:00', '2026-12-16T12:00'), '2026-12-23');
  assert.equal(weekdayOf('2026-12-22'), 2);
});

test('skippedNote: só quando o próximo jogo semanal está a mais de 7 dias', async () => {
  const { skippedNote } = await import('../src/lib/game.ts');
  assert.equal(skippedNote('2027-01-05T20:00', '2026-12-21T10:00'), 'Sem jogo nas semanas anteriores: o próximo é ter, 05/01.');
  assert.equal(skippedNote('2026-12-22T20:00', '2026-12-21T10:00'), null);
});

test('fillText e fillRatio: barra de confirmação', async () => {
  const { fillText, fillRatio } = await import('../src/lib/game.ts');
  const g = { line_spots: 10, goal_spots: 2, line_in: 6, goal_in: 1 };
  assert.equal(fillText(g), 'Faltam 5 para fechar');
  assert.equal(fillText({ ...g, line_in: 10, goal_in: 1 }), 'Falta 1 para fechar');
  assert.equal(fillText({ ...g, line_in: 10, goal_in: 2 }), 'Times fechados');
  assert.equal(fillRatio({ ...g, line_in: 10, goal_in: 2 }), 1);
  assert.equal(fillRatio({ line_spots: 0, goal_spots: 0, line_in: 0, goal_in: 0 }), 0);
});

test('cheerText: abre a lista, conta confirmados, fecha a lista e some na espera ou no não vou', () => {
  const g = (line_in, goal_in) => ({ line_in, goal_in, line_spots: 8, goal_spots: 2 });
  assert.equal(cheerText(g(0, 0), 'line', 0), ' Você abriu a lista!');
  assert.equal(cheerText(g(3, 1), 'line', 0), ' Já são 5 confirmados.');
  assert.equal(cheerText(g(8, 1), 'goal', 0), ' A lista fechou, bora jogar!');
  assert.equal(cheerText(g(8, 2), 'line', 1), '');
  assert.equal(cheerText(g(3, 1), 'out', null), '');
});

test('parsePin e mapsUrl: o link abre no pin; sem pin, busca o texto', async () => {
  const { parsePin, mapsUrl } = await import('../src/lib/game.ts');
  assert.deepEqual(parsePin({ lat: -25.4, lng: -49.2 }), { lat: -25.4, lng: -49.2 });
  assert.equal(parsePin({ lat: 91, lng: 0 }), null);
  assert.equal(parsePin({ lat: '1', lng: 2 }), null);
  assert.equal(parsePin(null), null);
  assert.match(mapsUrl({ place: 'Quadra', lat: -25.4, lng: -49.2 }), /query=-25\.4%2C-49\.2$/);
  assert.match(mapsUrl({ place: 'Quadra do Zé', lat: null, lng: null }), /query=Quadra%20do%20Z%C3%A9$/);
  const ok = checkGame({ day: '2026-12-17', time: '20:00', place: 'Quadra', reserves: '4', pin: { lat: 1, lng: 2 } }, NOW, null);
  assert.deepEqual(ok.value.pin, { lat: 1, lng: 2 });
});

test('startedNote diz até quando o jogo fica na tela e o que vem depois', async () => {
  const { startedNote } = await import('../src/lib/game.ts');
  assert.match(startedNote('2026-12-26T23:00:00Z', true), /^Este jogo já começou\. Ele fica aqui até dom, 27\/12 às 00:00, .*semana seguinte abre\.$/);
  assert.match(startedNote('2026-12-26T23:00:00Z', false), /você pode abrir o próximo\.$/);
});
