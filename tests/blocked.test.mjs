import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKED_PATH, isBlockedNow } from '../src/lib/blocked.ts';

const db = (data, error = null) => ({ rpc: async (fn) => (fn === 'is_blocked' ? { data, error } : { data: null, error: 'outra função' }) });

test('conta bloqueada com a tela aberta (WR-04)', async () => {
  assert.equal(BLOCKED_PATH, '/bloqueado');
  assert.equal(await isBlockedNow(db(true)), true);
  assert.equal(await isBlockedNow(db(false)), false);
  // Só age com true exato: erro, nulo, texto ou número não mandam ninguém para /bloqueado.
  assert.equal(await isBlockedNow(db(true, { code: '500' })), false);
  assert.equal(await isBlockedNow(db(null)), false);
  assert.equal(await isBlockedNow(db('true')), false);
  assert.equal(await isBlockedNow(db(1)), false);
});
