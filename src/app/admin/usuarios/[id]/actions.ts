'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { NAME_ERROR, adminFail, nameSaved } from '@/lib/admin-text';
import { AVATAR_FILE } from '@/lib/avatar-image';
import { isUuid } from '@/lib/lineup';
import { cleanName } from '@/lib/profile';

export type RenameResult = { ok: boolean; msg: string };

// Toda action exportada começa com requireAdmin(): Server Actions são endpoints POST públicos. A barreira real é
// a RLS de admin em `profiles` (só name e avatar_url) e no bucket `avatars`.

/** Nome de exibição de qualquer pessoa (ADM-01, D-08). Texto fixo em pt-BR, nunca o do banco. */
export async function renameUser(userId: string, form: FormData): Promise<RenameResult> {
  const supabase = await requireAdmin();
  if (!isUuid(userId)) return { ok: false, msg: adminFail('P0002', 'usuario') };

  const name = cleanName(form.get('name'));
  if (!name) return { ok: false, msg: NAME_ERROR };

  const { data, error } = await supabase.from('profiles').update({ name }).eq('id', userId).select('id');
  if (error) return { ok: false, msg: adminFail(error.code, 'usuario') };
  // Nenhuma linha: a pessoa não existe mais (a RLS esconderia o resto).
  if (!data || data.length === 0) return { ok: false, msg: adminFail('P0002', 'usuario') };

  // O nome aparece em todo elenco.
  revalidatePath('/', 'layout');
  return { ok: true, msg: nameSaved(name) };
}

// O endereço da foto é montado aqui: o navegador nunca informa qual endereço gravar (T-04.3-25).
// A sessão é a do próprio admin; a policy "admin cuida das fotos" libera a pasta de qualquer pessoa.
export async function saveUserPhoto(userId: string): Promise<{ ok: boolean }> {
  const supabase = await requireAdmin();
  if (!isUuid(userId)) return { ok: false };

  const { publicUrl } = supabase.storage.from('avatars').getPublicUrl(`${userId}/${AVATAR_FILE}`).data;
  // ?v= força o CDN e o navegador a buscar a foto nova no mesmo caminho.
  const { data, error } = await supabase
    .from('profiles')
    .update({ avatar_url: `${publicUrl}?v=${Date.now()}` })
    .eq('id', userId)
    .select('id');
  if (error || !data || data.length === 0) return { ok: false };

  revalidatePath('/', 'layout');
  return { ok: true };
}

// Apaga o arquivo e depois zera a coluna. Nunca volta para a foto do Google. Se a coluna falhar, o endereço antigo
// dá 404 e o Avatar cai para as iniciais.
export async function removeUserPhoto(userId: string): Promise<{ ok: boolean }> {
  const supabase = await requireAdmin();
  if (!isUuid(userId)) return { ok: false };

  // Remover um arquivo que não existe (só tinha foto do Google) não é erro.
  const { error: storageError } = await supabase.storage.from('avatars').remove([`${userId}/${AVATAR_FILE}`]);
  if (storageError) return { ok: false };

  const { data, error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', userId).select('id');
  if (error || !data || data.length === 0) return { ok: false };

  revalidatePath('/', 'layout');
  return { ok: true };
}
