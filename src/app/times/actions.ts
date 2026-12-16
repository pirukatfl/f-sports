'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { BLOCKED_PATH, isBlockedNow } from '@/lib/blocked';
import { currentInvite, inviteUrl } from '@/lib/invite';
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
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);
  const { data, error } = await supabase
    .from('teams')
    .insert({ name, sport })
    .select('id')
    .single();
  if (error) redirect(error.code === '42501' ? '/times?erro=esporte' : '/times?erro=criar');
  redirect(`/times/${data.id}`);
}

/** Link de convite do time: reaproveita o que ainda vale ou cria um. Quem pode é decidido pela RLS. */
export async function getInvite(teamId: string): Promise<{ ok: true; url: string } | { ok: false }> {
  if (!isUuid(teamId)) return { ok: false };
  const supabase = await createClient();
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);
  const existing = await currentInvite(supabase, teamId);
  if (existing) return { ok: true, url: existing };
  const { data, error } = await supabase.from('team_invites').insert({ team_id: teamId }).select('token').single();
  if (error) return { ok: false };
  return { ok: true, url: await inviteUrl(data.token as string) };
}

/** O próprio usuário sai do time. Só apaga a linha dele (id vindo da sessão) e nunca a do dono. */
export async function leaveTeam(teamId: string): Promise<{ ok: false; error: string }> {
  const failure = { ok: false as const, error: 'Não foi possível sair do time. Tente de novo.' };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !isUuid(teamId)) return failure;
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);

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
