// O time do item "Campinho" do menu: o último aberto (cookie) se ainda for do usuário, senão o mais antigo. Servidor apenas.
import { cookies } from 'next/headers';
import { LAST_TEAM_COOKIE } from './nav';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/** O cookie só vale se for um id da lista (RLS); o href vem sempre do banco. */
export async function campinhoTeam(supabase: Db): Promise<{ id: string; name: string } | null> {
  const [store, { data: teams }] = await Promise.all([cookies(), supabase.from('teams').select('id, name').order('created_at')]);
  const saved = store.get(LAST_TEAM_COOKIE)?.value;
  return teams?.find((t) => t.id === saved) ?? teams?.[0] ?? null;
}
