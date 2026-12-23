// Cliente da Meta para publicar no Instagram (fase 11, Unified Login). Sem imports e com o fetch por parâmetro: os
// testes rodam no Node, a Edge Function no Deno. O token nunca entra em mensagem de erro nem em log.

export const GRAPH = 'https://graph.facebook.com/v26.0';
const TIMEOUT_MS = 20_000;

export type ErrorKey = 'reconectar' | 'limite' | 'midia' | 'proporcao' | 'permissao' | 'tente-de-novo';

export class MetaError extends Error {
  key: ErrorKey;
  constructor(key: ErrorKey) {
    super(key);
    this.name = 'MetaError';
    this.key = key;
  }
  /** Falha passageira: vale tentar o mesmo passo de novo. */
  get retry() { return this.key === 'tente-de-novo'; }
}

/** Códigos a conferir na documentação atual antes de ligar (a página de erros não abriu). Desconhecido = tentar de novo. */
export function errorKey(code?: number, subcode?: number): ErrorKey {
  if (code === 190) return 'reconectar';
  if (subcode === 2207042 || code === 4 || code === 17 || code === 32 || code === 613) return 'limite';
  if (subcode === 2207009) return 'proporcao';
  if (subcode === 2207004 || subcode === 2207005 || subcode === 2207026 || subcode === 2207052 || code === 352 || code === 9004) return 'midia';
  if (code === 10 || (code !== undefined && code >= 200 && code < 300)) return 'permissao';
  return 'tente-de-novo';
}

export type ContainerStatus = 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED';
export type Media = { kind: 'photo' | 'video'; url: string };

export type Meta = ReturnType<typeof createMeta>;

export function createMeta(fetcher: typeof fetch, token: string, igUserId: string) {
  async function call(method: 'GET' | 'POST', path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
    const query = new URLSearchParams({ ...params, access_token: token });
    let response: Response;
    let body: Record<string, unknown>;
    try {
      response = await fetcher(method === 'GET' ? `${GRAPH}/${path}?${query}` : `${GRAPH}/${path}`, {
        method, body: method === 'POST' ? query : undefined, signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      body = await response.json();
    } catch {
      // Nunca repassar o erro original: ele pode trazer o endereço com o token.
      throw new MetaError('tente-de-novo');
    }
    const error = body.error as { code?: number; error_subcode?: number } | undefined;
    if (error) throw new MetaError(errorKey(error.code, error.error_subcode));
    if (!response.ok) throw new MetaError('tente-de-novo');
    return body;
  }
  const id = async (path: string, params: Record<string, string>) => {
    const value = (await call('POST', path, params)).id;
    if (typeof value !== 'string' || !value) throw new MetaError('tente-de-novo');
    return value;
  };
  const container = (params: Record<string, string>) => id(`${igUserId}/media`, params);
  return {
    photo: (url: string, caption: string) => container({ image_url: url, caption }),
    reel: (url: string, caption: string) => container({ media_type: 'REELS', video_url: url, caption }),
    child: (media: Media) => container(media.kind === 'photo'
      ? { image_url: media.url, is_carousel_item: 'true' }
      : { media_type: 'VIDEO', video_url: media.url, is_carousel_item: 'true' }),
    carousel: (children: string[], caption: string) => container({ media_type: 'CAROUSEL', children: children.join(','), caption }),
    status: async (containerId: string) => (await call('GET', containerId, { fields: 'status_code' })).status_code as ContainerStatus,
    publish: (containerId: string) => id(`${igUserId}/media_publish`, { creation_id: containerId }),
    permalink: async (mediaId: string) => (await call('GET', mediaId, { fields: 'permalink' })).permalink as string | undefined,
  };
}
