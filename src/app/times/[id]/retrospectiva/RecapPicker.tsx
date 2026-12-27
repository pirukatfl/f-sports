'use client';

import { useState } from 'react';
import { RoundImage } from '@/components/RoundImage';
import type { RecapItem, RecapKind } from '@/lib/recap';

const LABEL: Record<RecapKind, string> = { eu: 'Os meus números', time: 'Os números do time' };

/** Escolhe a imagem (a minha ou a do time) e o que entra nela; a prévia é o próprio arquivo que sai. */
export function RecapPicker({ base, items }: { base: string; items: Record<RecapKind, RecapItem[]> }) {
  const kinds = (['eu', 'time'] as const).filter((k) => items[k].length > 0);
  const [kind, setKind] = useState<RecapKind>(kinds[0] ?? 'time');
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const keys = items[kind].map((i) => i.key).filter((k) => !off.has(`${kind}:${k}`));
  const href = `${base}?tipo=${kind}&itens=${keys.join(',')}`;

  function toggle(key: string) {
    setOff((s) => {
      const next = new Set(s);
      if (!next.delete(`${kind}:${key}`)) next.add(`${kind}:${key}`);
      return next;
    });
  }

  return (
    <div className="stack">
      {kinds.length > 1 && (
        <div className="row" role="group" aria-label="Qual imagem">
          {kinds.map((k) => (
            <button key={k} type="button" className="btn btn-sm" style={{ minHeight: 44 }} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {LABEL[k]}
            </button>
          ))}
        </div>
      )}
      <fieldset className="stack-xs" style={{ border: 0, padding: 0 }}>
        <legend className="label muted">O que entra na imagem</legend>
        {items[kind].map((i) => (
          <label key={i.key} className="check">
            <input type="checkbox" checked={!off.has(`${kind}:${i.key}`)} onChange={() => toggle(i.key)} />
            <span>{`${i.value} ${i.label}`}</span>
          </label>
        ))}
      </fieldset>
      {keys.length === 0 ? (
        <p className="muted">Marque pelo menos um item para gerar a imagem.</p>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={href} src={href} alt={`Prévia: ${LABEL[kind].toLowerCase()}`} width={1080} height={1350} style={{ width: '100%', maxWidth: 360, height: 'auto', borderRadius: 'var(--r-md)' }} />
          <RoundImage href={href} file="retrospectiva.png" noun="imagem" />
        </>
      )}
    </div>
  );
}
