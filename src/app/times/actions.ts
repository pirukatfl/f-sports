'use server';

import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { isUuid } from '@/lib/lineup';
import { LAST_TEAM_COOKIE } from '@/lib/nav';
import { isSportKey } from '@/lib/ratings';
import { createClient } from '@/lib/supabase/server';

export async function createTeam(form: FormData) {
  const name = String(form.get('name') ?? '').trim();
  const sport = form.get('sport');
  // Só o formato da chave; a RLS ("cria time próprio") exige um esporte existente e ativo.
  if (typeof sport !== 'string' || !isSportKey(sport)) redirect('/times?erro=esporte');
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('teams')
    .insert({ name, sport })
    .select('id')
    .single();
  if (error) redirect(error.code === '42501' ? '/times?erro=esporte' : '/times?erro=criar');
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

/** O próprio usuário sai do time. Só apaga a linha dele (id vindo da sessão) e nunca a do dono. */
export async function leaveTeam(teamId: string): Promise<{ ok: false; error: string }> {
  const failure = { ok: false as const, error: 'Não foi possível sair do time. Tente de novo.' };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isUuid(teamId)) return failure;

  // Lê o nome antes: depois do delete a RLS esconde o time.
  const { data: team } = await supabase.from('teams').select('name').eq('id', teamId).maybeSingle();

  const { data, error } = await supabase
    .from('team_members')
    .delete()
    .eq('team_id', teamId)
    .eq('user_id', user.id)
    .neq('role', 'owner')
    .select('user_id');
  if (error || !data?.length) return failure;

  const store = await cookies();
  if (store.get(LAST_TEAM_COOKIE)?.value === teamId) store.delete(LAST_TEAM_COOKIE);

  revalidatePath('/', 'layout');
  redirect(`/times?ok=saiu&time=${encodeURIComponent(team?.name ?? '')}`);
}
