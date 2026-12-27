'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { connectText } from '@/lib/instagram';

type Props = {
  code: string | null;
  state: string | null;
  finish: (code: string, state: string) => Promise<{ ok: true; teamId: string } | { ok: false; msg: string }>;
};

/** Termina a conexão uma vez só: o código da Meta vale um uso. */
export function Finish({ code, state, finish }: Props) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(code && state ? null : connectText('cancelado'));
  const done = useRef(false);

  useEffect(() => {
    if (!code || !state || done.current) return;
    done.current = true;
    finish(code, state)
      .then((r) => (r.ok ? router.replace(`/times/${r.teamId}/fotos`) : setMsg(r.msg)))
      .catch(() => setMsg(connectText(null)));
  }, [code, state, finish, router]);

  if (!msg) return <p className="muted" role="status">Conectando…</p>;
  return (
    <>
      <p className="alert warn">{msg}</p>
      <Link href="/times" className="btn" style={{ minHeight: 44, alignSelf: 'flex-start' }}>Voltar aos times</Link>
    </>
  );
}
