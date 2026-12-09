'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function createTeam(form: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('teams')
    .insert({ name: String(form.get('name')).trim() })
    .select('id')
    .single();
  if (error) redirect(`/times?erro=${encodeURIComponent('Não foi possível criar o time')}`);
  redirect(`/times/${data.id}`);
}

export async function createInvite(teamId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('team_invites')
    .insert({ team_id: teamId })
    .select('token')
    .single();
  if (error) throw new Error('Não foi possível gerar o convite');
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? `https://${(await headers()).get('host')}`;
  redirect(`/times/${teamId}?convite=${encodeURIComponent(`${base}/convite/${data.token}`)}`);
}
