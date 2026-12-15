import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawShareText, inviteText } from '../src/lib/share.ts';

test('inviteText: esporte em minúsculas, nome do time e link no fim', () => {
  assert.equal(
    inviteText('Futsal', 'Laje FC', 'https://x/convite/1'),
    'Bora pro futsal com a galera? Entra no time Laje FC: https://x/convite/1',
  );
});

test('drawShareText: dois times e reservas', () => {
  assert.equal(
    drawShareText('Laje FC', 'Hoje, 15/12 às 20:00', { a: [{ name: 'Ana' }], b: [{ name: 'Bia' }], out: [{ name: 'Caio' }] }),
    'Times do Laje FC · Hoje, 15/12 às 20:00\n\n*Time A*\nAna\n\n*Time B*\nBia\n\n*Reservas*\nCaio',
  );
});

test('drawShareText: um time só, sem jogo', () => {
  assert.equal(drawShareText('Laje FC', null, { a: [{ name: 'Ana' }], b: [], out: [] }), 'Times do Laje FC\n\n*Titulares*\nAna');
});
