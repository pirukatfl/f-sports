import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { CopyButton } from '@/components/CopyButton';
import { Pitch } from '@/components/Pitch';
import { RememberTeam } from '@/components/RememberTeam';
import { TopBar } from '@/components/TopBar';
import { buildSheet, fmt, mean, sheetVotes, type SheetData, type Skill } from '@/lib/ratings';
import { createClient, getUser } from '@/lib/supabase/server';
import type { Player } from '@/lib/types';
import { createInvite } from '../actions';
import { LeaveTeam } from './LeaveTeam';
import { LineupBoard } from './LineupBoard';
import { TeamRoster } from './TeamRoster';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ convite?: string }> };

export default async function TeamPage({ params, searchParams }: Props) {
  const [{ id }, { convite }] = await Promise.all([params, searchParams]);
  const [supabase, user] = await Promise.all([createClient(), getUser()]);

  const [{ data: team }, { data: teams }, { data: members }, { data: avgs }] = await Promise.all([
    supabase.from('teams').select('id, name, owner_id, sport').eq('id', id).maybeSingle(),
    supabase.from('teams').select('id, name').order('created_at'),
    supabase
      .from('team_members')
      .select('user_id, role, position, number, slot, profiles!team_members_user_id_fkey(name, avatar_url)')
      .eq('team_id', id)
      .order('joined_at')
      .order('user_id'),
    // Só agregados (D-01): a view devolve média e votos por habilidade, nunca notas individuais.
    supabase.from('team_skill_averages').select('user_id, skill, avg_score, votes').eq('team_id', id),
  ]);
  if (!team) notFound();

  const memberIds = (members ?? []).map((m) => m.user_id);
  const [{ data: skillRows }, { data: selfRows }] = await Promise.all([
    supabase.from('skills').select('key, label, short, sort').eq('sport', team.sport).order('sort'),
    supabase.from('self_ratings').select('user_id, skill, score').in('user_id', memberIds),
  ]);
  const skills: Skill[] = (skillRows ?? []).map((k) => ({ key: k.key, label: k.label, short: k.short ?? null }));

  // Overall = média das médias por habilidade, sem arredondar; arredonda uma vez só na exibição (D-02).
  const overall = new Map<string, number[]>();
  avgs?.forEach((a) => {
    // PostgREST pode mandar numeric como texto; filtra como as outras telas.
    const n = Number(a.avg_score);
    if (Number.isFinite(n)) overall.set(a.user_id, [...(overall.get(a.user_id) ?? []), n]);
  });

  const players: Player[] = (members ?? []).map((m) => {
    const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null } | null;
    return {
      user_id: m.user_id,
      role: m.role,
      position: m.position,
      number: m.number,
      slot: m.slot,
      name: prof?.name ?? '?',
      avatar_url: prof?.avatar_url ?? null,
      overall: mean(overall.get(m.user_id) ?? []),
    };
  });
  // Dados simples e serializáveis para as ilhas de cliente (RESEARCH Pitfall 8).
  const sheets: Record<string, SheetData> = Object.fromEntries(
    players.map((p) => [p.user_id, buildSheet(skills, selfRows ?? [], avgs ?? [], p.user_id)]),
  );
  // Mesma fonte de is_team_owner: só o dono recebe o editor (a regra real está no banco).
  const isOwner = user != null && team.owner_id === user.id;
  const starters = players.filter((p) => p.slot).length;
  const myAvg = user ? mean(overall.get(user.id) ?? []) : null;
  const myVotes = Math.max(0, ...(avgs ?? []).filter((a) => a.user_id === user?.id).map((a) => a.votes));
  const teamAvg = mean(players.flatMap((p) => (p.slot && p.overall != null ? [p.overall] : [])));

  const pitchHead = (
    <div className="row between">
      <span className="row label"><span className="legend" />Titulares · média {fmt(teamAvg)}</span>
      <span className="label muted">Formação 1-2-1</span>
    </div>
  );
  const rosterHead = (
    <div className="row between">
      <span className="label accent">02 // Lista de elenco</span>
      <span className="small muted">Média = nota dos colegas neste time</span>
    </div>
  );

  return (
    <div className="frame">
      <TopBar current="campinho" teamHref={`/times/${team.id}`} />
      <main className="workspace">
        <div className="main">
          <div className="section row between">
            <div className="stack-xs">
              <span className="label accent">Time ativo // {team.name}</span>
              <h1 className="headline">Campinho &amp; elenco</h1>
            </div>
            <div className="row">
              <span className="tag tag-outline num">5v5 // {starters} escalados</span>
              <span className="tag tag-soft num">{players.length} no elenco</span>
            </div>
          </div>

          {isOwner ? (
            <LineupBoard
              teamId={team.id}
              teamName={team.name}
              players={players}
              meId={user.id}
              pitchHead={pitchHead}
              rosterHead={rosterHead}
              sheets={sheets}
            />
          ) : (
            <>
              <section className="section strong tinted">
                {pitchHead}
                <Pitch players={players} />
                {starters === 0 && <p className="muted">O dono ainda não escalou os titulares.</p>}
              </section>

              <TeamRoster players={players} meId={user?.id} rosterHead={rosterHead} sheets={sheets} teamId={team.id} teamName={team.name} />
            </>
          )}
        </div>

        <aside className="rail">
          <div className="stack" style={{ gap: 'var(--gs)', paddingBottom: 'var(--gm)', borderBottom: '1px solid var(--outline-variant)' }}>
            <span className="label muted">Seus times ({teams?.length ?? 0})</span>
            <ul className="list">
              {teams?.map((t) => (
                <li key={t.id}>
                  <Link href={`/times/${t.id}`} {...(t.id === team.id ? { 'aria-current': 'page' as const } : {})}>
                    <span className={t.id === team.id ? 'label-lg' : 'small'} style={{ textTransform: 'none' }}>{t.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="card">
            <span className="label muted">Sua ficha neste time</span>
            <div className="stack-xs">
              <span className="label accent">Média do time</span>
              <span className="headline accent num">{fmt(myAvg)}</span>
            </div>
            <p className="small muted">
              {`${sheetVotes(myVotes)}.`}
            </p>
            {!isOwner && <LeaveTeam teamId={team.id} teamName={team.name} />}
          </div>

          <section className="stack" style={{ gap: 'var(--gs)', marginTop: 'auto' }}>
            <span className="label accent">Link de convite</span>
            {convite ? (
              <>
                <input className="input boxed" readOnly value={convite} aria-label="Link de convite do time" />
                <CopyButton text={convite} />
              </>
            ) : (
              <form action={createInvite.bind(null, team.id)}>
                <button className="btn btn-accent btn-block">Convidar por link</button>
              </form>
            )}
          </section>
        </aside>
      </main>
      <BottomNav current="campinho" teamId={team.id} />
      <RememberTeam id={team.id} />
    </div>
  );
}
