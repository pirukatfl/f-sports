import type { ClubMini } from '@/lib/types';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { DrawBoard } from '@/components/DrawBoard';
import { DrawPitch, DrawTeams } from '@/components/DrawResult';
import { GameBoard } from '@/components/GameBoard';
import { RemindButton } from '@/components/RemindButton';
import { pushConfigured } from '@/lib/push';
import { GameStrip } from '@/components/GameStrip';
import { InviteButton } from '@/components/InviteButton';
import { LineupBoard } from '@/components/lineup/LineupBoard';
import { MvpCard } from '@/components/MvpCard';
import { MvpHistory } from '@/components/MvpHistory';
import { MvpVote } from '@/components/MvpVote';
import { Pitch } from '@/components/Pitch';
import { RefreshOnReturn } from '@/components/RefreshOnReturn';
import { ClassicCard } from '@/components/ClassicCard';
import { GameClassic } from '@/components/GameClassic';
import { GameScore } from '@/components/GameScore';
import { normalizeScore, roundSummary } from '@/lib/score';
import { ClubMark } from '@/components/ClubFlag';
import { CLASSIC_SELECT, classicColors, normalizeClassics, versus } from '@/lib/classics';
import { RatingsOpen } from '@/components/RatingsOpen';
import { RememberTeam } from '@/components/RememberTeam';
import { CopyButton, ShareButton } from '@/components/ShareButton';
import { TopBar } from '@/components/TopBar';
import { DRAW_MODES, drawDate, splitSides, toSavedDraw } from '@/lib/draw';
import { teamFitting } from '@/lib/fitting';
import { sportConfig, teamConfig } from '@/lib/formation';
import { AttendanceList } from '@/components/AttendanceList';
import { rankAttendance } from '@/lib/attendance';
import { gameDate, gameTitle, localValue, presenceText } from '@/lib/game';
import { readGame, readPlaces } from '@/lib/game-write';
import { PAY } from '@/lib/payments';
import { currentInvite, siteUrl } from '@/lib/invite';
import { extraPositions, isUuid } from '@/lib/lineup';
import { NO_MVP, NOTICE_LABEL, VOTE_UNTIL, crownedIds, monthOnTop, showNotice } from '@/lib/mvp';
import { readMvp } from '@/lib/mvp-write';
import { buildSheet, fmt, mean, TEAM_NOTES, SOURCE_LABEL, type SheetData, type Skill } from '@/lib/ratings';
import { createClient, getUser } from '@/lib/supabase/server';
import { drawShareText } from '@/lib/share';
import { isFootball } from '@/lib/courts';
import { formationNote, rosterTag } from '@/lib/team';
import type { SidedPlayer } from '@/lib/sides';
import {
  endGame,
  markPresence,
  moveToSlot,
  remindTeam,
  removeMember,
  saveDraw,
  saveGame,
  saveTeamFormation,
  setLineupTwo,
  setManager,
  setNumber,
  setPositions,
  setClassic,
  setGameClassic,
  setGameScore,
  setRatingsVisible,
  voteMvp,
} from './actions';
import { FirstSteps } from './FirstSteps';
import { LeaveTeam } from './LeaveTeam';
import { NextStep, type Step } from './NextStep';
import { RateMates } from './RateMates';
import { TeamRoster } from './TeamRoster';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ ver?: string }> };

const DAY = 86_400_000;

export default async function TeamPage({ params, searchParams }: Props) {
  const [{ id }, { ver }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  // Bloco que abre na aba Time; os endereços antigos (?ver=jogo, ?ver=times, ?ver=sorteio) só escolhem qual.
  const focus: 'elenco' | 'jogo' | 'sorteio' = ver === 'jogo' ? 'jogo' : ver === 'times' || ver === 'sorteio' ? 'sorteio' : 'elenco';
  const [supabase, user] = await Promise.all([createClient(), getUser()]);

  const [teamRes, teamsRes, membersRes, extraRes, avgsRes, drawRes, drawPlayersRes, { game, list }, mvp] = await Promise.all([
    supabase.from('teams').select('id, name, owner_id, sport, formation, lineup_two, ratings_visible, classic_id').eq('id', id).maybeSingle(),
    supabase.from('teams').select('id, name').order('created_at'),
    supabase
      .from('team_members')
      .select('user_id, role, position, number, slot, side, profiles!team_members_user_id_fkey(name, avatar_url, club:clubs(key, name, pattern, colors, crest_url))')
      .eq('team_id', id)
      .order('joined_at')
      .order('user_id'),
    // As outras posições de cada jogador ("também joga"); a principal fica em team_members.position.
    supabase.from('team_member_positions').select('user_id, position').eq('team_id', id),
    // Só agregados (D-01): a view devolve média e votos por habilidade, nunca notas individuais.
    supabase.from('team_skill_averages').select('user_id, skill, avg_score, votes').eq('team_id', id),
    // Último sorteio salvo: o time todo lê pela RLS.
    supabase.from('team_draws').select('mode, formation, has_goalkeeper, created_at').eq('team_id', id).maybeSingle(),
    supabase.from('team_draw_players').select('user_id, side, slot, bench').eq('team_id', id),
    // Jogo e lista de presença; se a leitura falha, a página também falha (nunca vira "sem jogo").
    readGame(supabase, id),
    // MVP da partida: apura ao ler e nunca lança (null some com tudo do MVP). Histórico e meses só onde aparecem.
    readMvp(supabase, id, focus === 'jogo'),
  ]);
  // Uma leitura que falha interrompe a página, como no /admin: elenco ou notas pela metade dariam um sorteio errado para salvar.
  if (teamRes.error || teamsRes.error || membersRes.error || extraRes.error || avgsRes.error || drawRes.error || drawPlayersRes.error) {
    throw new Error('time: leitura falhou');
  }
  const team = teamRes.data;
  if (!team) notFound();
  const teams = teamsRes.data;
  const members = membersRes.data;
  const saved = toSavedDraw(drawRes.data, drawPlayersRes.data);
  // Mesma fonte de is_team_owner: só o dono escolhe os administradores do time e fica sem "Sair do time".
  const isOwner = user != null && team.owner_id === user.id;
  // Dono ou administrador do time (D-14, role no elenco): recebe o editor e as ferramentas do dia a dia. A regra real está no banco.
  const canManage = isOwner || (user != null && members.some((m) => m.user_id === user.id && m.role === 'manager'));
  // O sorteio mora na aba Jogo: quem administra sempre sorteia ali; o jogador vê o último sorteio salvo.
  const hasDraw = canManage || saved !== null;
  // Duas abas: Time (elenco, jogo e sorteio numa tela só, em blocos recolhíveis) e Gestão. Os endereços antigos
  // continuam valendo e só escolhem o bloco que abre: ?ver=jogo, ?ver=times|sorteio e ?ver=elenco (também o padrão).
  const view: 'time' | 'gestao' = ver === 'gestao' ? 'gestao' : 'time';

  const now = localValue(new Date());
  // Cartão do MVP: só jogo fechado e apurado, com ao menos um MVP (D-14). O do mês entra no mês seguinte (D-16).
  const matchCard = mvp?.game?.phase === 'closed' && mvp.game.settled && mvp.game.mvps.length > 0;
  const monthCards = mvp ? monthOnTop(mvp.months, now) : [];
  const live = game?.phase === 'open' || game?.phase === 'started' ? game : null;
  // Milissegundos até o jogo (negativo = já começou).
  const until = game ? Date.parse(game.starts_at) - new Date().getTime() : 0;
  // Jogo nas próximas 24h e nenhuma aba pedida: abre na bloco Jogo. Vira redirect para a URL ficar presa nela: assim,
  // cancelar ou encerrar o jogo não troca a tela debaixo de quem está olhando.
  if (ver === undefined && game?.phase === 'open' && until <= DAY) redirect(`/times/${team.id}?ver=jogo`);

  const memberIds = members.map((m) => m.user_id);
  const [sportRes, positionRes, slotRes, skillsRes, selfRes, past] = await Promise.all([
    supabase.from('sports').select('key, label, formation, has_goalkeeper, shape, starters').eq('key', team.sport).single(),
    supabase.from('positions').select('key, label, sort, active').eq('sport', team.sport).order('sort').order('key'),
    supabase.from('sport_slots').select('slot, position').eq('sport', team.sport).order('slot'),
    // Só as habilidades ativas do esporte, na ordem do admin (ESP-05).
    supabase.from('skills').select('key, label, short, sort').eq('sport', team.sport).eq('active', true).order('sort').order('key'),
    supabase.from('self_ratings').select('user_id, skill, score').in('user_id', memberIds),
    // Só para o formulário de quem administra.
    focus === 'jogo' && canManage ? readPlaces(supabase, id) : null,
  ]);
  // Clássicos: a lista é pequena; o elenco vê o escolhido e quem administra escolhe.
  const classicsRes = await supabase.from('classics').select(CLASSIC_SELECT).order('state').order('name');
  const classics = normalizeClassics(classicsRes.data);
  const teamClassic = classics.find((c) => c.id === team.classic_id) ?? null;
  const gameClassicRes = live ? await supabase.rpc('game_is_classic', { p_game: live.game_id }) : null;
  const gameIsClassic = gameClassicRes?.data === true;
  // Jogo clássico: o sorteio usa as cores dos dois clubes em vez do vermelho e do azul (Time A = clube A).
  const cc = gameClassicRes?.data === true ? classicColors(teamClassic) : null;
  const classicStyle = cc ? ({ '--team-home': cc.a, '--team-away': cc.b } as React.CSSProperties) : undefined;
  const scoreRes = game?.phase === 'started' ? await supabase.rpc('game_score', { p_game: game.game_id }) : null;
  const gameScore = normalizeScore(scoreRes?.data);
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
  // Goleiro/líbero só aparece na ficha de quem tem essa posição como principal (regra do banco).
  const { fitting } = await teamFitting(supabase, team.id);
  if (!fitting) throw new Error('time: leitura falhou');
  const sheets: Record<string, SheetData> = Object.fromEntries(
    members.map((m) => [
      m.user_id,
      buildSheet(skills.filter((k) => fitting.get(m.user_id)?.has(k.key)), selfRes.data, avgsRes.data, m.user_id),
    ]),
  );

  const order = positionRes.data.map((p) => p.key);
  const players: SidedPlayer[] = members.map((m) => {
    const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null; club: ClubMini | ClubMini[] | null } | null;
    return {
      user_id: m.user_id,
      role: m.role,
      position: m.position,
      extra: extraPositions(extraRes.data.filter((x) => x.user_id === m.user_id).map((x) => x.position), m.position, order),
      number: m.number,
      slot: m.slot,
      side: m.side === 2 ? 2 : 1,
      name: prof?.name ?? '?',
      avatar_url: prof?.avatar_url ?? null,
      club: (Array.isArray(prof?.club) ? prof?.club[0] : prof?.club) ?? null,
      overall: sheets[m.user_id].shown,
      source: sheets[m.user_id].source,
    };
  });
  // Coroa no campinho e no elenco da Escalação (D-14): o MVP da última partida, até o próximo jogo começar (team_mvp passa a
  // apontar para ele). Sem leitura do MVP (null) ou com voto aberto, ninguém usa a coroa. O sorteio e a lista de presença
  // seguem com `players`, sem coroa.
  const crowned = new Set(crownedIds(mvp));
  const lineup: SidedPlayer[] = players.map((p) => (crowned.has(p.user_id) ? { ...p, crown: true } : p));
  const starters = players.filter((p) => p.slot).length;
  const mine = user ? sheets[user.id] : undefined;
  const teamAvg = mean(players.flatMap((p) => (p.slot && p.overall != null ? [p.overall] : [])));

  const hasSideB = players.some((p) => p.slot && p.side === 2);
  const spotsTotal = config.starters * (hasSideB ? 2 : 1);
  const base = `/times/${team.id}`;
  const invite = { teamId: team.id, teamName: team.name, sport: sport.label, url: await currentInvite(supabase, team.id) };
  // Titulares dos dois times: com menos gente que isso não dá para fechar um jogo sem revezar.
  const football = isFootball(config.shape);
  const short = config.starters * 2 - players.length;

  // Próximo passo do dono: sem jogo, ou com o jogo perto.
  const whenText = live ? gameTitle(live.starts_at, now) : null;
  const confirmed = list.filter((p) => p.answer !== 'out' && p.wait === 0).map((p) => p.user_id);
  // O sorteio salvo vale para este jogo se é recente e tem todo mundo que confirmou.
  const drawn =
    live !== null &&
    saved !== null &&
    Date.parse(saved.createdAt) >= Date.parse(live.starts_at) - 5 * DAY &&
    confirmed.every((u) => saved.picks.some((p) => p.user_id === u));
  const step: Step | null = !canManage
    ? null
    : !live
      ? 1
      : until > 1.5 * DAY
        ? null
        : live.my_answer === null || confirmed.length < 2
          ? 2
          : !drawn
            ? 3
            : 4;
  // Cada passo some na aba que já faz aquilo.
  const onScreen =
    (step === 1 && view === 'time' && focus === 'jogo') ||
    // A aba Jogo já tem o link da presença; a aba Times já sorteia.
    (step === 2 && view === 'time' && focus === 'jogo') ||
    (step === 3 && view === 'time' && focus === 'sorteio') ||
    // Nas duas abas os botões de presença já estão logo abaixo.
    (step === 2 && live?.phase === 'open' && live.my_answer === null);
  const nextStep = onScreen ? null : step;
  // Banco sem a migration 20270106 (ranking de presença): a lista some, o resto da tela segue.
  const attendanceRes = view === 'time' && focus === 'jogo' ? await supabase.rpc('team_attendance', { p_team: id }) : null;
  const attendance = attendanceRes?.error ? [] : rankAttendance(attendanceRes?.data, new Map(players.map((p) => [p.user_id, p.name])));
  const drawText = saved ? drawShareText(team.name, whenText, splitSides(saved.picks, players)) : '';
  // Link fixo do time: serve para o jogo desta semana e para os próximos.
  const presenceUrl = `${await siteUrl()}${base}/jogo`;
  const callText = live ? presenceText(team.name, live, presenceUrl) : '';
  // Jogo encerrado há pouco: hora de dar nota.
  // No jogo semanal o próximo já está aberto: o que acabou de ser jogado é o último encerrado.
  let playedId = game?.phase === 'past' && until < 0 && until > -7 * DAY ? game.game_id : null;
  if (live?.weekly) {
    const at = new Date().getTime();
    const { data: played } = await supabase
      .from('team_games')
      .select('id')
      .eq('team_id', id)
      .eq('status', 'closed')
      .lt('starts_at', new Date(at).toISOString())
      .gt('starts_at', new Date(at - 7 * DAY).toISOString())
      .order('starts_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    playedId = (played?.id as string | undefined) ?? null;
  }
  const myRated = Boolean(user && skills.some((k) => selfRes.data.some((r) => r.user_id === user.id && r.skill === k.key)));
  const myPhoto = Boolean(players.find((p) => p.user_id === user?.id)?.avatar_url);
  // Um guia por vez: na Escalação, os primeiros passos vêm antes do passo do dia do jogo.
  const firstStepsOpen = canManage && !(myPhoto && myRated && players.length > 1 && starters > 0);

  const legend = (
    <span className="row label"><span className="legend" />Titulares · média {fmt(teamAvg)}</span>
  );
  const rosterHead = (
    <div className="stack-xs">
      <div className="row between">
        <span className="label accent num">Elenco ({players.length})</span>
        <span className="small muted">Média = nota dos colegas neste time</span>
      </div>
      {short > 0 && (
        <div className="row between">
          <span className="small muted">
            {short === 1 ? 'Falta 1 jogador' : `Faltam ${short} jogadores`} para fechar dois times.
          </span>
          <InviteButton {...invite} className="btn btn-sm" />
        </div>
      )}
    </div>
  );

  return (
    <div className="frame">
      <TopBar current="campinho" teamHref={`/times/${team.id}`} />
      <main className="workspace">
        <div className="main">
          <div className="section row between" style={{ alignItems: 'flex-start' }}>
            <div className="stack-xs">
              <span className="row" style={{ gap: 'var(--gs)' }}>
                <span className="label accent" style={{ overflowWrap: 'anywhere' }}>{team.name}</span>
                {teams.length > 1 && <Link className="label muted" href="/times" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center', textDecoration: 'underline' }}>Trocar de time</Link>}
              </span>
              <h1 className="headline">Meu time</h1>
            </div>
            <div className="row">
              <InviteButton {...invite} className="btn btn-sm" />
              {/* Na aba Jogo só importam os confirmados (abaixo); escalados e elenco ficam na Escalação. */}
              {view === 'time' && <span className="tag tag-outline num">{`${starters} de ${spotsTotal} escalados`}</span>}
              <span className="tag tag-soft">{sport.label}</span>
              {view === 'time' && <span className="tag tag-soft num">{rosterTag(players.length)}</span>}
            </div>
          </div>

          {/* D-12: lembrete nas duas abas até o voto sair (a action revalida a página). Só aqui: /times não mostra nada. */}
          {mvp && showNotice(mvp) && (
            <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Votação do MVP">
              <Link className="btn btn-accent btn-block" href={`${base}?ver=jogo#mvp`} style={{ minHeight: 44 }}>
                {NOTICE_LABEL}
              </Link>
              <p className="small muted">{VOTE_UNTIL}</p>
            </section>
          )}

          <div className="section">
            <nav className="tabs label-lg" aria-label="Ver">
              <Link href={`/times/${team.id}?ver=elenco`} aria-current={view === 'time' ? 'page' : undefined}>Time</Link>
              <Link href={`/times/${team.id}?ver=gestao`} aria-current={view === 'gestao' ? 'page' : undefined}>Gestão</Link>
            </nav>
          </div>

          {nextStep && !(view === 'time' && firstStepsOpen) && (
            <NextStep step={nextStep} base={base} answered={live?.my_answer != null} callText={callText} drawText={drawText} />
          )}
          {canManage && view === 'time' && (
            <FirstSteps base={base} photo={myPhoto} rated={myRated} invited={players.length > 1} lineup={starters > 0} invite={invite} />
          )}
          {playedId && user && <RateMates teamId={team.id} gameId={playedId} meId={user.id} players={players} />}

          {view === 'gestao' ? (
            <section className="section">
              <p className="muted">Ficha, convite, pagamentos e ajustes do time.</p>
            </section>
          ) : (
            <>
              <details className="fold" open={focus === 'elenco'}>
                <summary>
                  <span className="label accent">Elenco e escalação</span>
                  <span className="small muted">{`${starters} de ${spotsTotal} escalados`}</span>
                </summary>
            <>
              {user && (
                <GameStrip
                  game={game}
                  list={list}
                  players={players}
                  now={now}
                  meId={user.id}
                  canOpen={canManage && nextStep !== 1}
                  save={markPresence.bind(null, team.id)}
                />
              )}
              {canManage ? (
                <LineupBoard
                  teamId={team.id}
                  lineupTwo={team.lineup_two}
                  teamName={team.name}
                  players={lineup}
                  meId={user.id}
                  actions={{
                    move: moveToSlot,
                    positions: setPositions,
                    number: setNumber,
                    remove: removeMember,
                    formation: saveTeamFormation,
                    two: setLineupTwo,
                    // Só o dono escolhe os administradores do time (D-14): para os outros a ação nem chega ao navegador.
                    ...(isOwner ? { manager: setManager } : {}),
                  }}
                  who="dono"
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
                    <Pitch lines={config.lines} goalkeeper={config.goalkeeper} shape={config.shape} suggest={config.suggest} players={lineup.filter((p) => !p.slot || p.side !== 2)} label={team.lineup_two || players.some((p) => p.slot && p.side === 2) ? 'Time A' : undefined} />
                    {(team.lineup_two || players.some((p) => p.slot && p.side === 2)) && (
                      <>
                        <span className="label muted">Time B</span>
                        <Pitch lines={config.lines} goalkeeper={config.goalkeeper} shape={config.shape} suggest={config.suggest} players={lineup.filter((p) => p.slot && p.side === 2)} label="Time B" />
                      </>
                    )}
                    {starters === 0 && <p className="muted">Ninguém foi escalado como titular ainda.</p>}
                  </section>

                  <TeamRoster
                    players={lineup}
                    meId={user?.id}
                    rosterHead={rosterHead}
                    sheets={sheets}
                    teamId={team.id}
                    teamName={team.name}
                    positions={config.positions}
                    savePositions={setPositions}
                  />
                </div>
              )}
            </>
              </details>
              <details className="fold" open={focus === 'jogo'}>
                <summary>
                  <span className="label accent">Próximo jogo</span>
                  <span className="small muted">{live ? gameTitle(live.starts_at, now) : 'Sem jogo marcado'}</span>
                </summary>
            <>
              {canManage && game?.phase === 'open' && pushConfigured() && (
                <div className="section">
                  <RemindButton remind={remindTeam.bind(null, team.id)} />
                </div>
              )}
              <div id="jogo">
                <GameBoard
                  game={game}
                  list={list}
                  players={players}
                  sport={config}
                  now={now}
                  top={
                    live && football ? (
                      <GameClassic
                        gameId={live.game_id}
                        classic={teamClassic}
                        value={gameIsClassic}
                        canSet={canManage}
                        action={setGameClassic.bind(null, team.id)}
                      />
                    ) : undefined
                  }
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
              </div>
              {game?.phase === 'started' && (
                <GameScore gameId={game.game_id} value={gameScore} canSet={canManage} action={setGameScore.bind(null, team.id)} />
              )}
              {game?.phase === 'started' && gameScore && (
                <div className="section">
                  <ShareButton
                    text={roundSummary(
                      team.name,
                      gameDate(game.starts_at),
                      gameScore,
                      game.line_in + game.goal_in,
                      mvp?.game?.phase === 'closed' && mvp.game.settled ? mvp.game.mvps.map((p) => p.name) : [],
                    )}
                    label="Compartilhar resumo da rodada"
                  />
                </div>
              )}
              {/* O jogo do MVP vem só de readMvp: nunca de game, live ou playedId (depois da virada semanal seriam outro jogo). */}
              <div id="mvp">
                {mvp?.game?.phase === 'open' && <MvpVote key={mvp.game.gameId} game={mvp.game} vote={voteMvp.bind(null, team.id)} />}
                {/* D-07: jogo fechado sem nenhum voto; com votos e apurado, o cartão do MVP (D-11), depois o do mês (D-16). */}
                {mvp?.game?.phase === 'closed' && mvp.game.voters === 0 && (
                  <section className="section">
                    <p className="muted">{NO_MVP}</p>
                  </section>
                )}
                {matchCard && mvp?.game && <MvpCard kind="partida" day={mvp.game.day} mvps={mvp.game.mvps} />}
                {monthCards.map((m) => (
                  <MvpCard key={m.month} kind="mes" month={m.month} mvps={m.mvps} later={matchCard} />
                ))}
                {mvp && <MvpHistory matches={mvp.history} />}
              </div>
              <AttendanceList rows={attendance} />
              <div className="section" style={{ gap: 'var(--gs)' }}>
                <span className="label accent">Link direto da presença</span>
                <div className="row between" style={{ flexWrap: 'nowrap' }}>
                  <p className="muted" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{presenceUrl}</p>
                  <CopyButton text={presenceUrl} label="Copiar link da presença" />
                </div>
                <ShareButton text={presenceText(team.name, live, presenceUrl)} label="Compartilhar link da presença" />
              </div>
              <div className="section">
                <Link className="btn btn-block" href={`${base}/fotos`} style={{ minHeight: 44 }}>
                  Fotos do time
                </Link>
              </div>
            </>
              </details>
              <details className="fold" open={focus === 'sorteio'}>
                <summary>
                  <span className="label accent">Sorteio dos times</span>
                  <span className="small muted">{saved ? 'Sorteio salvo' : canManage ? 'Sortear' : 'Ainda não há sorteio'}</span>
                </summary>
            <>
              {hasDraw && (
                <div id="sorteio" style={{ borderTop: '1px solid var(--on-surface)', ...classicStyle }}>
                  {saved && step !== 4 && (
                    <div className="section">
                      <ShareButton text={drawText} label="Compartilhar times" className="btn btn-block" />
                      <a className="btn btn-block" href={`${base}/cartaz`} download="times-sorteados.png" style={{ minHeight: 44, marginTop: 'var(--gs)' }}>
                        Baixar cartaz dos times
                      </a>
                    </div>
                  )}
                  {canManage ? (
                    <DrawBoard
                      players={players}
                      sport={sport}
                      config={config}
                      saved={saved}
                      save={saveDraw.bind(null, team.id)}
                      game={live ? { id: live.game_id, startsAt: live.starts_at, list, href: `${base}?ver=jogo#jogo` } : undefined}
                      classic={gameIsClassic && teamClassic?.a && teamClassic.b ? { a: teamClassic.a.key, b: teamClassic.b.key } : null}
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
                          <p className="muted">Times do último sorteio. A escalação oficial está no bloco Elenco.</p>
                        </DrawPitch>
                        <DrawTeams picks={saved.picks} mode={saved.mode} players={players} />
                      </>
                    )
                  )}
                </div>
              )}
              {!hasDraw && <section className="section"><p className="muted">Ainda não há sorteio neste time.</p></section>}
            </>
              </details>
            </>
          )}
        </div>

        <aside className={view === 'gestao' ? 'rail sticky' : 'rail sticky rail-gestao'}>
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
            {/* D-15: com as notas abertas, o dono e os administradores do time veem quem deu cada nota. */}
            {canManage && team.ratings_visible === true && (
              <Link className="btn btn-sm" href={`${base}/notas`} style={{ minHeight: 44, alignSelf: 'flex-start' }}>
                {TEAM_NOTES.link}
              </Link>
            )}
            {!isOwner && <LeaveTeam teamId={team.id} teamName={team.name} />}
          </div>

          {/* D-15: só o dono escolhe (como o nome do time); o administrador do time e o jogador não veem o cartão. */}
          {isOwner && <RatingsOpen teamId={team.id} open={team.ratings_visible === true} action={setRatingsVisible} />}

          {!football ? null : canManage ? (
            <ClassicCard teamId={team.id} classics={classics} current={team.classic_id ?? null} action={setClassic} />
          ) : (
            teamClassic && (
              <p className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <ClubMark club={teamClassic.a} />
                <ClubMark club={teamClassic.b} />
                <span>{`Clássico: ${teamClassic.name} (${versus(teamClassic)})`}</span>
              </p>
            )
          )}

          <Link className="btn btn-sm" href={`${base}/pagamentos`} style={{ minHeight: 44, alignSelf: 'flex-start' }}>
            {PAY.link}
          </Link>

          <Link className="btn btn-sm" href={`${base}/fotos`} style={{ minHeight: 44, alignSelf: 'flex-start' }}>
            Fotos do time
          </Link>

          <section className="stack" style={{ gap: 'var(--gs)' }}>
            <span className="label accent">Convite</span>
            <InviteButton {...invite} label="Convidar por link" />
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
