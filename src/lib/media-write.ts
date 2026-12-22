// Leituras e escritas do álbum, iguais para o time e para o admin (fase 10). Módulo de servidor sem a diretiva de
// Server Actions: só páginas e actions que já autenticaram chamam. Quem pode o quê é do banco (20270101).
import {
  DEFAULT_LIMITS, editError, mediaError, paths,
  type Ext, type Kind, type Limits, type MediaGame, type MediaItem, type MediaResult,
} from './media';
import type { createClient } from './supabase/server';

type Db = Awaited<ReturnType<typeof createClient>>;

const BUCKET = 'team-media';
const HOUR = 3600;
export const PAGE = 40;

export type MediaData = {
  items: MediaItem[];
  more: boolean;
  games: MediaGame[];
  used: number;
  limit: number;
  limits: Limits;
};

async function sign(db: Db, list: string[]): Promise<Map<string, string>> {
  if (!list.length) return new Map();
  const { data, error } = await db.storage.from(BUCKET).createSignedUrls(list, HOUR);
  if (error) throw new Error('álbum: assinatura falhou');
  return new Map(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl] as const] : [])));
}

/** Os `count` itens mais novos. null = banco sem a migration; outra falha interrompe a página. */
export async function readMedia(db: Db, teamId: string, count = PAGE): Promise<MediaData | null> {
  const res = await db
    .from('team_media')
    .select('id, kind, ext, caption, bytes, width, height, seconds, has_thumb, game_id, created_by, created_at, profiles(name)')
    .eq('team_id', teamId)
    .eq('status', 'ready')
    .order('created_at', { ascending: false })
    .order('id')
    .limit(count + 1);
  if (res.error?.code === 'PGRST205' || res.error?.code === '42P01') return null;
  if (res.error) throw new Error('álbum: leitura falhou');
  const rows = res.data.slice(0, count);

  const [usageRes, settingsRes, gamesRes] = await Promise.all([
    db.rpc('team_media_usage', { p_team: teamId }).maybeSingle(),
    db.from('media_settings').select('video_mb, video_seconds').maybeSingle(),
    // Jogos que já começaram, para agrupar e para escolher no envio.
    db.from('team_games').select('id, starts_at').eq('team_id', teamId).neq('status', 'cancelled')
      .lte('starts_at', new Date().toISOString()).order('starts_at', { ascending: false }).limit(60),
  ]);
  if (usageRes.error || settingsRes.error || gamesRes.error) throw new Error('álbum: leitura falhou');

  const wanted = rows.flatMap((r) => {
    const p = paths(teamId, r.id as string, r.kind as Kind, r.ext as Ext);
    return [...(r.kind === 'photo' ? [p.main] : []), ...(r.has_thumb ? [p.thumb] : [])];
  });
  const urls = await sign(db, wanted);
  const usage = usageRes.data as { used_bytes: number; limit_bytes: number } | null;

  return {
    items: rows.map((r) => {
      const p = paths(teamId, r.id as string, r.kind as Kind, r.ext as Ext);
      const prof = (Array.isArray(r.profiles) ? r.profiles[0] : r.profiles) as { name: string } | null;
      return {
        id: r.id as string,
        kind: r.kind as Kind,
        ext: r.ext as Ext,
        caption: r.caption as string,
        bytes: Number(r.bytes),
        width: r.width as number,
        height: r.height as number,
        seconds: r.seconds === null ? null : Number(r.seconds),
        gameId: r.game_id as string | null,
        createdAt: r.created_at as string,
        by: r.created_by as string | null,
        byName: prof?.name ?? 'Alguém que saiu',
        thumb: urls.get(p.thumb) ?? null,
        url: r.kind === 'photo' ? (urls.get(p.main) ?? null) : null,
      };
    }),
    more: res.data.length > count,
    games: gamesRes.data.map((g) => ({ id: g.id as string, startsAt: g.starts_at as string })),
    used: Number(usage?.used_bytes ?? 0),
    limit: Number(usage?.limit_bytes ?? 0),
    limits: settingsRes.data
      ? { videoMb: settingsRes.data.video_mb as number, videoSeconds: settingsRes.data.video_seconds as number }
      : DEFAULT_LIMITS,
  };
}

/** Endereço assinado do arquivo de um item (vídeo ao abrir, ou para compartilhar). */
export async function signMedia(db: Db, mediaId: string): Promise<{ url: string; teamId: string } | null> {
  const { data } = await db.from('team_media').select('team_id, kind, ext').eq('id', mediaId).eq('status', 'ready').maybeSingle();
  if (!data) return null;
  const p = paths(data.team_id as string, mediaId, data.kind as Kind, data.ext as Ext);
  const url = (await sign(db, [p.main])).get(p.main);
  return url ? { url, teamId: data.team_id as string } : null;
}

export type UploadInput = {
  kind: Kind;
  ext: Ext;
  bytes: number;
  width: number;
  height: number;
  seconds: number | null;
  hasThumb: boolean;
  gameId: string | null;
  caption: string;
};
export type Upload = { ok: true; id: string; main: string; thumb: string | null } | { ok: false; msg: string };

/** Reserva o espaço e devolve um endereço de envio por arquivo. */
export async function startUpload(db: Db, teamId: string, input: UploadInput): Promise<Upload> {
  const { data: id, error } = await db.rpc('reserve_team_media', {
    p_team: teamId,
    p_kind: input.kind,
    p_ext: input.ext,
    p_bytes: input.bytes,
    p_width: input.width,
    p_height: input.height,
    p_seconds: input.seconds,
    p_has_thumb: input.hasThumb,
    p_game: input.gameId,
    p_caption: input.caption,
  });
  if (error || typeof id !== 'string') return { ok: false, msg: mediaError(error?.code) };
  const p = paths(teamId, id, input.kind, input.ext);
  const bucket = db.storage.from(BUCKET);
  const [main, thumb] = await Promise.all([
    bucket.createSignedUploadUrl(p.main),
    input.hasThumb ? bucket.createSignedUploadUrl(p.thumb) : null,
  ]);
  if (main.error || thumb?.error) {
    await removeMedia(db, id);
    return { ok: false, msg: mediaError(undefined) };
  }
  return { ok: true, id, main: main.data.signedUrl, thumb: thumb?.data?.signedUrl ?? null };
}

export async function finishUpload(db: Db, mediaId: string): Promise<MediaResult> {
  const { error } = await db.rpc('confirm_team_media', { p_media: mediaId });
  if (!error) return { ok: true };
  await removeMedia(db, mediaId);
  return { ok: false, msg: mediaError(error.code) };
}

export async function writeMedia(db: Db, mediaId: string, caption: string, gameId: string | null): Promise<MediaResult> {
  const { error } = await db.rpc('update_team_media', { p_media: mediaId, p_caption: caption, p_game: gameId });
  return error ? { ok: false, msg: editError(error.code) } : { ok: true, msg: 'Salvo.' };
}

export async function removeMedia(db: Db, mediaId: string): Promise<MediaResult> {
  const { error } = await db.rpc('delete_team_media', { p_media: mediaId });
  if (error) return { ok: false, msg: editError(error.code) };
  await emptyTrash(db);
  return { ok: true, msg: 'Apagado.' };
}

/**
 * Remove do Storage os arquivos anotados em media_trash. Falha não desfaz a exclusão nem lança: o caminho continua
 * anotado e sai na próxima vez (ou pelo admin).
 */
export async function emptyTrash(db: Db, rounds = 1): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    const { data, error } = await db.rpc('my_media_trash');
    const list = (data ?? []) as string[];
    if (error || !list.length) return;
    const removed = await db.storage.from(BUCKET).remove(list);
    if (removed.error) return;
    const cleared = await db.rpc('clear_media_trash', { p_paths: list });
    if (cleared.error) return;
  }
}
