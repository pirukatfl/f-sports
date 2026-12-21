import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCrest, cleanClubName, isClubKey, isHex, parseColors, plain } from '../src/lib/clubs.ts';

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

test('escudo: arquivo local, https, vazio ou inválido', () => {
  assert.equal(parseCrest('/escudos/gremio.svg'), '/escudos/gremio.svg');
  assert.equal(parseCrest('https://x.com/a.png'), 'https://x.com/a.png');
  assert.equal(parseCrest(''), null);
  assert.equal(parseCrest('http://x.com/a.png'), undefined);
  assert.equal(parseCrest('javascript:alert(1)'), undefined);
});
