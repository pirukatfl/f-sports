import assert from 'node:assert/strict';
import { test } from 'node:test';
import { drawShareText, inviteText, presenceListText } from '../src/lib/share.ts';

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

const list = (blocks, spots = { line: 8, goal: 2 }) =>
  presenceListText({ team: 'Quinta', when: 'qui, 26/12 às 20:00', place: 'Arena', blocks, spots, url: 'https://x/j' });
const block = (key, ...names) => ({ key, people: names.map((name) => ({ name })) });

test('presenceListText: goleiros, linha, espera, quantos faltam e o link por último', () => {
  const t = list([block('goal', 'Ana'), block('line', 'Beto', 'Caio\nSilva'), block('goal-wait', 'Peu'), block('line-wait'), block('out', 'Zé'), block('none', 'Gui')]);
  assert.equal(
    t,
    '*Quinta* · qui, 26/12 às 20:00\nArena\n\nGoleiros (1/2)\n1. Ana\n\nLinha (2/8)\n1. Beto\n2. Caio Silva\n\nEspera\n1. Peu\n\nFaltam 7\n\nConfirma presença: https://x/j',
  );
});

test('presenceListText: sem goleiro, lista vazia e lista cheia', () => {
  const solo = list([block('line', 'Ana')], { line: 1, goal: 0 });
  assert.match(solo, /Confirmados \(1\/1\)\n1\. Ana\n\nFechou!/);
  assert.doesNotMatch(solo, /Goleiros|Espera/);
  assert.equal(list([block('out', 'Zé')]), '*Quinta* · qui, 26/12 às 20:00\nArena\n\nConfirma presença: https://x/j');
  assert.match(list([block('line', 'a')], { line: 2, goal: 0 }), /Falta 1\n/);
});

