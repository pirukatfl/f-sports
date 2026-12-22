import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedUrl, parsePlaces, searchUrl } from '../src/lib/place-search.ts';

test('parsePlaces: nome curto com a rua, dentro dos 60 caracteres', () => {
  const [hit] = parsePlaces([
    { name: 'Escola Medianeira', display_name: 'Escola Medianeira, Rua X, Curitiba', lat: '-25.4', lon: '-49.2', address: { road: 'Rua X' } },
  ]);
  assert.deepEqual(hit, { label: 'Escola Medianeira, Rua X', lat: -25.4, lon: -49.2 });
  const [long] = parsePlaces([{ name: 'A'.repeat(80), lat: '1', lon: '1' }]);
  assert.ok(Array.from(long.label).length <= 60);
});

test('parsePlaces: ignora lixo e coordenada inválida', () => {
  assert.deepEqual(parsePlaces(null), []);
  assert.deepEqual(parsePlaces([{ name: 'X', lat: 'a', lon: '1' }, 5, { name: 'Y', lat: '95', lon: '1' }]), []);
});

test('urls', () => {
  assert.match(searchUrl(' quadra  '), /q=quadra&/);
  assert.match(embedUrl(-25, -49), /marker=-25,-49/);
});
