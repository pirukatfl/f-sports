import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_RULES, checkRules, markHeld, ruleExamples, shortWhen, toRules } from '../src/lib/rules.ts';
import { heldNote, lineShift, leaveNote, loseQuestion, myStatus } from '../src/lib/game.ts';
import { gameRows } from '../src/lib/payments.ts';

// 2027-01-02 23:00Z = sábado 20h em Brasília
const START = '2027-01-02T23:00:00Z';
const UNTIL = '2027-01-01T23:00:00Z';

test('regras: sem linha tudo desligado; formulário confere os limites', () => {
  assert.deepEqual(toRules(null), NO_RULES);
  const form = new FormData();
  form.set('priority', 'on');
  form.set('priorityHours', '24');
  form.set('lateHours', '3');
  assert.deepEqual(checkRules(form), { priority: true, priorityHours: 24, keeperFree: false, lateHours: 3, reminders: false });
  form.set('lateHours', '73');
  assert.equal(checkRules(form), null);
});

test('exemplos usam a data do próximo jogo', () => {
  assert.equal(shortWhen(START), 'sábado, às 20h');
  assert.match(ruleExamples({ ...NO_RULES, lateHours: 2 }, START).late, /até sábado, às 18h/);
  assert.match(ruleExamples(NO_RULES, START).late, /^Sem prazo/);
});

test('markHeld: só quem espera e não é da casa, e só antes do prazo', () => {
  const list = [{ user_id: 'a', wait: 0 }, { user_id: 'b', wait: 1 }, { user_id: 'c', wait: 2 }, { user_id: 'g:x', wait: 3 }];
  const answers = [
    { user_id: 'b', regular: false, answered_at: '2026-12-30T00:00:00Z' },
    { user_id: 'c', regular: true, answered_at: '2026-12-30T00:00:00Z' },
  ];
  const now = Date.parse('2026-12-31T00:00:00Z');
  assert.deepEqual(markHeld(list, answers, UNTIL, now).map((p) => p.held === true), [false, true, false, true]);
  assert.ok(markHeld(list, answers, UNTIL, Date.parse(START)).every((p) => !p.held));
});

const p = (user_id, wait, held) => ({ user_id, answer: 'line', place: 0, wait, held });
const counts = { line_spots: 2, goal_spots: 0, line_in: 1, goal_in: 0 };
const names = new Map([['a', 'Ana'], ['b', 'Bia'], ['c', 'Caio']]);

test('quem espera pela prioridade não herda a vaga nem sobe na prévia', () => {
  const list = [{ ...p('a', 0), place: 1 }, { ...p('b', 1, true), place: 2 }, { ...p('c', 2), place: 3 }];
  assert.equal(leaveNote(list, 'a', names), 'Se Ana sair, a vaga vai para Caio.');
  assert.deepEqual(lineShift(list, 3).up, ['c']);
});

test('avulso antes do prazo lê quando as vagas abrem', () => {
  assert.equal(heldNote(UNTIL), 'As vagas abrem para todos sexta, às 20h.');
  assert.equal(myStatus({ ...counts, held_until: UNTIL }, 'line', 1, []), 'Você é o 1º da fila. As vagas abrem para todos sexta, às 20h.');
});

test('desistir depois do prazo pede confirmação, mesmo sem ninguém na espera', () => {
  const late = { ...counts, late: true, late_from: '2027-01-02T21:00:00Z' };
  const q = loseQuestion(late, [p('a', 0)], 'a', 'out', names);
  assert.equal(q.question, 'O prazo para desistir era sábado, às 18h. Vai contar como desistência tardia.');
  assert.equal(q.confirm, 'Desistir mesmo assim');
  assert.equal(loseQuestion({ ...late, late: false }, [p('a', 0)], 'a', 'out', names), null);
});

test('goleiro isento aparece na lista do jogo sem dever', () => {
  const members = [{ id: 'a', name: 'Ana', avatar: null, plan: 'monthly' }];
  const [row] = gameRows('game', members, [{ user_id: 'a', played: true, paid: false, free: true }]);
  assert.equal(row.owes, false);
  assert.equal(row.free, true);
});

test('primeiros times por ordem de chegada', async () => {
  const { arrivalTeams } = await import('../src/lib/night.ts');
  const players = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  const teams = arrivalTeams(players, ['d', 'b', 'e', 'a'], 2, 2).map((t) => t.map((p) => p.id));
  assert.deepEqual(teams, [['d', 'b', 'c'], ['e', 'a']]);
});
