import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanClubName, isClubKey, isHex, parseColors, plain } from '../src/lib/clubs.ts';

test('cores: de 1 a 3 hex válidos', () => {
  assert.deepEqual(parseColors(['#0D80BF', '#111111', '']), ['#0D80BF', '#111111']);
  assert.equal(parseColors(['', '', '']), null);
  assert.equal(parseColors(['red']), null);
  assert.equal(parseColors(['#111111', '#222222', '#333333', '#444444']), null);
  assert.ok(isHex('#aBc123'));
});

test('chave e nome do clube', () => {
  assert.ok(isClubKey('gremio'));
  assert.ok(!isClubKey('Grêmio'));
  assert.ok(!isClubKey('-x'));
  assert.equal(cleanClubName(' A '), null);
  assert.equal(cleanClubName(' Grêmio '), 'Grêmio');
});

test('busca ignora acento e caixa', () => {
  assert.equal(plain('Grêmio'), 'gremio');
});
