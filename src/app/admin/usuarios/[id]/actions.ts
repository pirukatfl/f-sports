'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { NAME_ERROR, accessBlocked, accessFreed, adminFail, nameSaved } from '@/lib/admin-text';
import { AVATAR_FILE } from '@/lib/avatar-image';
import { isUuid } from '@/lib/lineup';
import { cleanName } from '@/lib/profile';
import { isClubKey } from '@/lib/clubs';
import { readUser } from '../read';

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

export type AccessResult = { ok: boolean; msg: string };

/**
 * Bloqueia ou desbloqueia o acesso de uma pessoa (ADM-01, D-02). Quem decide é `set_user_blocked` no banco: só admin
 * (42501), nunca um admin (PT409) e a pessoa precisa existir (23503). Desbloquear quem não está bloqueado não é erro.
 * O texto do resultado leva o nome lido agora do servidor, nunca um que o navegador mande.
 */
export async function setBlocked(userId: string, blocked: boolean): Promise<AccessResult> {
  const supabase = await requireAdmin();
  if (!isUuid(userId) || typeof blocked !== 'boolean') return { ok: false, msg: adminFail('P0002', 'acesso') };

  const { error } = await supabase.rpc('set_user_blocked', { p_user: userId, p_blocked: blocked });
  if (error) return { ok: false, msg: adminFail(error.code, 'acesso') };

  // O bloqueio já valeu; se só a leitura do nome falhar, o texto não leva o nome.
  let name = 'A pessoa';
  try {
    name = (await readUser(supabase, userId))?.name ?? name;
  } catch {
    // mantém o texto genérico
  }

  revalidatePath('/admin/usuarios');
  revalidatePath(`/admin/usuarios/${userId}`);
  return { ok: true, msg: blocked ? accessBlocked(name) : accessFreed(name) };
}

/** Time do coração de qualquer pessoa (vazio tira a escolha). A RLS de admin em `profiles` é a barreira real. */
export async function setUserClub(userId: string, form: FormData): Promise<void> {
  const supabase = await requireAdmin();
  if (!isUuid(userId)) return;
  const raw = form.get('club');
  const club = raw === '' || raw === null ? null : isClubKey(raw) ? raw : undefined;
  if (club === undefined) return;
  const { error } = await supabase.from('profiles').update({ club_id: club }).eq('id', userId);
  if (error) throw new Error('admin: gravação falhou');
  revalidatePath('/', 'layout');
}
