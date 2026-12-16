import type { Metadata } from 'next';
import { Flash } from '@/components/Flash';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { AdminTabs } from '../AdminTabs';
import { readTeams } from './read';
import { TeamSearch } from './TeamSearch';

export const metadata: Metadata = { title: 'Admin · Times' };

export default async function AdminTeamsPage({ searchParams }: { searchParams: Promise<{ ok?: string | string[] }> }) {
  const supabase = await requireAdmin();
  const { ok } = await searchParams;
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
              {/* Só este código fixo vale: qualquer outro valor de ?ok= é ignorado (T-04.3-45). */}
              {ok === 'apagado' && <Flash kind="success" text="Time apagado." />}
              <TeamSearch initial={list} />
            </div>
          </section>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
