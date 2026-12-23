'use client';

import { useEffect } from 'react';

/** Endereços antigos (?ver=jogo, ?ver=sorteio) levam ao bloco da própria tela do time. Com #âncora no endereço, o navegador já rola. */
export function ScrollToBlock({ id }: { id: string }) {
  useEffect(() => {
    if (!window.location.hash) document.getElementById(id)?.scrollIntoView();
  }, [id]);
  return null;
}
