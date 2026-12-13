import type { Metadata } from 'next';
import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { formationText, parseFormation } from '@/lib/formation';
import { TEAM_LIST_LIMIT, plural, sportSummary, teamsCutMsg, teamsLabel } from '@/lib/sports';
import { NewSportForm } from './NewSportForm';

export const metadata: Metadata = { title: 'Admin · Esportes' };

type SportRow = {
  key: string;
  label: string;
  sort: number;
  active: boolean;
  formation: string;
  has_goalkeeper: boolean;
  starters: number;
};
/** formation null = o time segue a do esporte. */
type TeamRow = { sport: string; team_id: string; name: string; members: number; created_at: string; formation: string | null };

const pad = (n: number) => String(n).padStart(2, '0');

export default async function AdminPage() {
  const supabase = await requireAdmin();

  const [sportsRes, positionsRes, skillsRes, countsRes, teamsRes] = await Promise.all([
    supabase
      .from('sports')
      .select('key, label, sort, active, formation, has_goalkeeper, starters')
      .order('sort')
      .order('label'),
    supabase.from('positions').select('sport').eq('active', true),
    supabase.from('skills').select('sport').eq('active', true),
    // Contagens de todos os times: a RLS só mostraria os times do admin (RESEARCH Pitfall 4).
    supabase.rpc('sport_team_counts'),
    // Limite explícito: sem ele o max-rows do PostgREST corta em silêncio (IN-08).
    supabase.rpc('teams_by_sport').limit(TEAM_LIST_LIMIT),
  ]);
  if (sportsRes.error || positionsRes.error || skillsRes.error || countsRes.error || teamsRes.error) {
    throw new Error('admin: leitura falhou');
  }

  const sports: SportRow[] = sportsRes.data ?? [];
  const positions: { sport: string }[] = positionsRes.data ?? [];
  const skills: { sport: string }[] = skillsRes.data ?? [];
  const counts: { sport: string; teams: number }[] = countsRes.data ?? [];
  const teams: TeamRow[] = teamsRes.data ?? [];

  const countOf = (rows: { sport: string }[], key: string) => rows.filter((r) => r.sport === key).length;
  const teamCount = (key: string) => Number(counts.find((c) => c.sport === key)?.teams ?? 0);
  const groups = sports
    .map((s) => ({ key: s.key, label: s.label, formation: s.formation, teams: teams.filter((t) => t.sport === s.key) }))
    .filter((g) => g.teams.length > 0);
  // Totais vêm das contagens (todas as linhas); a lista pode ter sido cortada em TEAM_LIST_LIMIT.
  const totalTeams = counts.reduce((sum, c) => sum + Number(c.teams), 0);
  const cutMsg = teamsCutMsg(teams.length, totalTeams);

  return (
    <div className="frame">
      <TopBar />
      <main className="workspace w-8-4">
        <div className="main">
          <section className="section strong tinted roomy">
            <div className="stack-xs">
              <span className="label accent">Admin // Esportes ({pad(sports.length)})</span>
              <h1 className="headline">Esportes</h1>
            </div>
          </section>

          <section className="section roomy">
            {sports.length > 0 ? (
              <ul className="list">
                {sports.map((s) => {
                  const lines = parseFormation(s.formation) ?? [];
                  const n = teamCount(s.key);
                  const state = s.active ? 'ativo' : 'desativado';
                  return (
                    <li key={s.key}>
                      <Link
                        href={`/admin/esportes/${s.key}`}
                        style={{ minHeight: 44 }}
                        aria-label={`${s.label}, ${state}, ${plural(s.starters, 'titular', 'titulares')}, ${plural(n, 'time', 'times')}`}
                      >
                        <div className="stack-xs" style={{ minWidth: 0 }}>
                          <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{s.label}</span>
                          <span className="muted num">
                            {sportSummary(
                              s.starters,
                              formationText(lines, s.has_goalkeeper),
                              countOf(positions, s.key),
                              countOf(skills, s.key),
                            )}
                          </span>
                        </div>
                        <div className="row" style={{ gap: 8 }}>
                          {s.active ? (
                            <span className="tag tag-dark">Ativo</span>
                          ) : (
                            <span className="tag tag-outline">Desativado</span>
                          )}
                          <span className="label muted num">{teamsLabel(n)}</span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="stack-xs">
                <p>
                  <strong style={{ fontWeight: 500 }}>Nenhum esporte ainda</strong>
                </p>
                <p className="muted">Cadastre o primeiro esporte no formulário &quot;Novo esporte&quot;.</p>
              </div>
            )}
          </section>

          {/* Links para a página do painel: em /times/{id} a RLS daria 404 nos times em que o admin não está. */}
          <section className="section roomy">
            <div className="stack">
              <h2 className="label accent">Times por esporte ({pad(totalTeams)})</h2>
              {cutMsg && <p className="muted">{cutMsg}</p>}
              {groups.length > 0 ? (
                groups.map((g) => (
                  <div className="stack-xs" key={g.key}>
                    <span className="label muted">{`${g.label} · ${plural(teamCount(g.key), 'time', 'times')}`}</span>
                    <ul className="list">
                      {g.teams.map((t) => {
                        const players = plural(Number(t.members), 'jogador', 'jogadores');
                        const formation = t.formation ?? g.formation;
                        return (
                          <li key={t.team_id}>
                            <Link
                              href={`/admin/times/${t.team_id}`}
                              style={{ minHeight: 44 }}
                              aria-label={`${t.name}, ${players}, formação ${formation}`}
                            >
                              <span style={{ fontWeight: 500, overflowWrap: 'anywhere', minWidth: 0 }}>{t.name}</span>
                              <span className="row" style={{ flexWrap: 'nowrap', whiteSpace: 'nowrap' }}>
                                <span className="muted num">{players}</span>
                                <span className="label muted num">{formation}</span>
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              ) : (
                <p className="muted">Nenhum time ainda.</p>
              )}
            </div>
          </section>
        </div>

        <aside className="rail">
          <NewSportForm />
        </aside>
      </main>
      <BottomNav />
    </div>
  );
}
