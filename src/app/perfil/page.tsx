import type { Metadata } from 'next';
import { Flash } from '@/components/Flash';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BadgeList } from '@/components/Badges';
import { BottomNav } from '@/components/BottomNav';
import { ClubFlag } from '@/components/ClubFlag';
import { Crowned } from '@/components/Crown';
import { PushToggle } from '@/components/PushToggle';
import { NoticePrefs } from '@/components/NoticePrefs';
import { PhotoControls } from '@/components/PhotoControls';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import type { BadgeRow } from '@/lib/badges';
import { CLUB_FIELDS, type Club } from '@/lib/clubs';
import { selfFitting } from '@/lib/fitting';
import { dayLabel, monthLabel, mvpCounts, recentMvps } from '@/lib/mvp';
import { readPlayerMvps } from '@/lib/mvp-write';
import { localValue } from '@/lib/game';
import { mineText, periods, type ScorerRow } from '@/lib/scorers';
import { countedAverages, fmt, initialValues, overall, teamVotes, type Skill } from '@/lib/ratings';
import { createClient, getUser } from '@/lib/supabase/server';
import { removeAvatar, saveAvatar, saveClub, setInjured, updateName } from './actions';
import { ClubPicker } from './ClubPicker';
import { SelfRatingForm } from './SelfRatingForm';

export const metadata: Metadata = { title: 'Meu perfil' };

// Só códigos fixos viram texto: o valor cru da URL nunca é renderizado.
const ERROS: Record<string, string> = {
  nome: 'O nome precisa ter de 2 a 40 caracteres.',
  salvar: 'Não foi possível salvar o nome. Tente de novo.',
  time: 'Não foi possível salvar o time do coração. Tente de novo.',
  pausa: 'Não foi possível salvar a pausa. Tente de novo.',
};
const OKS: Record<string, string> = {
  nome: 'Nome salvo.',
  time: 'Time do coração salvo.',
  pausa: 'Pausa ligada. Melhoras.',
  volta: 'Pausa desligada. Bom jogo.',
};

type Props = { searchParams: Promise<{ ok?: string; erro?: string; esporte?: string }> };

export default async function PerfilPage({ searchParams }: Props) {
  const [{ ok, erro, esporte }, supabase, user] = await Promise.all([searchParams, createClient(), getUser()]);
  if (!user) redirect('/login?next=/perfil');

  const [
    { data: profile },
    { count },
    { data: teamRows },
    { data: selfData, error: selfError },
    { data: avgData },
    { data: adminData, error: adminError },
    mvps,
    { data: clubData },
    prefsRes,
    badgesRes,
    breakRes,
  ] = await Promise.all([
    supabase.from('profiles').select('name, avatar_url, club_id').eq('id', user.id).single(),
    supabase.from('team_members').select('team_id', { count: 'exact', head: true }).eq('user_id', user.id),
    // RLS devolve só os times do usuário.
    supabase.from('teams').select('id, name, sport').order('created_at'),
    supabase.from('self_ratings').select('skill, score').eq('user_id', user.id),
    // Só agregados (média e votos), só dos times do usuário.
    supabase.from('team_skill_averages').select('team_id, skill, avg_score, votes').eq('user_id', user.id),
    // A função do banco decide; quem não é admin não recebe a seção no HTML.
    supabase.rpc('is_admin'),
    // Nunca lança; null = a leitura falhou. Sem time: apura os jogos de todos os times da pessoa, inclusive os que ela deixou.
    readPlayerMvps(supabase, user.id),
    // Só clubes ativos; o clube já escolhido continua na lista mesmo se for desativado depois.
    supabase.from('clubs').select(CLUB_FIELDS).order('name'),
    // Banco sem a migration 20270117: o bloco dos lembretes some.
    supabase.from('notice_prefs').select('team_id, off'),
    // Banco sem a migration 20270120: a seção de conquistas some.
    supabase.rpc('player_badges', { p_user: user.id }),
    supabase.rpc('my_break'),
  ]);
  // Nunca montar a autoavaliação de uma leitura que falhou: notas salvas apareceriam como "Não sei" (CR-01).
  if (selfError) throw new Error('perfil: leitura falhou');

  const teams: { id: string; name: string; sport: string }[] = teamRows ?? [];
  const selfRows: { skill: string; score: number }[] = selfData ?? [];
  const avgRows: { team_id: string; skill: string; avg_score: number | string; votes: number }[] = avgData ?? [];

  // Autoavaliação por esporte (D-07): só os esportes dos times do usuário, por nome.
  const sportKeys = [...new Set(teams.map((t) => t.sport).filter((s): s is string => typeof s === 'string'))];
  let groups: { key: string; label: string; skills: Skill[] }[] = [];
  const activeKeys = new Set<string>();
  if (sportKeys.length > 0) {
    const [{ data: sports }, { data: skillRows, error: skillsError }] = await Promise.all([
      supabase.from('sports').select('key, label').in('key', sportKeys),
      // Só habilidades ativas (ESP-05); a chave é única entre esportes.
      supabase
        .from('skills')
        .select('key, label, short, sort, sport')
        .in('sport', sportKeys)
        .eq('active', true)
        .order('sort')
        .order('key'),
    ]);
    if (skillsError) throw new Error('perfil: leitura falhou');
    const sportList: { key: string; label: string }[] = sports ?? [];
    const skillList: { key: string; label: string; short: string | null; sport: string }[] = skillRows ?? [];
    // Goleiro/líbero só aparece para quem tem essa posição como principal (regra do banco).
    const { keys: fit, code: fitCode } = await selfFitting(supabase, user.id, teams.map((t) => t.id));
    if (!fit) throw new Error(`perfil: leitura falhou (${fitCode ?? ''})`);
    for (const s of skillList) if (fit.has(s.key)) activeKeys.add(s.key);
    groups = sportKeys
      .map((key) => ({
        key,
        label: sportList.find((s) => s.key === key)?.label ?? key,
        skills: skillList
          .filter((s) => s.sport === key && activeKeys.has(s.key))
          .map((s) => ({ key: s.key, label: s.label, short: s.short ?? null })),
      }))
      .filter((g) => g.skills.length > 0)
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }

  // Um esporte por vez (?esporte=); sem escolha ou com valor inválido, o primeiro.
  const shown = groups.find((g) => g.key === esporte) ?? groups[0];

  // Média por time (D-02, HAB-05): inteira, das médias sem arredondar daquele time.
  // A view ainda devolve habilidades desativadas (RESEARCH K5): só as ativas contam.
  const teamAverages = teams.map((t) => {
    const rows = avgRows.filter((r) => r.team_id === t.id && activeKeys.has(r.skill));
    // Só habilidades com 2+ votos contam (MIN_VOTES).
    return { ...t, score: overall(countedAverages(rows)), votes: rows.reduce((m, r) => Math.max(m, r.votes), 0) };
  });
  const clubs = ((clubData ?? []) as Club[]).filter((c) => c.active || c.key === profile?.club_id);
  const myClub = clubs.find((c) => c.key === profile?.club_id) ?? null;
  const isAdmin = !adminError && adminData === true;

  // Os meus números do ano em cada time (fase 15). Banco sem a migration = a seção não aparece.
  const year = periods(localValue(new Date())).year;
  const numbers = (
    await Promise.all(
      teams.map(async (t) => {
        const { data } = await supabase.rpc('team_scorers', { p_team: t.id, p_from: year.from, p_to: year.to });
        const mine = ((data ?? []) as ScorerRow[]).find((r) => r.user_id === user.id);
        return mine ? [{ id: t.id, name: t.name, text: mineText(mine) }] : [];
      }),
    )
  ).flat();

  // MVPs (D-13): os totais contam também times que a pessoa deixou; só os atuais viram link.
  const mvpCount = mvps ? mvpCounts(mvps.matches.length, mvps.months.length) : '';
  const mvpRows = mvps ? recentMvps(mvps) : [];
  const currentTeams = new Set(teams.map((t) => t.id));

  const name = profile?.name ?? '';
  const via = user.app_metadata.provider === 'google' ? 'Google' : 'e-mail';
  const times = !count ? 'Ainda sem times' : count === 1 ? 'Participa de 1 time' : `Participa de ${count} times`;
  const badges = badgesRes.error ? null : ((badgesRes.data ?? []) as BadgeRow[]);
  const pausedSince = typeof breakRes.data === 'string' ? breakRes.data : null;
  const erroMsg = erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined;
  const okMsg = ok && Object.hasOwn(OKS, ok) ? OKS[ok] : undefined;

  return (
    <div className="frame">
      <TopBar current="perfil" />
      <main className="grow profile-grid">
        <section className="section strong tinted roomy">
          <PhotoControls
            userId={user.id}
            name={name}
            avatarUrl={profile?.avatar_url ?? null}
            save={saveAvatar}
            remove={removeAvatar}
            copy={{
              alt: 'Sua foto de perfil',
              question: 'Remover sua foto? Você volta a aparecer com as iniciais.',
              removed: 'Foto removida.',
            }}
          >
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent">Meu perfil</span>
              <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>{name}</h1>
              <span className="muted">{`Conectado via ${via} · ${times}`}</span>
              {myClub && (
                <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                  <ClubFlag pattern={myClub.pattern} colors={myClub.colors} name={myClub.name} crest={myClub.crest_url} size="lg" />
                  <span>{myClub.name}</span>
                </span>
              )}
            </div>
          </PhotoControls>
        </section>

        <PushToggle />

        {numbers.length > 0 && (
          <section className="section roomy" aria-label="Seus números no ano">
            <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
              <span className="label accent">Seus números no ano</span>
              <ul className="list">
                {numbers.map((n) => (
                  <li key={n.id} className="entry">
                    <span style={{ overflowWrap: 'anywhere' }}>{n.name}</span>
                    <span className="num small">{n.text}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        <section className="section roomy" aria-labelledby={mvps ? 'meus-mvps' : undefined}>
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <span className="label accent">MVP</span>
            {mvps === null ? (
              <p className="muted">Não foi possível ler seus MVPs agora.</p>
            ) : mvpCount === '' ? (
              <>
                <h2 className="headline-md" id="meus-mvps">Ainda sem coroa</h2>
                <p className="muted">Você ainda não foi MVP. A votação abre na hora de cada jogo e fica aberta por 24 horas.</p>
              </>
            ) : (
              <>
                <div className="row" style={{ flexWrap: 'nowrap', gap: 'var(--gm)' }}>
                  <Crowned src={profile?.avatar_url ?? null} name={name} size="lg" kind={mvps.months.length > 0 ? 'mes' : 'partida'} />
                  <h2 className="headline-md" id="meus-mvps" style={{ minWidth: 0 }}>
                    {mvpCount}
                  </h2>
                </div>
                <ul className="list">
                  {mvpRows.map((e) => {
                    const row = (
                      <div className="stack-xs" style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                          {e.kind === 'mes' ? `MVP do mês · ${e.teamName} · ${monthLabel(e.when)}` : `${e.teamName} · ${dayLabel(e.when)}`}
                        </span>
                      </div>
                    );
                    return (
                      <li key={`${e.kind}-${e.teamId}-${e.when}`}>
                        {currentTeams.has(e.teamId) ? (
                          <Link href={`/times/${e.teamId}?ver=jogo#mvp`} prefetch={false} style={{ minHeight: 44 }}>
                            {row}
                          </Link>
                        ) : (
                          <div className="item" style={{ minHeight: 44 }}>{row}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </section>

        {badges && (
          <section className="section roomy" id="conquistas" aria-labelledby="conquistas-titulo" style={{ scrollMarginTop: 64 }}>
            <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
              <h2 className="label accent" id="conquistas-titulo">Conquistas</h2>
              {(erro === 'pausa' && erroMsg) && <Flash kind="error" text={erroMsg} />}
              {(ok === 'pausa' || ok === 'volta') && okMsg && <Flash kind="success" text={okMsg} />}
              <BadgeList rows={badges} />
              <p className="small muted">
                {pausedSince
                  ? `Em pausa desde ${pausedSince.slice(8, 10)}/${pausedSince.slice(5, 7)}: jogo que você perder não quebra a sequência.`
                  : 'Semana sem jogo não quebra a sequência. Se você se machucar, ligue a pausa.'}
              </p>
              <form action={setInjured.bind(null, !pausedSince)}>
                <SubmitButton className="btn" pendingText="Salvando…">
                  {pausedSince ? 'Voltei a jogar' : 'Estou machucado'}
                </SubmitButton>
              </form>
            </div>
          </section>
        )}

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <span className="label accent">Seu nome</span>
            {erroMsg && erro !== 'pausa' && <Flash kind="error" text={erroMsg} />}
            {okMsg && ok !== 'pausa' && ok !== 'volta' && <Flash kind="success" text={okMsg} />}
            <form action={updateName} className="stack">
              <label className="field">
                <span>Nome de exibição</span>
                <input
                  className="input"
                  name="name"
                  required
                  minLength={2}
                  maxLength={40}
                  autoComplete="name"
                  defaultValue={name}
                  placeholder="Ex.: Rafael Mendes"
                />
              </label>
              <p className="muted">De 2 a 40 caracteres. É assim que o time vê você no elenco e no campinho.</p>
              <SubmitButton className="btn btn-accent btn-block" pendingText="Salvando…">
                Salvar nome
              </SubmitButton>
            </form>
          </div>
        </section>

        <section className="section roomy" id="time-do-coracao">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <span className="label accent">Time do coração</span>
            <p className="muted">Escolha o seu time. A bandeira aparece no seu perfil.</p>
            <ClubPicker clubs={clubs} initial={profile?.club_id ?? null} save={saveClub} />
          </div>
        </section>

        {teamAverages.length > 0 && (
          <section className="section roomy">
            <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
              <span className="label accent">Média por time</span>
              <p className="muted">Cada time calcula a sua média só com as notas dos colegas daquele time, e uma habilidade só entra quando 2 ou mais colegas deram nota.</p>
              <ul className="list">
                {teamAverages.map((t) => (
                  <li key={t.id}>
                    <Link href={`/times/${t.id}`} style={{ minHeight: 44 }}>
                      <div className="stack-xs" style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.name}</span>
                        <span className="muted">{teamVotes(t.votes)}</span>
                      </div>
                      <div className="stack-xs" style={{ alignItems: 'flex-end' }}>
                        <span className="label muted">Média do time</span>
                        <span className="headline-md num accent">{fmt(t.score)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {!prefsRes.error && (teams?.length ?? 0) > 0 && (
          <NoticePrefs teams={(teams ?? []).map((t) => ({ id: t.id, name: t.name, off: (prefsRes.data ?? []).some((p) => p.team_id === t.id && p.off) }))} />
        )}
        <section className="section roomy" id="autoavaliacao">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <span className="label accent">Autoavaliação</span>
            <h2 className="headline-md">Como você pontua seu próprio jogo</h2>
            <p className="muted">Escala de 40 a 99. Quem usa o app pode ver estas notas; seus colegas as veem na sua ficha.</p>
            {groups.length > 0 ? (
              <>
                {groups.length > 1 && (
                  <nav className="row" aria-label="Esporte da autoavaliação">
                    {groups.map((g) => (
                      <Link
                        key={g.key}
                        className="btn btn-sm"
                        href={`/perfil?esporte=${encodeURIComponent(g.key)}#autoavaliacao`}
                        style={{ minHeight: 44 }}
                        {...(g.key === shown.key ? { 'aria-current': 'page' as const } : {})}
                      >
                        {g.label}
                      </Link>
                    ))}
                  </nav>
                )}
                {[shown].map((g) => (
                <SelfRatingForm
                  key={g.key}
                  sport={g.key}
                  sportLabel={g.label}
                  skills={g.skills}
                  initial={initialValues(g.skills.map((s) => s.key), selfRows)}
                  submitLabel={groups.length > 1 ? `Salvar autoavaliação de ${g.label}` : 'Salvar autoavaliação'}
                />
                ))}
              </>
            ) : (
              <>
                <p className="muted">Entre num time para se autoavaliar. As habilidades dependem do esporte do time.</p>
                <Link className="btn" href="/times">
                  Ir para Meus times
                </Link>
              </>
            )}
          </div>
        </section>

        {isAdmin && (
          <section className="section roomy">
            <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
              <h2 className="label accent">Admin</h2>
              <p className="muted">Esportes, times e usuários do app.</p>
              <Link className="btn" href="/admin">
                Abrir painel admin
              </Link>
            </div>
          </section>
        )}
      </main>
      <BottomNav current="perfil" />
    </div>
  );
}
