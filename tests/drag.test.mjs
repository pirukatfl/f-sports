import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAG_START, EDGE, edgeStep, parseDrop, passed, SCROLL_STEP } from '../src/lib/drag.ts';

test('passed: menos de 8px é toque, 8px ou mais é arraste', () => {
  assert.equal(DRAG_START, 8);
  assert.equal(passed(0, 0), false);
  assert.equal(passed(7, 0), false);
  assert.equal(passed(5, 6), false); // 7,8px
  assert.equal(passed(8, 0), true);
  assert.equal(passed(0, -8), true);
  assert.equal(passed(-6, 6), true); // 8,5px
});

test('parseDrop aceita só vagas de 1 a 15 e o banco', () => {
  for (let n = 1; n <= 15; n++) assert.equal(parseDrop(String(n), null), n);
  assert.equal(parseDrop('banco', 3), 'banco');
  for (const v of [undefined, '', '0', '16', '01', '-1', '1.5', '1e1', ' 1', '1\n', 'Banco', 'null', '__proto__']) {
    assert.equal(parseDrop(v, null), null, String(v));
    assert.equal(parseDrop(v, 3), null, String(v));
  }
});

test('parseDrop ignora o lugar onde o jogador já está', () => {
  assert.equal(parseDrop('3', 3), null);
  assert.equal(parseDrop('4', 3), 4);
  assert.equal(parseDrop('banco', null), null);
});

test('edgeStep: rola 8px a menos de 48px da borda; embaixo, acima da barra inferior', () => {
  assert.equal(EDGE, 48);
  assert.equal(SCROLL_STEP, 8);
  assert.equal(edgeStep(47, 740, 64), -8);
  assert.equal(edgeStep(48, 740, 64), 0);
  assert.equal(edgeStep(628, 740, 64), 0);
  assert.equal(edgeStep(629, 740, 64), 8);
  // Sem barra inferior (desktop) o limite desce até a altura menos 48.
  assert.equal(edgeStep(692, 740, 0), 0);
  assert.equal(edgeStep(693, 740, 0), 8);
  assert.equal(edgeStep(-5, 740, 0), -8);
  assert.equal(edgeStep(800, 740, 64), 8);
});
