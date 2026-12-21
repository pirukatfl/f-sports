'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { cleanClubName, isClubKey, isPattern, isState, parseColors, parseCrest } from '@/lib/clubs';

// Toda action começa com requireAdmin(); a barreira real é a RLS "admin cuida dos clubes".
const BACK = '/admin/clubes';
const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === 'string' ? v : '';
};

function parseClub(f: FormData) {
  const name = cleanClubName(str(f, 'name'));
  const colors = parseColors([str(f, 'c1'), str(f, 'c2'), str(f, 'c3')]);
  const pattern = str(f, 'pattern');
  const state = str(f, 'state').trim().toUpperCase();
  const city = str(f, 'city').trim().slice(0, 60);
  const crest_url = parseCrest(str(f, 'crest'));
  if (!name || !colors || !isPattern(pattern) || !isState(state) || crest_url === undefined) return null;
  return { name, colors, pattern, state, city, crest_url, active: f.get('active') === 'on' };
}

export async function createClub(f: FormData) {
  const supabase = await requireAdmin();
  const key = str(f, 'key').trim();
  const data = parseClub(f);
  if (!isClubKey(key) || !data) redirect(`${BACK}?erro=dados`);
  const { error } = await supabase.from('clubs').insert({ key, ...data });
  if (error) redirect(`${BACK}?erro=${error.code === '23505' ? 'duplicado' : 'salvar'}`);
  revalidatePath('/', 'layout');
  redirect(`${BACK}?ok=criado`);
}

export async function updateClub(f: FormData) {
  const supabase = await requireAdmin();
  const key = str(f, 'key');
  const data = parseClub(f);
  if (!isClubKey(key) || !data) redirect(`${BACK}?erro=dados`);
  const { error } = await supabase.from('clubs').update(data).eq('key', key);
  if (error) redirect(`${BACK}?erro=salvar`);
  revalidatePath('/', 'layout');
  redirect(`${BACK}?ok=salvo`);
}

export async function deleteClub(f: FormData) {
  const supabase = await requireAdmin();
  const key = str(f, 'key');
  if (!isClubKey(key)) redirect(`${BACK}?erro=dados`);
  const { error } = await supabase.from('clubs').delete().eq('key', key);
  if (error) redirect(`${BACK}?erro=salvar`);
  revalidatePath('/', 'layout');
  redirect(`${BACK}?ok=removido`);
}
