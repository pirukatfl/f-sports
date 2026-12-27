// Carteiro dos avisos de jogo (fase 16). O banco chama a cada 5 minutos (supabase/scripts/agendar-avisos.sql).
// Publicar sem a conferência de JWT (quem chama prova com o segredo):  supabase functions deploy avisos --no-verify-jwt
// Segredos da função: AVISOS_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e, opcional, VAPID_SUBJECT.
// A chave de serviço só existe aqui (o Supabase a entrega à função); o Next nunca a usa.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';
import { byNotice, noticeDone, noticeMessage, type Notice } from '../_shared/notices.ts';

const env = (name: string) => Deno.env.get(name) ?? '';

Deno.serve(async (req: Request) => {
  const secret = env('AVISOS_SECRET');
  if (!secret || req.headers.get('x-avisos-secret') !== secret) return new Response('não autorizado', { status: 401 });
  // Antes de pegar a fila: sem as chaves, cada passada gastaria uma das 3 tentativas.
  if (!env('VAPID_PUBLIC_KEY') || !env('VAPID_PRIVATE_KEY')) return new Response('faltam as chaves VAPID', { status: 500 });
  webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:contato@f-sports.app', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const queued = await db.rpc('queue_due_notices');
  if (queued.error) return Response.json({ error: queued.error.message }, { status: 500 });
  const claimed = await db.rpc('claim_notices', { p_limit: 100 });
  if (claimed.error) return Response.json({ error: claimed.error.message }, { status: 500 });

  let sent = 0;
  // Códigos de recusa do serviço de push, para aparecerem na resposta que o banco guarda (nunca o endereço do aparelho).
  const failed: number[] = [];
  await Promise.all(byNotice((claimed.data ?? []) as Notice[]).map(async ({ notice, devices }) => {
    const body = JSON.stringify(noticeMessage(notice));
    const gone: string[] = [];
    let ok = 0;
    await Promise.all(devices.map(async (d) => {
      try {
        await webpush.sendNotification({ endpoint: d.endpoint!, keys: { p256dh: d.p256dh!, auth: d.auth! } }, body, { TTL: 60 * 60 * 3, urgency: 'high' });
        ok++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        failed.push(status ?? -1);
        if (status === 404 || status === 410) gone.push(d.endpoint!);
      }
    }));
    sent += ok;
    await db.rpc('finish_notice', { p_id: notice.id, p_ok: noticeDone(devices.length, ok, gone.length), p_gone: gone });
  }));
  return Response.json({ queued: queued.data, sent, failed });
});
