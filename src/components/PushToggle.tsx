'use client';

import { useEffect, useState } from 'react';
import { testPush } from '@/app/perfil/actions';
import { useToast } from '@/components/Toaster';
import { pushSupported, setTurnedOff, subscribeDevice, turnedOff, VAPID_KEY } from '@/lib/push-device';
import { createClient } from '@/lib/supabase/client';

type State = 'checking' | 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';

/** Liga ou desliga os avisos de jogo neste aparelho. Escondido sem chave configurada ou sem suporte do navegador. */
export function PushToggle() {
  const toast = useToast();
  const [state, setState] = useState<State>('checking');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!VAPID_KEY) return setState('unsupported');
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (!pushSupported()) return setState(ios && !standalone ? 'ios-install' : 'unsupported');
    if (Notification.permission === 'denied') return setState('denied');
    if (turnedOff() || Notification.permission !== 'granted') return setState('off');
    subscribeDevice()
      .then((ok) => setState(ok ? 'on' : 'off'))
      .catch(() => setState('off'));
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        setState(Notification.permission === 'denied' ? 'denied' : 'off');
        return;
      }
      setTurnedOff(false);
      if (!(await subscribeDevice())) {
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
      setTurnedOff(true);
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
