'use client';

import { useState } from 'react';
import { useToast } from '@/components/Toaster';
import { remindDone } from '@/lib/push-text';

/** Lembra, por aviso no celular, quem ainda não respondeu o jogo aberto. Só para quem administra. */
export function RemindButton({ remind }: { remind: () => Promise<{ ok: true; sent: number } | { ok: false; msg: string }> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    const r = await remind();
    setBusy(false);
    if (r.ok) toast.success(remindDone(r.sent));
    else toast.error(r.msg);
  }
  return (
    <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} disabled={busy} onClick={go}>
      Lembrar quem não respondeu
    </button>
  );
}
