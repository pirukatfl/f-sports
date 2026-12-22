import { attendanceText, type Attendance } from '@/lib/attendance';

/** Presença nos últimos jogos (team_attendance), do que mais jogou ao que menos jogou. Lista curta aberta, o resto sob "Ver todos". */
export function AttendanceList({ rows }: { rows: Attendance[] }) {
  if (rows.length === 0) return null;
  const top = rows.slice(0, 5);
  const rest = rows.slice(5);
  const item = (a: Attendance) => (
    <li key={a.user_id} className="row between" style={{ flexWrap: 'nowrap', minHeight: 44 }}>
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{a.name}</span>
      <span className="num">{attendanceText(a)}</span>
    </li>
  );
  return (
    <section className="section" aria-label="Presença nos últimos jogos">
      <span className="label accent">{`Presença nos últimos ${rows[0].games} jogos`}</span>
      <ul className="list">{top.map(item)}</ul>
      {rest.length > 0 && (
        <details>
          <summary className="btn btn-sm" style={{ minHeight: 44 }}>{`Ver todos (${rows.length})`}</summary>
          <ul className="list">{rest.map(item)}</ul>
        </details>
      )}
    </section>
  );
}
