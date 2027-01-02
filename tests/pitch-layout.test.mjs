import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES } from '../src/lib/courts.ts';
import { COURT_COLORS, courtPrims, courtSize, worldOf } from '../src/lib/scene/pitch-layout.ts';

test('todo desenho de quadra tem cor, medida e traços dentro da quadra', () => {
  for (const { key } of SHAPES) {
    assert.ok(COURT_COLORS[key], key);
    const { length, width } = courtSize(key);
    for (const two of [false, true]) {
      const prims = courtPrims(key, two);
      assert.ok(prims.length >= 4, key);
      for (const p of prims) {
        assert.ok(Math.abs(p.x) <= length / 2 + 0.01, `${key} x ${p.x}`);
        if (p.k === 'rect') assert.ok(Math.abs(p.z) <= width / 2 + 0.01, `${key} z ${p.z}`);
      }
    }
  }
});

test('valor desconhecido vira a quadra de futsal', () => {
  assert.deepEqual(courtSize('xyz'), courtSize('quadra'));
});

test('vaga em % vira posição: gol à esquerda, lado de lado pelo z', () => {
  const size = courtSize('quadra');
  assert.deepEqual(worldOf(50, 50, size), [0, 0]);
  const [x, z] = worldOf(8, 100, size);
  assert.ok(x < 0 && z > 0);
});
