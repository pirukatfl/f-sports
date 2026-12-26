// Leitura da artilharia (fase 15), igual para o elenco e para o admin. Só páginas que já autenticaram chamam.
import { periods, type ScorerRow } from './scorers';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/** Um extra da tela: falha (ou banco sem a migration 20270116) devolve null e a lista some. */
export async function readScorers(db: Db, teamId: string, now: string): Promise<{ month: ScorerRow[]; year: ScorerRow[] } | null> {
  const p = periods(now);
  const [month, year] = await Promise.all(
    [p.month, p.year].map((x) => db.rpc('team_scorers', { p_team: teamId, p_from: x.from, p_to: x.to })),
  );
  if (month.error || year.error) return null;
  return { month: (month.data ?? []) as ScorerRow[], year: (year.data ?? []) as ScorerRow[] };
}
