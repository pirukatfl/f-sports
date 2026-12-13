import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIRM_SHRINK,
  MAX_RESERVES,
  RESERVES_ERROR,
  benchText,
  benchedBy,
  formationMoved,
  formationNote,
  formationReset,
  formationSaved,
  inviteFullText,
  isFull,
  maxPlayers,
  parseReserves,
  playersTag,
  rosterTag,
  rosterText,
  sizeSaved,
  teamError,
  teamShrinkQuestion,
  totalText,
} from '../src/lib/team.ts';
import { DRAW_STALE } from '../src/lib/draw.ts';

test('parseReserves aceita só de 0 a 30', () => {
  assert.equal(MAX_RESERVES, 30);
  assert.equal(parseReserves('0'), 0);
  assert.equal(parseReserves(' 3 '), 3);
  assert.equal(parseReserves('30'), 30);
  for (const bad of ['', ' ', '31', '99', '100', '-1', '3.5', '3,5', '03x', '1e1', '٣', null, undefined, 3]) {
    assert.equal(parseReserves(bad), undefined, String(bad));
  }
});

test('maxPlayers e isFull', () => {
  assert.equal(maxPlayers(5, 3), 8);
  assert.equal(maxPlayers(5, 0), 5);
  assert.equal(maxPlayers(5, null), null);
  assert.equal(isFull(8, 8), true);
  assert.equal(isFull(9, 8), true);
  assert.equal(isFull(7, 8), false);
  assert.equal(isFull(50, null), false);
});

test('totalText no singular e no plural', () => {
  assert.equal(totalText(5, 3), 'Total: 8 jogadores (5 titulares + 3 reservas)');
  assert.equal(totalText(5, 1), 'Total: 6 jogadores (5 titulares + 1 reserva)');
  assert.equal(totalText(5, 0), 'Total: 5 jogadores (5 titulares, sem reservas)');
  assert.equal(totalText(1, 0), 'Total: 1 jogador (1 titular, sem reservas)');
});

test('rosterText', () => {
  assert.equal(rosterText(6, 8), 'Elenco: 6 de 8. Cabem mais 2.');
  assert.equal(rosterText(7, 8), 'Elenco: 7 de 8. Cabe mais 1.');
  assert.equal(rosterText(8, 8), 'Elenco: 8 de 8. Time cheio.');
  assert.equal(rosterText(9, 8), 'Elenco: 9 de 8. Ninguém sai, mas ninguém entra até abrir vaga.');
});

test('rosterTag e playersTag', () => {
  assert.equal(rosterTag(6, null), '6 no elenco');
  assert.equal(rosterTag(6, 8), '6/8 no elenco');
  assert.equal(playersTag(1, null), '1 jogador');
  assert.equal(playersTag(6, null), '6 jogadores');
  assert.equal(playersTag(6, 8), '6/8 jogadores');
});

test('benchedBy e benchText: só quem está nas vagas que somem, da maior para a menor', () => {
  const players = [
    { name: 'Ana', slot: 3 },
    { name: 'Caio', slot: 4 },
    { name: 'Bia', slot: null },
    { name: 'Eduardo', slot: 5 },
  ];
  const benched = benchedBy(players, 3);
  assert.deepEqual(benched.map((p) => p.name), ['Eduardo', 'Caio']);
  assert.equal(benchText(benched), 'Vão para o banco: Eduardo (slot 5), Caio (slot 4).');
  assert.equal(benchText([{ name: 'Caio', slot: 4 }]), 'Vai para o banco: Caio (slot 4).');
  assert.deepEqual(benchedBy(players, 5), []);
  assert.equal(benchText([]), null);
  assert.equal(players[0].name, 'Ana'); // a lista recebida não muda de ordem
});

test('teamShrinkQuestion', () => {
  assert.equal(teamShrinkQuestion(3, ['Eduardo', 'Caio']), 'Diminuir para 3 titulares? Eduardo e Caio vão para o banco.');
  assert.equal(teamShrinkQuestion(4, ['Eduardo']), 'Diminuir para 4 titulares? Eduardo vai para o banco.');
  assert.equal(teamShrinkQuestion(2, ['A', 'B', 'C']), 'Diminuir para 2 titulares? A, B e C vão para o banco.');
  assert.equal(teamShrinkQuestion(1, ['Caio']), 'Diminuir para 1 titular? Caio vai para o banco.');
});

test('textos da formação e do tamanho', () => {
  assert.equal(formationNote(null, '1-2-1'), 'Formação 1-2-1');
  assert.equal(formationNote('2-2', '1-2-1'), 'Formação 2-2 · padrão 1-2-1');
  assert.equal(formationSaved('2-2', 5), 'Formação salva: 2-2, 5 titulares.');
  assert.equal(formationSaved('1', 1), 'Formação salva: 1, 1 titular.');
  assert.equal(formationMoved('3-1'), 'A formação do time mudou para 3-1. Confira e salve de novo se quiser trocar.');
  assert.equal(formationReset('1-2-1'), 'Formação de volta ao padrão do esporte: 1-2-1.');
  assert.equal(sizeSaved(8), 'Tamanho salvo: até 8 jogadores.');
  assert.equal(sizeSaved(1), 'Tamanho salvo: até 1 jogador.');
  assert.equal(sizeSaved(null), 'Tamanho salvo: sem limite.');
  assert.equal(RESERVES_ERROR, 'Reservas vão de 0 a 30.');
  assert.equal(CONFIRM_SHRINK, 'Recarregue a página e confirme para diminuir os titulares.');
  assert.equal(
    inviteFullText(8),
    'Este time já tem 8 jogadores, o limite que o dono definiu. Peça para abrir uma vaga e use o mesmo link de novo.',
  );
  assert.ok(inviteFullText(1).startsWith('Este time já tem 1 jogador, o limite'));
});

test('teamError: texto fixo por SQLSTATE, nunca o código cru', () => {
  assert.equal(teamError('42501', 'dono', 'time'), 'Só o dono do time pode mudar a formação e o tamanho.');
  assert.equal(teamError('42501', 'dono', 'sorteio'), 'Só o dono do time pode salvar o sorteio.');
  assert.equal(teamError('42501', 'admin', 'time'), 'Só o admin pode mudar este time.');
  assert.equal(teamError('42501', 'admin', 'sorteio'), 'Só o admin pode mudar este time.');
  for (const who of ['dono', 'admin']) assert.equal(teamError('22023', who, 'sorteio'), DRAW_STALE);
  assert.equal(teamError('22023', 'dono', 'time'), 'Não foi possível salvar. Verifique a conexão e tente de novo.');
  for (const code of ['23514', undefined, '', '__proto__', 'constructor']) {
    for (const who of ['dono', 'admin']) {
      for (const what of ['time', 'sorteio']) {
        assert.equal(teamError(code, who, what), 'Não foi possível salvar. Verifique a conexão e tente de novo.');
      }
    }
  }
});
