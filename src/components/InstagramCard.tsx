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
  /** Só o dono conecta e desconecta. */
  owner: boolean;
  connect: (teamId: string) => Promise<{ ok: true; url: string } | { ok: false; msg: string }>;
  disconnect: (teamId: string) => Promise<InstagramResult>;
};

export function InstagramCard({ teamId, status, username, owner, connect, disconnect }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [going, setGoing] = useState(false);

  async function start() {
    setGoing(true);
    const result = await connect(teamId).catch(() => null);
    if (result?.ok) return window.location.assign(result.url);
    setGoing(false);
    toast.error(result?.msg ?? 'Não foi possível conectar. Tente de novo.');
  }

  async function leave() {
    const result = await disconnect(teamId);
    if (!result.ok) return result.msg;
    toast.success(result.msg ?? 'Desconectado.');
    router.refresh();
  }

  return (
    <div className="card">
      <h2 className="label-lg">Instagram do time</h2>
      {status === 'active' ? (
        <p>{`Conectado como @${username}.`}</p>
      ) : (
        <p>{status === 'expired' ? 'O acesso deixou de valer. Conecte de novo.' : 'Publique as fotos e os vídeos do álbum na conta do time.'}</p>
      )}
      {owner && status !== 'active' && (
        <>
          <ul className="stack-xs small muted">
            <li>A conta precisa ser Comercial ou de Criador de conteúdo.</li>
            <li>Ela precisa estar num portfólio empresarial da Meta, e você precisa ter controle total dele.</li>
            <li>É mais fácil fazer a conexão pelo computador.</li>
          </ul>
          <button type="button" className="btn btn-accent" disabled={going} onClick={start}>
            {going ? 'Abrindo a Meta…' : 'Conectar Instagram'}
          </button>
        </>
      )}
      {owner && status === 'active' && (
        <ConfirmInline
          trigger="Desconectar"
          question="Desconectar o Instagram? O que já foi publicado continua lá."
          confirmLabel="Desconectar"
          cancelLabel="Manter"
          pendingLabel="Desconectando…"
          groupLabel="Confirmar desconexão"
          tall
          onConfirm={leave}
        />
      )}
    </div>
  );
}
