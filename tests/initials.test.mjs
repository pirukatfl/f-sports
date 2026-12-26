import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initials } from '../src/lib/initials.ts';

test('first and last word, not middle', () => {
  assert.equal(initials('Rafael Canhoto Mendes'), 'RM');
  assert.equal(initials('Maria da Silva'), 'MS');
});

test('one word gives one letter; hyphenated is one word', () => {
  assert.equal(initials('Dudu'), 'D');
  assert.equal(initials('Ana-Lúcia'), 'A');
});

test('empty or blank gives ?', () => {
  assert.equal(initials(''), '?');
  assert.equal(initials('   '), '?');
});

test('runs of whitespace separate words', () => {
  assert.equal(initials('  ana   maria  '), 'AM');
  assert.equal(initials('ana\tmaria\nsouza'), 'AS');
});

test('NFC normalization: decomposed and precomposed agree', () => {
  assert.equal(initials('élio ávila'), 'ÉÁ');
  assert.equal(initials('élio ávila'), 'ÉÁ');
});

test('whole code points, never half a surrogate pair', () => {
  assert.equal(initials('😀 Silva'), '😀S');
});

test('same initials for different people is fine (identity is the caller key)', () => {
  assert.equal(initials('Rafael Mendes'), 'RM');
  assert.equal(initials('Ricardo Moura'), 'RM');
});

test('the guest mark is not an initial', () => {
  assert.equal(initials('Beto Silva (conv.)'), 'BS');
});
