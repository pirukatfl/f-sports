'use client';

import { useState } from 'react';

export function CopyButton({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-accent btn-block"
      onClick={() => navigator.clipboard.writeText(text).then(() => setOk(true))}
    >
      {ok ? 'Link copiado' : 'Copiar link de convite'}
    </button>
  );
}
