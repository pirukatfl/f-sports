'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/Toaster';
import { pushSupported, subscribeDevice, turnedOff } from '@/lib/push-device';
import { createClient } from '@/lib/supabase/client';

const LATER = 'fs_avisos_depois';
const SNOOZE = 3 * 86_400_000;

/**
 * Avisos ligados por padrão: para quem está logado e já permitiu, inscreve o aparelho sem perguntar nada; para quem
 * ainda não respondeu ao sistema, pede a permissão com um cartão claro. Quem desligou no perfil não é incomodado.
 */
export function PushAuto() {
  const path = usePathname();
  const toast = useToast();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushSupported() || turnedOff() || Notification.permission === 'denied') return;
    let live = true;
    void (async () => {
      const { data } = await createClient().auth.getSession();
      if (!data.session || !live) return;
      if (Notification.permission === 'granted') return void (await subscribeDevice().catch(() => false));
      try {
        if (Date.now() - Number(localStorage.getItem(LATER) ?? 0) < SNOOZE) return;
      } catch {
        return; // sem armazenamento não há como lembrar o "agora não"
      }
      setAsk(true);
    })();
    return () => {
      live = false;
    };
    // De novo a cada tela: quem acabou de entrar na conta não recarrega a página.
  }, [path]);

  // No perfil o bloco "Avisos de jogo" já pede.
  if (!ask || path === '/perfil') return null;

  function later() {
    try {
      localStorage.setItem(LATER, String(Date.now()));
    } catch {}
    setAsk(false);
  }

  async function allow() {
    setBusy(true);
    try {
      if ((await Notification.requestPermission()) !== 'granted') return later();
      if (await subscribeDevice()) toast.success('Avisos ligados neste aparelho.');
      else toast.error('Não foi possível ligar os avisos. Tente pelo perfil.');
      setAsk(false);
    } catch {
      toast.error('Não foi possível ligar os avisos. Tente pelo perfil.');
      later();
    } finally {
      setBusy(false);
    }
  }

  return (
    <aside className="card install push-ask" aria-label="Avisos de jogo">
      <p className="small">Receba o lembrete do jogo e o aviso de vaga. O celular vai pedir sua permissão.</p>
      <div className="row">
        <button type="button" className="btn btn-sm btn-accent" disabled={busy} onClick={allow}>Permitir avisos</button>
        <button type="button" className="btn btn-sm" onClick={later}>Agora não</button>
      </div>
    </aside>
  );
}
