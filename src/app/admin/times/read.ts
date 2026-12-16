// Leitura da lista de times do painel (04.3-07). Módulo de servidor comum, sem a diretiva de Server Actions: só a
// página e a action de busca, que já passaram por requireAdmin(), chamam readTeams().
// Nunca lê `teams`: a RLS dela só mostra os times de quem está logado. A lista vem de teams_by_sport(), que confere
// is_admin() no banco.
import { plainText } from '@/lib/admin-text';
import { TEAM_LIST_LIMIT, teamsCutMsg } from '@/lib/sports';
import type { requireAdmin } from '@/lib/admin';

type Db = Awaited<ReturnType<typeof requireAdmin>>;

export type TeamCard = { id: string; name: string; owner: string | null; players: number; formation: string };
export type TeamList = {
  groups: { key: string; label: string; teams: TeamCard[] }[];
  /** Times na lista (os que passaram pelo filtro). */
  found: number;
  /** Todos os times do app, pelas contagens por esporte. */
  total: number;
  /** Aviso da lista cortada em TEAM_LIST_LIMIT; null quando a lista traz todos. */
  cut: string | null;
};

type SportRow = { key: string; label: string; formation: string };
type SportTeamRow = { sport: string; team_id: string; name: string; members: number; formation: string | null };

const OWNER_CHUNK = 100;

function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * Todos os times, agrupados por esporte, com o dono. `q` vazio = todos; senão só os que têm `q` no nome do time ou
 * no nome do dono, sem diferenciar maiúscula nem acento. Lança erro quando uma leitura falha: uma lista vazia por
 * falha faria o admin achar que não há times.
 */
export async function readTeams(db: Db, q: string): Promise<TeamList> {
  const [sportsRes, countsRes, teamsRes] = await Promise.all([
    db.from('sports').select('key, label, formation').order('sort').order('label'),
    // Contagens de todos os times: a RLS só mostraria os times do admin.
    db.rpc('sport_team_counts'),
    // Limite explícito: sem ele o max-rows do PostgREST corta em silêncio.
    db.rpc('teams_by_sport').limit(TEAM_LIST_LIMIT),
  ]);
  if (sportsRes.error || countsRes.error || teamsRes.error) throw new Error('admin: leitura falhou');

  const sports: SportRow[] = sportsRes.data ?? [];
  const counts: { teams: number }[] = countsRes.data ?? [];
  const teams: SportTeamRow[] = teamsRes.data ?? [];

  // Os donos só dos times que entram na lista: dois cortes soltos (times e donos) não casariam além do limite. Em
  // pedaços, para o endereço de cada chamada não ficar grande.
  const ownerReads = await Promise.all(
    chunks(teams.map((t) => t.team_id), OWNER_CHUNK).map((ids) =>
      db
        .from('team_members')
        .select('team_id, profiles!team_members_user_id_fkey(name)')
        .eq('role', 'owner')
        .in('team_id', ids),
    ),
  );
  if (ownerReads.some((r) => r.error)) throw new Error('admin: leitura falhou');
  const owners = new Map<string, string>();
  for (const read of ownerReads) {
    for (const m of read.data ?? []) {
      const prof = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as { name: string } | null;
      if (prof?.name) owners.set(m.team_id, prof.name);
    }
  }

  const needle = plainText(q);
  const groups = sports
    .map((s) => ({
      key: s.key,
      label: s.label,
      teams: teams
        .filter((t) => t.sport === s.key)
        .map((t): TeamCard => ({
          id: t.team_id,
          name: t.name,
          owner: owners.get(t.team_id) ?? null,
          players: Number(t.members),
          formation: t.formation ?? s.formation,
        }))
        .filter((t) => needle === '' || plainText(t.name).includes(needle) || plainText(t.owner ?? '').includes(needle)),
    }))
    .filter((g) => g.teams.length > 0);

  const total = counts.reduce((sum, c) => sum + Number(c.teams), 0);
  return {
    groups,
    found: groups.reduce((sum, g) => sum + g.teams.length, 0),
    total,
    cut: teamsCutMsg(teams.length, total),
  };
}
