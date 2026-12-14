import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { RefreshOnReturn } from '@/components/RefreshOnReturn';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { toSavedDraw } from '@/lib/draw';
import { sportConfig, teamConfig } from '@/lib/formation';
import { localValue } from '@/lib/game';
import { readGame, readPlaces } from '@/lib/game-write';
import { isUuid } from '@/lib/lineup';
import { buildSheet, type Skill } from '@/lib/ratings';
import { plural } from '@/lib/sports';
import type { Player } from '@/lib/types';
import { DrawSection } from './DrawSection';
import { GameSection } from './GameSection';
import { TeamFormationEditor } from './TeamFormationEditor';

export const metadata: Metadata = { title: 'Admin · Time' };

type TeamRow = { id: string; name: string; sport: string; owner_name: string; formation: string | null };

export default async function AdminTeamPage({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await requireAdmin();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const [teamRes, membersRes, statsRes, drawRes, drawPlayersRes, { game, list }, past] = await Promise.all([
    // Por função: a RLS de `teams` só mostra os times do próprio admin, e "Seus times" depende disso.
    supabase.rpc('admin_team', { p_team: id }).maybeSingle(),
    supabase
      .from('team_members')
      .select('user_id, role, position, number, slot, profiles!team_members_user_id_fkey(name, avatar_url)')
      .eq('team_id', id)
      .order('joined_at')
      .order('user_id'),
    // Só agregados: média e votos por habilidade, nunca notas individuais.
    supabase.rpc('admin_team_skill_stats', { p_team: id }),
    supabase.from('team_draws').select('mode, formation, has_goalkeeper, created_at').eq('team_id', id).maybeSingle(),
    supabase.from('team_draw_players').select('user_id, side, slot').eq('team_id', id),
    // Jogo, presenças e locais já usados: se a leitura falha, a página também falha (nunca vira "sem jogo").
    readGame(supabase, id),
    readPlaces(supabase, id),
  ]);
  if (teamRes.error || membersRes.error || statsRes.error || drawRes.error || drawPlayersRes.error) throw new Error('admin: leitura falhou');
  const team = teamRes.data as TeamRow | null;
  if (!team) notFound();
  const members = membersRes.data;
  const saved = toSavedDraw(drawRes.data, drawPlayersRes.data);
  const live = game?.phase === 'open' || game?.phase === 'started' ? game : null;

  const [sportRes, positionsRes, slotsRes, skillsRes, selfRes] = await Promise.all([
    supabase.from('sports').select('key, label, formation, has_goalkeeper, shape, starters').eq('key', team.sport).single(),
    supabase.from('positions').select('key, label, sort, active').eq('sport', team.sport).order('sort').order('key'),
    supabase.from('sport_slots').select('slot, position').eq('sport', team.sport).order('slot'),
    supabase.from('skills').select('key, label, short, sort').eq('sport', team.sport).eq('active', true).order('sort').order('key'),
    supabase.from('self_ratings').select('user_id, skill, score').in('user_id', members.map((m) => m.user_id)),
  ]);
  if (sportRes.error || positionsRes.error || slotsRes.error || skillsRes.error || selfRes.error) {
    throw new Error('admin: leitura falhou');
  }
  const sport = sportConfig(sportRes.data, positionsRes.data, slotsRes.data);
  if (!sport) throw new Error('admin: formação do esporte inválida');
  const config = teamConfig(sport, team.formation);
  const skills: Skill[] = skillsRes.data.map((k) => ({ key: k.key, label: k.label, short: k.short ?? null }));

  // Mesma nota exibida na página do time; a ficha completa não vai para o navegador.
  const players: Player[] = members.map((m) => {
    const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string; avatar_url: string | null } | null;
    const sheet = buildSheet(skills, selfRes.data, statsRes.data ?? [], m.user_id);
    return {
      user_id: m.user_id,
      role: m.role,
      position: m.position,
      number: m.number,
      slot: m.slot,
      name: prof?.name ?? '?',
      avatar_url: prof?.avatar_url ?? null,
      overall: sheet.shown,
      source: sheet.source,
    };
  });

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" href="/admin">
                Voltar ao painel
              </Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent">Admin // Time</span>
              <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>
                {team.name}
              </h1>
            </div>
            <div className="row">
              <span className="tag tag-soft">{sport.label}</span>
              <span className="tag tag-soft num">{plural(players.length, 'jogador', 'jogadores')}</span>
              <span className="label muted" style={{ overflowWrap: 'anywhere' }}>{`Dono: ${team.owner_name}`}</span>
            </div>
          </div>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <h2 className="label accent">01 // Formação</h2>
            <TeamFormationEditor
              teamId={team.id}
              config={config}
              sportFormation={sport.formation}
              players={players}
              game={live ? { list, reserves: live.reserves } : undefined}
            />
          </div>
        </section>

        <GameSection
          teamId={team.id}
          game={game}
          list={list}
          past={past}
          players={players}
          config={config}
          now={localValue(new Date())}
        />

        <DrawSection
          teamId={team.id}
          teamName={team.name}
          players={players}
          sport={sport}
          config={config}
          saved={saved}
          game={live ? { id: live.game_id, startsAt: live.starts_at, list } : undefined}
        />
      </main>
      <BottomNav />
      {/* O time responde, e o dono abre ou cancela o jogo, enquanto o painel está aberto em outra aba ou no celular:
          vale também sem jogo aberto, ou o admin tentaria abrir um segundo jogo. */}
      <RefreshOnReturn />
    </div>
  );
}
