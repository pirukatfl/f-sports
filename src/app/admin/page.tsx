import type { Metadata } from 'next';
import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { FORMATION_COPY, formationText, parseFormation } from '@/lib/formation';
import { adminErro, plural, sportSummary, teamsLabel } from '@/lib/sports';
import { createSport } from './actions';

export const metadata: Metadata = { title: 'Admin · Esportes' };

type Props = { searchParams: Promise<{ erro?: string | string[] }> };

type SportRow = {
  key: string;
  label: string;
  sort: number;
  active: boolean;
  formation: string;
  has_goalkeeper: boolean;
  starters: number;
};
type TeamRow = { sport: string; team_id: string; name: string; members: number; created_at: string };

/** Só códigos fixos viram texto: formacao-{issue} pela copy da formação, o resto pelo mapa do admin. */
function erroText(code: unknown): string | null {
  if (typeof code !== 'string') return null;
  if (code.startsWith('formacao-')) return FORMATION_COPY.get(code.slice('formacao-'.length)) ?? null;
  return adminErro(code);
}

const pad = (n: number) => String(n).padStart(2, '0');

export default async function AdminPage({ searchParams }: Props) {
  const supabase = await requireAdmin();
  const { erro } = await searchParams;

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
    supabase.rpc('teams_by_sport'),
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
    .map((s) => ({ key: s.key, label: s.label, teams: teams.filter((t) => t.sport === s.key) }))
    .filter((g) => g.teams.length > 0);
  const erroMsg = erroText(erro);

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

          {/* Só leitura: o admin não é membro dos outros times, então /times/{id} daria 404 pela RLS. */}
          <section className="section roomy">
            <div className="stack">
              <h2 className="label accent">Times por esporte ({pad(teams.length)})</h2>
              {groups.length > 0 ? (
                groups.map((g) => (
                  <div className="stack-xs" key={g.key}>
                    <span className="label muted">{`${g.label} · ${plural(g.teams.length, 'time', 'times')}`}</span>
                    <ul className="list">
                      {g.teams.map((t) => (
                        <li key={t.team_id}>
                          <div className="item">
                            <span style={{ fontWeight: 500, overflowWrap: 'anywhere', minWidth: 0 }}>{t.name}</span>
                            <span className="muted num">{plural(Number(t.members), 'jogador', 'jogadores')}</span>
                          </div>
                        </li>
                      ))}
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
          <form action={createSport} className="card strong" style={{ gap: 'var(--gm)' }}>
            <div className="stack-xs">
              <span className="label accent">Novo esporte</span>
              <h2 className="headline-md">Cadastrar esporte</h2>
            </div>
            <label className="field">
              <span>Nome</span>
              <input className="input" name="label" minLength={2} maxLength={40} required placeholder="Ex: Futebol society" />
            </label>
            <div className="stack-xs">
              <label className="field">
                <span>Formação</span>
                <input
                  className="input"
                  name="formation"
                  inputMode="text"
                  autoComplete="off"
                  required
                  placeholder="Ex: 2-3-1"
                />
              </label>
              <p className="muted">Só os jogadores de linha, de trás para a frente, separados por hífen. Ex.: 1-2-1, 4-4-2.</p>
            </div>
            <label className="check">
              <input type="checkbox" name="goalkeeper" defaultChecked />
              <span>Tem goleiro</span>
            </label>
            {erroMsg && (
              <p className="alert" role="alert">
                {erroMsg}
              </p>
            )}
            <SubmitButton className="btn btn-accent btn-block" pendingText="Criando…">
              Criar esporte
            </SubmitButton>
          </form>
        </aside>
      </main>
      <BottomNav />
    </div>
  );
}
