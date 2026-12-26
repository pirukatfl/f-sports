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

test('convidado nas contas da tela: chave "g:", marca no nome e nível só para quem administra', async () => {
  const { guestPlayers, guestPresences } = await import('../src/lib/guests.ts');
  const { presenceKey, drawFrom, gameBlocks } = await import('../src/lib/game.ts');
  const { parsePicks } = await import('../src/lib/draw.ts');
  const id = '00000000-0000-4000-8000-0000000000aa';
  const guest = { guest_id: id, name: 'Beto', answer: 'line', place: 1, wait: 0, added_by: null, level: 85 };

  assert.equal(guestPlayers([guest], true)[0].overall, 85);
  assert.equal(guestPlayers([guest], false)[0].overall, null);
  const list = guestPresences([guest]);
  assert.equal(presenceKey(list), `g:${id}:l`);
  assert.ok(drawFrom({ id, key: presenceKey(list) }));
  assert.equal(parsePicks([{ user_id: `g:${id}`, side: 1, slot: 1 }])[0].user_id, `g:${id}`);
  const [, line] = gameBlocks(guestPlayers([guest], true), list, { line_spots: 8, goal_spots: 2 });
  assert.equal(line.people[0].name, 'Beto (conv.)');
});
