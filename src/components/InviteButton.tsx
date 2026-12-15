'use client';

import { useState } from 'react';
import { getInvite } from '@/app/times/actions';
import { inviteText, shareOrCopy } from '@/lib/share';

/**
 * "Convidar": abre o compartilhar do aparelho com o texto pronto (WhatsApp); sem ele, copia. Com o link já vindo
 * do servidor o envio sai no mesmo toque; sem link, ele é criado antes.
 */
export function InviteButton({
  teamId,
  teamName,
  sport,
  url,
  className = 'btn btn-accent btn-block',
  label = 'Convidar',
}: {
  teamId: string;
  teamName: string;
  sport: string;
  url: string | null;
  className?: string;
  label?: string;
}) {
  const [link, setLink] = useState(url);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [manual, setManual] = useState(false);

  async function invite() {
    if (busy) return;
    setBusy(true);
    setNote('');
    try {
      let to = link;
      if (!to) {
        const made = await getInvite(teamId);
        if (!made.ok) return setNote('Não foi possível gerar o convite. Tente de novo.');
        to = made.url;
        setLink(to);
      }
      const result = await shareOrCopy(inviteText(sport, teamName, to));
      if (result === 'copied') setNote('Convite copiado. É só colar na conversa.');
      if (result === 'retry') setNote('Link pronto. Toque de novo para enviar.');
      setManual(result === 'failed');
    } catch {
      setNote('Não foi possível gerar o convite. Tente de novo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-xs">
      <button type="button" className={className} style={{ minHeight: 44 }} aria-disabled={busy || undefined} onClick={invite}>
        {busy ? 'Abrindo…' : label}
      </button>
      {manual && link && <input className="input boxed" readOnly value={link} aria-label="Link de convite do time" />}
      <span className={note ? 'small muted' : 'sr-only'} role="status" aria-live="polite">{note}</span>
    </div>
  );
}
