import type { Metadata } from 'next';
import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { countTitle, ownerLine, teamPlayers } from '@/lib/admin-text';
import { AdminTabs } from '../AdminTabs';
import { readTeams } from './read';

export const metadata: Metadata = { title: 'Admin · Times' };

export default async function AdminTeamsPage() {
  const supabase = await requireAdmin();
  const list = await readTeams(supabase, '');

  return (
    <div className="frame">
      <TopBar />
      <main className="workspace">
        <div className="main">
          <section className="section strong tinted roomy">
            <div className="stack-xs">
              <span className="label muted">Admin // Times</span>
              <h1 className="headline">Times</h1>
            </div>
          </section>

          <AdminTabs current="times" />

          <section className="section roomy">
            <div className="stack">
              <h2 className="num" style={{ fontSize: 14, fontWeight: 500 }}>
                {countTitle('times', list.found, '')}
              </h2>
              {list.cut && <p className="muted">{list.cut}</p>}
              {list.groups.map((g) => (
                <div className="stack-xs" key={g.key}>
                  <h3 className="label accent">{`${g.label} (${g.teams.length})`}</h3>
                  <ul className="list cards">
                    {g.teams.map((t) => {
                      const players = teamPlayers(t.players);
                      return (
                        <li key={t.id}>
                          {/* Sem prefetch: podem ser centenas de cartões, e cada página adiantada lê o banco de novo. */}
                          <Link
                            href={`/admin/times/${t.id}`}
                            prefetch={false}
                            style={{ minHeight: 44 }}
                            aria-label={[t.name, t.owner && ownerLine(t.owner), players, `formação ${t.formation}`]
                              .filter(Boolean)
                              .join(', ')}
                          >
                            <div className="stack-xs" style={{ minWidth: 0 }}>
                              <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.name}</span>
                              {t.owner && <span className="muted">{ownerLine(t.owner)}</span>}
                            </div>
                            <span className="stack-xs" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                              <span className="muted num">{players}</span>
                              <span className="label muted num">{t.formation}</span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
