'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { cleanClassicName, isScope } from '@/lib/classics';
import { isClubKey, isState } from '@/lib/clubs';
import { isUuid } from '@/lib/lineup';

// Toda action começa com requireAdmin(); a barreira real é a RLS "admin cuida dos clássicos".
const BACK = '/admin/classicos';
const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === 'string' ? v : '';
};

function parse(f: FormData) {
  const name = cleanClassicName(str(f, 'name'));
  const club_a = str(f, 'club_a');
  const club_b = str(f, 'club_b');
  const state = str(f, 'state').trim().toUpperCase();
  const scope = str(f, 'scope');
  if (!name || !isClubKey(club_a) || !isClubKey(club_b) || club_a === club_b || !isState(state) || !isScope(scope)) return null;
  return { name, club_a, club_b, state, scope };
}

export async function createClassic(f: FormData) {
  const supabase = await requireAdmin();
  const data = parse(f);
  if (!data) redirect(`${BACK}?erro=dados`);
  const { error } = await supabase.from('classics').insert(data);
  if (error) redirect(`${BACK}?erro=salvar`);
  revalidatePath('/', 'layout');
  redirect(`${BACK}?ok=criado`);
}

export async function updateClassic(f: FormData) {
  const supabase = await requireAdmin();
  const id = str(f, 'id');
  const data = parse(f);
  if (!isUuid(id) || !data) redirect(`${BACK}?erro=dados`);
  const { error } = await supabase.from('classics').update(data).eq('id', id);
  if (error) redirect(`${BACK}?erro=salvar`);
  revalidatePath('/', 'layout');
  redirect(`${BACK}?ok=salvo`);
}

export async function deleteClassic(f: FormData) {
  const supabase = await requireAdmin();
  const id = str(f, 'id');
  if (!isUuid(id)) redirect(`${BACK}?erro=dados`);
  const { error } = await supabase.from('classics').delete().eq('id', id);
  if (error) redirect(`${BACK}?erro=salvar`);
  revalidatePath('/', 'layout');
  redirect(`${BACK}?ok=removido`);
}
