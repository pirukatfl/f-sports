import { BADGES, earnedBadges, nextBadge, progressText, type BadgeKey, type BadgeRow } from '@/lib/badges';

// Arte própria, em traço, na grade de 24: uma marca por conquista.
const PATHS: Record<BadgeKey, string> = {
  seguidos: 'M4 6v12M8 6v12M12 6v12M16 6v12M2 16l18-8',
  primeiro: 'M6 21V4M6 4h12l-3 4 3 4H6',
  fechou: 'M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5zM12 15v3',
  paredao: 'M3 20V5h18v15M3 10h18M3 15h18M9 5v5M15 10v5M9 15v5',
  trouxe: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M19 7v6M16 10h6',
  cinquenta: 'M12 3l3 6 6 .9-4.5 4.3 1.1 6.3L12 17.5l-5.6 3 1.1-6.3L3 9.9 9 9z',
};

export function BadgeIcon({ badge }: { badge: BadgeKey }) {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden="true" style={{ flex: 'none' }}>
      <path d={PATHS[badge]} />
    </svg>
  );
}

const dayBR = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' });

function Entry({ badge, right }: { badge: BadgeKey; right: string }) {
  return (
    <li className="entry" style={{ flexWrap: 'nowrap' }}>
      <BadgeIcon badge={badge} />
      <span className="stack-xs" style={{ minWidth: 0, flex: 1 }}>
        <span style={{ fontWeight: 500 }}>{BADGES[badge].name}</span>
        <span className="small muted">{BADGES[badge].how}</span>
      </span>
      {right && <span className="num small">{right}</span>}
    </li>
  );
}

/** As ganhas, com a data, e só a próxima mais perto (sem lista de cadeados). `next` falso = só as ganhas (admin). */
export function BadgeList({ rows, next = true }: { rows: BadgeRow[]; next?: boolean }) {
  const earned = earnedBadges(rows);
  const goal = next ? nextBadge(rows) : null;
  return (
    <>
      {earned.length > 0 ? (
        <ul className="list">
          {earned.map((r) => (
            <Entry key={r.badge} badge={r.badge} right={dayBR.format(new Date(r.earned_at!))} />
          ))}
        </ul>
      ) : (
        <p className="muted">Nenhuma conquista ainda.</p>
      )}
      {goal && (
        <>
          <h3 className="label muted">A próxima</h3>
          <ul className="list">
            <Entry badge={goal.badge} right={progressText(goal)} />
          </ul>
        </>
      )}
    </>
  );
}
