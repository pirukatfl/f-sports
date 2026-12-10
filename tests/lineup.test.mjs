import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SLOT_POSITION,
  SLOTS,
  isUuid,
  parseSlot,
  lineupError,
  firstName,
  benchLabel,
  describeMove,
  nowLine,
  spotLabel,
  destLabel,
  ownerHint,
  POSITIONS,
  parsePosition,
  parseNumber,
  numberTaken,
} from '../src/lib/lineup.ts';

const base = { avatar_url: null, overall: null };
const A = { ...base, user_id: 'a', name: 'Ana Souza', slot: 1, position: null, number: 10, role: 'owner' };
const B = { ...base, user_id: 'b', name: 'Bruno Lima', slot: 2, position: 'FIX', number: null, role: 'member' };
const C = { ...base, user_id: 'c', name: 'Caio Reis', slot: null, position: 'ALA', number: 7, role: 'member' };
const D = { ...base, user_id: 'd', name: 'Davi', slot: null, position: null, number: null, role: 'member' };
const players = [A, B, C, D];
const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';

test('SLOT_POSITION e SLOTS', () => {
  assert.deepEqual(SLOT_POSITION, { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' });
  assert.deepEqual([...SLOTS], [1, 2, 3, 4, 5]);
});

test('parseSlot aceita 1..5 e null; o resto é inválido', () => {
  assert.equal(parseSlot(1), 1);
  assert.equal(parseSlot(5), 5);
  assert.equal(parseSlot(null), null);
  for (const bad of [0, 6, 2.5, '3', NaN, undefined]) assert.equal(parseSlot(bad), undefined);
});

test('isUuid', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  assert.equal(isUuid(id), true);
  assert.equal(isUuid(id.toUpperCase()), true);
  for (const bad of ['', 'abc', '0f8fad5b-d9cb-469f-a165-70867728950', 42, null]) assert.equal(isUuid(bad), false);
});

test('lineupError mapeia códigos conhecidos e ignora o resto (incl. __proto__)', () => {
  assert.equal(lineupError('42501'), 'Só o dono do time pode mudar a escalação.');
  assert.equal(lineupError('P0002'), 'Esse jogador não está mais no time. A lista foi atualizada.');
  assert.equal(lineupError('23514'), 'O número vai de 1 a 99.');
  for (const other of ['22023', '23505', '__proto__', 'constructor', undefined]) assert.equal(lineupError(other), GENERIC);
});

test('firstName', () => {
  assert.equal(firstName('Eduardo Lima'), 'Eduardo');
  assert.equal(firstName('  Ana  Souza '), 'Ana');
  assert.equal(firstName('Davi'), 'Davi');
});

test('describeMove', () => {
  assert.equal(describeMove(players, 'c', 3), 'Caio no slot 3.');
  assert.equal(describeMove(players, 'c', 1), 'Troca feita: Caio no slot 1, Ana no banco.');
  assert.equal(describeMove(players, 'a', 2), 'Troca feita: Ana no slot 2, Bruno no slot 1.');
  assert.equal(describeMove(players, 'a', null), 'Ana foi para o banco.');
});

test('benchLabel', () => {
  assert.equal(benchLabel(players, 'c'), '1 reserva');
  assert.equal(benchLabel(players, 'a'), '2 reservas');
  assert.equal(benchLabel([A, C], 'c'), 'vazio');
});

test('nowLine', () => {
  assert.equal(nowLine(A), 'Agora: slot 1 · sem posição · nº 10');
  assert.equal(nowLine(B), 'Agora: slot 2 · FIX · sem número');
  assert.equal(nowLine(C), 'Agora: banco · ALA · nº 7');
  assert.equal(nowLine(D), 'Agora: banco · sem posição · sem número');
});

test('spotLabel', () => {
  assert.equal(spotLabel(1, A, undefined), 'Slot 1, GOL: Ana Souza, número 10. Selecionar.');
  assert.equal(spotLabel(2, B, undefined), 'Slot 2, FIX: Bruno Lima. Selecionar.');
  assert.equal(spotLabel(3, undefined, C), 'Mandar Caio Reis para o slot 3, ALA (vago).');
  assert.equal(spotLabel(1, A, C), 'Mandar Caio Reis para o slot 1, GOL. Troca com Ana Souza.');
  assert.equal(spotLabel(2, B, B), 'Slot 2, FIX: Bruno Lima, selecionado.');
  assert.equal(spotLabel(3, undefined, undefined), 'Slot 3, ALA: vago.');
});

test('destLabel', () => {
  assert.equal(destLabel(players, C, 1), 'Slot 1, GOL, ocupado por Ana. Troca de lugar.');
  assert.equal(destLabel(players, C, 3), 'Slot 3, ALA, vago.');
  assert.equal(destLabel(players, C, null), 'Banco, onde Caio está.');
  assert.equal(destLabel(players, A, null), 'Banco, 2 reservas.');
  assert.equal(destLabel(players, A, 1), 'Slot 1, GOL, onde Ana está.');
});

test('ownerHint', () => {
  assert.equal(ownerHint(players, C), 'Escolha o destino de Caio: um slot do campinho ou o banco.');
  assert.equal(ownerHint([A], undefined), 'Só você no elenco por enquanto. Chame a pelada com o link de convite.');
  assert.equal(ownerHint([{ ...A, slot: null }, C], undefined), 'Nenhum titular ainda. Escolha um jogador e mande para um slot.');
  assert.equal(ownerHint(players, undefined), 'Escolha um jogador no campinho ou no elenco para escalar.');
});

test('POSITIONS e parsePosition', () => {
  assert.deepEqual([...POSITIONS], ['GOL', 'FIX', 'ALA', 'PIV']);
  for (const p of ['GOL', 'FIX', 'ALA', 'PIV']) assert.equal(parsePosition(p), p);
  for (const v of ['gol', '', 'ZAG', '__proto__', 'toString', null, undefined, 1]) assert.equal(parsePosition(v), null);
});

test('parseNumber', () => {
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('   '), null);
  assert.equal(parseNumber('7'), 7);
  assert.equal(parseNumber('07'), 7);
  assert.equal(parseNumber(' 10 '), 10);
  assert.equal(parseNumber('1'), 1);
  assert.equal(parseNumber('99'), 99);
  for (const v of ['0', '00', '100', '1.5', 'e', '-3', '1e1', '7a', '٣', null, undefined, 7]) assert.equal(parseNumber(v), undefined);
});

test('numberTaken', () => {
  assert.equal(numberTaken('Bruno Lima'), 'Número já usado por Bruno Lima. Escolha outro.');
});
