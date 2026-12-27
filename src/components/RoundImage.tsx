'use client';

import { useRef, useState } from 'react';
import { useToast } from '@/components/Toaster';
import { shareFile } from '@/lib/share';

/** Imagem da rodada em um toque: abre o "Compartilhar" do aparelho; onde ele não manda arquivo, baixa. */
export function RoundImage({ href, file: fileName = 'rodada.png', noun = 'imagem da rodada' }: { href: string; file?: string; noun?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const file = useRef<{ href: string; file: File } | null>(null);
  const link = useRef<HTMLAnchorElement>(null);

  async function share() {
    setBusy(true);
    try {
      if (file.current?.href !== href) {
        const res = await fetch(href, { cache: 'no-store' });
        if (!res.ok) throw new Error('imagem');
        file.current = { href, file: new File([await res.blob()], fileName, { type: 'image/png' }) };
      }
      const r = await shareFile(file.current.file);
      if (r === 'unsupported') link.current?.click();
      else if (r === 'retry') toast.show('info', 'Imagem pronta: toque de novo para compartilhar.');
      else if (r === 'failed') toast.error(`Não deu para compartilhar. Use "Baixar ${noun}".`);
    } catch {
      toast.error('Não foi possível gerar a imagem. Tente de novo.');
    }
    // A noite pode ter mudado: o próximo toque gera de novo, menos quando só falta repetir o gesto.
    setBusy(false);
  }

  return (
    <div className="row">
      <button type="button" className="btn" style={{ minHeight: 44 }} disabled={busy} onClick={share}>
        {busy ? 'Gerando…' : `Compartilhar ${noun}`}
      </button>
      <a ref={link} className="btn" style={{ minHeight: 44 }} href={href} download={fileName}>
        {`Baixar ${noun}`}
      </a>
    </div>
  );
}
