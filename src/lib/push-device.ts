// Avisos neste aparelho (só navegador). Ligados por padrão: com a permissão do sistema dada, o aparelho é inscrito
// sozinho; só "Desligar avisos" no perfil o deixa de fora, e a escolha fica no próprio aparelho.
import { createClient } from './supabase/client';

export const VAPID_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const OFF = 'fs_avisos_off';

export const pushSupported = () => Boolean(VAPID_KEY) && 'serviceWorker' in navigator && 'PushManager' in window;

export function turnedOff(): boolean {
  try {
    return localStorage.getItem(OFF) !== null;
  } catch {
    return false;
  }
}

export function setTurnedOff(off: boolean): void {
  try {
    if (off) localStorage.setItem(OFF, '1');
    else localStorage.removeItem(OFF);
  } catch {}
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * Inscreve o aparelho e salva na conta de quem está logado (pede a permissão já dada antes). Inscrição feita com outra
 * chave é refeita. Devolve false se não deu para salvar.
 */
export async function subscribeDevice(): Promise<boolean> {
  const reg = await navigator.serviceWorker.ready;
  const key = keyBytes(VAPID_KEY!);
  let sub = await reg.pushManager.getSubscription();
  const used = sub?.options.applicationServerKey;
  if (sub && used && String(new Uint8Array(used)) !== String(key)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const j = sub.toJSON();
  const { error } = await createClient().rpc('save_push_subscription', {
    p_endpoint: sub.endpoint,
    p_p256dh: j.keys?.p256dh ?? '',
    p_auth: j.keys?.auth ?? '',
  });
  return !error;
}
