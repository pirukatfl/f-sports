'use client';

import { useState } from 'react';
import { shareOrCopy } from '@/lib/share';

/** Compartilha um texto já pronto; sem o compartilhar do aparelho, copia. */
export function ShareButton({ text, label, className = 'btn btn-accent btn-block' }: { text: string; label: string; className?: string }) {
  const [note, setNote] = useState('');
  async function share() {
    const result = await shareOrCopy(text);
    setNote(result === 'copied' ? 'Copiado. É só colar na conversa.' : result === 'failed' || result === 'retry' ? 'Não foi possível compartilhar. Tente de novo.' : '');
  }
  return (
    <div className="stack-xs">
      <button type="button" className={className} style={{ minHeight: 44 }} onClick={share}>
        {label}
      </button>
      <span className={note ? 'small muted' : 'sr-only'} role="status" aria-live="polite">{note}</span>
    </div>
  );
}
