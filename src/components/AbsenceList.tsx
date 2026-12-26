import { absenceText } from '@/lib/arrival';
import type { AbsenceRow } from '@/lib/arrival-write';

/** Faltas e desistências tardias nos últimos 10 jogos; só quem administra e o admin recebem as linhas. */
export function AbsenceList({ rows }: { rows: AbsenceRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Faltas">
      <span className="label accent">Faltas nos últimos 10 jogos</span>
      <ul className="list">
        {rows.map((r) => (
          <li key={r.user_id} className="entry">
            <span style={{ overflowWrap: 'anywhere' }}>{r.name}</span>
            <span className="small muted num">{absenceText(r.no_shows, r.late_outs)}</span>
          </li>
        ))}
      </ul>
      <p className="small muted">Só o dono e os administradores veem esta lista. O app não suspende ninguém.</p>
    </section>
  );
}
