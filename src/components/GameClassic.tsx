'use client';

import { useState, useTransition } from 'react';
import { versus, type Classic } from '@/lib/classics';
import type { TeamResult } from '@/lib/team';
import { ClubMark } from './ClubFlag';
import { useToast } from './Toaster';

/**
 * "Jogo clássico": quem administra marca se o jogo é o clássico do time (vale para jogo avulso e semanal).
 * Quem decide é set_game_classic; a action chega por props. O jogador comum só vê a etiqueta.
 */
export function GameClassic({
  gameId,
  classic,
  value,
  canSet,
  action,
}: {
  gameId: string;
  /** O clássico escolhido pelo time; null = o time não escolheu (a caixa fica desligada). */
  classic: Classic | null;
  value: boolean;
  canSet: boolean;
  action: (gameId: string, on: boolean) => Promise<TeamResult>;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [on, setOn] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setOn(value);
  }
  if (!classic) return null;

  const label = (
    <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
      <ClubMark club={classic.a} />
      <ClubMark club={classic.b} />
      <span>{`Jogo clássico: ${classic.name} (${versus(classic)})`}</span>
    </span>
  );
  if (!canSet) return on ? <p className="tag tag-dark">{label}</p> : null;

  return (
    <label className="check" style={{ minHeight: 44 }}>
      <input
        type="checkbox"
        checked={on}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          setOn(next);
          start(async () => {
            const r = await action(gameId, next);
            if (r.ok) toast.success(r.msg);
            else {
              setOn(!next);
              toast.error(r.msg);
            }
          });
        }}
      />
      {label}
    </label>
  );
}
