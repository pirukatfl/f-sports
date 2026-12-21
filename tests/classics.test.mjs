import test from 'node:test';
import assert from 'node:assert/strict';
import { classicDone, classicError, cleanClassicName, isScope, normalizeClassics, versus } from '../src/lib/classics.ts';

test('nome e alcance do clássico', () => {
  assert.equal(cleanClassicName(' Grenal '), 'Grenal');
  assert.equal(cleanClassicName('G'), null);
  assert.ok(isScope('nacional'));
  assert.ok(!isScope('mundial'));
});

test('normaliza o clássico com os dois clubes', () => {
  const club = (name) => ({ name, pattern: 'solid', colors: ['#111111'], crest_url: null });
  const [c] = normalizeClassics([{ id: 'x', name: 'Grenal', state: 'RS', scope: 'nacional', a: club('Grêmio'), b: [club('Internacional')] }]);
  assert.equal(versus(c), 'Grêmio x Internacional');
  assert.equal(normalizeClassics(null).length, 0);
});

test('textos fixos', () => {
  assert.match(classicError('42501'), /dono/);
  assert.match(classicError('qualquer'), /Não foi possível/);
  assert.equal(classicDone(false), 'Clássico do time removido.');
});

test('textos do jogo clássico', async () => {
  const { gameClassicError, gameClassicDone } = await import('../src/lib/classics.ts');
  assert.match(gameClassicError('23514'), /Escolha o clássico/);
  assert.match(gameClassicError('x'), /Não foi possível/);
  assert.equal(gameClassicDone(true), 'Jogo marcado como clássico.');
});
