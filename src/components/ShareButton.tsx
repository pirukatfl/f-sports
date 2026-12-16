'use client';

import { useToast } from '@/components/Toaster';
import { shareOrCopy } from '@/lib/share';

/** Compartilha um texto já pronto; sem o compartilhar do aparelho, copia. */
export function ShareButton({ text, label, className = 'btn btn-accent btn-block' }: { text: string; label: string; className?: string }) {
  const toast = useToast();
  async function share() {
    const result = await shareOrCopy(text);
    if (result === 'copied') toast.success('Copiado. É só colar na conversa.');
    if (result === 'failed' || result === 'retry') toast.error('Não foi possível compartilhar. Tente de novo.');
  }
  return (
    <button type="button" className={className} style={{ minHeight: 44 }} onClick={share}>
      {label}
    </button>
  );
}
