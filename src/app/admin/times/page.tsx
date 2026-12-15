import type { Metadata } from 'next';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { AdminTabs } from '../AdminTabs';
import { readTeams } from './read';
import { TeamSearch } from './TeamSearch';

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
              <TeamSearch initial={list} />
            </div>
          </section>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
