import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nightQueue, backoff, queueKey } from '../src/lib/night-queue.ts';

const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m };
};
const ev = (id) => ({ id, kind: 'goal', match_id: 'm', side: 1, at: '2027-01-01T00:00:00Z' });
const ok = async (b) => ({ ok: true, done: b.map((e) => e.id), rejected: [] });

test('guarda antes de enviar e só apaga o confirmado', async () => {
  const s = store();
  const q = nightQueue(s, 'g');
  q.push(ev('a'), ev('b'));
  assert.ok(s.m.get(queueKey('g')).includes('"a"'));
  assert.equal(await q.flush(async () => { throw new Error('sem rede'); }), 'retry');
  assert.equal(await q.flush(async () => ({ ok: false, final: false })), 'retry');
  assert.equal(q.read().pending.length, 2);
  assert.equal(await q.flush(ok), 'sent');
  assert.equal(await q.flush(ok), 'empty');
});

test('resposta perdida: o mesmo lote vai de novo', async () => {
  const q = nightQueue(store(), 'g');
  q.push(ev('a'));
  const seen = [];
  await q.flush(async (b) => { seen.push(b[0].id); throw new Error('caiu depois de gravar'); });
  await q.flush(async (b) => { seen.push(b[0].id); return ok(b); });
  assert.deepEqual(seen, ['a', 'a']);
});

test('toque dado durante o envio, e de outra aba, fica', async () => {
  const s = store();
  const q = nightQueue(s, 'g');
  q.push(ev('a'));
  await q.flush(async (b) => { nightQueue(s, 'g').push(ev('b')); return ok(b); });
  assert.deepEqual(q.read().pending.map((e) => e.id), ['b']);
});

test('recusado não some calado; erro definitivo para a fila', async () => {
  const q = nightQueue(store(), 'g');
  q.push(ev('a'), ev('b'));
  await q.flush(async () => ({ ok: true, done: ['a'], rejected: [{ id: 'b', why: 'operator' }] }));
  assert.deepEqual(q.read().rejected.map((r) => [r.event.id, r.why]), [['b', 'operator']]);
  q.push(ev('c'));
  assert.equal(await q.flush(async () => ({ ok: false, final: true })), 'stopped');
  assert.equal(q.read().pending.length, 1);
});

test('armazenamento cheio: fica na memória e avisa', async () => {
  const q = nightQueue({ getItem: () => null, setItem: () => { throw new Error('cheio'); } }, 'g');
  q.push(ev('a'));
  assert.equal(q.saved(), false);
  assert.equal(q.read().pending.length, 1);
  assert.equal(await q.flush(ok), 'sent');
  assert.equal(q.read().pending.length, 0);
});

test('espera cresce até 30 s', () => assert.deepEqual([1, 2, 3, 9].map(backoff), [2000, 4000, 8000, 30000]));
