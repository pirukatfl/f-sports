import type { Metadata } from 'next';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { countTitle, parsePage } from '@/lib/admin-text';
import { AdminTabs } from '../AdminTabs';
import { UserList } from './UserList';
import { readUsers } from './read';

export const metadata: Metadata = { title: 'Admin · Usuários' };

type Props = { searchParams: Promise<{ pagina?: string | string[] }> };

export default async function AdminUsersPage({ searchParams }: Props) {
  const supabase = await requireAdmin();
  // Só ?pagina= é lido: qualquer outro parâmetro, inclusive um texto de busca antigo, não faz nada (D-12).
  const { pagina } = await searchParams;
  const page = parsePage(pagina);
  const list = await readUsers(supabase, { q: '', page });

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack-xs">
            <span className="label muted">Admin // Usuários</span>
            <h1 className="headline">Usuários</h1>
          </div>
        </section>
        <AdminTabs current="usuarios" />
        <section className="section roomy">
          <div className="stack">
            <h2 className="num" style={{ fontWeight: 500 }}>
              {countTitle('usuarios', list.total, '')}
            </h2>
            <UserList rows={list.rows} />
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
