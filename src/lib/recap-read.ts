import { BADGES } from './badges';
import { localValue } from './game';
import { MIN_GAMES, mineItems, season, teamItems, type MineRow, type Season, type TeamRow } from './recap';
import type { createClient } from './supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * A retrospectiva de um time, para quem é do elenco (o banco confere). Null = fora de época, menos de 8 jogos, time que
 * não é seu ou banco sem a migration 20270120.
 */
export async function readRecap(supabase: Client, teamId: string) {
  const team = await supabase.from('teams').select('name, created_at').eq('id', teamId).maybeSingle();
  if (team.error || !team.data) return null;
  const when: Season | null = season(localValue(new Date()), team.data.created_at);
  if (!when) return null;
  const args = { p_team: teamId, p_from: when.from, p_to: when.to };
  const [all, mine] = await Promise.all([
    supabase.rpc('team_recap', args).maybeSingle(),
    supabase.rpc('season_recap', args).maybeSingle(),
  ]);
  const totals = all.data as TeamRow | null;
  if (all.error || !totals || totals.games < MIN_GAMES) return null;
  return {
    name: team.data.name as string,
    season: when,
    items: { time: teamItems(totals), eu: mine.error || !mine.data ? [] : mineItems(mine.data as MineRow, BADGES) },
  };
}
