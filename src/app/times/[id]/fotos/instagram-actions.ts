'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { BLOCKED_PATH, isBlockedNow } from '@/lib/blocked';
import { connectText, instagramEnabled, publishError, type InstagramResult } from '@/lib/instagram';
import { callInstagram, createPost, disconnect, finishFit, retryPost, startFit } from '@/lib/instagram-write';
import { isUuid } from '@/lib/lineup';
import { createClient } from '@/lib/supabase/server';

// Server Actions são endpoints públicos: cada uma confere o login e a chave do recurso; quem pode é do banco.
async function signedIn() {
  if (!instagramEnabled()) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user && (await isBlockedNow(supabase))) redirect(BLOCKED_PATH);
  return user && supabase;
}

const refresh = (teamId: string) => { if (isUuid(teamId)) revalidatePath(`/times/${teamId}/fotos`); };
const DENIED = { ok: false, msg: publishError('42501') } as const;

export async function connectInstagram(teamId: string): Promise<{ ok: true; url: string } | { ok: false; msg: string }> {
  const db = await signedIn();
  if (!db || !isUuid(teamId)) return { ok: false, msg: connectText('permissao') };
  const reply = await callInstagram(db, { action: 'start', teamId });
  return reply.ok && reply.url?.startsWith('https://www.facebook.com/') ? { ok: true, url: reply.url } : { ok: false, msg: connectText(reply.key) };
}

export async function finishInstagram(code: string, state: string): Promise<{ ok: true; teamId: string } | { ok: false; msg: string }> {
  const db = await signedIn();
  if (!db || typeof code !== 'string' || typeof state !== 'string' || code.length > 2000 || state.length > 200) {
    return { ok: false, msg: connectText('expirou') };
  }
  const reply = await callInstagram(db, { action: 'finish', code, state });
  if (!reply.ok || !reply.teamId || !isUuid(reply.teamId)) return { ok: false, msg: connectText(reply.key) };
  refresh(reply.teamId);
  return { ok: true, teamId: reply.teamId };
}

export async function disconnectInstagram(teamId: string): Promise<InstagramResult> {
  const db = await signedIn();
  if (!db || !isUuid(teamId)) return DENIED;
  const result = await disconnect(db, teamId);
  refresh(teamId);
  return result;
}

export async function startInstagramFit(mediaId: string) {
  const db = await signedIn();
  return db && isUuid(mediaId) ? startFit(db, mediaId) : DENIED;
}

export async function finishInstagramFit(mediaId: string): Promise<InstagramResult> {
  const db = await signedIn();
  return db && isUuid(mediaId) ? finishFit(db, mediaId) : DENIED;
}

export async function publishInstagram(teamId: string, media: string[], caption: string, consent: boolean): Promise<InstagramResult> {
  const db = await signedIn();
  if (!db || !isUuid(teamId)) return DENIED;
  if (!Array.isArray(media) || media.length > 10 || !media.every((m) => typeof m === 'string' && isUuid(m)) || typeof caption !== 'string') {
    return { ok: false, msg: publishError('22023') };
  }
  const result = await createPost(db, teamId, media, caption, consent === true);
  refresh(teamId);
  return result;
}

export async function retryInstagram(teamId: string, postId: string): Promise<InstagramResult> {
  const db = await signedIn();
  if (!db || !isUuid(postId)) return DENIED;
  const result = await retryPost(db, postId);
  refresh(teamId);
  return result;
}

/** Um passo, enquanto a tela está aberta. */
export async function advanceInstagram(teamId: string, postId: string): Promise<void> {
  const db = await signedIn();
  if (!db || !isUuid(postId)) return;
  await callInstagram(db, { action: 'advance', postId });
  refresh(teamId);
}
