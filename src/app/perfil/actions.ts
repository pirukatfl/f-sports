'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AVATAR_FILE } from '@/lib/avatar-image';
import { cleanName } from '@/lib/profile';

export async function updateName(form: FormData) {
  const supabase = await createClient();
  // Server Actions são endpoints POST públicos: autentica aqui dentro.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/perfil');

  const name = cleanName(form.get('name'));
  if (!name) redirect('/perfil?erro=nome');

  // RLS "edita o próprio perfil" (id = auth.uid()) é a barreira real.
  const { error } = await supabase.from('profiles').update({ name }).eq('id', user.id);
  // 23514 = check_violation (regra de tamanho no banco).
  if (error) redirect(error.code === '23514' ? '/perfil?erro=nome' : '/perfil?erro=salvar');

  revalidatePath('/', 'layout');
  redirect('/perfil?ok=nome');
}

// A URL é montada aqui: o cliente nunca informa qual URL gravar (D-04).
export async function saveAvatar(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  const { publicUrl } = supabase.storage.from('avatars').getPublicUrl(`${user.id}/${AVATAR_FILE}`).data;
  // ?v= força o CDN e o navegador a buscar a foto nova no mesmo caminho.
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: `${publicUrl}?v=${Date.now()}` })
    .eq('id', user.id);
  if (error) return { ok: false };

  revalidatePath('/', 'layout');
  return { ok: true };
}

// Remove o arquivo e depois zera a coluna. Nunca volta para a foto do Google.
// Se a coluna falhar, a URL antiga dá 404 e o Avatar cai para as iniciais.
export async function removeAvatar(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  // Remover um arquivo que não existe (só tinha foto do Google) não é erro.
  const { error: storageError } = await supabase.storage.from('avatars').remove([`${user.id}/${AVATAR_FILE}`]);
  if (storageError) return { ok: false };

  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', user.id);
  if (error) return { ok: false };

  revalidatePath('/', 'layout');
  return { ok: true };
}
