import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Avatar } from '@/components/Avatar';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { ratingsDate } from '@/lib/admin-text';
import { isUuid } from '@/lib/lineup';
import { TEAM_NOTES, fmt, receivedList, type NoteSkill, type ReceivedRow } from '@/lib/ratings';
import { createClient, getUser } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Notas do time' };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ jogador?: string | string[] }> };

/**
 * "Notas do time" (D-15): com as notas abertas, o dono e os administradores do time veem quem deu cada nota. Quem decide
 * é `team_player_ratings`, no banco: fechado, ou para quem não administra o time, devolve 0 linhas.
 */
export default async function TeamNotesPage({ params, searchParams }: Props) {
  const [{ id }, { jogador }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const [supabase, user] = await Promise.all([createClient(), getUser()]);

  // A RLS de `teams` só mostra o time a quem faz parte dele; os outros veem a página não encontrada.
  const [teamRes, membersRes] = await Promise.all([
    supabase.from('teams').select('id, name, sport, owner_id, ratings_visible').eq('id', id).maybeSingle(),
    supabase.from('team_members').select('user_id, role, profiles!team_members_user_id_fkey(name, avatar_url)').eq('team_id', id),
  ]);
  if (teamRes.error || membersRes.error) throw new Error('notas: leitura falhou');
  const team = teamRes.data;
  if (!team) notFound();
  const members = (membersRes.data ?? [])
    .map((m) => {
      const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null } | null;
      return { id: m.user_id as string, role: m.role as string, name: prof?.name ?? '?', avatar: prof?.avatar_url ?? null };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const manages = user != null && (team.owner_id === user.id || members.some((m) => m.id === user.id && m.role === 'manager'));
  const open = team.ratings_visible === true && manages;
  const picked = open && typeof jogador === 'string' ? members.find((m) => m.id === jogador) : undefined;

  let items: ReturnType<typeof receivedList> = [];
  let missing = false;
  if (picked) {
    const [ratingsRes, skillsRes] = await Promise.all([
      supabase.rpc('team_player_ratings', { p_team: team.id, p_rated: picked.id }),
      // Todas as habilidades do esporte, também as desativadas: a nota recebida delas continua guardada.
      supabase.from('skills').select('key, label, short, active').eq('sport', team.sport).order('sort').order('key'),
    ]);
    // Banco sem a migration 20261221: a página avisa em vez de quebrar.
    missing = ratingsRes.error?.code === 'PGRST202';
    if (!missing && (ratingsRes.error || skillsRes.error)) throw new Error('notas: leitura falhou');
    const skills: NoteSkill[] = (skillsRes.data ?? []).map((k) => ({ key: k.key, label: k.label, short: k.short ?? null, active: k.active === true }));
    items = receivedList((ratingsRes.data ?? []) as ReceivedRow[], skills);
  }

  const base = `/times/${team.id}`;
  return (
    <div className="frame">
      <TopBar current="campinho" teamHref={base} />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" style={{ minHeight: 44 }} href={picked ? `${base}/notas` : base}>
                {picked ? TEAM_NOTES.backList : TEAM_NOTES.back}
              </Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent" style={{ overflowWrap: 'anywhere' }}>
                {team.name}
              </span>
              <h1 className="headline-md" style={{ overflowWrap: 'anywhere' }}>
                {picked ? picked.name : TEAM_NOTES.title}
              </h1>
            </div>
          </div>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            {!open ? (
              <p className="muted">{TEAM_NOTES.closed}</p>
            ) : !picked ? (
              <>
                <p className="muted">{TEAM_NOTES.help}</p>
                <ul className="list cards" aria-label={`Jogadores, ${members.length}`}>
                  {members.map((m) => (
                    <li key={m.id}>
                      <Link href={`${base}/notas?jogador=${m.id}`}>
                        <span className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                          <Avatar src={m.avatar} name={m.name} />
                          <span style={{ overflowWrap: 'anywhere' }}>{m.name}</span>
                        </span>
                        <span className="label muted">Ver notas</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : missing ? (
              <p className="muted">{TEAM_NOTES.missing}</p>
            ) : items.length === 0 ? (
              <p className="muted">{TEAM_NOTES.empty}</p>
            ) : (
              <ul className="list cards" aria-label={`Quem deu nota, ${items.length}`}>
                {items.map((i) => (
                  <li key={i.id}>
                    <div className="stack" style={{ padding: 'var(--gm)' }}>
                      <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                        <span style={{ fontWeight: 500, overflowWrap: 'anywhere', minWidth: 0 }}>{i.name}</span>
                        <span className="headline-md num">{fmt(i.avg)}</span>
                      </div>
                      <span className="muted num">{ratingsDate(i.updated)}</span>
                      <div className="row">
                        {i.tags.map((t) => (
                          <span key={t.key} className={t.off ? 'tag tag-outline num' : 'tag tag-soft num'}>
                            <span aria-hidden="true">{t.text}</span>
                            <span className="sr-only">{t.read}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </main>
      <BottomNav current="campinho" teamId={team.id} />
    </div>
  );
}
