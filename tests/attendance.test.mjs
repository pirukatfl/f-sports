import test from 'node:test';
import assert from 'node:assert/strict';
import { attendanceText, rankAttendance } from '../src/lib/attendance.ts';

test('ranking de presença: ordem, nomes e linhas inválidas', () => {
  const names = new Map([['a', 'Ana'], ['b', 'Bia'], ['c', 'Caio']]);
  const rows = [
    { user_id: 'b', played: 3, games: 5 },
    { user_id: 'a', played: 3, games: 5 },
    { user_id: 'c', played: 5, games: 5 },
    { user_id: 'x', played: 9, games: 9 },
    { user_id: 'a', played: 'n', games: 5 },
  ];
  const r = rankAttendance(rows, names);
  assert.deepEqual(r.map((p) => p.name), ['Caio', 'Ana', 'Bia']);
  assert.equal(attendanceText(r[0]), '5 de 5');
  assert.deepEqual(rankAttendance(null, names), []);
  assert.deepEqual(rankAttendance([{ user_id: 'a', played: 0, games: 0 }], names), []);
});
