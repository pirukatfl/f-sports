import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { ClubPicker } from '@/app/perfil/ClubPicker';
import { ClubFlag } from '@/components/ClubFlag';
import { PhotoControls } from '@/components/PhotoControls';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import {
  MVP_USER_FAILED,
  MVP_USER_TITLE,
  NO_MVP_USER,
  memberLine,
  mvpMonthLine,
  mvpUserCounts,
  photoCopy,
  userSince,
  userTeams,
} from '@/lib/admin-text';
import { CLUB_FIELDS, type Club } from '@/lib/clubs';
import { isUuid } from '@/lib/lineup';
import { dayLabel, monthLabel, recentMvps } from '@/lib/mvp';
import { readPlayerMvps } from '@/lib/mvp-write';
import type { BadgeRow } from '@/lib/badges';
import { BadgeList } from '@/components/Badges';
import { getUser } from '@/lib/supabase/server';
import { readUser } from '../read';
import { removeUserPhoto, saveUserPhoto, setUserClub } from './actions';
import { AccessCard } from './AccessCard';
import { NameCard } from './NameCard';

export const metadata: Metadata = { title: 'Admin · Usuário' };

type Membership = { team_id: string; role: string; position: string | null; number: number | null; sport: string };
type TeamName = { team_id: string; name: string };

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [user, me, membersRes, sportsRes, clubsRes, profileRes] = await Promise.all([
    readUser(supabase, id),
    getUser(),
    // O admin lê o elenco de qualquer time. Nunca `teams`: a RLS só mostraria os times do próprio admin.
    supabase.from('team_members').select('team_id, role, position, number, sport').eq('user_id', id),
    supabase.from('sports').select('key, label'),
    supabase.from('clubs').select(CLUB_FIELDS).order('name'),
    supabase.from('profiles').select('club_id').eq('id', id).maybeSingle(),
  ]);
  if (!user) notFound();
  if (membersRes.error || sportsRes.error || clubsRes.error || profileRes.error) throw new Error('admin: leitura falhou');
  const memberships: Membership[] = membersRes.data ?? [];
  const sportLabels = new Map((sportsRes.data ?? []).map((s: { key: string; label: string }) => [s.key, s.label]));

  // Nomes dos times por função, com o filtro na consulta: a resposta pára em 1000 linhas.
  let names = new Map<string, string>();
  if (memberships.length > 0) {
    const teamsRes = await supabase.rpc('teams_by_sport').in('team_id', memberships.map((m) => m.team_id));
    if (teamsRes.error) throw new Error('admin: leitura falhou');
    names = new Map((teamsRes.data as TeamName[]).map((t) => [t.team_id, t.name]));
  }
  // Primeiro os times de que a pessoa é dona; em cada grupo, ordem alfabética.
  const teams = memberships
    .filter((m) => names.has(m.team_id))
    .map((m) => ({ ...m, name: names.get(m.team_id) ?? '', owner: m.role === 'owner' }))
    .sort((a, b) => Number(b.owner) - Number(a.owner) || a.name.localeCompare(b.name, 'pt-BR'));

  // Apura os jogos dos times da pessoa (o admin apura qualquer time) e lê a contagem; null = a leitura falhou.
  const mvps = await readPlayerMvps(supabase, id, memberships.map((m) => m.team_id));
  const mvpRows = mvps ? recentMvps(mvps) : [];
  // Banco sem a migration 20270120: a seção some.
  const badgesRes = await supabase.rpc('player_badges', { p_user: id });
  const { data: pushCount } = await supabase.rpc('admin_push_count', { p_user: id });

  const clubId: string | null = profileRes.data?.club_id ?? null;
  const allClubs = (clubsRes.data ?? []) as Club[];
  const clubs = allClubs.filter((c) => c.active || c.key === clubId);
  const myClub = clubs.find((c) => c.key === clubId) ?? null;

  const copy = photoCopy(user.name);

  return (
    <div className="frame">
      <TopBar />
      <main className="workspace w-8-4">
        <div className="main">
          <section className="section strong tinted roomy">
            <div className="stack">
              <div>
                <Link href="/admin/usuarios" className="btn btn-sm" style={{ minHeight: 44 }}>
                  Voltar aos usuários
                </Link>
              </div>
              <PhotoControls
                userId={user.id}
                name={user.name}
                avatarUrl={user.avatar_url}
                save={saveUserPhoto.bind(null, user.id)}
                remove={removeUserPhoto.bind(null, user.id)}
                copy={copy}
              >
                <div className="stack-xs" style={{ minWidth: 0 }}>
                  <span className="label muted">Admin // Usuário</span>
                  <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>
                    {user.name}
                    {me?.id === user.id && <span className="muted"> (você)</span>}
                  </h1>
                  <span className="muted" style={{ overflowWrap: 'anywhere' }}>
                    {user.email}
                  </span>
                </div>
              </PhotoControls>
              <div className="row" style={{ gap: 8 }}>
                {user.is_admin && <span className="tag tag-dark">Admin</span>}
                {user.blocked_at !== null && <span className="tag tag-outline">Bloqueado</span>}
                <span className="tag tag-soft">{userTeams(user.teams)}</span>
              </div>
              <p className="muted num">{userSince(user.created_at, user.last_sign_in_at)}</p>
            </div>
          </section>

          <section className="section roomy">
            <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
              <h2 className="label accent">Time do coração</h2>
              {myClub ? (
                <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                  <ClubFlag pattern={myClub.pattern} colors={myClub.colors} name={myClub.name} crest={myClub.crest_url} size="lg" />
                  <span>{myClub.name}</span>
                </div>
              ) : (
                <p className="muted">Ainda não escolheu.</p>
              )}
              <ClubPicker clubs={clubs} initial={clubId} save={setUserClub.bind(null, user.id)} />
            </div>
          </section>

          <section className="section roomy">
            <div className="stack">
              <h2 className="label accent">{`Times (${teams.length})`}</h2>
              {teams.length > 0 ? (
                <ul className="list cards">
                  {teams.map((t) => (
                    <li key={t.team_id}>
                      <Link href={`/admin/times/${t.team_id}`} prefetch={false} style={{ minHeight: 44 }}>
                        <div className="stack-xs" style={{ minWidth: 0 }}>
                          <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.name}</span>
                          <span className="muted num">{memberLine(sportLabels.get(t.sport) ?? t.sport, t.position, t.number)}</span>
                        </div>
                        {t.owner ? (
                          <span className="tag tag-dark">Dono</span>
                        ) : (
                          <span className="tag tag-soft">Jogador</span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">Esta pessoa ainda não está em nenhum time.</p>
              )}
            </div>
          </section>

          <section className="section roomy">
            <div className="stack">
              <h2 className="label accent">Avisos de jogo</h2>
              <p className="muted">
                {typeof pushCount !== 'number' ? 'Não foi possível ler os avisos.' : pushCount === 0 ? 'Nenhum aparelho com avisos ligados.' : `${pushCount} aparelho${pushCount > 1 ? 's' : ''} com avisos ligados.`}
              </p>
            </div>
          </section>

          <section className="section roomy">
            <div className="stack">
              <h2 className="label accent">{MVP_USER_TITLE}</h2>
              {mvps === null ? (
                <p className="muted">{MVP_USER_FAILED}</p>
              ) : mvpRows.length === 0 ? (
                <p className="muted">{NO_MVP_USER}</p>
              ) : (
                <>
                  <p style={{ fontWeight: 500 }}>{mvpUserCounts(mvps.matches.length, mvps.months.length)}</p>
                  <ul className="list cards">
                    {mvpRows.map((e) => (
                      <li key={`${e.kind}-${e.teamId}-${e.when}`}>
                        <Link href={`/admin/times/${e.teamId}?ver=jogo`} prefetch={false} style={{ minHeight: 44 }}>
                          <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                            {e.kind === 'mes' ? mvpMonthLine(e.teamName, monthLabel(e.when)) : `${e.teamName} · ${dayLabel(e.when)}`}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </section>

          {!badgesRes.error && (
            <section className="section roomy">
              <div className="stack">
                <h2 className="label accent">Conquistas</h2>
                <BadgeList rows={(badgesRes.data ?? []) as BadgeRow[]} next={false} />
              </div>
            </section>
          )}
        </div>

        <aside className="rail">
          <NameCard userId={user.id} name={user.name} />
          <AccessCard
            userId={user.id}
            name={user.name}
            blockedAt={user.blocked_at}
            mode={me?.id === user.id ? 'self' : user.is_admin ? 'admin' : 'common'}
            owned={teams.filter((t) => t.owner).map((t) => ({ id: t.team_id, name: t.name }))}
          />
        </aside>
      </main>
      <BottomNav />
    </div>
  );
}
