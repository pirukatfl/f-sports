'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Atualiza a página quando o app volta a ficar visível: sem aviso empurrado, é assim que a lista do jogo fica em dia.
 * router.refresh() mantém o estado das ilhas, o foco e a rolagem.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  useEffect(() => {
    function onChange() {
      if (document.visibilityState === 'visible') router.refresh();
    }
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [router]);
  return null;
}
