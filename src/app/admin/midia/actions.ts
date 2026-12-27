'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { emptyTrash } from '@/lib/media-write';

// Toda action começa com requireAdmin(); a barreira real são as funções do banco (is_admin()).
const BACK = '/admin/midia';
const num = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === 'string' && /^\d{1,7}$/.test(v) ? Number(v) : null;
};

export async function saveLimits(f: FormData) {
  const supabase = await requireAdmin();
  const [team, total, mb, seconds] = ['team', 'total', 'video', 'seconds'].map((k) => num(f, k));
  if (team === null || total === null || mb === null || seconds === null) redirect(`${BACK}?erro=dados`);
  const { error } = await supabase.rpc('admin_set_media_settings', {
    p_team_mb: team, p_total_mb: total, p_video_mb: mb, p_video_seconds: seconds,
  });
  if (error) redirect(`${BACK}?erro=${error.code === '22023' ? 'dados' : 'salvar'}`);
  revalidatePath(BACK);
  redirect(`${BACK}?ok=salvo`);
}

export async function cleanTrash() {
  const supabase = await requireAdmin();
  await emptyTrash(supabase, 10);
  revalidatePath(BACK);
  redirect(`${BACK}?ok=limpo`);
}

/** Liberar o Instagram para todos os times (só depois da aprovação da Meta). */
export async function setInstagramOpen(f: FormData) {
  const supabase = await requireAdmin();
  const { error } = await supabase.rpc('admin_set_instagram_open', { p_open: f.get('open') === 'on' });
  if (error) redirect(`${BACK}?erro=salvar`);
  revalidatePath(BACK);
  redirect(`${BACK}?ok=instagram`);
}
