import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/Avatar';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { firstName } from '@/lib/lineup';
import { teamFitting } from '@/lib/fitting';
import { LAST_TEAM_COOKIE } from '@/lib/nav';
import {
  colleagueLabel,
  initialValues,
  nextPending,
  orderColleagues,
  overall,
  countedAverages,
  pickTeamId,
  two,
  type Skill,
} from '@/lib/ratings';
import { createClient } from '@/lib/supabase/server';
import { PeerRatingForm } from './PeerRatingForm';

export const metadata: Metadata = { title: 'Avaliar' };

type Props = { searchParams: Promise<{ time?: string | string[]; colega?: string | string[] }> };

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);

export default async function AvaliarPage({ searchParams }: Props) {
  const [params, supabase, store] = await Promise.all([searchParams, createClient(), cookies()]);
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/avaliar');
  const time = one(params.time);
  const colega = one(params.colega);

  // RLS devolve só os times do usuário; URL e cookie só escolhem entre eles (a página não grava o cookie).
  const { data: teamRows } = await supabase.from('teams').select('id, name, sport, ratings_visible').order('created_at');
  const teams: { id: string; name: string; sport: string; ratings_visible: boolean }[] = teamRows ?? [];
  const teamId = pickTeamId(
    teams.map((t) => t.id),
    time,
    store.get(LAST_TEAM_COOKIE)?.value,
  );
  const team = teams.find((t) => t.id === teamId);

  if (!team) {
    return (
      <div className="frame">
        <TopBar current="avaliar" />
        <main className="grow">
          <section className="section roomy">
            <h1 className="headline">Você ainda não está em nenhum time</h1>
            <p className="muted">Crie um time ou entre por um link de convite para avaliar os colegas.</p>
            <Link className="btn" href="/times" style={{ alignSelf: 'flex-start' }}>
              Ir para Meus times
            </Link>
          </section>
        </main>
        <BottomNav current="avaliar" />
      </div>
    );
  }

  const [
    { data: members, error: membersError },
    { data: skillRows, error: skillsError },
    { data: given, error: givenError },
    { data: avgs, error: avgsError },
    { fitting },
  ] = await Promise.all([
    supabase
      .from('team_members')
      // D-09: a FK precisa ser nomeada (duas relações com profiles; sem nome o PostgREST responde PGRST201).
      .select('user_id, position, number, profiles!team_members_user_id_fkey(name, avatar_url)')
      .eq('team_id', team.id)
      .order('joined_at')
      .order('user_id'),
    // Só habilidades ativas (ESP-05): as notas das desativadas ficam guardadas e voltam se ela for reativada.
    supabase
      .from('skills')
      .select('key, label, short, sort')
      .eq('sport', team.sport)
      .eq('active', true)
      .order('sort')
      .order('key'),
    // D-01: só as notas que o próprio usuário deu (o RLS também só devolve essas).
    supabase.from('peer_ratings').select('rated_id, skill, score').eq('team_id', team.id).eq('rater_id', user.id),
    // Agregados do time (média e votos), nunca a nota de outro avaliador.
    supabase.from('team_skill_averages').select('user_id, skill, avg_score, votes').eq('team_id', team.id),
    // Habilidade de goleiro/líbero só vale para quem tem essa posição como principal.
    teamFitting(supabase, team.id),
  ]);
  // Nunca montar o formulário de uma leitura que falhou: notas salvas apareceriam como "Não sei" (CR-01).
  if (membersError || skillsError || givenError || avgsError || !fitting) throw new Error('avaliar: leitura falhou');

  const allSkills: Skill[] = (skillRows ?? []).map((s) => ({ key: s.key, label: s.label, short: s.short ?? null }));
  const allKeys = allSkills.map((s) => s.key);
  // Só as notas de habilidades que valem para a posição de quem recebeu.
  const fits = (userId: string, skill: string) => fitting?.get(userId)?.has(skill) === true;
  const mine: { rated_id: string; skill: string; score: number }[] = (given ?? []).filter(
    (r) => allKeys.includes(r.skill) && fits(r.rated_id, r.skill),
  );

  const colleagues = (members ?? [])
    .filter((m) => m.user_id !== user.id)
    .map((m) => {
      const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null } | null;
      return {
        user_id: m.user_id as string,
        position: (m.position ?? null) as string | null,
        number: (m.number ?? null) as number | null,
        name: prof?.name ?? '?',
        avatar_url: prof?.avatar_url ?? null,
        given: overall(mine.filter((r) => r.rated_id === m.user_id).map((r) => r.score)),
      };
    });
  const ordered = orderColleagues(colleagues);
  // Colega inválido (fora do time ou o próprio usuário) é ignorado: só a lista aparece.
  const open = colega ? colleagues.find((c) => c.user_id === colega) : undefined;

  // Do colega aberto: só as habilidades que valem para ele (goleiro só para quem é GOL).
  const skills = open ? allSkills.filter((k) => fits(open.user_id, k.key)) : allSkills;
  const keys = skills.map((s) => s.key);
  let selfRows: { skill: string; score: number }[] = [];
  if (open) {
    const { data, error } = await supabase.from('self_ratings').select('skill, score').eq('user_id', open.user_id);
    if (error) throw new Error('avaliar: leitura falhou');
    selfRows = (data ?? []).filter((r) => keys.includes(r.skill));
  }
  const openRows = open ? mine.filter((r) => r.rated_id === open.user_id) : [];
  const hints: Record<string, string> = {};
  for (const k of keys) {
    const s = selfRows.find((r) => r.skill === k);
    hints[k] = s ? `Autoavaliação: ${s.score}` : 'Sem autoavaliação';
  }
  // Só habilidades com 2+ votos contam para a média do time (MIN_VOTES).
  const teamAvgs = open
    ? countedAverages((avgs ?? []).filter((a) => a.user_id === open.user_id && keys.includes(a.skill)))
    : [];

  const pending = open ? nextPending(ordered, open.user_id) : undefined;
  const next = pending
    ? { href: `/avaliar?time=${team.id}&colega=${pending.user_id}`, first: firstName(pending.name) }
    : null;
  const alone = colleagues.length === 0;

  return (
    <div className="frame">
      <TopBar current="avaliar" teamHref={`/times/${team.id}`} />
      <main className="workspace w-5-7">
        {/* < 1024px: uma coluna por vez (lista, ou o colega aberto). */}
        <div className={open ? 'main desktop-only' : 'main'}>
          <section className="section strong tinted">
            <span className="label accent" style={{ overflowWrap: 'anywhere' }}>{`Avaliar · ${team.name}`}</span>
            <h1 className="headline">Escolha um colega</h1>
            {!alone && (
              <p className="num" style={{ fontWeight: 500 }}>
                {`${ordered.filter((c) => c.given != null).length} de ${ordered.length} avaliados`}
              </p>
            )}
            {teams.length > 1 && (
              <div className="stack-xs">
                <span className="label muted">Time</span>
                <div className="row">
                  {teams.map((t) => (
                    <Link
                      key={t.id}
                      className="btn btn-sm"
                      href={`/avaliar?time=${t.id}`}
                      style={{ minHeight: 44 }}
                      {...(t.id === team.id ? { 'aria-current': 'page' as const } : {})}
                    >
                      {t.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
          <section className="section">
            {alone ? (
              <>
                <p className="headline-md">Só você neste time por enquanto</p>
                <p className="muted">Chame a pelada com o link de convite e volte para avaliar.</p>
                <Link className="btn" href={`/times/${team.id}`} style={{ alignSelf: 'flex-start' }}>
                  Abrir o time
                </Link>
              </>
            ) : (
              <ul className="list">
                {ordered.map((c) => (
                  <li key={c.user_id}>
                    <Link
                      href={`/avaliar?time=${team.id}&colega=${c.user_id}`}
                      aria-label={colleagueLabel(c.name, c.number, c.position, c.given)}
                      style={{ minHeight: 44 }}
                      {...(c.user_id === open?.user_id ? { 'aria-current': 'page' as const } : {})}
                    >
                      <span className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                        <Avatar src={c.avatar_url} name={c.name} />
                        <span className="tag tag-soft">{c.position ?? '---'}</span>
                        <span className="num muted">{c.number != null ? two(c.number) : '--'}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                          {c.name}
                        </span>
                      </span>
                      {c.given == null ? (
                        <span className="label accent">Pendente</span>
                      ) : (
                        <span className="label muted num" style={{ whiteSpace: 'nowrap' }}>{`Nota ${c.given}`}</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        {/* < 1024px com colega aberto, a coluna da lista (e o h1) some: o h1 fica só para leitor de tela (IN-10). */}
        {open && <h1 className="sr-only mobile-only">{`Avaliar colegas · ${team.name}`}</h1>}
        {!alone && (
          <div className={open ? undefined : 'desktop-only'}>
            {open ? (
              <PeerRatingForm key={`${team.id}:${open.user_id}`}
                teamId={team.id}
                teamName={team.name}
                // D-15: lido a cada carga junto com o time; o aviso diz a verdade nos dois estados.
                ratingsOpen={team.ratings_visible === true}
                rated={{ user_id: open.user_id, name: open.name, number: open.number, position: open.position }}
                skills={skills}
                initial={initialValues(keys, openRows)}
                hints={hints}
                selfOverall={overall(selfRows.map((r) => r.score))}
                teamOverall={overall(teamAvgs)}
                hadRatings={openRows.length > 0}
                next={next}
              />
            ) : (
              <section className="section roomy">
                <p className="headline-md">Escolha um colega</p>
                <p className="muted">Toque num nome da lista para dar as notas. Você pode mudar depois.</p>
              </section>
            )}
          </div>
        )}
      </main>
      <BottomNav current="avaliar" teamId={team.id} />
    </div>
  );
}
