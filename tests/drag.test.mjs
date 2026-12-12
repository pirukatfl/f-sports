import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRAG_START, parseDrop, passed } from '../src/lib/drag.ts';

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
