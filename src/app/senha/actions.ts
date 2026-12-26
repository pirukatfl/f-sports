'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { isBlockedNow } from '@/lib/blocked';
import { newPasswordCode, resetCode } from '@/lib/login';
import { RECOVERY_COOKIE } from '@/lib/password';
import { createClient, getUser } from '@/lib/supabase/server';

/** Pede o e-mail de senha nova. A resposta não diz se a conta existe (D-08); o e-mail nunca vai para o endereço. */
export async function requestPassword(form: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(String(form.get('email')));
  redirect(`/senha?${resetCode(error?.code)}`);
}

export async function changePassword(form: FormData) {
  const [user, supabase, store] = await Promise.all([getUser(), createClient(), cookies()]);
  if (!user || store.get(RECOVERY_COOKIE)?.value !== user.id) redirect('/senha?erro=link-senha');
  if (await isBlockedNow(supabase)) redirect('/bloqueado');
  const password = String(form.get('password'));
  if (password.length < 6) redirect('/senha/nova?erro=senha');
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect(`/senha/nova?erro=${newPasswordCode(error.code)}`);
  // O cookie foi criado com path /senha: apagar tem de repetir o caminho.
  store.set(RECOVERY_COOKIE, '', { path: '/senha', maxAge: 0 });
  redirect('/senha/nova?ok=trocada');
}
