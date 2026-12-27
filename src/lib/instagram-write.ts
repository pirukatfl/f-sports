// Leituras e chamadas do Instagram, iguais para o time e para o admin (fase 11). Módulo de servidor sem a diretiva de
// Server Actions: só páginas e actions que já autenticaram chamam. Quem pode o quê é do banco (20270108) e da
// Edge Function `instagram`.
import { publishError, type InstagramPost, type InstagramResult } from './instagram';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

export type InstagramData = {
  status: 'off' | 'active' | 'expired';
  username: string | null;
  allowed: boolean;
  openToAll: boolean;
  posts: InstagramPost[];
  /** Fotos que já têm ig.jpg. */
  fitted: string[];
};

/** null = banco sem a migration. */
export async function readInstagram(db: Db, teamId: string): Promise<InstagramData | null> {
  const account = await db.from('team_instagram').select('status, username, allowed').eq('team_id', teamId).maybeSingle();
  if (account.error?.code === 'PGRST205' || account.error?.code === '42P01') return null;
  const [settings, posts, fitted] = await Promise.all([
    db.from('instagram_settings').select('open_to_all').maybeSingle(),
    db.from('instagram_posts').select('id, kind, status, caption, permalink, error, created_at').eq('team_id', teamId)
      .order('created_at', { ascending: false }).limit(20),
    db.from('team_media').select('id').eq('team_id', teamId).gt('ig_bytes', 0),
  ]);
  if (account.error || settings.error || posts.error || fitted.error) throw new Error('instagram: leitura falhou');
  return {
    status: (account.data?.status ?? 'off') as InstagramData['status'],
    username: (account.data?.username ?? null) as string | null,
    allowed: account.data?.allowed === true,
    openToAll: settings.data?.open_to_all === true,
    posts: posts.data.map((p) => ({
      id: p.id as string, kind: p.kind as InstagramPost['kind'], status: p.status as InstagramPost['status'],
      caption: p.caption as string, permalink: p.permalink as string | null, error: p.error as string | null,
      createdAt: p.created_at as string,
    })),
    fitted: fitted.data.map((m) => m.id as string),
  };
}

export type Reply = { ok: boolean; key?: string; url?: string; teamId?: string };

/** Chama a Edge Function com o login da pessoa. Falha de rede ou função não publicada vira 'tente-de-novo'. */
export async function callInstagram(db: Db, body: Record<string, string>): Promise<Reply> {
  const { data, error } = await db.functions.invoke('instagram', { body });
  return error || !data ? { ok: false, key: 'tente-de-novo' } : (data as Reply);
}

/** Endereço da foto e o de envio do ig.jpg. */
export async function startFit(db: Db, mediaId: string): Promise<{ ok: true; source: string; upload: string } | { ok: false; msg: string }> {
  const { data } = await db.from('team_media').select('team_id').eq('id', mediaId).eq('kind', 'photo').eq('status', 'ready').maybeSingle();
  if (!data) return { ok: false, msg: publishError('22023') };
  const bucket = db.storage.from('team-media');
  const base = `${data.team_id}/${mediaId}`;
  const [source, upload] = await Promise.all([
    bucket.createSignedUrl(`${base}/full.jpg`, 600),
    bucket.createSignedUploadUrl(`${base}/ig.jpg`, { upsert: true }),
  ]);
  if (source.error || upload.error) return { ok: false, msg: publishError(undefined) };
  return { ok: true, source: source.data.signedUrl, upload: upload.data.signedUrl };
}

export async function finishFit(db: Db, mediaId: string): Promise<InstagramResult> {
  const { error } = await db.rpc('set_instagram_image', { p_media: mediaId });
  return error ? { ok: false, msg: publishError(error.code) } : { ok: true };
}

export async function createPost(db: Db, teamId: string, media: string[], caption: string, consent: boolean): Promise<InstagramResult> {
  const { data, error } = await db.rpc('create_instagram_post', { p_team: teamId, p_media: media, p_caption: caption, p_consent: consent });
  if (error || typeof data !== 'string') return { ok: false, msg: publishError(error?.code) };
  // O primeiro passo já sai agora; se falhar, a tela e o agendamento tentam de novo.
  await callInstagram(db, { action: 'advance', postId: data });
  return { ok: true, msg: 'Enviado para o Instagram.' };
}

export async function retryPost(db: Db, postId: string): Promise<InstagramResult> {
  const { error } = await db.rpc('retry_instagram_post', { p_post: postId });
  if (error) return { ok: false, msg: publishError(error.code) };
  await callInstagram(db, { action: 'advance', postId });
  return { ok: true, msg: 'Tentando de novo.' };
}

export async function disconnect(db: Db, teamId: string): Promise<InstagramResult> {
  const { error } = await db.rpc('disconnect_instagram', { p_team: teamId });
  return error ? { ok: false, msg: 'Não foi possível desconectar. Tente de novo.' } : { ok: true, msg: 'Instagram desconectado.' };
}
