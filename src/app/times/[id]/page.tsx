import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Pitch } from '@/components/Pitch';
import { RosterPanel } from '@/components/RosterPanel';
import { createClient } from '@/lib/supabase/server';
import type { Player } from '@/lib/types';
import { createInvite } from '../actions';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ convite?: string }> };

export default async function TeamPage({ params, searchParams }: Props) {
  const [{ id }, { convite }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();

  const [{ data: team }, { data: members }, { data: avgs }] = await Promise.all([
    supabase.from('teams').select('id, name').eq('id', id).maybeSingle(),
    supabase
      .from('team_members')
      .select('user_id, role, position, number, slot, profiles(name, avatar_url)')
      .eq('team_id', id),
    supabase.from('team_skill_averages').select('user_id, avg_score').eq('team_id', id),
  ]);
  if (!team) notFound();

  // Overall = média das médias por habilidade.
  const overall = new Map<string, number[]>();
  avgs?.forEach((a) => overall.set(a.user_id, [...(overall.get(a.user_id) ?? []), Number(a.avg_score)]));

  const players: Player[] = (members ?? []).map((m) => {
    const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null } | null;
    const scores = overall.get(m.user_id);
    return {
      user_id: m.user_id,
      role: m.role,
      position: m.position,
      number: m.number,
      slot: m.slot,
      name: prof?.name ?? '?',
      avatar_url: prof?.avatar_url ?? null,
      overall: scores ? scores.reduce((s, n) => s + n, 0) / scores.length : null,
    };
  });

  return (
    <main className="screen stack">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <Link href="/times">◀</Link>
        <h1 className="title">{team.name}</h1>
        <span />
      </header>

      <div className="grid-2">
        <Pitch players={players} />
        <RosterPanel players={players} />
      </div>

      <section className="panel stack">
        <h2 className="panel-title">CONVIDAR</h2>
        {convite ? (
          <input className="input" readOnly value={convite} />
        ) : (
          <form action={createInvite.bind(null, team.id)}>
            <button className="btn btn-primary">Gerar link de convite</button>
          </form>
        )}
      </section>
    </main>
  );
}
