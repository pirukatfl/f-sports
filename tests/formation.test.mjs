import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_STARTERS,
  parseFormation,
  startersOf,
  checkFormation,
  formationIssue,
  formationGroups,
  FORMATION_COPY,
  columnsOf,
  formationSpots,
  isDense,
  depthOf,
  formationText,
  countLabel,
  pitchLabel,
  previewLabel,
  sportConfig,
  teamConfig,
  goalkeeperKey,
  duoSpots,
  teamPreviewLabel,
} from '../src/lib/formation.ts';

test('MAX_STARTERS', () => {
  assert.equal(MAX_STARTERS, 15);
});

test('parseFormation aceita linhas de 1 a 6, até 5 linhas, com espaços nas pontas', () => {
  assert.deepEqual(parseFormation('1-2-1'), [1, 2, 1]);
  assert.deepEqual(parseFormation(' 4-4-2 '), [4, 4, 2]);
  assert.deepEqual(parseFormation('3'), [3]);
  for (const bad of ['1--4', '1-0-4', '7', '06', '1-1-1-1-1-1', '', null, 12, undefined]) {
    assert.equal(parseFormation(bad), null);
  }
});

test('startersOf e columnsOf', () => {
  assert.equal(startersOf([1, 2, 1], true), 5);
  assert.equal(startersOf([3, 3], false), 6);
  assert.deepEqual(columnsOf([1, 2, 1], true), [1, 1, 2, 1]);
  assert.deepEqual(columnsOf([3, 3], false), [3, 3]);
});

test('checkFormation', () => {
  assert.deepEqual(checkFormation('1-2-1', true), { lines: [1, 2, 1], starters: 5 });
  assert.equal(checkFormation('4-4-2', true).starters, 11);
  assert.equal(checkFormation('3-3', false).starters, 6);
  assert.equal(checkFormation('5-5-4', true).starters, 15);
  assert.equal(checkFormation('6-6-3', false).starters, 15);
  assert.equal(checkFormation('6-6-6', true), null);
  for (const bad of ['1--4', '1-0-4', '7', '1-1-1-1-1-1', '', null]) assert.equal(checkFormation(bad, true), null);
});

test('formationIssue na ordem vazia, caracteres, linha, linhas, titulares', () => {
  assert.equal(formationIssue('', true), 'vazia');
  assert.equal(formationIssue('   ', true), 'vazia');
  assert.equal(formationIssue(null, true), 'vazia');
  for (const v of ['1-a', '1--4', '-1', '1-', '4 4 2']) assert.equal(formationIssue(v, true), 'caracteres');
  for (const v of ['1-0-4', '7', '06']) assert.equal(formationIssue(v, true), 'linha');
  assert.equal(formationIssue('1-1-1-1-1-1', true), 'linhas');
  assert.equal(formationIssue('6-6-6', true), 'titulares');
  assert.equal(formationIssue('1-2-1', true), null);
  assert.equal(formationIssue(' 4-4-2 ', true), null);
});

test('checkFormation e formationIssue concordam', () => {
  const samples = ['', null, 12, '1-a', '1--4', '-1', '1-', '1-0-4', '7', '06', '1-1-1-1-1-1', '6-6-6', '6-6-3', '5-5-4', '1-2-1', ' 4-4-2 ', '3-3', '1'];
  for (const v of samples) {
    for (const gk of [true, false]) {
      assert.equal(checkFormation(v, gk) === null, formationIssue(v, gk) !== null, `amostra ${String(v)} gk=${gk}`);
    }
  }
});

test('FORMATION_COPY', () => {
  assert.equal(FORMATION_COPY.get('vazia'), 'Escolha ou digite a formação, ex.: 1-2-1.');
  assert.equal(FORMATION_COPY.get('caracteres'), 'Use só números separados por hífen, ex.: 4-4-2.');
  assert.equal(FORMATION_COPY.get('linha'), 'Cada linha vai de 1 a 6 jogadores.');
  assert.equal(FORMATION_COPY.get('linhas'), 'Use no máximo 5 linhas.');
  assert.equal(FORMATION_COPY.get('titulares'), 'A formação passa de 15 titulares.');
  assert.equal(FORMATION_COPY.get('__proto__'), undefined);
  // Como o editor e o card de criação usam: FORMATION_COPY.get(formationIssue(...)).
  assert.equal(formationIssue('1-2-1', true), null);
  assert.equal(FORMATION_COPY.get(formationIssue('6-6-6', true)), 'A formação passa de 15 titulares.');
  assert.equal(FORMATION_COPY.get(formationIssue('', false)), 'Escolha ou digite a formação, ex.: 1-2-1.');
});

test('formationSpots', () => {
  assert.deepEqual(formationSpots([1, 2, 1], true), [[8, 50], [28.7, 50], [49.3, 22], [49.3, 78], [70, 50]]);
  assert.deepEqual(formationSpots([4, 4, 2], true), [
    [8, 50], [28.7, 11], [28.7, 37], [28.7, 63], [28.7, 89], [49.3, 11], [49.3, 37], [49.3, 63], [49.3, 89], [70, 22], [70, 78],
  ]);
  assert.deepEqual(formationSpots([3, 3], false), [[8, 11], [8, 50], [8, 89], [70, 11], [70, 50], [70, 89]]);
  const one = formationSpots([4], false);
  assert.equal(one.length, 4);
  for (const [x] of one) assert.equal(x, 39);
  for (const [lines, gk] of [[[1, 2, 1], true], [[4, 4, 2], true], [[3, 3], false], [[6, 6, 3], false], [[1, 1, 1, 1, 1], true]]) {
    assert.equal(formationSpots(lines, gk).length, startersOf(lines, gk));
  }
});

test('isDense e depthOf', () => {
  assert.equal(isDense([1, 2, 1], true), false);
  assert.equal(isDense([4, 4, 2], true), true);
  assert.equal(isDense([1, 1, 1, 1, 1], true), true);
  assert.equal(isDense([3, 3], false), false);
  assert.equal(depthOf([1, 2, 1], true), 2);
  assert.equal(depthOf([4, 4, 2], true), 4);
});

test('formationText, countLabel, pitchLabel, previewLabel', () => {
  assert.equal(formationText([1, 2, 1], true), 'goleiro + 1-2-1');
  assert.equal(formationText([3, 3], false), '3-3');
  assert.equal(countLabel([1, 2, 1], true), '5 titulares (goleiro + 1-2-1)');
  assert.equal(countLabel([3, 3], false), '6 titulares (3-3)');
  assert.equal(countLabel([1], false), '1 titular (1)');
  assert.equal(countLabel(null, true), '-- titulares');
  assert.equal(pitchLabel([1, 2, 1], true), 'Campinho com os titulares, formação goleiro e 1-2-1');
  assert.equal(pitchLabel([3, 3], false), 'Campinho com os titulares, formação 3-3');
  assert.equal(previewLabel([1, 2, 1], true), 'Prévia do campinho: 5 titulares, goleiro e 1-2-1');
  assert.equal(previewLabel([3, 3], false), 'Prévia do campinho: 6 titulares, 3-3');
});

const FUTSAL = { key: 'futsal', label: 'Futsal', formation: '1-2-1', has_goalkeeper: true, shape: 'quadra', starters: 5 };
const POS = [
  { key: 'GOL', label: 'Goleiro', sort: 1, active: true },
  { key: 'FIX', label: 'Fixo', sort: 2, active: true },
  { key: 'ALA', label: 'Ala', sort: 3, active: true },
  { key: 'PIV', label: 'Pivô', sort: 4, active: true },
];
const SLOTS = [
  { slot: 1, position: 'GOL' },
  { slot: 2, position: 'FIX' },
  { slot: 3, position: 'ALA' },
  { slot: 4, position: 'ALA' },
  { slot: 5, position: 'PIV' },
];

test('sportConfig do futsal', () => {
  assert.deepEqual(sportConfig(FUTSAL, POS, SLOTS), {
    key: 'futsal',
    label: 'Futsal',
    formation: '1-2-1',
    lines: [1, 2, 1],
    goalkeeper: true,
    shape: 'quadra',
    starters: 5,
    slots: [1, 2, 3, 4, 5],
    suggest: { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' },
    positions: [
      { key: 'GOL', label: 'Goleiro' },
      { key: 'FIX', label: 'Fixo' },
      { key: 'ALA', label: 'Ala' },
      { key: 'PIV', label: 'Pivô' },
    ],
  });
});

test('sportConfig ignora posição desativada e recusa formação ou desenho inválidos', () => {
  const pos = POS.map((p) => (p.key === 'FIX' ? { ...p, active: false } : p));
  const cfg = sportConfig(FUTSAL, pos, SLOTS);
  assert.equal(cfg.suggest[2], null);
  assert.equal(cfg.suggest[3], 'ALA');
  assert.deepEqual(cfg.positions.map((p) => p.key), ['GOL', 'ALA', 'PIV']);
  // Vaga sem linha em sport_slots fica sem sugestão.
  assert.equal(sportConfig(FUTSAL, POS, SLOTS.slice(0, 4)).suggest[5], null);
  assert.equal(sportConfig({ ...FUTSAL, formation: 'x' }, POS, SLOTS), null);
  assert.equal(sportConfig({ ...FUTSAL, shape: 'campo' }, POS, SLOTS).shape, 'campo');
  assert.equal(sportConfig({ ...FUTSAL, shape: 'volei' }, POS, SLOTS).shape, 'volei');
  // Desenho que o app não conhece (banco mais novo): a página não quebra, o campinho sai como quadra.
  assert.equal(sportConfig({ ...FUTSAL, shape: 'oval' }, POS, SLOTS).shape, 'quadra');
});

test('teamConfig usa a formação do time, sem posição sugerida', () => {
  const sport = sportConfig(FUTSAL, POS, SLOTS);
  assert.equal(teamConfig(sport, null), sport);
  assert.deepEqual(teamConfig(sport, '2-2'), {
    ...sport,
    formation: '2-2',
    lines: [2, 2],
    starters: 5,
    slots: [1, 2, 3, 4, 5],
    suggest: { 1: null, 2: null, 3: null, 4: null, 5: null },
  });
  assert.equal(sport.formation, '1-2-1'); // o esporte recebido não muda
  const big = teamConfig(sport, '4-4-2');
  assert.equal(big.starters, 11);
  assert.equal(big.slots.length, 11);
  assert.equal(teamConfig(sport, '1').starters, 2);
  // Formação inválida ou acima de 15 titulares: vale a do esporte.
  for (const bad of ['x', '', '7', '6-6-6']) assert.equal(teamConfig(sport, bad), sport);
});

test('duoSpots: Time A na metade esquerda, Time B espelhado', () => {
  assert.deepEqual(duoSpots([1, 2, 1], true, 'a'), [[8, 50], [19.4, 50], [30.6, 22], [30.6, 78], [42, 50]]);
  assert.deepEqual(duoSpots([1, 2, 1], true, 'b'), [[92, 50], [80.6, 50], [69.4, 22], [69.4, 78], [58, 50]]);
  for (const [lines, gk] of [[[4, 4, 2], true], [[3, 3], false], [[4], false], [[6, 6, 3], false]]) {
    const a = duoSpots(lines, gk, 'a');
    assert.equal(a.length, startersOf(lines, gk));
    assert.ok(a.every(([x]) => x >= 8 && x <= 42));
    assert.ok(duoSpots(lines, gk, 'b').every(([x]) => x >= 58 && x <= 92));
  }
});

test('teamPreviewLabel', () => {
  assert.equal(teamPreviewLabel([2, 2], true, 'dono'), 'Prévia da formação: 5 titulares, goleiro e 2-2');
  assert.equal(teamPreviewLabel([2, 2], true, 'admin'), 'Prévia do campinho do time: 5 titulares, goleiro e 2-2');
  assert.equal(teamPreviewLabel([1], false, 'dono'), 'Prévia da formação: 1 titular, 1');
});

test('formationGroups: só formações válidas, no grupo certo, sem repetir e em ordem', () => {
  for (const gk of [true, false]) {
    const groups = formationGroups(gk);
    assert.deepEqual(groups.map((g) => g.starters), [...groups.map((g) => g.starters)].sort((a, b) => a - b));
    const all = groups.flatMap((g) => g.formations);
    assert.equal(new Set(all).size, all.length);
    for (const g of groups) for (const f of g.formations) assert.equal(checkFormation(f, gk)?.starters, g.starters, f);
  }
  assert.ok(formationGroups(true).find((g) => g.starters === 5).formations.includes('1-2-1'));
  assert.ok(formationGroups(true).find((g) => g.starters === 11).formations.includes('4-4-2'));
  assert.ok(formationGroups(false).find((g) => g.starters === 6).formations.includes('3-3'));
});

test('formationGroups: a formação atual fora das comuns entra; repetida, vazia e inválida não', () => {
  const five = (extra) => formationGroups(true, extra).find((g) => g.starters === 5).formations;
  assert.ok(five(['1-1-1-1']).includes('1-1-1-1'));
  assert.deepEqual(five(['1-2-1', ' 1-2-1 ', '', 'x', undefined]), five([]));
  assert.equal(formationGroups(true, ['5-5-5']).at(-1).starters, 15); // com goleiro seriam 16
});

test('goalkeeperKey: sugestão da vaga 1 ou, sem ela, a posição ativa chamada goleiro', () => {
  const positions = [
    { key: 'LIN', label: 'Linha' },
    { key: 'GOL', label: 'Goleiro' },
  ];
  const sport = (over) => ({ goalkeeper: true, suggest: { 1: null }, positions, ...over });
  assert.equal(goalkeeperKey(sport({ suggest: { 1: 'LIN' } })), 'LIN'); // a sugestão do admin vence
  assert.equal(goalkeeperKey(sport({})), 'GOL');
  assert.equal(goalkeeperKey(sport({ suggest: {} })), 'GOL');
  for (const label of ['goleira', 'GOLEIRO', 'Góleiro', ' Goleiro']) {
    assert.equal(goalkeeperKey(sport({ positions: [{ key: 'G', label }] })), 'G', label);
  }
  assert.equal(goalkeeperKey(sport({ positions: [{ key: 'ART', label: 'Artilheiro (ex-goleiro)' }] })), null);
  assert.equal(goalkeeperKey(sport({ positions: [] })), null); // como antes: ninguém é tratado como goleiro
  assert.equal(goalkeeperKey(sport({ goalkeeper: false })), null);
});

test('goalkeeperKey: posição de goleiro desativada não conta', () => {
  const row = { key: 'x', label: 'X', formation: '1-1', has_goalkeeper: true, shape: 'quadra', starters: 3 };
  const pos = (active) => [{ key: 'GOL', label: 'Goleiro', sort: 1, active }];
  assert.equal(goalkeeperKey(sportConfig(row, pos(true), [{ slot: 1, position: null }])), 'GOL');
  assert.equal(goalkeeperKey(sportConfig(row, pos(false), [{ slot: 1, position: 'GOL' }])), null);
});
