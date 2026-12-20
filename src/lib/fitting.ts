import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Habilidades que valem para cada jogador de um time: habilidade de goleiro (e de líbero) só para quem
 * tem essa posição como principal; as de linha valem para todos. A regra é do banco (`skill_fits`),
 * aqui só a leitura. Mapa user_id -> chaves das habilidades.
 */
export async function teamFitting(
  supabase: SupabaseClient,
  teamId: string,
): Promise<{ fitting: Map<string, Set<string>> | null; code?: string }> {
  const { data, error } = await supabase.rpc('team_fitting_skills', { p_team: teamId });
  if (error) return { fitting: null, code: error.code };
  const fitting = new Map<string, Set<string>>();
  for (const r of (data ?? []) as { user_id: string; skill: string }[]) {
    const set = fitting.get(r.user_id) ?? new Set<string>();
    set.add(r.skill);
    fitting.set(r.user_id, set);
  }
  return { fitting };
}

/** Habilidades que valem para a própria pessoa nos times dela de um esporte (a união dos times). */
export async function selfFitting(
  supabase: SupabaseClient,
  userId: string,
  teamIds: string[],
): Promise<{ keys: Set<string> | null; code?: string }> {
  const keys = new Set<string>();
  for (const id of teamIds) {
    const { fitting, code } = await teamFitting(supabase, id);
    if (!fitting) return { keys: null, code };
    for (const k of fitting.get(userId) ?? []) keys.add(k);
  }
  return { keys };
}
