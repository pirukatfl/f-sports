import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, DEFAULT_SHAPE, parseShape, shapeOf, shapeLabel, hasNet, courtMarks } from '../src/lib/courts.ts';
import { sportConfig, goalkeeperKey, teamConfig } from '../src/lib/formation.ts';
import { draw } from '../src/lib/draw.ts';

test('SHAPES: os oito desenhos, com nome em português, sem repetir', () => {
  assert.deepEqual(
    SHAPES.map((s) => s.key),
    ['quadra', 'campo', 'society', 'volei', 'areia', 'basquete', 'handebol', 'futebol_areia'],
  );
  assert.equal(new Set(SHAPES.map((s) => s.label)).size, SHAPES.length);
  assert.equal(shapeLabel('quadra'), 'Quadra de futsal');
  assert.equal(shapeLabel('futebol_areia'), 'Campo de areia (futebol)');
  assert.equal(DEFAULT_SHAPE, 'quadra');
});

test('parseShape: só os desenhos da lista, escritos exatamente assim', () => {
  for (const s of SHAPES) assert.equal(parseShape(s.key), s.key);
  for (const bad of ['oval', '', null, undefined, 'Quadra', 'campo ', 7, {}, '__proto__', 'toString', 'constructor'])
    assert.equal(parseShape(bad), null, String(bad));
});

test('shapeOf e shapeLabel: valor desconhecido vira a quadra', () => {
  assert.equal(shapeOf('areia'), 'areia');
  for (const bad of ['oval', '', null, undefined, '__proto__']) {
    assert.equal(shapeOf(bad), 'quadra');
    assert.equal(shapeLabel(bad), 'Quadra de futsal');
  }
});

test('hasNet: só vôlei e vôlei de areia', () => {
  assert.deepEqual(SHAPES.filter((s) => hasNet(s.key)).map((s) => s.key), ['volei', 'areia']);
});

test('courtMarks: traços por desenho; rede no meio com dois times e na borda com um', () => {
  assert.deepEqual(courtMarks('quadra', false), ['mid', 'circle', 'box l', 'box r']);
  assert.deepEqual(courtMarks('campo', true), ['mid', 'circle', 'box l', 'box r', 'goal l', 'goal r']);
  assert.deepEqual(courtMarks('society', false), ['mid', 'circle', 'box l', 'box r']);
  assert.deepEqual(courtMarks('volei', false), ['net r', 'atk r solo']);
  assert.deepEqual(courtMarks('volei', true), ['net', 'atk l', 'atk r']);
  assert.deepEqual(courtMarks('areia', false), ['net r']);
  assert.deepEqual(courtMarks('areia', true), ['net']);
  assert.ok(courtMarks('basquete', false).includes('arc l') && courtMarks('basquete', false).includes('key r'));
  assert.ok(courtMarks('handebol', true).includes('nine l') && courtMarks('handebol', true).includes('six r'));
  assert.deepEqual(courtMarks('futebol_areia', false), ['mid', 'goal l', 'goal r']);
  for (const s of SHAPES) for (const two of [false, true]) {
    const marks = courtMarks(s.key, two);
    assert.ok(marks.length > 0, s.key);
    assert.equal(new Set(marks).size, marks.length, `${s.key}: classes repetidas`);
  }
  // Redes só nos esportes de rede; área ou garrafão nunca com a rede.
  for (const s of SHAPES) assert.equal(courtMarks(s.key, true).some((m) => m.startsWith('net')), hasNet(s.key), s.key);
});

// Os oito esportes do script supabase/scripts/adicionar-esportes.sql: goleiro, formação, desenho e sugestões por vaga.
const SCRIPT = [
  ['futebol', true, '4-4-2', 'campo', 'GOL LAT ZAG ZAG LAT MEI VOL VOL MEI ATA ATA'],
  ['society', true, '2-3-1', 'society', 'GOL ZAG ZAG ALA MEI ALA ATA'],
  ['futebol_areia', true, '1-2-1', 'futebol_areia', 'GOL FIX ALA ALA PIV'],
  ['volei', false, '3-3', 'volei', 'PON LIB LEV OPO CEN PON'],
  ['volei_areia', false, '1-1', 'areia', 'DEF BLO'],
  ['futevolei', false, '2', 'areia', 'ESQ DIR'],
  ['basquete', false, '1-2-2', 'basquete', 'ARM ALA AAR ALP PIV'],
  ['handebol', true, '3-3', 'handebol', 'GOL ARE CEN ARD PTE PIV PTD'],
];
const GK_NAME = { futebol: 'Goleiro', society: 'Goleiro', futebol_areia: 'Goleiro', handebol: 'Goleiro' };

test('esportes do script: config, goleiro e sorteio funcionam em cada um', () => {
  for (const [key, gk, formation, shape, slots] of SCRIPT) {
    const sug = slots.split(' ');
    const keys = [...new Set(sug)];
    const row = { key, label: key, formation, has_goalkeeper: gk, shape, starters: sug.length };
    const positions = keys.map((k, i) => ({ key: k, label: k === 'GOL' ? GK_NAME[key] : k, sort: i + 1, active: true }));
    const cfg = sportConfig(row, positions, sug.map((position, i) => ({ slot: i + 1, position })));
    assert.ok(cfg, key);
    assert.equal(cfg.shape, shape, key);
    assert.equal(cfg.starters, sug.length, key);
    const gkKey = goalkeeperKey(cfg);
    assert.equal(gkKey, gk ? 'GOL' : null, key);
    assert.equal(goalkeeperKey(teamConfig(cfg, null)), gkKey, key);
    // Sorteio de 2 times com o elenco do tamanho de dois times: todo mundo ganha vaga 1..titulares, sem repetir.
    const players = Array.from({ length: cfg.starters * 2 }, (_, i) => ({
      id: `p${i}`, score: 50 + ((i * 7) % 40), position: gk && i < 2 ? 'GOL' : null,
    }));
    let seed = 7;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const picks = draw(players, 'equilibrado', { starters: cfg.starters, gkKey, suggest: cfg.suggest, neutral: 70 }, rng);
    const seen = new Set();
    for (const p of picks) {
      assert.ok(p.side === 1 || p.side === 2, key);
      assert.ok(p.slot >= 1 && p.slot <= cfg.starters, `${key}: vaga ${p.slot}`);
      assert.ok(!seen.has(`${p.side}:${p.slot}`), `${key}: vaga repetida`);
      seen.add(`${p.side}:${p.slot}`);
    }
    assert.equal(seen.size, cfg.starters * 2, key);
    // Com goleiro, cada time põe o seu na vaga 1 (os dois goleiros do elenco são p0 e p1).
    if (gk) for (const side of [1, 2]) assert.ok(['p0', 'p1'].includes(picks.find((p) => p.side === side && p.slot === 1).user_id), key);
  }
});
