import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as lineup from '../src/lib/lineup.ts';
import {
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
  parsePosition,
  parsePositions,
  extraPositions,
  alsoPlays,
  positionsDone,
  positionsError,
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
// Sugestões do futsal (sport_slots), agora vindas do esporte do time.
const FUTSAL = { 1: 'GOL', 2: 'FIX', 3: 'ALA', 4: 'ALA', 5: 'PIV' };

test('o módulo não exporta mais constantes fixas do futsal', () => {
  for (const name of ['SLOT_POSITION', 'SLOTS', 'POSITIONS']) assert.equal(name in lineup, false, name);
});

test('parseSlot aceita 1..15 e null; o resto é inválido', () => {
  assert.equal(parseSlot(1), 1);
  assert.equal(parseSlot(5), 5);
  assert.equal(parseSlot(6), 6);
  assert.equal(parseSlot(15), 15);
  assert.equal(parseSlot(null), null);
  for (const bad of [0, 16, 2.5, '3', NaN, undefined]) assert.equal(parseSlot(bad), undefined);
});

test('isUuid', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  assert.equal(isUuid(id), true);
  assert.equal(isUuid(id.toUpperCase()), true);
  for (const bad of ['', 'abc', '0f8fad5b-d9cb-469f-a165-70867728950', 42, null]) assert.equal(isUuid(bad), false);
});

test('lineupError mapeia códigos conhecidos e ignora o resto (incl. __proto__)', () => {
  assert.equal(lineupError('42501'), 'Só o dono e os administradores do time podem mudar a escalação.');
  assert.equal(lineupError('P0002'), 'Esse jogador não está mais no time. A lista foi atualizada.');
  assert.equal(lineupError('23514'), 'O número vai de 1 a 99.');
  assert.equal(lineupError('22023'), 'Essa vaga não existe mais. A lista foi atualizada.');
  assert.equal(lineupError('23503'), 'Essa posição não existe neste esporte. A lista foi atualizada.');
  for (const other of ['23505', '__proto__', 'constructor', undefined]) assert.equal(lineupError(other), GENERIC);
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

test('spotLabel com a sugestão da vaga (textos da fase 2)', () => {
  assert.equal(spotLabel(1, FUTSAL[1], A, undefined), 'Slot 1, GOL: Ana Souza, número 10. Selecionar.');
  assert.equal(spotLabel(2, FUTSAL[2], B, undefined), 'Slot 2, FIX: Bruno Lima. Selecionar.');
  assert.equal(spotLabel(3, FUTSAL[3], undefined, C), 'Mandar Caio Reis para o slot 3, ALA (vago).');
  assert.equal(spotLabel(1, FUTSAL[1], A, C), 'Mandar Caio Reis para o slot 1, GOL. Troca com Ana Souza.');
  assert.equal(spotLabel(2, FUTSAL[2], B, B), 'Slot 2, FIX: Bruno Lima, selecionado.');
  assert.equal(spotLabel(3, FUTSAL[3], undefined, undefined), 'Slot 3, ALA: vago.');
});

test('spotLabel diz quem é o MVP da partida (a coroa sozinha não é lida)', () => {
  assert.equal(spotLabel(1, FUTSAL[1], { ...A, crown: true }, undefined), 'Slot 1, GOL: Ana Souza, número 10, MVP da partida. Selecionar.');
});

test('spotLabel sem sugestão omite a posição', () => {
  assert.equal(spotLabel(3, null, undefined, undefined), 'Slot 3: vago.');
  assert.equal(spotLabel(3, null, undefined, C), 'Mandar Caio Reis para o slot 3 (vago).');
  assert.equal(spotLabel(1, null, A, C), 'Mandar Caio Reis para o slot 1. Troca com Ana Souza.');
  assert.equal(spotLabel(1, null, A, undefined), 'Slot 1: Ana Souza, número 10. Selecionar.');
  assert.equal(spotLabel(2, null, B, B), 'Slot 2: Bruno Lima, selecionado.');
});

test('destLabel com a sugestão da vaga (textos da fase 2)', () => {
  assert.equal(destLabel(players, C, 1, FUTSAL[1]), 'Slot 1, GOL, ocupado por Ana. Troca de lugar.');
  assert.equal(destLabel(players, C, 3, FUTSAL[3]), 'Slot 3, ALA, vago.');
  assert.equal(destLabel(players, C, null, null), 'Banco, onde Caio está.');
  assert.equal(destLabel(players, A, null, null), 'Banco, 2 reservas.');
  assert.equal(destLabel(players, A, 1, FUTSAL[1]), 'Slot 1, GOL, onde Ana está.');
});

test('destLabel sem sugestão omite a posição', () => {
  assert.equal(destLabel(players, C, 3, null), 'Slot 3, vago.');
  assert.equal(destLabel(players, C, 1, null), 'Slot 1, ocupado por Ana. Troca de lugar.');
  assert.equal(destLabel(players, A, 1, null), 'Slot 1, onde Ana está.');
});

test('ownerHint', () => {
  assert.equal(ownerHint(players, C), 'Escolha o destino de Caio: um slot do campinho ou o banco.');
  assert.equal(ownerHint([A], undefined), 'Só você no elenco por enquanto. Chame a pelada com o link de convite.');
  assert.equal(ownerHint([{ ...A, slot: null }, C], undefined), 'Nenhum titular ainda. Escolha um jogador e mande para um slot.');
  assert.equal(ownerHint(players, undefined), 'Arraste um jogador para uma vaga, ou toque nele para escalar.');
});

test('parsePosition só confere o formato da sigla (o banco decide se existe no esporte)', () => {
  for (const p of ['GOL', 'FIX', 'ALA', 'PIV', 'ZAG', 'AB', 'ABCD']) assert.equal(parsePosition(p), p);
  for (const v of ['gol', '', 'A', 'ABCDE', 'A1', 'ÁLA', '__proto__', 'toString', null, undefined, 1]) assert.equal(parsePosition(v), null);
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

// Várias posições: a regra "só posição ativa, ou a que o jogador já tem" (WR-07) mora em set_member_positions
// (.planning/quick/prova-posicoes.mjs); aqui ficam o formato e os textos.
test('parsePositions: principal no formato certo, as outras sem ela e sem repetir', () => {
  assert.deepEqual(parsePositions('ALA', ['GOL', 'ALA', 'GOL', 'PIV']), { main: 'ALA', extra: ['GOL', 'PIV'] });
  assert.deepEqual(parsePositions('GOL', []), { main: 'GOL', extra: [] });
  for (const [m, e] of [[null, []], ['gol', []], ['ALA', null], ['ALA', 'GOL'], ['ALA', ['gol']], ['ALA', [1]], ['ALA', Array(16).fill('GOL')]]) {
    assert.equal(parsePositions(m, e), null, JSON.stringify([m, e]));
  }
});

test('extraPositions: na ordem do esporte, sem a principal; desativada no fim', () => {
  assert.deepEqual(extraPositions(['PIV', 'GOL', 'ALA', 'PIV'], 'ALA', ['GOL', 'FIX', 'ALA', 'PIV']), ['GOL', 'PIV']);
  assert.deepEqual(extraPositions(['ZAG', 'PIV', 'ABC'], null, ['GOL', 'PIV']), ['PIV', 'ABC', 'ZAG']);
  assert.deepEqual(extraPositions([], 'GOL', ['GOL']), []);
});

test('alsoPlays, positionsDone e positionsError', () => {
  assert.equal(alsoPlays(undefined), null);
  assert.equal(alsoPlays([]), null);
  assert.equal(alsoPlays(['GOL']), 'Também joga GOL.');
  assert.equal(alsoPlays(['ALA', 'GOL']), 'Também joga ALA e GOL.');
  assert.equal(alsoPlays(['FIX', 'ALA', 'GOL']), 'Também joga FIX, ALA e GOL.');
  assert.equal(positionsDone('ALA', []), 'Posição salva: ALA.');
  assert.equal(positionsDone('ALA', ['GOL', 'PIV']), 'Posições salvas: ALA, GOL, PIV.');
  assert.equal(positionsError('42501'), 'Só o próprio jogador, o dono e os administradores do time mudam as posições.');
  assert.equal(positionsError('42501', 'admin'), 'Só o admin pode mudar este time.');
  assert.equal(positionsError('23503'), 'Essa posição não existe neste esporte. A lista foi atualizada.');
  assert.equal(positionsError('22023'), 'Escolha a posição principal.');
  assert.equal(positionsError('P0002'), 'Esse jogador não está mais no time. A lista foi atualizada.');
  assert.equal(positionsError(undefined), 'Não foi possível salvar. Verifique a conexão e tente de novo.');
});

// Fase 04.3 (plano 02): as mesmas regras servem ao dono e ao admin, com a voz de quem usa.
import { removeQuestion, LINEUP_TWO_BENCH } from '../src/lib/lineup.ts';

test('lineupError: só a permissão muda com quem usa (dono por padrão)', () => {
  assert.equal(lineupError('42501', 'dono'), 'Só o dono e os administradores do time podem mudar a escalação.');
  assert.equal(lineupError('42501', 'admin'), 'Só o admin pode mudar este time.');
  for (const who of ['dono', 'admin']) {
    assert.equal(lineupError('P0002', who), 'Esse jogador não está mais no time. A lista foi atualizada.');
    assert.equal(lineupError('23514', who), 'O número vai de 1 a 99.');
    assert.equal(lineupError('22023', who), 'Essa vaga não existe mais. A lista foi atualizada.');
    assert.equal(lineupError('23503', who), 'Essa posição não existe neste esporte. A lista foi atualizada.');
    for (const other of ['23505', '__proto__', 'constructor', undefined]) assert.equal(lineupError(other, who), GENERIC);
  }
});

test('ownerHint para o admin: nome inteiro e o texto do convite quando só há uma pessoa', () => {
  assert.equal(ownerHint([A], undefined, 'admin'), 'Só Ana Souza no elenco. O time cresce pelos links de convite.');
  assert.equal(ownerHint([A], undefined, 'dono'), 'Só você no elenco por enquanto. Chame a pelada com o link de convite.');
  assert.equal(ownerHint([], undefined, 'admin'), 'Elenco vazio. O time cresce pelos links de convite.');
});

test('ownerHint: o resto é igual para dono e admin', () => {
  for (const who of ['dono', 'admin']) {
    assert.equal(ownerHint(players, C, who), 'Escolha o destino de Caio: um slot do campinho ou o banco.');
    assert.equal(ownerHint([{ ...A, slot: null }, C], undefined, who), 'Nenhum titular ainda. Escolha um jogador e mande para um slot.');
    assert.equal(ownerHint(players, undefined, who), 'Arraste um jogador para uma vaga, ou toque nele para escalar.');
  }
});

test('removeQuestion diz o que se perde, com o nome inteiro e o primeiro nome', () => {
  assert.equal(
    removeQuestion('Ana Souza'),
    'Remover Ana Souza do time? Ana sai do elenco e do campinho. As notas dadas e recebidas neste time, a presença no jogo e o lugar no último sorteio também são apagados.',
  );
});

test('LINEUP_TWO_BENCH', () => {
  assert.equal(LINEUP_TWO_BENCH, 'Mande o Time B para o banco antes de voltar para 1 time.');
});

// Fase 04.3 (plano 11): administradores do time (D-14).
import { managerError, managerDone, canRemove, removeNote } from '../src/lib/lineup.ts';

test('managerError: a permissão muda com quem usa; o resto é igual', () => {
  assert.equal(managerError('42501'), 'Só o dono pode escolher os administradores do time.');
  assert.equal(managerError('42501', 'dono'), 'Só o dono pode escolher os administradores do time.');
  assert.equal(managerError('42501', 'admin'), 'Só o admin pode mudar este time.');
  for (const who of ['dono', 'admin']) {
    assert.equal(managerError('P0002', who), 'Esse jogador não está mais no time. A lista foi atualizada.');
    assert.equal(managerError('PT409', who), 'O dono do time mudou. A lista foi atualizada.');
    for (const other of ['22023', '__proto__', 'constructor', undefined]) assert.equal(managerError(other, who), GENERIC);
  }
});

test('managerDone diz o nome inteiro e se agora administra ou não', () => {
  assert.equal(managerDone('Ana Souza', true), 'Ana Souza agora administra o time.');
  assert.equal(managerDone('Ana Souza', false), 'Ana Souza não administra mais o time.');
});

test('canRemove e removeNote: o dono do time nunca sai; quem administra só remove jogador comum', () => {
  const owner = { user_id: 'o', role: 'owner' };
  const mgr = { user_id: 'm', role: 'manager' };
  const other = { user_id: 'n', role: 'manager' };
  const member = { user_id: 'p', role: 'member' };
  // Quem escolhe administradores (dono ou admin): remove administrador e jogador comum.
  assert.equal(canRemove(owner, 'x', true), false);
  assert.equal(canRemove(mgr, 'x', true), true);
  assert.equal(canRemove(member, 'x', true), true);
  assert.equal(removeNote(mgr, 'x', true), null);
  // Quem só administra: remove só jogador comum.
  assert.equal(canRemove(member, 'm', false), true);
  assert.equal(canRemove(other, 'm', false), false);
  assert.equal(canRemove(owner, 'm', false), false);
  assert.equal(removeNote(other, 'm', false), 'Só o dono remove um administrador do time.');
  assert.equal(removeNote(member, 'm', false), null);
  assert.equal(removeNote(owner, 'm', false), null);
  // A própria linha: nada, nem remover nem frase.
  assert.equal(canRemove(mgr, 'm', false), false);
  assert.equal(canRemove(mgr, 'm', true), false);
  assert.equal(removeNote(mgr, 'm', false), null);
  // Admin do app não joga: meId ausente.
  assert.equal(canRemove(mgr, undefined, true), true);
});

test('goalBlock: a vaga do gol é do goleiro', () => {
  const squad = [
    { user_id: 'g', name: 'Gil Souza', position: 'GOL', slot: null },
    { user_id: 'a', name: 'Ana', position: 'ALA', slot: null },
    { user_id: 'b', name: 'Bia', position: null, slot: 2 },
  ];
  const put = (who, slot, list = null, players = squad) =>
    lineup.goalBlock(players, players.map((p) => (p.user_id === who ? { ...p, slot } : p)), 'GOL', list);
  assert.match(put('a', 1), /Gil está disponível/);
  assert.match(put('a', 101), /do goleiro/);
  assert.equal(put('g', 1), null);
  assert.equal(put('a', 3), null);
  // Jogo aberto e o goleiro não confirmou: qualquer um pode ir para o gol.
  assert.equal(put('a', 1, []), null);
  assert.equal(put('a', 1, [{ user_id: 'g', answer: 'out', wait: null }]), null);
  assert.equal(put('a', 1, [{ user_id: 'g', answer: 'line', wait: 0 }]), null);
  assert.match(put('a', 1, [{ user_id: 'g', answer: 'goal', wait: 0 }]), /Gil/);
  // Confirmou no gol sem ter a posição: é o goleiro do jogo.
  assert.equal(put('a', 1, [{ user_id: 'a', answer: 'goal', wait: 0 }]), null);
  assert.match(put('b', 1, [{ user_id: 'a', answer: 'goal', wait: 0 }]), /Ana/);
  // O goleiro já está num gol: o outro gol aceita quem vier.
  const inGoal = squad.map((p) => (p.user_id === 'g' ? { ...p, slot: 1 } : p));
  assert.equal(put('a', 101, null, inGoal), null);
  // Tirar o goleiro do gol é livre; trocar com um de linha, não.
  assert.equal(put('g', null, null, inGoal), null);
  const swapped = inGoal.map((p) => (p.user_id === 'g' ? { ...p, slot: 2 } : p.user_id === 'b' ? { ...p, slot: 1 } : p));
  assert.match(lineup.goalBlock(inGoal, swapped, 'GOL', null), /Gil/);
});

test('goalBlock: goleiro também é quem tem a posição de goleiro entre as outras', () => {
  const squad = [
    { user_id: 'f', name: 'Fábio Reis', position: 'ALA', extra: ['GOL'], slot: null },
    { user_id: 'a', name: 'Ana', position: 'ALA', slot: null },
    { user_id: 'b', name: 'Bia', position: 'PIV', extra: ['FIX'], slot: 2 },
  ];
  const put = (who, slot, list = null) =>
    lineup.goalBlock(squad, squad.map((p) => (p.user_id === who ? { ...p, slot } : p)), 'GOL', list);
  // Fábio tem GOL nas outras: está disponível para o gol, e ele mesmo pode ir.
  assert.match(put('a', 1), /Fábio está disponível/);
  assert.equal(put('f', 1), null);
  assert.equal(put('f', 101), null);
  // Outras posições sem GOL não contam.
  assert.match(put('b', 1), /Fábio/);
  // Com jogo: quem confirmou na linha não é goleiro neste jogo; sem confirmação, não está disponível.
  assert.equal(put('a', 1, [{ user_id: 'f', answer: 'line', wait: 0 }]), null);
  assert.equal(put('a', 1, []), null);
  // Sem goleiro nenhum, qualquer um.
  const none = squad.map((p) => ({ ...p, extra: [] }));
  assert.equal(lineup.goalBlock(none, none.map((p) => (p.user_id === 'a' ? { ...p, slot: 1 } : p)), 'GOL', null), null);
});
