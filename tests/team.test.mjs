import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIRM_SHRINK,
  benchText,
  benchedBy,
  formationMoved,
  formationNote,
  formationReset,
  formationSaved,
  rosterTag,
  teamError,
  teamShrinkQuestion,
} from '../src/lib/team.ts';
import { DRAW_PRESENCE, DRAW_STALE } from '../src/lib/draw.ts';

test('rosterTag', () => {
  assert.equal(rosterTag(6), '6 no elenco');
  assert.equal(rosterTag(55), '55 no elenco');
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

test('textos da formação', () => {
  assert.equal(formationNote(null, '1-2-1'), 'Formação 1-2-1');
  assert.equal(formationNote('2-2', '1-2-1'), 'Formação 2-2 · padrão 1-2-1');
  assert.equal(formationSaved('2-2', 5), 'Formação salva: 2-2, 5 titulares.');
  assert.equal(formationSaved('1', 1), 'Formação salva: 1, 1 titular.');
  assert.equal(formationMoved('3-1'), 'A formação do time mudou para 3-1. Confira e salve de novo se quiser trocar.');
  assert.equal(formationReset('1-2-1'), 'Formação de volta ao padrão do esporte: 1-2-1.');
  assert.equal(CONFIRM_SHRINK, 'Recarregue a página e confirme para diminuir os titulares.');
});

test('teamError: texto fixo por SQLSTATE, nunca o código cru', () => {
  assert.equal(teamError('42501', 'dono', 'time'), 'Só o dono e os administradores do time podem mudar a formação.');
  assert.equal(teamError('42501', 'dono', 'sorteio'), 'Só o dono e os administradores do time podem salvar o sorteio.');
  assert.equal(teamError('42501', 'admin', 'time'), 'Só o admin pode mudar este time.');
  assert.equal(teamError('42501', 'admin', 'sorteio'), 'Só o admin pode mudar este time.');
  for (const who of ['dono', 'admin']) {
    for (const code of ['22023', 'PT409']) assert.equal(teamError(code, who, 'sorteio'), DRAW_STALE);
  }
  for (const who of ['dono', 'admin']) {
    assert.equal(teamError('PT412', who, 'sorteio'), 'A lista de presença mudou. Sorteie de novo.');
    assert.equal(teamError('PT412', who, 'sorteio'), DRAW_PRESENCE);
    assert.equal(teamError('PT412', who, 'time'), 'Não foi possível salvar. Verifique a conexão e tente de novo.');
  }
  assert.equal(teamError('PT409', 'dono', 'time'), 'Não foi possível salvar. Verifique a conexão e tente de novo.');
  assert.equal(teamError('22023', 'dono', 'time'), 'Não foi possível salvar. Verifique a conexão e tente de novo.');
  for (const code of ['23514', undefined, '', '__proto__', 'constructor']) {
    for (const who of ['dono', 'admin']) {
      for (const what of ['time', 'sorteio']) {
        assert.equal(teamError(code, who, what), 'Não foi possível salvar. Verifique a conexão e tente de novo.');
      }
    }
  }
});
