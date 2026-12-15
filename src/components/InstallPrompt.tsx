'use client';

import { useEffect, useState } from 'react';

const VISITS = 'fs_visitas';
const DISMISSED = 'fs_instalar_nao';
type PromptEvent = Event & { prompt: () => Promise<unknown> };

/** A partir da 2ª visita, oferece pôr o app na tela inicial. Nunca no app já instalado nem depois de dispensado. */
export function InstallPrompt() {
  const [event, setEvent] = useState<PromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) return;
    let visits = 0;
    try {
      if (localStorage.getItem(DISMISSED)) return;
      visits = Number(localStorage.getItem(VISITS)) || 0;
      // Uma visita por aba aberta, não por recarga.
      if (!sessionStorage.getItem(VISITS)) {
        localStorage.setItem(VISITS, String(++visits));
        sessionStorage.setItem(VISITS, '1');
      }
    } catch {
      return; // armazenamento bloqueado: sem como lembrar o "não", melhor não mostrar
    }
    if (visits < 2) return;
    // iPadOS se apresenta como Mac: o toque é o que o distingue.
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
    function onPrompt(e: Event) {
      e.preventDefault();
      setEvent(e as PromptEvent);
    }
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (hidden || (!event && !ios)) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISSED, '1');
    } catch {}
    setHidden(true);
  }

  return (
    <aside className="card install" aria-label="Instalar o app">
      <p className="small">
        {event ? 'Instale o F-sports para abrir direto da tela inicial.' : 'Para instalar: toque em Compartilhar e depois em "Adicionar à Tela de Início".'}
      </p>
      <div className="row">
        {event && (
          <button type="button" className="btn btn-sm btn-accent" onClick={() => event.prompt().finally(dismiss)}>
            Instalar
          </button>
        )}
        <button type="button" className="btn btn-sm" onClick={dismiss}>Agora não</button>
      </div>
    </aside>
  );
}
