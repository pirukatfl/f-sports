'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useToast } from '@/components/Toaster';
import { stripParams, type ToastKind } from '@/lib/toast';

type Props = { kind: ToastKind; text: string; keys?: string[] };

/** Transforma ?ok=/?erro= em toast uma vez e tira o parâmetro do endereço. */
export function Flash(props: Props) {
  return (
    <Suspense fallback={null}>
      <FlashOnce {...props} />
    </Suspense>
  );
}

function FlashOnce({ kind, text, keys = ['ok', 'erro'] }: Props) {
  const params = useSearchParams();
  const toast = useToast();
  const joined = keys.join();

  useEffect(() => {
    // Lê o endereço real: refresh, voltar e o efeito dobrado do StrictMode não repetem o aviso.
    const { pathname, search, hash, searchParams } = new URL(window.location.href);
    const list = joined.split(',');
    if (!list.some((k) => searchParams.has(k))) return;
    toast.show(kind, text);
    window.history.replaceState(null, '', pathname + stripParams(search, list) + hash);
  }, [params, joined, kind, text, toast]);

  return null;
}
