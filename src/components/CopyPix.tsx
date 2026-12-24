'use client';

import { useToast } from '@/components/Toaster';

/** Copia a chave Pix para colar no app do banco. */
export function CopyPix({ value }: { value: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className="btn btn-sm"
      style={{ minHeight: 44, flex: 'none' }}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          toast.success('Chave Pix copiada.');
        } catch {
          toast.error('Não foi possível copiar. Selecione a chave e copie.');
        }
      }}
    >
      Copiar Pix
    </button>
  );
}
