import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { CopyButton } from '@/components/CopyButton';
import { DrawBoard } from '@/components/DrawBoard';
import { DrawPitch, DrawTeams } from '@/components/DrawResult';
import { GameBoard } from '@/components/GameBoard';
import { GameStrip } from '@/components/GameStrip';
import { Pitch } from '@/components/Pitch';
import { RefreshOnReturn } from '@/components/RefreshOnReturn';
import { RememberTeam } from '@/components/RememberTeam';
import { TopBar } from '@/components/TopBar';
import { DRAW_MODES, drawDate, toSavedDraw } from '@/lib/draw';
import { sportConfig, teamConfig } from '@/lib/formation';
import { localValue } from '@/lib/game';
import { readGame, readPlaces } from '@/lib/game-write';
import { isUuid } from '@/lib/lineup';
import { buildSheet, fmt, mean, SOURCE_LABEL, type SheetData, type Skill } from '@/lib/ratings';
import { createClient, getUser } from '@/lib/supabase/server';
import { formationNote, rosterTag } from '@/lib/team';
import type { SidedPlayer } from '@/lib/sides';
import { createInvite } from '../actions';
import { endGame, markPresence, saveDraw, saveGame } from './actions';
import { LeaveTeam } from './LeaveTeam';
import { LineupBoard } from './LineupBoard';
import { TeamRoster } from './TeamRoster';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ convite?: string; ver?: string }> };

export default async function TeamPage({ params, searchParams }: Props) {
  const [{ id }, { convite, ver }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const [supabase, user] = await Promise.all([createClient(), getUser()]);

  const [teamRes, teamsRes, membersRes, avgsRes, drawRes, drawPlayersRes, { game, list }] = await Promise.all([
    supabase.from('teams').select('id, name, owner_id, sport, formation').eq('id', id).maybeSingle(),
    supabase.from('teams').select('id, name').order('created_at'),
    supabase
      .from('team_members')
      .select('user_id, role, position, number, slot, side, profiles!team_members_user_id_fkey(name, avatar_url)')
      .eq('team_id', id)
      .order('joined_at')
      .order('user_id'),
    // Só agregados (D-01): a view devolve média e votos por habilidade, nunca notas individuais.
    supabase.from('team_skill_averages').select('user_id, skill, avg_score, votes').eq('team_id', id),
    // Último sorteio salvo: o time todo lê pela RLS.
    supabase.from('team_draws').select('mode, formation, has_goalkeeper, created_at').eq('team_id', id).maybeSingle(),
    supabase.from('team_draw_players').select('user_id, side, slot').eq('team_id', id),
    // Jogo e lista de presença; se a leitura falha, a página também falha (nunca vira "sem jogo").
    readGame(supabase, id),
  ]);
  // Uma leitura que falha interrompe a página, como no /admin: elenco ou notas pela metade dariam um sorteio errado para salvar.
  if (teamRes.error || teamsRes.error || membersRes.error || avgsRes.error || drawRes.error || drawPlayersRes.error) {
    throw new Error('time: leitura falhou');
  }
  const team = teamRes.data;
  if (!team) notFound();
  const teams = teamsRes.data;
  const members = membersRes.data;
  const saved = toSavedDraw(drawRes.data, drawPlayersRes.data);
  // Mesma fonte de is_team_owner: só o dono recebe o editor (a regra real está no banco).
  const isOwner = user != null && team.owner_id === user.id;
  // Qualquer outro valor de ?ver= cai na Escalação, e o Sorteio também, para o membro sem sorteio salvo.
  const hasDraw = isOwner || saved !== null;
  const view = ver === 'jogo' ? 'jogo' : ver === 'sorteio' && hasDraw ? 'sorteio' : 'escalacao';

  const now = localValue(new Date());
  const live = game?.phase === 'open' || game?.phase === 'started' ? game : null;

  const memberIds = members.map((m) => m.user_id);
  const [sportRes, positionRes, slotRes, skillsRes, selfRes, past] = await Promise.all([
    supabase.from('sports').select('key, label, formation, has_goalkeeper, shape, starters').eq('key', team.sport).single(),
    supabase.from('positions').select('key, label, sort, active').eq('sport', team.sport).order('sort').order('key'),
    supabase.from('sport_slots').select('slot, position').eq('sport', team.sport).order('slot'),
    // Só as habilidades ativas do esporte, na ordem do admin (ESP-05).
    supabase.from('skills').select('key, label, short, sort').eq('sport', team.sport).eq('active', true).order('sort').order('key'),
    supabase.from('self_ratings').select('user_id, skill, score').in('user_id', memberIds),
    // Só para o formulário do dono.
    view === 'jogo' && isOwner ? readPlaces(supabase, id) : null,
  ]);
  if (sportRes.error || positionRes.error || slotRes.error || skillsRes.error || selfRes.error) {
    throw new Error('time: leitura falhou');
  }
  // Campinho e escalação vêm do esporte do time; sem ele não há desenho certo (nunca cai para futsal).
  const sport = sportConfig(sportRes.data, positionRes.data, slotRes.data);
  if (!sport) throw new Error('time: formação do esporte inválida');
  // Formação do time, ou a do esporte: é ela que vale no campinho, no painel e nas contagens (D-01).
  const config = teamConfig(sport, team.formation);
  const skills: Skill[] = skillsRes.data.map((k) => ({ key: k.key, label: k.label, short: k.short ?? null }));

  // Dados simples e serializáveis para as ilhas de cliente (RESEARCH Pitfall 8).
  // Nota exibida = média dos colegas (habilidades com 2+ votos) ou, sem ela, a autoavaliação.
  const sheets: Record<string, SheetData> = Object.fromEntries(
    members.map((m) => [m.user_id, buildSheet(skills, selfRes.data, avgsRes.data, m.user_id)]),
  );

  const players: SidedPlayer[] = members.map((m) => {
    const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null } | null;
    return {
      user_id: m.user_id,
      role: m.role,
      position: m.position,
      number: m.number,
      slot: m.slot,
      side: m.side === 2 ? 2 : 1,
      name: prof?.name ?? '?',
      avatar_url: prof?.avatar_url ?? null,
      overall: sheets[m.user_id].shown,
      source: sheets[m.user_id].source,
    };
  });
  const starters = players.filter((p) => p.slot).length;
  const mine = user ? sheets[user.id] : undefined;
  const teamAvg = mean(players.flatMap((p) => (p.slot && p.overall != null ? [p.overall] : [])));

  const legend = (
    <span className="row label"><span className="legend" />Titulares · média {fmt(teamAvg)}</span>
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
              <span className="tag tag-outline num">{`${config.starters}v${config.starters} // ${starters} escalados`}</span>
              <span className="tag tag-soft">{sport.label}</span>
              <span className="tag tag-soft num">{rosterTag(players.length)}</span>
            </div>
          </div>

          <div className="section">
            <nav className="tabs label-lg" aria-label="Ver">
              <Link href={`/times/${team.id}`} aria-current={view === 'escalacao' ? 'page' : undefined}>Escalação</Link>
              <Link href={`/times/${team.id}?ver=jogo`} aria-current={view === 'jogo' ? 'page' : undefined}>Jogo</Link>
              {hasDraw && (
                <Link href={`/times/${team.id}?ver=sorteio`} aria-current={view === 'sorteio' ? 'page' : undefined}>Sorteio</Link>
              )}
            </nav>
          </div>

          {view === 'jogo' ? (
            <GameBoard
              game={game}
              list={list}
              players={players}
              sport={config}
              now={now}
              meId={user?.id}
              answer={markPresence.bind(null, team.id)}
              manage={
                past
                  ? {
                      ...past,
                      save: saveGame.bind(null, team.id),
                      end: endGame.bind(null, team.id),
                      mark: markPresence.bind(null, team.id),
                    }
                  : undefined
              }
            />
          ) : view === 'sorteio' ? (
            isOwner ? (
              <DrawBoard
                players={players}
                sport={sport}
                config={config}
                saved={saved}
                save={saveDraw.bind(null, team.id)}
                game={live ? { id: live.game_id, startsAt: live.starts_at, list, href: '?ver=jogo' } : undefined}
              />
            ) : (
              saved && (
                <>
                  <DrawPitch
                    picks={saved.picks}
                    mode={saved.mode}
                    formation={saved.formation}
                    goalkeeper={saved.goalkeeper}
                    shape={sport.shape}
                    players={players}
                    status={
                      <span className="tag tag-soft num">
                        Sorteado em {drawDate(saved.createdAt)} · {DRAW_MODES.find((m) => m.key === saved.mode)?.name}
                      </span>
                    }
                  >
                    <p className="muted">O dono sorteou estes times. A escalação oficial está na aba Escalação.</p>
                  </DrawPitch>
                  <DrawTeams picks={saved.picks} mode={saved.mode} players={players} />
                </>
              )
            )
          ) : (
            <>
              {user && (
                <GameStrip
                  game={game}
                  list={list}
                  players={players}
                  now={now}
                  meId={user.id}
                  canOpen={isOwner}
                  save={markPresence.bind(null, team.id)}
                />
              )}
              {isOwner ? (
                <LineupBoard
                  teamId={team.id}
                  teamName={team.name}
                  players={players}
                  meId={user.id}
                  legend={legend}
                  rosterHead={rosterHead}
                  sheets={sheets}
                  sport={config}
                  teamFormation={team.formation}
                  sportFormation={sport.formation}
                  game={live ? { list, reserves: live.reserves } : undefined}
                />
              ) : (
                <div className="board">
                  <section className="section strong tinted">
                    <div className="row between">
                      {legend}
                      <span className="label muted num">{formationNote(team.formation, sport.formation)}</span>
                    </div>
                    <Pitch lines={config.lines} goalkeeper={config.goalkeeper} shape={config.shape} suggest={config.suggest} players={players.filter((p) => !p.slot || p.side !== 2)} label={players.some((p) => p.slot && p.side === 2) ? 'Time A' : undefined} />
                    {players.some((p) => p.slot && p.side === 2) && (
                      <>
                        <span className="label muted">Time B</span>
                        <Pitch lines={config.lines} goalkeeper={config.goalkeeper} shape={config.shape} suggest={config.suggest} players={players.filter((p) => p.slot && p.side === 2)} label="Time B" />
                      </>
                    )}
                    {starters === 0 && <p className="muted">O dono ainda não escalou os titulares.</p>}
                  </section>

                  <TeamRoster players={players} meId={user?.id} rosterHead={rosterHead} sheets={sheets} teamId={team.id} teamName={team.name} />
                </div>
              )}
            </>
          )}
        </div>

        <aside className="rail sticky">
          <div className="stack" style={{ gap: 'var(--gs)', paddingBottom: 'var(--gm)', borderBottom: '1px solid var(--outline-variant)' }}>
            <span className="label muted">Seus times ({teams.length})</span>
            <ul className="list">
              {teams.map((t) => (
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
              <span className="row label accent">
                Sua nota
                {mine?.source && <span className="tag tag-outline">{SOURCE_LABEL[mine.source]}</span>}
              </span>
              <span className="headline accent num">{fmt(mine?.shown ?? null)}</span>
            </div>
            <p className="small muted">
              {mine?.source === 'time'
                ? 'Média das notas dos colegas neste time.'
                : 'Sua autoavaliação, até 2 colegas te avaliarem neste time.'}
            </p>
            {!isOwner && <LeaveTeam teamId={team.id} teamName={team.name} />}
          </div>

          <section className="stack" style={{ gap: 'var(--gs)' }}>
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
      {/* Em todas as abas e também sem jogo aberto: o dono abre o próximo enquanto o app está fechado, e quem volta
          precisa ver o jogo novo. router.refresh() mantém o que as ilhas guardam (formulário, prévia, painel). */}
      <RefreshOnReturn />
    </div>
  );
}
