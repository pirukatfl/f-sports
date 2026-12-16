import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushToast, stripParams, toastDuration, toastUrgent } from '../src/lib/toast.ts';

test('duração: mínimo por tipo, mais para texto longo, teto de 20 s', () => {
  assert.equal(toastDuration('success', 'ok'), 5000);
  assert.equal(toastDuration('info', 'ok'), 6000);
  assert.equal(toastDuration('warning', 'ok'), 8000);
  assert.equal(toastDuration('error', 'ok'), 10000);
  assert.equal(toastDuration('success', 'a'.repeat(100)), 8000);
  assert.equal(toastDuration('error', 'a'.repeat(1000)), 20000);
});

test('erro e atenção são urgentes', () => {
  assert.deepEqual(['success', 'error', 'warning', 'info'].map(toastUrgent), [false, true, true, false]);
});

test('pushToast: repete no fim, separa por tipo, limita e não muda a entrada', () => {
  const list = [{ id: 1, kind: 'success', text: 'a' }, { id: 2, kind: 'error', text: 'b' }];
  const again = pushToast(list, { id: 3, kind: 'success', text: 'a' });
  assert.deepEqual(again.map((t) => t.id), [2, 3]);
  assert.equal(pushToast(list, { id: 3, kind: 'error', text: 'a' }).length, 3);
  const full = pushToast(pushToast(list, { id: 3, kind: 'info', text: 'c' }), { id: 4, kind: 'info', text: 'd' });
  assert.deepEqual(full.map((t) => t.id), [2, 3, 4]);
  assert.equal(list.length, 2);
});

test('stripParams tira só as chaves pedidas', () => {
  assert.equal(stripParams('?ok=a&next=%2Ftimes&ok=b&modo=cadastro', ['ok', 'erro']), '?next=%2Ftimes&modo=cadastro');
  assert.equal(stripParams('erro=x', ['ok', 'erro']), '');
  assert.equal(stripParams('', ['ok']), '');
});
