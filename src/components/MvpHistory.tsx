import { Crowned } from '@/components/Crown';
import { dayLabel, votesText, type MvpMatch } from '@/lib/mvp';

/** "MVPs das partidas" (D-11): os últimos jogos com MVP, do mais novo ao mais antigo. */
export function MvpHistory({ matches }: { matches: MvpMatch[] }) {
  if (matches.length === 0) return null;
  return (
    <section className="section" aria-label="MVPs das partidas">
      <span className="label accent">MVPs das partidas</span>
      <ul className="list">
        {matches.map((m) => (
          <li key={m.gameId}>
            <div className="item mvp-row">
              <div className="mvp-faces">
                {m.mvps.map((p) => (
                  <Crowned key={p.user_id} src={p.avatar_url} name={p.name} size="sm" kind="partida" />
                ))}
              </div>
              <div className="mvp-names">
                {m.mvps.map((p) => (
                  <span key={p.user_id} style={{ overflowWrap: 'anywhere' }}>
                    {p.name} <span className="muted">· {votesText(p.votes)}</span>
                  </span>
                ))}
              </div>
              <span className="muted">{dayLabel(m.day)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
