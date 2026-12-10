'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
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
