'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { signInCode, signUpCode } from '@/lib/login';

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const safeNext = (v: FormDataEntryValue | null) => {
  const s = typeof v === 'string' ? v : '';
  return s.startsWith('/') && !s.startsWith('//') ? s : '/';
};
const back = (query: string, next: string): never => redirect(`/login?${query}&next=${encodeURIComponent(next)}`);

export async function signIn(form: FormData) {
  const next = safeNext(form.get('next'));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email')),
    password: String(form.get('password')),
  });
  if (error) back(`erro=${signInCode(error.code)}`, next);
  redirect(next);
}

export async function signUp(form: FormData) {
  const next = safeNext(form.get('next'));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: String(form.get('email')),
    password: String(form.get('password')),
    options: {
      data: { full_name: String(form.get('name') ?? '') },
      emailRedirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) back(`erro=${signUpCode(error.code)}&modo=cadastro`, next);
  if (!data.session) back('ok=confirme-email', next);
  redirect(next);
}

export async function signInWithGoogle(form: FormData) {
  const next = safeNext(form.get('next'));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) back('erro=google', next);
  redirect(data.url!);
}
