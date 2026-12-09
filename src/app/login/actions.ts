'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const safeNext = (v: FormDataEntryValue | null) => {
  const s = typeof v === 'string' ? v : '';
  return s.startsWith('/') && !s.startsWith('//') ? s : '/times';
};
const fail = (msg: string, next: string): never =>
  redirect(`/login?erro=${encodeURIComponent(msg)}&next=${encodeURIComponent(next)}`);

export async function signIn(form: FormData) {
  const next = safeNext(form.get('next'));
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get('email')),
    password: String(form.get('password')),
  });
  if (error) fail('Email ou senha inválidos', next);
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
  if (error) fail(error.message, next);
  if (!data.session) fail('Confira seu email para confirmar o cadastro', next);
  redirect(next);
}

export async function signInWithGoogle(form: FormData) {
  const next = safeNext(form.get('next'));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${site()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) fail('Não foi possível entrar com Google', next);
  redirect(data.url!);
}
