// Conectar a conta do time pelo Unified Login da Meta (fase 11). O fetch vem por parâmetro: os testes rodam no Node.
// Conferir na documentação atual antes de ligar (a página do Unified Login não abriu quando isto foi escrito).
import { GRAPH } from './meta.ts';

export type ConnectConfig = { appId: string; secret: string; configId: string; redirect: string };
export type ConnectKey = 'permissao' | 'sem-conta' | 'varias-contas' | 'tente-de-novo';
export type Connected =
  | { ok: true; igUserId: string; username: string; token: string; expiresAt: string | null }
  | { ok: false; key: ConnectKey };

const NEEDED = ['instagram_basic', 'instagram_content_publish'];
const DIALOG = `https://www.facebook.com/${GRAPH.split('/').pop()}/dialog/oauth`;

/** Sem `scope`: quem define as permissões é a configuração criada no painel da Meta. */
export const authorizeUrl = (cfg: ConnectConfig, state: string): string =>
  `${DIALOG}?${new URLSearchParams({
    client_id: cfg.appId, config_id: cfg.configId, redirect_uri: cfg.redirect, response_type: 'code',
    override_default_response_type: 'true', state,
  })}`;

export async function connectAccount(fetcher: typeof fetch, cfg: ConnectConfig, code: string): Promise<Connected> {
  const get = async (path: string, params: Record<string, string>): Promise<Record<string, unknown>> => {
    const res = await fetcher(`${GRAPH}/${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(20_000) });
    const body = await res.json();
    if (!res.ok || body.error) throw new Error('meta');
    return body;
  };
  try {
    const exchanged = await get('oauth/access_token', { client_id: cfg.appId, client_secret: cfg.secret, redirect_uri: cfg.redirect, code });
    const token = exchanged.access_token;
    if (typeof token !== 'string' || !token) return { ok: false, key: 'tente-de-novo' };

    const info = (await get('debug_token', { input_token: token, access_token: `${cfg.appId}|${cfg.secret}` })).data as
      | { is_valid?: boolean; scopes?: string[]; expires_at?: number }
      | undefined;
    if (!info?.is_valid) return { ok: false, key: 'tente-de-novo' };
    if (NEEDED.some((s) => !info.scopes?.includes(s))) return { ok: false, key: 'permissao' };

    // Neste login o /me não traz a conta do Instagram: as contas liberadas vêm por aqui.
    const list = (await get('me/assigned_instagram_accounts', { fields: 'id,username', access_token: token })).data;
    const accounts = (Array.isArray(list) ? list : []) as { id?: string; username?: string }[];
    if (!accounts.length) return { ok: false, key: 'sem-conta' };
    // O app não escolhe por ninguém (D-16).
    if (accounts.length > 1) return { ok: false, key: 'varias-contas' };
    const { id, username } = accounts[0];
    if (!id || !username) return { ok: false, key: 'tente-de-novo' };
    const expiresAt = info.expires_at ? new Date(info.expires_at * 1000).toISOString() : null;
    return { ok: true, igUserId: id, username, token, expiresAt };
  } catch {
    // Sem repassar o erro: o endereço chamado leva a chave do app e o token.
    return { ok: false, key: 'tente-de-novo' };
  }
}
