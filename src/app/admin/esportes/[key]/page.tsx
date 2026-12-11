import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { isSportKey } from '@/lib/ratings';
import { adminOk, plural } from '@/lib/sports';

export const metadata: Metadata = { title: 'Admin · Esporte' };

type Props = {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ ok?: string | string[]; erro?: string | string[] }>;
};

export default async function SportEditorPage({ params, searchParams }: Props) {
  const supabase = await requireAdmin();
  const [{ key }, { ok }] = await Promise.all([params, searchParams]);
  if (!isSportKey(key)) notFound();

  const [sportRes, countsRes] = await Promise.all([
    supabase
      .from('sports')
      .select('key, label, active, formation, has_goalkeeper, shape, starters, sort')
      .eq('key', key)
      .maybeSingle(),
    supabase.rpc('sport_team_counts'),
  ]);
  if (sportRes.error || countsRes.error) throw new Error('admin: leitura falhou');
  const sport = sportRes.data;
  if (!sport) notFound();

  const counts: { sport: string; teams: number }[] = countsRes.data ?? [];
  const teamCount = Number(counts.find((c) => c.sport === key)?.teams ?? 0);
  const createdMsg = ok === 'criado' ? adminOk('criado', sport.label) : null;

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" href="/admin">
                Voltar aos esportes
              </Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent">Admin // Esporte</span>
              <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>
                {sport.label}
              </h1>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {sport.active ? <span className="tag tag-dark">Ativo</span> : <span className="tag tag-outline">Desativado</span>}
              <span className="tag tag-soft num">{plural(teamCount, 'time', 'times')}</span>
              <span className="label muted">{`Chave: ${key}`}</span>
            </div>
            {createdMsg && (
              <p className="alert ok" role="status">
                {createdMsg}
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
