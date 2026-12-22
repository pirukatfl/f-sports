'use client';

import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toaster';
import { createClient } from '@/lib/supabase/client';

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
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
      .then((sub) => setState(sub ? 'on' : 'off'))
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
              ? 'Você recebe um aviso quando o time abre um jogo e quando quem administra lembra de responder.'
              : 'Receba um aviso quando o time abrir um jogo, sem precisar entrar no app.'}
          </p>
          <div className="row">
            <button type="button" className={state === 'on' ? 'btn btn-sm' : 'btn btn-sm btn-accent'} disabled={busy} onClick={state === 'on' ? turnOff : turnOn}>
              {state === 'on' ? 'Desligar avisos' : 'Ligar avisos'}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
