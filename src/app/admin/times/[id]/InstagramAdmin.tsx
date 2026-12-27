'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmInline } from '@/components/ConfirmInline';
import { useToast } from '@/components/Toaster';
import type { InstagramResult } from '@/lib/instagram';

type Props = {
  teamId: string;
  status: 'off' | 'active' | 'expired';
  username: string | null;
  allowed: boolean;
  openToAll: boolean;
  enabled: boolean;
  allow: (teamId: string, allowed: boolean) => Promise<InstagramResult>;
  drop: (teamId: string) => Promise<InstagramResult>;
};

const STATE = { off: 'Sem conta conectada.', active: 'Conectado', expired: 'O acesso deixou de valer.' } as const;

export function InstagramAdmin({ teamId, status, username, allowed, openToAll, enabled, allow, drop }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);

  async function toggle() {
    setSaving(true);
    const result = await allow(teamId, !allowed).catch(() => null);
    setSaving(false);
    if (!result?.ok) return toast.error(result?.msg ?? 'Não foi possível salvar.');
    toast.success(result.msg ?? 'Salvo.');
    router.refresh();
  }

  async function disconnect() {
    const result = await drop(teamId);
    if (!result.ok) return result.msg;
    toast.success(result.msg ?? 'Desconectado.');
    router.refresh();
  }

  return (
    <div className="card">
      <h2 className="label-lg">Instagram</h2>
      {!enabled && <p className="small muted">As telas do time estão desligadas (falta NEXT_PUBLIC_INSTAGRAM=on na hospedagem).</p>}
      <p>{status === 'active' ? `${STATE.active} como @${username}.` : STATE[status]}</p>
      <p className="small muted">
        {openToAll ? 'Liberado para todos os times.' : allowed ? 'Este time está liberado para conectar.' : 'Este time ainda não pode conectar.'}
      </p>
      {!openToAll && (
        <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }} disabled={saving} onClick={toggle}>
          {allowed ? 'Tirar a liberação' : 'Liberar este time'}
        </button>
      )}
      {status !== 'off' && (
        <ConfirmInline
          trigger="Desconectar"
          question="Desconectar o Instagram deste time?"
          confirmLabel="Desconectar"
          cancelLabel="Manter"
          pendingLabel="Desconectando…"
          groupLabel="Confirmar desconexão"
          tall
          onConfirm={disconnect}
        />
      )}
    </div>
  );
}
