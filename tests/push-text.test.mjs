import test from 'node:test';
import assert from 'node:assert/strict';
import { gameOpenedPush, reminderPush, remindDone, safePushUrl, whenLabel } from '../src/lib/push-text.ts';

test('whenLabel usa o relógio de Brasília', () => {
  // 2027-01-02 22:00Z = 19:00 em Brasília, sábado
  assert.equal(whenLabel('2027-01-02T22:00:00Z'), 'sábado, 02/01, 19:00');
});

test('textos dos avisos levam ao link fixo da presença', () => {
  const a = gameOpenedPush('Laje FC', 'abc', '2027-01-02T22:00:00Z', 'Quadra 3');
  assert.equal(a.title, 'Laje FC: jogo aberto');
  assert.equal(a.url, '/times/abc/jogo');
  assert.match(a.body, /Quadra 3\. Você vai\?/);
  assert.match(reminderPush('Laje FC', 'abc', '2027-01-02T22:00:00Z', 'Quadra 3').body, /Falta a sua resposta/);
});

test('remindDone e safePushUrl', () => {
  assert.match(remindDone(0), /Ninguém/);
  assert.equal(remindDone(1), 'Lembrete enviado para 1 pessoa.');
  assert.equal(remindDone(3), 'Lembrete enviado para 3 pessoas.');
  assert.equal(safePushUrl('/times/abc/jogo'), '/times/abc/jogo');
  assert.equal(safePushUrl('//evil.com'), '/times');
  assert.equal(safePushUrl('https://evil.com'), '/times');
});
