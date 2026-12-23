import { attendanceText, type Attendance } from '@/lib/attendance';

/**
 * Presença nos últimos jogos (team_attendance): o elenco todo, de quem mais jogou a quem menos jogou e, no empate, por
 * ordem alfabética (rankAttendance). Rolagem por dentro (altura em `.att-list`), para a página não crescer com o elenco; ao lado de "Quem vai" ela tem a altura dele.
 */
export function AttendanceList({ rows }: { rows: Attendance[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="section att" aria-label="Presença nos últimos jogos">
      <span className="label accent">{`Presença nos últimos ${rows[0].games} jogos`}</span>
      {/* tabIndex: quem usa o teclado precisa alcançar a rolagem. */}
      <ul className="list att-list" tabIndex={0} aria-label="Lista de presença, com rolagem">
        {rows.map((a) => (
          <li key={a.user_id} className="row between" style={{ flexWrap: 'nowrap', minHeight: 44 }}>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{a.name}</span>
            <span className="num">{attendanceText(a)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
