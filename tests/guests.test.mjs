import test from 'node:test';
import assert from 'node:assert/strict';
import { guestError, guestErrorCode, guestFill, guestName, guestSpotNote, guestStanding } from '../src/lib/guests.ts';

const game = { line_spots: 10, line_in: 9, goal_spots: 2, goal_in: 2, waiting: 0 };

test('nome do convidado: limpa espaços e confere o tamanho', () => {
  assert.equal(guestName('  Beto \n  Silva '), 'Beto Silva');
  assert.equal(guestName('A'), null);
  assert.equal(guestName('A'.repeat(41)), null);
  assert.equal(guestName('🙂🙂'), '🙂🙂');
  assert.equal(guestName(null), null);
});

test('erros: o banco vira código curto, e código desconhecido não vira texto', () => {
  assert.equal(guestErrorCode('PT429'), 'limite');
  assert.equal(guestErrorCode('23514'), 'erro');
  assert.match(guestError('comecou'), /começou/);
  assert.equal(guestError('<script>'), null);
  assert.equal(guestError(['link']), null);
});

test('vagas e situação', () => {
  assert.equal(guestFill(game), 'Falta 1 para fechar');
  assert.equal(guestFill({ ...game, line_in: 10, waiting: 2 }), 'Times fechados · 2 na espera');
  assert.equal(guestSpotNote(game, 'line'), '1 vaga livre');
  assert.equal(guestSpotNote(game, 'goal'), 'Lista de espera');
  assert.equal(guestStanding({ answer: 'goal', wait: 0 }, true), 'Dentro no gol');
  assert.equal(guestStanding({ answer: 'line', wait: 2 }, true), '2º na lista de espera da linha');
  assert.equal(guestStanding({ answer: 'line', wait: 0 }, false), 'Dentro');
});
