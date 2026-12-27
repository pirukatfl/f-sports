import type { ClubMini } from '@/lib/types';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { LineupBoard } from '@/components/lineup/LineupBoard';
import { RefreshOnReturn } from '@/components/RefreshOnReturn';
import { TopBar } from '@/components/TopBar';
import { newestStamp, ownerLine, ownerOption } from '@/lib/admin-text';
import { requireAdmin } from '@/lib/admin';
import { toSavedDraw } from '@/lib/draw';
import { goalkeeperKey, sportConfig, teamConfig } from '@/lib/formation';
import { gameBlocks, gameDate, localValue, presenceKey } from '@/lib/game';
import { siteUrl } from '@/lib/invite';
import { presenceListText } from '@/lib/share';
import { readGame, readPlaces } from '@/lib/game-write';
import { AbsenceList } from '@/components/AbsenceList';
import { Arrival } from '@/components/Arrival';
import { arrivalOrder } from '@/lib/arrival';
import { readAbsences, readArrival } from '@/lib/arrival-write';
import { TeamRules } from '@/components/TeamRules';
import { RULES } from '@/lib/rules';
import { readTeamRules } from '@/lib/rules-write';
import { GuestLinkCard } from '@/components/GuestLinkCard';
import { GuestsSection } from '@/components/GuestsSection';
import { NightSection } from '@/components/NightSection';
import { readNight, readRules } from '@/lib/night-write';
import { buildNight, correctNight, finishNight, saveNightRules } from '@/app/times/[id]/night-actions';
import { guestKey, guestLabel, guestPlayers } from '@/lib/guests';
import { readGuestLink } from '@/lib/guests-write';
import { addGuest, removeGuest, setGuestLink, updateGuest,
  setRules,
  markArrival,
  markNoShow,
} from './actions';
import { extraPositions, isUuid } from '@/lib/lineup';
import { crownedIds } from '@/lib/mvp';
import { readAdminMvp, readMvp } from '@/lib/mvp-write';
import { buildPayColumn, exemptKeepers, readPayments } from '@/lib/payments-write';
import { InstagramPosts } from '@/components/InstagramPosts';
import { MediaGrid } from '@/components/MediaGrid';
import { instagramEnabled } from '@/lib/instagram';
import { readInstagram } from '@/lib/instagram-write';
import { InstagramAdmin } from './InstagramAdmin';
import { usageText } from '@/lib/media';
import { PAGE, readMedia } from '@/lib/media-write';
import { buildSheet, fmt, mean, type NoteSkill, type SheetData, type Skill } from '@/lib/ratings';
import type { SidedPlayer } from '@/lib/sides';
import { rosterTag } from '@/lib/team';
import type { AdminTeamRow } from '@/lib/team-write';
import { DrawSection } from './DrawSection';
import { GameSection } from './GameSection';
import { readUser } from '../../usuarios/read';
import { DeleteTeam } from './DeleteTeam';
import { InvitesTab } from './InvitesTab';
import { MvpSection } from './MvpSection';
import { VibesSection, type AdminVibe } from './VibesSection';
import { ScorersList } from '@/components/ScorersList';
import { readScorers } from '@/lib/scorers-write';
import { BADGES, isBadge } from '@/lib/badges';
import { AttendanceList } from '@/components/AttendanceList';
import { rankAttendance } from '@/lib/attendance';
import { PaymentsSection } from './PaymentsSection';
import { RatingsTab, type RaterRow } from './RatingsTab';
import { CardStyleCard } from '@/components/CardStyleCard';
import { TeamFlagCard } from '@/components/TeamFlagCard';
import { normalizeCardStyle, normalizeFlag } from '@/lib/card-style';
import { ClassicCard } from '@/components/ClassicCard';
import { GameClassic } from '@/components/GameClassic';
import { GameScore } from '@/components/GameScore';
import { normalizeScore } from '@/lib/score';
import { CLASSIC_SELECT, normalizeClassics } from '@/lib/classics';
import { TeamTab } from './TeamTab';
import { deleteMedia, editMedia, openMedia, moveToSlot, removeMember, saveTeamFormation, setLineupTwo, setManager, setNumber, setPositions, setClassic, setCardStyle, setTeamFlag, setGameClassic, setGameScore, markGamePaid, closeGameBilling, allowInstagram, dropInstagram, retryInstagramPost } from './actions';

export const metadata: Metadata = { title: 'Admin · Time' };

/** As partes do time, na ordem da tela (UI-SPEC §6). */
const TABS = [
  { view: 'elenco', label: 'Elenco', ver: null },
  { view: 'jogo', label: 'Jogo', ver: 'jogo' },
  { view: 'sorteio', label: 'Sorteio', ver: 'sorteio' },
  { view: 'convites', label: 'Convites', ver: 'convites' },
  { view: 'notas', label: 'Notas', ver: 'notas' },
  { view: 'fotos', label: 'Fotos', ver: 'fotos' },
  { view: 'time', label: 'Time', ver: 'time' },
] as const;
type View = (typeof TABS)[number]['view'];

export default async function AdminTeamPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ver?: string | string[]; jogador?: string | string[] }>;
}) {
  const supabase = await requireAdmin();
  const [{ id }, { ver, jogador }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  // Qualquer outro valor de ?ver= abre o Elenco.
  const view: View = TABS.find((t) => t.ver !== null && t.ver === ver)?.view ?? 'elenco';
  const base = `/admin/times/${id}`;

  // Por função: a RLS de `teams` só mostra os times do próprio admin, e "Seus times" depende disso.
  const [teamRes, membersRes, extraRes] = await Promise.all([
    supabase.rpc('admin_team', { p_team: id }).maybeSingle(),
    supabase
      .from('team_members')
      .select('user_id, role, position, number, slot, side, profiles!team_members_user_id_fkey(name, avatar_url, club:clubs(key, name, pattern, colors, crest_url))')
      .eq('team_id', id)
      .order('joined_at')
      .order('user_id'),
    // As outras posições de cada jogador ("também joga"); a principal fica em team_members.position.
    supabase.from('team_member_positions').select('user_id, position').eq('team_id', id),
  ]);
  if (teamRes.error || membersRes.error || extraRes.error) throw new Error('admin: leitura falhou');
  const team = teamRes.data as AdminTeamRow | null;
  if (!team) notFound();
  const members = membersRes.data;

  // Cada aba lê só o que mostra. Jogo e presenças: se a leitura falha, a página também falha (nunca vira "sem jogo").
  const wantsSheets = view === 'elenco' || view === 'sorteio' || view === 'notas';
  // ?jogador= só vale para alguém do elenco; qualquer outro valor é ignorado e só a lista aparece.
  const openId = view === 'notas' && typeof jogador === 'string' && members.some((m) => m.user_id === jogador) ? jogador : null;
  const [sportRes, positionsRes, slotsRes, skillsRes, selfRes, statsRes, drawRes, drawPlayersRes, read, past, invitesRes, owner, ratersRes, mvp, crownMvp, payRead] = await Promise.all([
    supabase.from('sports').select('key, label, formation, has_goalkeeper, shape, starters').eq('key', team.sport).single(),
    supabase.from('positions').select('key, label, sort, active').eq('sport', team.sport).order('sort').order('key'),
    supabase.from('sport_slots').select('slot, position').eq('sport', team.sport).order('slot'),
    wantsSheets
      ? supabase.from('skills').select('key, label, short, sort, active').eq('sport', team.sport).order('sort').order('key')
      : null,
    wantsSheets
      ? supabase.from('self_ratings').select('user_id, skill, score').in('user_id', members.map((m) => m.user_id))
      : null,
    // Só agregados: média e votos por habilidade, nunca notas individuais.
    wantsSheets ? supabase.rpc('admin_team_skill_stats', { p_team: id }) : null,
    view === 'sorteio'
      ? supabase.from('team_draws').select('mode, formation, has_goalkeeper, created_at').eq('team_id', id).maybeSingle()
      : null,
    view === 'sorteio' ? supabase.from('team_draw_players').select('user_id, side, slot, bench').eq('team_id', id) : null,
    readGame(supabase, id),
    view === 'jogo' ? readPlaces(supabase, id) : null,
    // Só o final de cada link (ref): admin_team_invites nunca devolve o token (D-13).
    view === 'convites' ? supabase.rpc('admin_team_invites', { p_team: id }) : null,
    // Conta do dono bloqueada: a etiqueta do cabeçalho vale em todas as abas (D-02).
    readUser(supabase, team.owner_id),
    // A única leitura que diz quem deu cada nota (D-07): só aqui, só com alguém do elenco aberto.
    openId ? supabase.rpc('admin_player_ratings', { p_team: id, p_rated: openId }) : null,
    // Quem votou em quem no MVP (D-09, D-19): só aqui. Devolve null em vez de lançar, então não entra na checagem de erro.
    view === 'jogo' ? readAdminMvp(supabase, id) : null,
    // Coroa do MVP da última partida na aba Elenco (D-14): mesma leitura da página do time. Devolve null em vez de lançar.
    view === 'elenco' ? readMvp(supabase, id, false) : null,
    // Pagamentos do time na aba Jogo (fase 9). null = banco sem a migration 20261229.
    view === 'jogo' ? readPayments(supabase, id) : view === 'elenco' ? readPayments(supabase, id).catch(() => null) : null,
  ]);
  if (
    sportRes.error ||
    positionsRes.error ||
    slotsRes.error ||
    skillsRes?.error ||
    selfRes?.error ||
    statsRes?.error ||
    drawRes?.error ||
    drawPlayersRes?.error ||
    invitesRes?.error ||
    ratersRes?.error
  ) {
    throw new Error('admin: leitura falhou');
  }
  const { game, list, guests } = read;
  const live = game?.phase === 'open' || game?.phase === 'started' ? game : null;
  const sport = sportConfig(sportRes.data, positionsRes.data, slotsRes.data);
  if (!sport) throw new Error('admin: formação do esporte inválida');
  const config = teamConfig(sport, team.formation);
  const pay = exemptKeepers(payRead ?? null, goalkeeperKey(sport));
  // Todas as habilidades do esporte; as fichas e médias usam só as ativas (ESP-05), a aba Notas mostra também as outras.
  const allSkills: NoteSkill[] = (skillsRes?.data ?? []).map((k) => ({ key: k.key, label: k.label, short: k.short ?? null, active: k.active === true }));
  const skills: Skill[] = allSkills.filter((k) => k.active).map((k) => ({ key: k.key, label: k.label, short: k.short }));

  // Mesma nota exibida na página do time; a ficha completa vai ao navegador (médias e votos, nunca quem deu).
  const sheets: Record<string, SheetData> = Object.fromEntries(
    members.map((m) => [m.user_id, buildSheet(skills, selfRes?.data ?? [], statsRes?.data ?? [], m.user_id)]),
  );
  const crowned = new Set(crownedIds(crownMvp));
  const order = positionsRes.data.map((p) => p.key);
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
      crown: crowned.has(m.user_id),
    };
  });

  // Quem joga e não é do elenco: os convidados do jogo aberto e, no sorteio, os do sorteio salvo.
  const drawGuestsRes = view === 'sorteio' ? await supabase.from('team_draw_guests').select('guest_id, name, side, slot, bench').eq('team_id', id) : null;
  const drawGuests = (drawGuestsRes?.data ?? []).map((g) => ({ ...g, user_id: guestKey(g.guest_id as string) }));
  const visitors = guestPlayers(guests, true);
  const everyone = [
    ...players,
    ...visitors,
    ...drawGuests
      .filter((g) => !visitors.some((v) => v.user_id === g.user_id))
      .map((g) => ({ user_id: g.user_id, name: guestLabel(g.name as string), avatar_url: null, position: null, number: null, slot: null, role: 'member' as const, overall: null })),
  ];
  const guestLink = view === 'jogo' ? await readGuestLink(supabase, id) : null;
  const scorers = view === 'jogo' ? await readScorers(supabase, id, localValue(new Date())) : null;
  // Notas rápidas dos jogos com votação de MVP (os últimos): só o admin lê quem deu (fase 15).
  const vibes = (
    await Promise.all(
      (mvp?.games ?? []).map(async (g) => {
        const { data } = await supabase.rpc('admin_game_vibes', { p_game: g.gameId });
        return ((data ?? []) as Omit<AdminVibe, 'game_id' | 'day'>[]).map((v) => ({ ...v, game_id: g.gameId, day: g.day }));
      }),
    )
  ).flat();

  // Ranking de presença na aba Jogo; banco sem a migration 20270106: a lista some.
  const attRes = view === 'jogo' ? await supabase.rpc('team_attendance', { p_team: id }) : null;
  const attendance = attRes?.error ? [] : rankAttendance(attRes?.data, new Map(players.map((p) => [p.user_id, p.name])));

  // Clássico do time: o admin não lê `teams`, então o id vem da função team_classic.
  let classics: ReturnType<typeof normalizeClassics> = [];
  let classicId: string | null = null;
  let gameIsClassic = false;
  let gameScore: ReturnType<typeof normalizeScore> = null;
  if (view === 'time' || view === 'jogo' || view === 'sorteio') {
    const [cRes, idRes, gRes, sRes] = await Promise.all([
      supabase.from('classics').select(CLASSIC_SELECT).order('state').order('name'),
      supabase.rpc('team_classic', { p_team: id }),
      live ? supabase.rpc('game_is_classic', { p_game: live.game_id }) : null,
      live?.phase === 'started' ? supabase.rpc('game_score', { p_game: live.game_id }) : null,
    ]);
    if (cRes.error || idRes.error || gRes?.error || sRes?.error) throw new Error('admin: leitura falhou');
    classics = normalizeClassics(cRes.data);
    classicId = typeof idRes.data === 'string' ? idRes.data : null;
    gameIsClassic = gRes?.data === true;
    gameScore = normalizeScore(sRes?.data);
  }

  const cardStyleRes = view === 'time' ? await supabase.rpc('team_card_style', { p_team: id }) : null;
  const cardStyle = normalizeCardStyle(cardStyleRes?.error ? null : cardStyleRes?.data);
  const cardFlag = normalizeFlag(cardStyleRes?.error ? null : cardStyleRes?.data);

  let content: React.ReactNode;
  if (view === 'jogo') {
    const teamClassic = classics.find((c) => c.id === classicId) ?? null;
    // A mesma lista que o dono manda no grupo (D-12).
    const listText = live
      ? presenceListText({
          team: team.name,
          when: gameDate(live.starts_at),
          place: live.place,
          blocks: gameBlocks(everyone, list, live),
          spots: { line: live.line_spots, goal: live.goal_spots },
          url: guestLink?.active ? `${await siteUrl()}/j/${guestLink.token}` : `${await siteUrl()}/times/${team.id}/jogo`,
        })
      : null;
    const night = game ? await readNight(supabase, game.game_id) : null;
    const nightRules = live ? await readRules(supabase, id) : null;
    const arrival = await readArrival(supabase, id, null, true);
    const absences = await readAbsences(supabase, id);
    content = (
      <>
        {game && (live || night) && (
          <NightSection
            key={game.game_id}
            teamName={team.name}
            day={gameDate(game.starts_at)}
            gameId={game.game_id}
            state={night}
            candidates={
              live
                ? list.flatMap((p) => {
                    const who = p.answer !== 'out' && p.wait === 0 ? everyone.find((x) => x.user_id === p.user_id) : undefined;
                    return who ? [{ id: who.user_id, name: who.name, score: who.overall ?? null, keeper: p.answer === 'goal' }] : [];
                  })
                : []
            }
            presence={presenceKey(list)}
            starters={config.starters}
            rules={nightRules}
            arrived={arrival?.gameId === game.game_id ? arrivalOrder(arrival.marks).map((m) => m.player) : undefined}
            actions={{
              build: buildNight.bind(null, team.id),
              rules: saveNightRules.bind(null, team.id),
              correct: correctNight.bind(null, team.id),
              finish: finishNight.bind(null, team.id),
            }}
          />
        )}
        {live?.phase === 'started' && !night?.matches.length && (
          <GameScore gameId={live.game_id} value={gameScore} canSet action={setGameScore.bind(null, team.id)} />
        )}
        {arrival && (
          <Arrival
            data={arrival}
            meId={null}
            names={Object.fromEntries(players.map((p) => [p.user_id, p.name]))}
            canManage
            actions={{ arrive: markArrival.bind(null, team.id), noShow: markNoShow.bind(null, team.id) }}
          />
        )}
        <GameSection
          teamId={team.id}
          game={game}
          list={list}
          past={past ?? { places: [], cancelled: false }}
          players={everyone}
          config={config}
          now={localValue(new Date())}
          listText={listText}
          aside={<AttendanceList rows={attendance} />}
          top={live ? <GameClassic gameId={live.game_id} classic={teamClassic} value={gameIsClassic} canSet action={setGameClassic.bind(null, team.id)} /> : undefined}
        />
        {live && (
          <GuestsSection
            gameId={live.game_id}
            guests={guests}
            names={Object.fromEntries(players.map((p) => [p.user_id, p.name]))}
            goalkeeper={live.goal_spots > 0}
            actions={{ add: addGuest.bind(null, team.id), update: updateGuest.bind(null, team.id), remove: removeGuest.bind(null, team.id) }}
          />
        )}
        <div className="draw-panel">
          <GuestLinkCard teamId={team.id} teamName={team.name} site={await siteUrl()} link={guestLink} action={setGuestLink} />
        </div>
        <AbsenceList rows={absences} />
        <ScorersList data={scorers} me={null} />
        <MvpSection teamId={team.id} data={mvp} />
        <VibesSection teamId={team.id} vibes={vibes} />
        <PaymentsSection teamId={team.id} data={pay ?? null} />
      </>
    );
  } else if (view === 'time') {
    const others = players.filter((p) => p.user_id !== team.owner_id);
    // Quem está bloqueado não pode receber o time: a opção sai marcada em vez de falhar só depois da confirmação.
    const blocked = new Set(
      (await Promise.all(others.map((p) => readUser(supabase, p.user_id)))).filter((u) => u?.blocked_at != null).map((u) => u?.id),
    );
    const candidates = others
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.user_id.localeCompare(b.user_id))
      .map((p) => ({
        id: p.user_id,
        name: p.name,
        label: ownerOption(p.name, p.position, p.number, blocked.has(p.user_id)),
        blocked: blocked.has(p.user_id),
      }));
    const teamRules = await readTeamRules(supabase, id);
    content = (
      <section className="section roomy">
        <div className="teams" style={{ maxWidth: 960 }}>
          <TeamTab
            teamId={team.id}
            teamName={team.name}
            ownerName={team.owner_name}
            ownerBlocked={owner?.blocked_at != null}
            candidates={candidates}
            ratingsOpen={team.ratings_visible === true}
          />
          {teamRules && (
            <div className="stack">
              <h2 className="headline-md">{RULES.title}</h2>
              <TeamRules teamId={team.id} rules={teamRules} startsAt={live?.phase === 'open' ? live.starts_at : null} action={setRules} />
            </div>
          )}
          <CardStyleCard teamId={team.id} current={cardStyle} action={setCardStyle} />
          <TeamFlagCard teamId={team.id} flag={cardFlag} action={setTeamFlag} />
          <ClassicCard teamId={team.id} classics={classics} current={classicId} action={setClassic} />
          <DeleteTeam teamId={team.id} teamName={team.name} players={players.length} />
        </div>
      </section>
    );
  } else if (view === 'notas') {
    // "Tem notas": alguma nota de colega, mesmo de habilidade desativada (a média só conta as ativas).
    const anyNotes = new Set<string>((statsRes?.data ?? []).filter((r: { votes: number }) => r.votes > 0).map((r: { user_id: string }) => r.user_id));
    content = (
      <RatingsTab
        teamId={team.id}
        players={players}
        sheets={sheets}
        anyNotes={anyNotes}
        skills={allSkills}
        openId={openId}
        ratingsOpen={team.ratings_visible === true}
        raters={(ratersRes?.data ?? null) as RaterRow[] | null}
      />
    );
  } else if (view === 'fotos') {
    const [album, ig] = await Promise.all([readMedia(supabase, team.id, PAGE * 10), readInstagram(supabase, team.id)]);
    content = (
      <section className="section roomy">
        {album === null ? (
          <p className="muted">O álbum ainda não está disponível: falta aplicar a migration das fotos.</p>
        ) : (
          <>
            <p className="muted">
              {usageText(album.used, album.limit)}. <Link href="/admin/midia" style={{ textDecoration: 'underline' }}>Limites do app</Link>
            </p>
            {album.items.length === 0 ? (
              <p className="muted">Este time ainda não enviou fotos nem vídeos.</p>
            ) : (
              <MediaGrid
                teamId={team.id}
                items={album.items}
                games={album.games}
                me={null}
                manage
                actions={{ edit: editMedia, remove: deleteMedia, open: openMedia }}
              />
            )}
          </>
        )}
        {ig && (
          <InstagramAdmin
            teamId={team.id}
            status={ig.status}
            username={ig.username}
            allowed={ig.allowed}
            openToAll={ig.openToAll}
            enabled={instagramEnabled()}
            allow={allowInstagram}
            drop={dropInstagram}
          />
        )}
        {ig && <InstagramPosts teamId={team.id} posts={ig.posts} retry={retryInstagramPost} />}
      </section>
    );
  } else if (view === 'convites') {
    const rows = (invitesRes?.data ?? []) as { ref: string; created_by_name: string; created_at: string; expires_at: string }[];
    content = (
      <InvitesTab
        teamId={team.id}
        teamName={team.name}
        before={newestStamp(rows.map((r) => r.created_at))}
        invites={rows.map((r) => ({
          ref: r.ref,
          by: r.created_by_name,
          created: gameDate(r.created_at),
          until: gameDate(r.expires_at),
        }))}
      />
    );
  } else if (view === 'sorteio') {
    content = (
      <DrawSection
        teamId={team.id}
        teamName={team.name}
        players={everyone}
        sport={sport}
        config={config}
        saved={toSavedDraw(drawRes?.data ?? null, [...(drawPlayersRes?.data ?? []), ...drawGuests])}
        game={live ? { id: live.game_id, startsAt: live.starts_at, list } : undefined}
        classic={gameIsClassic && classics.find((c) => c.id === classicId)?.a && classics.find((c) => c.id === classicId)?.b ? { a: classics.find((c) => c.id === classicId)!.a!.key, b: classics.find((c) => c.id === classicId)!.b!.key } : null}
      />
    );
  } else {
    const teamAvg = mean(players.flatMap((p) => (p.slot && p.overall != null ? [p.overall] : [])));
    // Conquistas ganhas no time (fase 17), só leitura. Banco sem a migration 20270120: a seção some.
    const badgesRes = await supabase.rpc('team_badges', { p_team: id });
    const badgeLines = badgesRes.error
      ? null
      : players.flatMap((p) => {
          const names = ((badgesRes.data ?? []) as { user_id: string; badge: string }[]).flatMap((b) => (b.user_id === p.user_id && isBadge(b.badge) ? [BADGES[b.badge].name] : []));
          return names.length ? [{ id: p.user_id, name: p.name, text: names.join(', ') }] : [];
        });
    content = (
      <>
      <LineupBoard
        teamId={team.id}
        lineupTwo={team.lineup_two}
        teamName={team.name}
        players={players}
        actions={{ move: moveToSlot, positions: setPositions, number: setNumber, remove: removeMember, formation: saveTeamFormation, two: setLineupTwo, manager: setManager }}
        who="admin"
        legend={<span className="row label"><span className="legend" />Titulares · média {fmt(teamAvg)}</span>}
        rosterHead={
          <div className="stack-xs">
            <div className="row between">
              <span className="label accent num">Lista de elenco ({players.length})</span>
              <span className="small muted">Média = nota dos colegas neste time</span>
            </div>
          </div>
        }
        sheets={sheets}
        sport={config}
        teamFormation={team.formation}
        sportFormation={sport.formation}
        game={live ? { list, reserves: live.reserves } : undefined}
        pay={buildPayColumn(pay ?? null, team.id, { mark: markGamePaid, close: closeGameBilling })}
      />
      {badgeLines && (
        <section className="section roomy">
          <div className="stack">
            <h2 className="label accent">Conquistas no time</h2>
            {badgeLines.length === 0 ? (
              <p className="muted">Ninguém ganhou conquista neste time ainda.</p>
            ) : (
              <ul className="list">
                {badgeLines.map((b) => (
                  <li key={b.id} className="entry">
                    <span style={{ overflowWrap: 'anywhere' }}>{b.name}</span>
                    <span className="small">{b.text}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
      </>
    );
  }

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" style={{ minHeight: 44 }} href="/admin/times">
                Voltar aos times
              </Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label muted">Admin // Time</span>
              <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>
                {team.name}
              </h1>
            </div>
            <div className="row">
              <span className="tag tag-soft">{sport.label}</span>
              <span className="tag tag-soft num">{rosterTag(players.length)}</span>
              <Link
                className="small"
                style={{ textDecoration: 'underline', minHeight: 44, display: 'inline-flex', alignItems: 'center', overflowWrap: 'anywhere' }}
                href={`/admin/usuarios/${team.owner_id}`}
              >
                {ownerLine(team.owner_name)}
              </Link>
              {owner?.blocked_at != null && <span className="tag tag-outline">Dono bloqueado</span>}
            </div>
          </div>
        </section>

        <section className="section roomy">
          <nav className="tabs six label-lg" aria-label="Partes do time" style={{ maxWidth: 960 }}>
            {TABS.map((t) => (
              <Link key={t.view} href={t.ver ? `${base}?ver=${t.ver}` : base} aria-current={view === t.view ? 'page' : undefined}>
                {t.label}
              </Link>
            ))}
          </nav>
        </section>

        {content}
      </main>
      <BottomNav />
      {/* O time responde, e o dono abre ou cancela o jogo, enquanto o painel está aberto em outra aba ou no celular:
          vale também sem jogo aberto, ou o admin tentaria abrir um segundo jogo. */}
      <RefreshOnReturn />
    </div>
  );
}
