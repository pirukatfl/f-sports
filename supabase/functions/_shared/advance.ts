// Um passo de uma publicação (fase 11). Quem chama já pegou a vez no banco (ig_claim / ig_claim_due) e cada `save`
// é um ig_step. Uma queda em qualquer ponto não publica em dobro: antes de publicar de novo, pergunta à Meta (D-11).
import { MetaError, type ContainerStatus, type Meta } from './meta.ts';

/** Depois disto, uma publicação que a Meta confirma não ter saído é dada como falha. */
export const MAX_ATTEMPTS = 40;

export type Post = {
  kind: 'photo' | 'reel' | 'carousel';
  caption: string;
  status: 'queued' | 'processing' | 'publishing' | 'published' | 'failed';
  containerId: string | null;
  attempts: number;
};
export type Item = { sort: number; mediaId: string | null; kind: 'photo' | 'video'; containerId: string | null };
export type Patch = {
  status?: 'processing' | 'publishing' | 'published' | 'failed';
  container_id?: string;
  ig_media_id?: string;
  permalink?: string;
  error?: string;
  items?: { sort: number; container_id: string }[];
  /** Mantém a vez (ninguém mais pega a publicação por 2 minutos). */
  hold?: boolean;
};
export type Deps = {
  meta: Meta;
  /** Endereço assinado que a Meta baixa (ig.jpg quando existe). */
  url: (item: Item) => Promise<string>;
  /** false = a publicação já não está aberta. */
  save: (patch: Patch) => Promise<boolean>;
  /** ig_expire_account: o token não vale mais. */
  expire: () => Promise<void>;
};

const PERMALINK = /^https:\/\/(www\.)?instagram\.com\//;
const dead = (s: ContainerStatus) => s === 'ERROR' || s === 'EXPIRED';

export async function advance(post: Post, items: Item[], deps: Deps): Promise<void> {
  if (post.status === 'published' || post.status === 'failed') return;
  const { meta, save } = deps;
  const fail = async (error: string) => { await save({ status: 'failed', error }); };
  let publishing = post.status === 'publishing';

  async function publish(containerId: string) {
    let mediaId: string;
    try {
      mediaId = await meta.publish(containerId);
    } catch (e) {
      if (!(e instanceof MetaError) || e.key === 'reconectar') throw e;
      // Sem resposta clara: segura a vez, para a Meta terminar antes de alguém perguntar de novo.
      if (e.retry) { await save({ hold: true }); return; }
      // Recusa clara: só vira falha se a Meta confirmar que não saiu.
      if (await meta.status(containerId) === 'PUBLISHED') { await save({ status: 'published' }); return; }
      await fail(e.key);
      return;
    }
    const link = await meta.permalink(mediaId).catch(() => undefined);
    await save({ status: 'published', ig_media_id: mediaId, ...(link && PERMALINK.test(link) ? { permalink: link } : {}) });
  }

  try {
    if (post.status === 'queued') {
      if (!items.length || items.some((i) => !i.mediaId)) return await fail('midia');
      const ordered = [...items].sort((a, b) => a.sort - b.sort);
      if (post.kind !== 'carousel') {
        const url = await deps.url(ordered[0]);
        const container = post.kind === 'reel' ? await meta.reel(url, post.caption) : await meta.photo(url, post.caption);
        await save({ status: 'processing', container_id: container });
        return;
      }
      const missing = ordered.filter((i) => !i.containerId);
      if (missing.length) {
        const made: { sort: number; container_id: string }[] = [];
        try {
          for (const item of missing) made.push({ sort: item.sort, container_id: await meta.child({ kind: item.kind, url: await deps.url(item) }) });
        } finally {
          // O que já foi criado fica gravado, mesmo se um item falhar.
          if (made.length) await save({ items: made, hold: true });
        }
        await save({});
        return;
      }
      const statuses = await Promise.all(ordered.map((i) => meta.status(i.containerId!)));
      if (statuses.some(dead)) return await fail('midia');
      if (statuses.some((s) => s !== 'FINISHED')) { await save({}); return; }
      const parent = await meta.carousel(ordered.map((i) => i.containerId!), post.caption);
      await save({ status: 'processing', container_id: parent });
      return;
    }

    if (!post.containerId) return await fail('tente-de-novo');
    const status = await meta.status(post.containerId);
    if (status === 'PUBLISHED') { await save({ status: 'published' }); return; }
    if (dead(status)) return await fail('midia');
    if (status !== 'FINISHED') { await save({}); return; }
    if (publishing && post.attempts > MAX_ATTEMPTS) return await fail('tente-de-novo');
    if (!publishing) {
      if (!await save({ status: 'publishing', hold: true })) return;
      publishing = true;
    }
    await publish(post.containerId);
  } catch (e) {
    if (!(e instanceof MetaError)) { await save({}); throw e; }
    if (e.key === 'reconectar') return await deps.expire();
    // Passageiro, ou já em publishing (só falha depois de a Meta responder): fica para o próximo passo.
    if (e.retry || publishing) { await save({}); return; }
    await fail(e.key);
  }
}
