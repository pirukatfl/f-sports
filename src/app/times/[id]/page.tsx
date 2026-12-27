import type { ClubMini } from '@/lib/types';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { DrawStageProvider } from '@/components/DrawStage';
import { ScrollToBlock } from '@/components/ScrollToBlock';
import { DrawBoard } from '@/components/DrawBoard';
import { DrawPitch } from '@/components/DrawResult';
import { GameBoard } from '@/components/GameBoard';
import { RemindButton } from '@/components/RemindButton';
import { pushConfigured } from '@/lib/push';
import { InviteButton } from '@/components/InviteButton';
import { LineupBoard } from '@/components/lineup/LineupBoard';
import { MvpCard } from '@/components/MvpCard';
import { MvpHistory } from '@/components/MvpHistory';
import { MvpVote } from '@/components/MvpVote';
import { ScorersList } from '@/components/ScorersList';
import { VibeRow } from '@/components/VibeRow';
import { readScorers } from '@/lib/scorers-write';
import { vibeAverageText } from '@/lib/vibes';
import { Pitch } from '@/components/Pitch';
import { RefreshOnReturn } from '@/components/RefreshOnReturn';
import { CardStyleCard } from '@/components/CardStyleCard';
import { TeamFlagCard } from '@/components/TeamFlagCard';
import { normalizeCardStyle, normalizeFlag } from '@/lib/card-style';
import { ClassicCard } from '@/components/ClassicCard';
import { GameClassic } from '@/components/GameClassic';
import { GameScore } from '@/components/GameScore';
import { GuestLinkCard } from '@/components/GuestLinkCard';
import { GuestsSection } from '@/components/GuestsSection';
import { NightSection, type NightCandidate } from '@/components/NightSection';
import { readNight, readRules } from '@/lib/night-write';
import { buildNight, correctNight, finishNight, saveNightRules } from './night-actions';
import { guestKey, guestLabel, guestPlayers } from '@/lib/guests';
import { readGuestLink } from '@/lib/guests-write';
import { normalizeScore, roundSummary } from '@/lib/score';
import { ClubMark } from '@/components/ClubFlag';
import { CLASSIC_SELECT, classicColors, normalizeClassics, versus } from '@/lib/classics';
import { RatingsOpen } from '@/components/RatingsOpen';
import { RememberTeam } from '@/components/RememberTeam';
import { CopyButton, ShareButton } from '@/components/ShareButton';
import { CopyPix } from '@/components/CopyPix';
import { TopBar } from '@/components/TopBar';
import { DRAW_MODES, drawDate, splitSides, toSavedDraw } from '@/lib/draw';
import { teamFitting } from '@/lib/fitting';
import { goalkeeperKey, sportConfig, teamConfig } from '@/lib/formation';
import { AttendanceList } from '@/components/AttendanceList';
import { rankAttendance } from '@/lib/attendance';
import { gameBlocks, gameDate, gameTitle, localValue, presenceKey, presenceText } from '@/lib/game';
import { readGame, readPlaces } from '@/lib/game-write';
import { Payments } from '@/components/Payments';
import { PAY } from '@/lib/payments';
import { AbsenceList } from '@/components/AbsenceList';
import { Arrival } from '@/components/Arrival';
import { absenceText, arrivalOrder } from '@/lib/arrival';
import { readAbsences, readArrival } from '@/lib/arrival-write';
import { TeamRules } from '@/components/TeamRules';
import { RULES } from '@/lib/rules';
import { readTeamRules } from '@/lib/rules-write';
import { buildPayColumn, exemptKeepers, PaymentsReadError, readPayments, type PaymentsData } from '@/lib/payments-write';
import { currentInvite, siteUrl } from '@/lib/invite';
import { extraPositions, isUuid } from '@/lib/lineup';
import { NO_MVP, NOTICE_LABEL, VOTE_UNTIL, crownedIds, monthOnTop, showNotice } from '@/lib/mvp';
import { readMvp } from '@/lib/mvp-write';
import { buildSheet, fmt, mean, TEAM_NOTES, SOURCE_LABEL, type SheetData, type Skill } from '@/lib/ratings';
import { readRecap } from '@/lib/recap-read';
import { createClient, getUser } from '@/lib/supabase/server';
import { drawShareText, presenceListText } from '@/lib/share';
import { isFootball } from '@/lib/courts';
import { formationNote } from '@/lib/team';
import type { SidedPlayer } from '@/lib/sides';
import {
  addGuest,
  endGame,
  removeGuest,
  setGuestLink,
  updateGuest,
  closeGameBilling,
  markGamePaid,
  markMonthly,
  markPresence,
  markArrival,
  markNoShow,
  moveToSlot,
  remindTeam,
  removeMember,
  saveBilling,
  saveDraw,
  saveGame,
  savePix,
  savePlan,
  saveTeamFormation,
  setLineupTwo,
  setManager,
  setNumber,
  setPositions,
  setClassic,
  setCardStyle,
  setTeamFlag,
  setGameClassic,
  setGameScore,
  setRatingsVisible,
  setRules,
  voteMvp,
  setVibe,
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
  // Só há duas abas: Time (a tela toda) e Gestão. Qualquer outro ?ver= abre o Time.
  const view: 'time' | 'gestao' = ver === 'gestao' ? 'gestao' : 'time';
  const [supabase, user] = await Promise.all([createClient(), getUser()]);

  const [teamRes, teamsRes, membersRes, extraRes, avgsRes, drawRes, drawPlayersRes, { game, list, guests }, mvp, drawGuestsRes] = await Promise.all([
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
    readMvp(supabase, id, view === 'time'),
    // Convidados do sorteio salvo (fase 13); banco sem a migration = nenhum.
    supabase.from('team_draw_guests').select('guest_id, name, side, slot, bench').eq('team_id', id),
  ]);
  // Uma leitura que falha interrompe a página, como no /admin: elenco ou notas pela metade dariam um sorteio errado para salvar.
  if (teamRes.error || teamsRes.error || membersRes.error || extraRes.error || avgsRes.error || drawRes.error || drawPlayersRes.error) {
    throw new Error('time: leitura falhou');
  }
  const team = teamRes.data;
  if (!team) notFound();
  const teams = teamsRes.data;
  const members = membersRes.data;
  const drawGuests = (drawGuestsRes.data ?? []).map((g) => ({ ...g, user_id: guestKey(g.guest_id as string) }));
  const saved = toSavedDraw(drawRes.data, [...drawPlayersRes.data, ...drawGuests]);
  // Mesma fonte de is_team_owner: só o dono escolhe os administradores do time e fica sem "Sair do time".
  const isOwner = user != null && team.owner_id === user.id;
  // Dono ou administrador do time (D-14, role no elenco): recebe o editor e as ferramentas do dia a dia. A regra real está no banco.
  const canManage = isOwner || (user != null && members.some((m) => m.user_id === user.id && m.role === 'manager'));
  // A Gestão (dinheiro do time e presença) é só de quem administra: o jogador que abre o endereço volta para a tela do time.
  if (view === 'gestao' && !canManage) redirect(`/times/${id}`);
  // O sorteio mora na aba Jogo: quem administra sempre sorteia ali; o jogador vê o último sorteio salvo.
  const hasDraw = canManage || saved !== null;
  // Duas abas: Time (elenco, jogo e sorteio numa tela só) e Gestão. Os endereços antigos (?ver=jogo, ?ver=times|sorteio,
  // ?ver=elenco) abrem a mesma tela; os dois primeiros só rolam até o bloco.

  const now = localValue(new Date());
  // Cartão do MVP: só jogo fechado e apurado, com ao menos um MVP (D-14). O do mês entra no mês seguinte (D-16).
  const matchCard = mvp?.game?.phase === 'closed' && mvp.game.settled && mvp.game.mvps.length > 0;
  const monthCards = mvp ? monthOnTop(mvp.months, now) : [];
  const live = game?.phase === 'open' || game?.phase === 'started' ? game : null;
  // Milissegundos até o jogo (negativo = já começou).
  const until = game ? Date.parse(game.starts_at) - new Date().getTime() : 0;

  const memberIds = members.map((m) => m.user_id);
  const [sportRes, positionRes, slotRes, skillsRes, selfRes, past] = await Promise.all([
    supabase.from('sports').select('key, label, formation, has_goalkeeper, shape, starters').eq('key', team.sport).single(),
    supabase.from('positions').select('key, label, sort, active').eq('sport', team.sport).order('sort').order('key'),
    supabase.from('sport_slots').select('slot, position').eq('sport', team.sport).order('slot'),
    // Só as habilidades ativas do esporte, na ordem do admin (ESP-05).
    supabase.from('skills').select('key, label, short, sort').eq('sport', team.sport).eq('active', true).order('sort').order('key'),
    supabase.from('self_ratings').select('user_id, skill, score').in('user_id', memberIds),
    // Só para o formulário de quem administra.
    view === 'time' && canManage ? readPlaces(supabase, id) : null,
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
  const night = game && view === 'time' ? await readNight(supabase, game.game_id) : null;
  const scorers = view === 'time' ? await readScorers(supabase, id, localValue(new Date())) : null;
  // Retrospectiva (fase 17): só em dezembro ou no aniversário do time, com 8 jogos ou mais.
  const recap = view === 'time' ? await readRecap(supabase, id) : null;
  // Nota rápida (fase 15): o que dei enquanto a votação está aberta e a média que recebi depois. Banco sem a migration = nada.
  const givenRes = view === 'time' && mvp?.game?.phase === 'open' && mvp.game.canVote ? await supabase.rpc('my_given_vibes', { p_game: mvp.game.gameId }) : null;
  const given = givenRes && !givenRes.error
    ? Object.fromEntries(((givenRes.data ?? []) as { rated_id: string; vibe: number }[]).map((v) => [v.rated_id, v.vibe]))
    : null;
  const vibeRes = view === 'time' && mvp?.game?.phase === 'closed' ? await supabase.rpc('my_game_vibes', { p_game: mvp.game.gameId }) : null;
  const myVibe = (vibeRes?.data as { votes: number; average: number }[] | null)?.[0];
  const nightRules = live && canManage && view === 'time' ? await readRules(supabase, id) : null;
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
  // Quem joga e não é do elenco: os convidados do jogo aberto e os do sorteio salvo (que pode ser do jogo anterior).
  const visitors = guestPlayers(guests, canManage);
  const gone = drawGuests
    .filter((g) => !visitors.some((v) => v.user_id === g.user_id))
    .map((g) => ({ user_id: g.user_id, name: guestLabel(g.name as string), avatar_url: null, position: null, number: null, slot: null, role: 'member' as const, overall: null }));
  const everyone = [...players, ...visitors, ...gone];
  const link = canManage ? await readGuestLink(supabase, id) : null;
  // Noite de pelada (fase 14): quem tem vaga entra nos times; "goal" na presença = goleiro.
  const candidates: NightCandidate[] = live
    ? list.flatMap((p) => {
        const who = p.answer !== 'out' && p.wait === 0 ? everyone.find((x) => x.user_id === p.user_id) : undefined;
        return who ? [{ id: who.user_id, name: who.name, score: who.overall, keeper: p.answer === 'goal' }] : [];
      })
    : [];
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
  // Chegada e faltas (fase 16); banco sem a migration = nada aparece.
  const arrival = view === 'time' && user ? await readArrival(supabase, id, user.id, canManage) : null;
  const nightBlock = game && (live || night) && view === 'time' && (
    <NightSection
      key={game.game_id}
      teamName={team.name}
      day={gameDate(game.starts_at)}
      gameId={game.game_id}
      state={night}
      candidates={candidates}
      presence={presenceKey(list)}
      starters={config.starters}
      rules={nightRules}
      arrived={arrival?.gameId === game.game_id ? arrivalOrder(arrival.marks).map((m) => m.player) : undefined}
      saved={saved && drawn ? [1, 2].map((n) => saved.picks.filter((p) => p.side === n || p.bench === n).map((p) => p.user_id)) : undefined}
      actions={
        canManage
          ? {
              build: buildNight.bind(null, team.id),
              rules: saveNightRules.bind(null, team.id),
              correct: correctNight.bind(null, team.id),
              finish: finishNight.bind(null, team.id),
            }
          : undefined
      }
      boardHref={`${base}/quadra`}
      imageHref={game ? `${base}/rodada?jogo=${game.game_id}` : undefined}
    />
  );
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
  // O bloco do jogo vem logo abaixo e já abre o jogo, pede a presença e compartilha o link: os passos 1 e 2 não repetem isso.
  const onScreen = step === 1 || step === 2;
  const nextStep = onScreen ? null : step;
  // Banco sem a migration 20270106 (ranking de presença): a lista some, o resto da tela segue.
  // Pagamentos (fase 9): só na Gestão e só para quem administra. A leitura que falha mostra a etapa, nunca "ninguém deve".
  let payData: PaymentsData | null = null;
  let payFailed: PaymentsReadError | null = null;
  if (canManage) {
    try {
      payData = exemptKeepers(await readPayments(supabase, id), goalkeeperKey(sport));
    } catch (e) {
      if (!(e instanceof PaymentsReadError)) throw e;
      payFailed = e;
    }
  }
  // Coluna "Pagou" do elenco (só na aba Time e só para quem administra); leitura que falhou = sem coluna.
  const payColumn = canManage && view === 'time' ? buildPayColumn(payData, team.id, { mark: markGamePaid, close: closeGameBilling }) : undefined;
  // Chave Pix do time (20270110): o elenco todo lê só a chave, para copiar e pagar. Banco sem a migration = nada aparece.
  const pixRes = view === 'time' ? await supabase.rpc('team_pix', { p_team: id }) : null;
  const pix = typeof pixRes?.data === 'string' && pixRes.data.trim() !== '' ? pixRes.data : null;
  // Escudo e cores do cartão (só quem administra edita); banco sem a migration 20270112 = o escudo de sempre.
  const cardStyleRes = canManage && view === 'gestao' ? await supabase.rpc('team_card_style', { p_team: id }) : null;
  const cardStyle = normalizeCardStyle(cardStyleRes?.error ? null : cardStyleRes?.data);
  const cardFlag = normalizeFlag(cardStyleRes?.error ? null : cardStyleRes?.data);
  const myMisses = view === 'time' && user
    ? await supabase.rpc('my_absences', { p_team: id }).then((r) => {
        const row = (r.data as { no_shows: number; late_outs: number }[] | null)?.[0];
        return row ? absenceText(row.no_shows, row.late_outs) : '';
      })
    : '';
  const absences = view === 'gestao' ? await readAbsences(supabase, id) : [];
  const teamRules = view === 'gestao' ? await readTeamRules(supabase, id) : null;
  const attendanceRes = view === 'gestao' ? await supabase.rpc('team_attendance', { p_team: id }) : null;
  const attendance = attendanceRes?.error ? [] : rankAttendance(attendanceRes?.data, new Map(players.map((p) => [p.user_id, p.name])));
  const drawText = saved ? drawShareText(team.name, whenText, splitSides(saved.picks, everyone)) : '';
  // Link fixo do time: serve para o jogo desta semana e para os próximos.
  const presenceUrl = `${await siteUrl()}${base}/jogo`;
  // Com o link de convidados ligado, a lista do grupo leva para ele: quem é do elenco cai na presença do mesmo jeito.
  const groupUrl = link?.active ? `${await siteUrl()}/j/${link.token}` : presenceUrl;
  const callText = live
    ? presenceListText({
        team: team.name,
        when: gameDate(live.starts_at),
        place: live.place,
        blocks: gameBlocks(everyone, list, live),
        spots: { line: live.line_spots, goal: live.goal_spots },
        url: groupUrl,
      })
    : '';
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
  const firstStepsOpen = canManage && !(game && myPhoto && myRated && players.length > 1 && starters > 0);
  const firstSteps = canManage && view === 'time' && (
    <FirstSteps base={base} game={game !== null} photo={myPhoto} rated={myRated} invited={players.length > 1} lineup={starters > 0} invite={invite} />
  );

  const legend = (
    <span className="row label"><span className="legend" />Titulares · média {fmt(teamAvg)}</span>
  );
  const rosterHead = (
    <div id="elenco" className="stack-xs" style={{ scrollMarginTop: 64 }}>
      <div className="row between">
        <span className="label accent num">Elenco ({players.length})</span>
        <span className="small muted">Média = nota dos colegas neste time</span>
      </div>
      {short > 0 && (
        <span className="small muted">
          {short === 1 ? 'Falta 1 jogador' : `Faltam ${short} jogadores`} para fechar dois times. Convide pelo botão no alto da tela.
        </span>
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
              <span className="tag tag-soft">{sport.label}</span>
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
            {canManage && (
              <nav className="tabs label-lg" aria-label="Ver">
                <Link href={`/times/${team.id}?ver=elenco`} aria-current={view === 'time' ? 'page' : undefined}>Time</Link>
                <Link href={`/times/${team.id}?ver=gestao`} aria-current={view === 'gestao' ? 'page' : undefined}>Gestão</Link>
              </nav>
            )}
          </div>

          {nextStep && !(view === 'time' && firstStepsOpen) && (
            <NextStep step={nextStep} base={base} answered={live?.my_answer != null} callText={callText} drawText={drawText} />
          )}
          {/* Com jogo marcado, os primeiros passos descem para baixo dele: "Você vai?" fica na primeira tela (D-13). */}
          {!live && firstSteps}
          {recap && (
            <section className="section" aria-label="Retrospectiva">
              <Link className="btn btn-block" href={`${base}/retrospectiva`} style={{ minHeight: 44 }}>
                {`Ver a retrospectiva · ${recap.season.title}`}
              </Link>
            </section>
          )}
          {playedId && user && <RateMates teamId={team.id} gameId={playedId} meId={user.id} players={players} />}

          {view === 'gestao' ? (
            <>
            <section className="section">
              <p className="muted">Pagamentos, presença e ajustes do time, só para o dono e os administradores. O convite fica no botão no alto da tela.</p>
            </section>
            <div className="gestao-grid">
            <section className="section roomy" aria-labelledby="pay-title">
              <div className="stack" style={{ width: '100%' }}>
                <h2 id="pay-title" className="headline-md">{PAY.title}</h2>
                {payFailed ? (
                  <p className="muted">
                    Não foi possível ler os pagamentos agora. Tente de novo. Detalhe: {payFailed.step}, {payFailed.code ?? 'sem código'}.
                  </p>
                ) : (
                  <Payments
                    teamId={team.id}
                    teamName={team.name}
                    manage
                    me={user?.id ?? null}
                    data={payData}
                    actions={{ billing: saveBilling, pix: savePix, plan: savePlan, monthly: markMonthly, game: markGamePaid, close: closeGameBilling }}
                  />
                )}
              </div>
            </section>
            {teamRules && (
              <section className="section roomy" aria-labelledby="rules-title">
                <div className="stack" style={{ width: '100%' }}>
                  <h2 id="rules-title" className="headline-md">{RULES.title}</h2>
                  <TeamRules teamId={team.id} rules={teamRules} startsAt={game?.phase === 'open' ? game.starts_at : null} action={setRules} />
                </div>
              </section>
            )}
            <AttendanceList rows={attendance} />
            <AbsenceList rows={absences} />
            <section id="convidados" className="section roomy" style={{ scrollMarginTop: 64 }} aria-label="Convidados">
              <div className="stack" style={{ width: '100%' }}>
                <GuestLinkCard teamId={team.id} teamName={team.name} site={await siteUrl()} link={link} action={setGuestLink} />
              </div>
            </section>
            {/* Configurações do time, todas à vista: notas abertas (só o dono), clássico (futebol, futsal incluso), escudo e bandeira do cartão. */}
            {isOwner && <RatingsOpen teamId={team.id} open={team.ratings_visible === true} action={setRatingsVisible} />}
            {football && <ClassicCard teamId={team.id} classics={classics} current={team.classic_id ?? null} action={setClassic} />}
            <CardStyleCard teamId={team.id} current={cardStyle} action={setCardStyle} />
            <TeamFlagCard teamId={team.id} flag={cardFlag} action={setTeamFlag} />
            </div>
            </>
          ) : (
            <>
              <div className="jogo-bloco">
            <>
              {canManage && game?.phase === 'open' && pushConfigured() && (
                <div className="section">
                  <RemindButton remind={remindTeam.bind(null, team.id)} />
                </div>
              )}
              {game?.phase === 'started' && nightBlock}
              {arrival && (
                <Arrival
                  data={arrival}
                  meId={user?.id ?? null}
                  names={Object.fromEntries(players.map((p) => [p.user_id, p.name]))}
                  canManage={canManage}
                  actions={{ arrive: markArrival.bind(null, team.id), ...(canManage ? { noShow: markNoShow.bind(null, team.id) } : {}) }}
                />
              )}
              {myMisses && (
                <div className="section">
                  <p className="small muted">{`Você, nos últimos 10 jogos: ${myMisses}. Só você e quem administra veem.`}</p>
                </div>
              )}
              <div id="jogo">
                <GameBoard
                  game={game}
                  list={list}
                  players={everyone}
                  sport={config}
                  positions={config.positions}
                  hideList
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
              {live && (canManage || guests.length > 0) && (
                <GuestsSection
                  gameId={live.game_id}
                  guests={guests}
                  names={Object.fromEntries(players.map((p) => [p.user_id, p.name]))}
                  goalkeeper={live.goal_spots > 0}
                  actions={
                    canManage
                      ? { add: addGuest.bind(null, team.id), update: updateGuest.bind(null, team.id), remove: removeGuest.bind(null, team.id) }
                      : undefined
                  }
                  note={
                    canManage && !link?.active ? (
                      <p className="small muted">
                        Para o convidado entrar sozinho, <Link href={`${base}?ver=gestao#convidados`} style={{ textDecoration: 'underline' }}>ligue o link na Gestão</Link>.
                      </p>
                    ) : undefined
                  }
                />
              )}
              {game?.phase !== 'started' && nightBlock}
              {/* Jogo com partidas nunca mostra também o placar único. */}
              {game?.phase === 'started' && !night?.matches.length && (
                <GameScore gameId={game.game_id} value={gameScore} canSet={canManage} action={setGameScore.bind(null, team.id)} />
              )}
              {game?.phase === 'started' && gameScore && !night?.matches.length && (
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
                {mvp?.game?.phase === 'open' && mvp.game.canVote && given && (
                  <VibeRow key={`vibe-${mvp.game.gameId}`} people={mvp.game.candidates} given={given} save={setVibe.bind(null, team.id, mvp.game.gameId)} />
                )}
                {myVibe && (
                  <section className="section">
                    <p>{vibeAverageText(myVibe.average, myVibe.votes)}</p>
                  </section>
                )}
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
                <ScorersList data={scorers} me={user?.id ?? null} />
              </div>
              <div className="section" style={{ gap: 'var(--gs)' }}>
                <span className="label accent">Link direto da presença</span>
                <div className="row between" style={{ flexWrap: 'nowrap' }}>
                  <p className="muted" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{presenceUrl}</p>
                  <CopyButton text={presenceUrl} label="Copiar link da presença" />
                </div>
                <ShareButton
                  text={callText || presenceText(team.name, live, presenceUrl)}
                  label={live ? 'Mandar a lista no grupo' : 'Compartilhar link da presença'}
                />
              </div>
              <div className="section">
                <Link className="btn btn-block" href={`${base}/fotos`} style={{ minHeight: 44 }}>
                  Fotos do time
                </Link>
              </div>
            </>
              </div>
              {live && firstSteps}
              {pix && (
                <section className="section" aria-label={PAY.pixTitle}>
                  <div className="row between" style={{ flexWrap: 'nowrap' }}>
                    <p style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                      <span className="label muted">{PAY.pixTitle}</span>
                      <br />
                      <span className="num">{pix}</span>
                    </p>
                    <CopyPix value={pix} />
                  </div>
                </section>
              )}
              <details className="fold" open>
                <summary>
                  <span className="label accent">Escalação e sorteio</span>
                  <span className="small muted">{`${starters} de ${spotsTotal} escalados${saved ? ' · sorteio salvo' : ''}`}</span>
                </summary>
            <DrawStageProvider>
            {/* Telas largas, para quem administra: elenco à esquerda, campinho (o da escalação ou o do sorteio) à direita e "Como sortear" embaixo, na largura toda (CSS .escala). */}
            <div className={canManage ? 'escala' : undefined}>
            <>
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
                  presence={live ? { game: live, list, action: markPresence.bind(null, team.id) } : undefined}
                  pay={payColumn}
                />
              ) : (
                <div className="board">
                  {/* Com um sorteio salvo, o campinho do dia é o dele (logo abaixo): o da escalação sai da tela. */}
                  {!saved && (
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
                  )}

                  <TeamRoster
                    players={lineup}
                    meId={user?.id}
                    rosterHead={rosterHead}
                    sheets={sheets}
                    teamId={team.id}
                    teamName={team.name}
                    positions={config.positions}
                    savePositions={setPositions}
                    game={live}
                    list={list}
                  />
                </div>
              )}
            </>
            <>
              {hasDraw && (
                <div id="sorteio" style={{ borderTop: '1px solid var(--on-surface)', ...classicStyle }}>
                  <div className="section">
                    <span className="label accent">Sorteio do dia</span>
                  </div>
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
                      players={everyone}
                      sport={sport}
                      config={config}
                      saved={saved}
                      save={saveDraw.bind(null, team.id)}
                      game={live ? { id: live.game_id, startsAt: live.starts_at, list } : undefined}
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
                          players={everyone}
                          status={
                            <span className="tag tag-soft num">
                              Sorteado em {drawDate(saved.createdAt)} · {DRAW_MODES.find((m) => m.key === saved.mode)?.name}
                            </span>
                          }
                        >
                          <p className="muted">Times do último sorteio. A escalação oficial está no bloco Elenco.</p>
                        </DrawPitch>
                      </>
                    )
                  )}
                </div>
              )}
              {!hasDraw && <section className="section"><p className="muted">Ainda não há sorteio neste time.</p></section>}
            </>
            </div>
            </DrawStageProvider>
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

          {/* O jogador comum só vê o clássico escolhido; quem administra configura tudo na aba Gestão. */}
          {!football || canManage ? null : (
            teamClassic && (
              <p className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <ClubMark club={teamClassic.a} />
                <ClubMark club={teamClassic.b} />
                <span>{`Clássico: ${teamClassic.name} (${versus(teamClassic)})`}</span>
              </p>
            )
          )}
        </aside>
      </main>
      <BottomNav current="campinho" teamId={team.id} />
      <RememberTeam id={team.id} />
      {/* Em todas as abas e também sem jogo aberto: o dono abre o próximo enquanto o app está fechado, e quem volta
          precisa ver o jogo novo. router.refresh() mantém o que as ilhas guardam (formulário, prévia, painel). */}
      <RefreshOnReturn />
      {(ver === 'jogo' || ver === 'times' || ver === 'sorteio') && <ScrollToBlock id={ver === 'jogo' ? 'jogo' : 'sorteio'} />}
    </div>
  );
}
