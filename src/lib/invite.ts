import { headers } from 'next/headers';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

/** Endereço público do app, para os links que saem dele. */
export async function siteUrl(): Promise<string> {
  return process.env.NEXT_PUBLIC_SITE_URL ?? `https://${(await headers()).get('host')}`;
}

export async function inviteUrl(token: string): Promise<string> {
  return `${await siteUrl()}/convite/${token}`;
}

/** Convite do time que ainda vale por mais de um dia, para não criar um a cada toque. null = não há (ou não deu para ler). */
export async function currentInvite(db: Db, teamId: string): Promise<string | null> {
  const { data } = await db
    .from('team_invites')
    .select('token')
    .eq('team_id', teamId)
    .gt('expires_at', new Date(Date.now() + 86_400_000).toISOString())
    .order('expires_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? inviteUrl(data.token as string) : null;
}
