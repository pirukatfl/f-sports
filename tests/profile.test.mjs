import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAME_MIN, NAME_MAX, cleanName } from '../src/lib/profile.ts';

test('constantes da regra do nome', () => {
  assert.equal(NAME_MIN, 2);
  assert.equal(NAME_MAX, 40);
});

test('faz trim do nome', () => {
  assert.equal(cleanName('  Rafael Mendes  '), 'Rafael Mendes');
});

test('aceita exatamente 2 caracteres (limite inferior)', () => {
  assert.equal(cleanName('Jo'), 'Jo');
});

test('rejeita vazio, só espaços e 1 caractere após o trim', () => {
  assert.equal(cleanName('a'), null);
  assert.equal(cleanName(' a '), null);
  assert.equal(cleanName(''), null);
  assert.equal(cleanName('   '), null);
});

test('rejeita valores que não são string (FormData)', () => {
  assert.equal(cleanName(null), null);
  assert.equal(cleanName(undefined), null);
  assert.equal(cleanName(42), null);
  assert.equal(cleanName({}), null);
});

test('limite superior: 40 aceito, 41 rejeitado', () => {
  assert.equal(cleanName('a'.repeat(40)), 'a'.repeat(40));
  assert.equal(cleanName('a'.repeat(41)), null);
});

test('conta code points, não unidades UTF-16 (igual ao char_length do Postgres)', () => {
  assert.equal(cleanName('😀😀'), '😀😀');
  assert.equal(cleanName('😀'.repeat(40)), '😀'.repeat(40));
  assert.equal(cleanName('😀'.repeat(41)), null);
});

test('acentos pré-compostos contam um code point cada', () => {
  assert.equal(cleanName('Élio Ávila'), 'Élio Ávila');
});
