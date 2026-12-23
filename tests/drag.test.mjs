import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMove, DRAG_START, dragHint, EDGE, edgeStep, parseDrop, passed, SCROLL_STEP } from '../src/lib/drag.ts';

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

const elenco = [
  { user_id: 'a', name: 'Ana', slot: 1 },
  { user_id: 'b', name: 'Bruno', slot: 2 },
  { user_id: 'c', name: 'Caio', slot: null },
];
const lugares = (list) => Object.fromEntries(list.map((p) => [p.user_id, p.slot]));

test('applyMove segue a regra de set_lineup_slot: o ocupante vai para o lugar antigo de quem chegou', () => {
  const antes = structuredClone(elenco);
  assert.deepEqual(lugares(applyMove(elenco, 'c', 1)), { a: null, b: 2, c: 1 });
  assert.deepEqual(lugares(applyMove(elenco, 'b', 1)), { a: 2, b: 1, c: null });
  assert.deepEqual(lugares(applyMove(elenco, 'a', 3)), { a: 3, b: 2, c: null });
  assert.deepEqual(lugares(applyMove(elenco, 'a', null)), { a: null, b: 2, c: null });
  assert.deepEqual(applyMove(elenco, 'x', 1), antes);
  assert.deepEqual(elenco, antes);
});

test('applyMove só troca os objetos de quem mudou', () => {
  const depois = applyMove(elenco, 'c', 1);
  assert.deepEqual(depois.map((p, i) => p === elenco[i]), [false, true, false]);
  assert.equal(depois[2].name, 'Caio');
});

test('dragHint', () => {
  const h = { name: 'Eduardo', from: 2, target: null, role: null, occupant: null };
  assert.equal(dragHint({ ...h, target: 3, role: 'ALA' }), 'Soltar Eduardo no slot 3 · ALA.');
  assert.equal(dragHint({ ...h, target: 3 }), 'Soltar Eduardo no slot 3.');
  assert.equal(dragHint({ ...h, target: 3, role: 'ALA', occupant: 'Caio' }), 'Trocar Eduardo com Caio.');
  assert.equal(dragHint({ ...h, target: 'banco' }), 'Mandar Eduardo para o banco.');
  assert.equal(dragHint(h), 'Solte numa vaga ou no banco. Solte fora para cancelar.');
  assert.equal(dragHint({ ...h, from: null }), 'Solte numa vaga. Solte fora para cancelar.');
});

test('parseDrop aceita o banco de cada time do sorteio, também para quem já é reserva', () => {
  assert.equal(parseDrop('bancoA', null), 'bancoA');
  assert.equal(parseDrop('bancoB', 4), 'bancoB');
  assert.equal(dragHint({ name: 'Eduardo', from: 4, target: 'bancoB', role: null, occupant: null }), 'Mandar Eduardo para o banco do Time B.');
});
