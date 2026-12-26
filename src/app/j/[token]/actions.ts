'use server';

import { randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { guestErrorCode, guestName } from '@/lib/guests';
import { GUEST_COOKIE } from '@/lib/guest-cookie';
import { createClient } from '@/lib/supabase/server';

const page = (token: string, code?: string): never => redirect(`/j/${encodeURIComponent(token)}${code ? `?erro=${code}` : ''}`);

export async function joinAsGuest(token: string, form: FormData) {
  const name = guestName(form.get('name'));
  if (!name) page(token, 'nome');
  const answer = form.get('answer') === 'goal' ? 'goal' : 'line';
  const store = await cookies();
  // O segredo é o que deixa este aparelho desistir depois (D-06). Um só por aparelho; no banco fica o hash.
  const secret = store.get(GUEST_COOKIE)?.value ?? randomBytes(32).toString('base64url');
  const db = await createClient();
  const { error } = await db.rpc('guest_join', { p_token: token, p_name: name, p_answer: answer, p_secret: secret });
  if (error) page(token, guestErrorCode(error.code));
  store.set(GUEST_COOKIE, secret, {
    path: '/j',
    maxAge: 30 * 86_400,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  });
  page(token);
}

export async function leaveAsGuest(token: string, guestId: string) {
  const secret = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!secret) page(token, 'erro');
  const db = await createClient();
  const { error } = await db.rpc('guest_leave', { p_token: token, p_guest: guestId, p_secret: secret });
  // P0002 aqui = já tinha saído (outra aba): a página mostra a situação de agora.
  if (error && error.code !== 'P0002') page(token, guestErrorCode(error.code));
  page(token);
}
