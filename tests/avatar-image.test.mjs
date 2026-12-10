import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACCEPTED, AVATAR_FILE, AVATAR_SIZE, MAX_BYTES, centerSquare, checkFile } from '../src/lib/avatar-image.ts';

test('constantes do avatar', () => {
  assert.equal(AVATAR_SIZE, 256);
  assert.equal(MAX_BYTES, 5242880);
  assert.equal(AVATAR_FILE, 'avatar.webp');
  assert.deepEqual(ACCEPTED, ['image/jpeg', 'image/png', 'image/webp']);
});

test('checkFile aceita JPG, PNG e WebP pequenos', () => {
  assert.equal(checkFile({ type: 'image/jpeg', size: 1 }), null);
  assert.equal(checkFile({ type: 'image/png', size: 1 }), null);
  assert.equal(checkFile({ type: 'image/webp', size: 1 }), null);
});

test('checkFile: limite exato de 5 MB passa, 1 byte a mais falha', () => {
  assert.equal(checkFile({ type: 'image/jpeg', size: 5242880 }), null);
  assert.equal(checkFile({ type: 'image/jpeg', size: 5242881 }), 'tamanho');
});

test('checkFile rejeita tipos fora da lista, e o tipo vem antes do tamanho', () => {
  for (const type of ['image/heic', 'image/gif', 'image/svg+xml', '']) {
    assert.equal(checkFile({ type, size: 10 }), 'tipo');
  }
  assert.equal(checkFile({ type: 'image/gif', size: 10485760 }), 'tipo');
});

test('centerSquare corta o centro do lado menor', () => {
  assert.deepEqual(centerSquare(4000, 3000), { sx: 500, sy: 0, s: 3000 });
  assert.deepEqual(centerSquare(3000, 4000), { sx: 0, sy: 500, s: 3000 });
  assert.deepEqual(centerSquare(256, 256), { sx: 0, sy: 0, s: 256 });
  assert.deepEqual(centerSquare(1001, 1000), { sx: 0, sy: 0, s: 1000 });
  assert.deepEqual(centerSquare(100, 50), { sx: 25, sy: 0, s: 50 });
});
