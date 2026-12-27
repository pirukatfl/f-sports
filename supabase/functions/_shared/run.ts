// Lê uma publicação já reservada (ig_claim / ig_claim_due) e dá um passo nela. O banco vem por parâmetro, com o
// cliente de service_role nas Edge Functions e um falso nos testes.
import { advance, type Item, type Patch, type Post } from './advance.ts';
import { createMeta } from './meta.ts';

/** A Meta baixa o arquivo neste prazo. */
const SIGNED_SECONDS = 2 * 60 * 60;

type Result = PromiseLike<{ data: unknown; error: unknown }>;
export type Db = {
  rpc: (name: string, args?: Record<string, unknown>) => Result;
  // deno-lint-ignore no-explicit-any
  from: (table: string) => any;
  storage: { from: (bucket: string) => { createSignedUrl: (path: string, seconds: number) => PromiseLike<{ data: { signedUrl: string } | null; error: unknown }> } };
};
export type Row = {
  id: string; team_id: string; kind: Post['kind']; caption: string; status: Post['status'];
  container_id: string | null; attempts: number;
};
type ItemRow = {
  sort: number; media_id: string | null; container_id: string | null;
  team_media: { kind: 'photo' | 'video'; ext: string; ig_bytes: number } | null;
};

async function must(result: Result): Promise<unknown> {
  const { data, error } = await result;
  if (error) throw new Error('banco');
  return data;
}

export async function runPost(db: Db, row: Row, fetcher: typeof fetch): Promise<void> {
  const expire = async () => { await must(db.rpc('ig_expire_account', { p_team: row.team_id })); };
  const token = await must(db.rpc('ig_token', { p_team: row.team_id }));
  const account = (await must(db.from('team_instagram').select('ig_user_id').eq('team_id', row.team_id).maybeSingle())) as { ig_user_id: string | null } | null;
  if (typeof token !== 'string' || !account?.ig_user_id) return expire();
  const rows = (await must(
    db.from('instagram_post_items').select('sort, media_id, container_id, team_media(kind, ext, ig_bytes)').eq('post_id', row.id).order('sort'),
  )) as ItemRow[];

  const byMedia = new Map(rows.flatMap((r) => (r.media_id && r.team_media ? [[r.media_id, r.team_media] as const] : [])));
  const items: Item[] = rows.map((r) => ({
    sort: r.sort,
    mediaId: r.team_media ? r.media_id : null,
    kind: r.team_media?.kind ?? 'photo',
    containerId: r.container_id,
  }));
  const post: Post = { kind: row.kind, caption: row.caption, status: row.status, containerId: row.container_id, attempts: row.attempts };

  await advance(post, items, {
    meta: createMeta(fetcher, token, account.ig_user_id),
    url: async (item) => {
      const media = byMedia.get(item.mediaId!)!;
      const file = media.kind === 'video' ? `video.${media.ext}` : media.ig_bytes > 0 ? 'ig.jpg' : 'full.jpg';
      const { data, error } = await db.storage.from('team-media').createSignedUrl(`${row.team_id}/${item.mediaId}/${file}`, SIGNED_SECONDS);
      if (error || !data) throw new Error('assinatura');
      return data.signedUrl;
    },
    save: async (patch: Patch) => (await must(db.rpc('ig_step', { p_post: row.id, p_patch: patch }))) === true,
    expire,
  });
}
