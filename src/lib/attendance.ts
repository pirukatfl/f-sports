// Ranking de presença: dos últimos jogos, quantos cada jogador tinha vaga confirmada. Quem lê é team_attendance.

export type AttendanceRow = { user_id: string; played: number; games: number };
export type Attendance = { user_id: string; name: string; played: number; games: number };

/** Linhas de team_attendance com o nome de quem ainda está no elenco, do que mais jogou ao que menos jogou (empate: nome). */
export function rankAttendance(rows: unknown, names: ReadonlyMap<string, string>): Attendance[] {
  if (!Array.isArray(rows)) return [];
  const out: Attendance[] = [];
  for (const r of rows as Partial<AttendanceRow>[]) {
    const name = typeof r.user_id === 'string' ? names.get(r.user_id) : undefined;
    if (!name || !Number.isInteger(r.played) || !Number.isInteger(r.games) || (r.games as number) <= 0) continue;
    out.push({ user_id: r.user_id as string, name, played: r.played as number, games: r.games as number });
  }
  return out.sort((a, b) => b.played - a.played || a.name.localeCompare(b.name, 'pt-BR'));
}

export const attendanceText = (a: Pick<Attendance, 'played' | 'games'>) => `${a.played} de ${a.games}`;
