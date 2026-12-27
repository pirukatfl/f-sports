// Instagram do time (fase 11): conectar a conta e dar um passo numa publicação, a pedido de quem está logado.
// Publicar:  supabase functions deploy instagram
// Segredos:  IG_APP_ID, IG_APP_SECRET, IG_CONFIG_ID e SITE_URL (https://www.f-sports.app.br).
// A permissão é perguntada ao banco com o login da pessoa; a chave de serviço (que o Supabase entrega à função, e o
// Next nunca usa) só entra depois.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { authorizeUrl, connectAccount } from '../_shared/connect.ts';
import { runPost, type Db, type Row } from '../_shared/run.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
const fail = (key: string, status = 200) => Response.json({ ok: false, key }, { status });
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const sha256 = async (text: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return fail('pedido', 405);
  const cfg = {
    appId: env('IG_APP_ID'), secret: env('IG_APP_SECRET'), configId: env('IG_CONFIG_ID'),
    redirect: `${env('SITE_URL')}/instagram/retorno`,
  };
  if (!cfg.appId || !cfg.secret || !cfg.configId || !env('SITE_URL')) return fail('configuracao');

  const user = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false },
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const me = (await user.auth.getUser()).data.user;
  if (!me) return fail('permissao', 401);
  const can = async (name: string, args: Record<string, unknown> = {}) => (await user.rpc(name, args)).data === true;
  const service = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

  const body = await req.json().catch(() => ({})) as { action?: string; teamId?: unknown; postId?: unknown; code?: unknown; state?: unknown };
  try {
    if (body.action === 'start') {
      if (!isId(body.teamId) || !await can('can_connect_instagram', { p_team: body.teamId })) return fail('permissao');
      const state = hex(crypto.getRandomValues(new Uint8Array(32)));
      const saved = await service.rpc('ig_start_state', { p_team: body.teamId, p_user: me.id, p_hash: await sha256(state) });
      if (saved.error) return fail('tente-de-novo');
      return Response.json({ ok: true, url: authorizeUrl(cfg, state) });
    }

    if (body.action === 'finish') {
      if (typeof body.code !== 'string' || typeof body.state !== 'string') return fail('tente-de-novo');
      const taken = await service.rpc('ig_take_state', { p_hash: await sha256(body.state) }).maybeSingle();
      const found = taken.data as { team_id: string; user_id: string } | null;
      // Quem volta tem de ser quem saiu, e ainda poder conectar.
      if (!found || found.user_id !== me.id || !await can('can_connect_instagram', { p_team: found.team_id })) return fail('expirou');
      const account = await connectAccount(fetch, cfg, body.code);
      if (!account.ok) return fail(account.key);
      const saved = await service.rpc('ig_save_account', {
        p_team: found.team_id, p_user: me.id, p_ig_user: account.igUserId, p_username: account.username,
        p_token: account.token, p_expires: account.expiresAt,
      });
      if (saved.error) return fail('tente-de-novo');
      return Response.json({ ok: true, teamId: found.team_id });
    }

    if (body.action === 'advance') {
      if (!isId(body.postId)) return fail('permissao');
      const post = await user.from('instagram_posts').select('team_id').eq('id', body.postId).maybeSingle();
      const teamId = post.data?.team_id as string | undefined;
      if (!teamId || !(await can('is_team_manager', { t: teamId }) || await can('is_admin'))) return fail('permissao');
      const claimed = await service.rpc('ig_claim', { p_post: body.postId });
      if (claimed.error) return fail('tente-de-novo');
      for (const row of (claimed.data ?? []) as Row[]) await runPost(service as unknown as Db, row, fetch);
      return Response.json({ ok: true });
    }

    return fail('pedido', 400);
  } catch {
    // Nada do erro original vai para a resposta nem para o log: pode levar token.
    console.error('instagram: falhou', body.action);
    return fail('tente-de-novo');
  }
});
