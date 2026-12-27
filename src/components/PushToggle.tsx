'use client';

import { useEffect, useState } from 'react';
import { testPush } from '@/app/perfil/actions';
import { useToast } from '@/components/Toaster';
import { createClient } from '@/lib/supabase/client';

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** A inscrição do navegador só vale se foi feita com a chave de agora e está salva nesta conta. */
async function working(sub: PushSubscription): Promise<boolean> {
  const used = sub.options.applicationServerKey;
  if (used && String(new Uint8Array(used)) !== String(keyBytes(KEY!))) {
    await sub.unsubscribe();
    return false;
  }
  const { data, error } = await createClient().from('push_subscriptions').select('endpoint').eq('endpoint', sub.endpoint).maybeSingle();
  // Falha de leitura (sem rede) não desliga nada.
  return error ? true : data !== null;
}

type State = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

/** Liga ou desliga os avisos de jogo neste aparelho. Escondido sem chave configurada ou sem suporte do navegador. */
export function PushToggle() {
  const toast = useToast();
  const [state, setState] = useState<State>('checking');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!KEY) return setState('unsupported');
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return setState(ios && !standalone ? 'ios-install' : 'unsupported');
    if (Notification.permission === 'denied') return setState('denied');
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then(async (sub) => setState(sub && (await working(sub)) ? 'on' : 'off'))
      .catch(() => setState('unsupported'));
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setState(Notification.permission === 'denied' ? 'denied' : 'off');
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY!) });
      const j = sub.toJSON();
      const { error } = await createClient().rpc('save_push_subscription', {
        p_endpoint: sub.endpoint,
        p_p256dh: j.keys?.p256dh ?? '',
        p_auth: j.keys?.auth ?? '',
      });
      if (error) {
        await sub.unsubscribe();
        toast.error('Não foi possível ligar os avisos. Tente de novo.');
        return;
      }
      setState('on');
      toast.success('Avisos ligados neste aparelho.');
    } catch {
      toast.error('Não foi possível ligar os avisos neste aparelho.');
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      const j = sub?.toJSON();
      const code = sub ? await testPush({ endpoint: sub.endpoint, p256dh: j?.keys?.p256dh ?? '', auth: j?.keys?.auth ?? '' }) : -1;
      if (code === 0) toast.success('Aviso de teste enviado. Ele chega em até um minuto.');
      else toast.error(`O aviso de teste não saiu (código ${code}). Desligue e ligue os avisos e tente de novo.`);
    } catch {
      toast.error('Não foi possível mandar o aviso de teste. Verifique a conexão.');
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (sub) {
        await createClient().rpc('delete_push_subscription', { p_endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setState('off');
      toast.success('Avisos desligados neste aparelho.');
    } catch {
      toast.error('Não foi possível desligar os avisos. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'checking' || state === 'unsupported') return null;
  return (
    <section className="section roomy">
      <h2 className="label accent">Avisos de jogo</h2>
      {state === 'ios-install' ? (
        <p className="muted">No iPhone, os avisos só funcionam com o app instalado: toque em Compartilhar, depois em &quot;Adicionar à Tela de Início&quot;, e abra o F-sports por lá.</p>
      ) : state === 'denied' ? (
        <p className="muted">Os avisos estão bloqueados neste navegador. Libere as notificações do F-sports nas configurações do aparelho.</p>
      ) : (
        <>
          <p className="muted">
            {state === 'on'
              ? 'Você recebe um aviso quando o time abre um jogo, antes do jogo e quando abre vaga para você.'
              : 'Receba um aviso quando o time abrir um jogo, sem precisar entrar no app.'}
          </p>
          <div className="row">
            <button type="button" className={state === 'on' ? 'btn btn-sm' : 'btn btn-sm btn-accent'} disabled={busy} onClick={state === 'on' ? turnOff : turnOn}>
              {state === 'on' ? 'Desligar avisos' : 'Ligar avisos'}
            </button>
            {state === 'on' && (
              <button type="button" className="btn btn-sm btn-accent" disabled={busy} onClick={test}>
                Testar aviso
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
