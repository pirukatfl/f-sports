// Envio dos avisos (Web Push). Servidor apenas. As chaves VAPID vêm do ambiente; sem elas o recurso fica desligado e
// o app funciona como antes. Quem recebe vem de team_push_targets (só quem administra o time chama), sem service role.
import webpush from 'web-push';
import type { createClient } from './supabase/server';
import { gameOpenedPush, reminderPush, type PushMessage } from './push-text';

type Db = Awaited<ReturnType<typeof createClient>>;
type Target = { user_id: string; endpoint: string; p256dh: string; auth: string };

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY;

export const pushConfigured = () => Boolean(PUBLIC_KEY && PRIVATE_KEY);

/** Manda `message` aos aparelhos dos membros; devolve quantos receberam. Nunca lança: aviso é complemento. */
async function sendToTeam(db: Db, teamId: string, pending: boolean, message: PushMessage): Promise<number> {
  if (!PUBLIC_KEY || !PRIVATE_KEY) return 0;
  try {
    const { data, error } = await db.rpc('team_push_targets', { p_team: teamId, p_pending: pending });
    if (error || !Array.isArray(data) || data.length === 0) return 0;
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? 'mailto:contato@f-sports.app', PUBLIC_KEY, PRIVATE_KEY);
    const body = JSON.stringify(message);
    const gone: string[] = [];
    let sent = 0;
    await Promise.all(
      (data as Target[]).map(async (t) => {
        try {
          await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, body, { TTL: 60 * 60 * 12, urgency: 'high' });
          sent++;
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(t.endpoint);
        }
      }),
    );
    if (gone.length) await db.rpc('drop_push_endpoints', { p_team: teamId, p_endpoints: gone });
    return sent;
  } catch {
    return 0;
  }
}

async function teamName(db: Db, teamId: string): Promise<string> {
  const { data } = await db.from('teams').select('name').eq('id', teamId).maybeSingle();
  return (data?.name as string | undefined) ?? 'Seu time';
}

/** Depois de abrir um jogo novo. `local` = data e hora de Brasília como o app grava (AAAA-MM-DDTHH:mm). */
export async function notifyGameOpened(db: Db, teamId: string, local: string, place: string): Promise<void> {
  const startsAt = new Date(`${local}:00-03:00`).toISOString();
  await sendToTeam(db, teamId, false, gameOpenedPush(await teamName(db, teamId), teamId, startsAt, place));
}

/** Lembrete aos que ainda não responderam o jogo aberto. Devolve quantos receberam. */
export async function remindPending(db: Db, teamId: string): Promise<number> {
  const { data } = await db
    .from('team_games')
    .select('starts_at, place')
    .eq('team_id', teamId)
    .eq('status', 'open')
    .gt('starts_at', new Date().toISOString())
    .maybeSingle();
  if (!data) return 0;
  return sendToTeam(db, teamId, true, reminderPush(await teamName(db, teamId), teamId, data.starts_at as string, data.place as string));
}

/** Aviso de teste para um aparelho da própria pessoa. Devolve 0 se o serviço aceitou, ou o código da recusa (-1 = sem resposta). */
export async function sendTest(target: Omit<Target, 'user_id'>): Promise<number> {
  if (!PUBLIC_KEY || !PRIVATE_KEY) return -1;
  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? 'mailto:contato@f-sports.app', PUBLIC_KEY, PRIVATE_KEY);
    const body = JSON.stringify({ title: 'F-sports: aviso de teste', body: 'Os avisos estão chegando neste aparelho.', url: '/perfil' });
    await webpush.sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, body, { TTL: 60, urgency: 'high' });
    return 0;
  } catch (e) {
    return (e as { statusCode?: number }).statusCode ?? -1;
  }
}
