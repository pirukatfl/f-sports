'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Avatar } from '@/components/Avatar';
import { Pitch } from '@/components/Pitch';
import { RosterPanel } from '@/components/RosterPanel';
import { SLOTS, SLOT_POSITION, benchLabel, describeMove, firstName } from '@/lib/lineup';
import type { Player } from '@/lib/types';
import { moveToSlot } from './actions';

type Message = { kind: 'ok' | 'erro'; text: string };

/** Editor da escalação, só para o dono: escolhe um jogador (elenco ou campinho) e depois o destino. */
export function LineupBoard({
  teamId,
  players,
  meId,
  pitchHead,
  rosterHead,
}: {
  teamId: string;
  players: Player[];
  meId: string;
  pitchHead: React.ReactNode;
  rosterHead: React.ReactNode;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [isPending, startTransition] = useTransition();
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Derivado a cada render: as props revalidadas trazem os valores novos; quem saiu do time fecha o painel.
  const sel = players.find((p) => p.user_id === selected);

  useEffect(() => {
    if (selected) titleRef.current?.focus();
  }, [selected]);

  function toggle(userId: string) {
    if (userId === selected) {
      setSelected(null);
      return;
    }
    setSelected(userId);
    setMessage(null);
  }

  function move(target: number | null) {
    if (!sel || target === sel.slot) return;
    const text = describeMove(players, sel.user_id, target);
    startTransition(async () => {
      const res = await moveToSlot(teamId, sel.user_id, target);
      setMessage(res.ok ? { kind: 'ok', text } : { kind: 'erro', text: res.error });
    });
  }

  return (
    <>
      <section className="section strong tinted">
        {pitchHead}
        <Pitch players={players} />
      </section>

      <section className="section">
        {rosterHead}
        <RosterPanel players={players} meId={meId} selectedId={selected} onSelect={toggle} disabled={isPending} />
      </section>

      {sel && (
        <section className="picker" role="region" aria-label={`Escalar ${sel.name}`}>
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div className="row">
              <Avatar src={sel.avatar_url} name={sel.name} decorative />
              <div className="stack-xs">
                <span className="label accent">Escalando</span>
                <h2 ref={titleRef} tabIndex={-1}>{sel.name}</h2>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => setSelected(null)}>Fechar</button>
          </div>

          <p role="status" aria-live="polite">
            {isPending ? 'Salvando…' : message?.kind === 'ok' ? message.text : ''}
          </p>
          {message?.kind === 'erro' && <p className="alert" role="alert">{message.text}</p>}

          <div className="picker-body">
            <div className="stack-xs">
              <span className="label muted">Destino</span>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 'var(--gs)' }}>
                {SLOTS.map((n) => {
                  const occupant = players.find((p) => p.slot === n);
                  return (
                    <button
                      key={n}
                      type="button"
                      className="btn dest"
                      aria-pressed={sel.slot === n}
                      disabled={isPending}
                      onClick={() => move(n)}
                    >
                      <span>{n} · {SLOT_POSITION[n]}</span>
                      <span className="label">{occupant ? firstName(occupant.name) : 'vago'}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  className="btn dest"
                  aria-pressed={sel.slot === null}
                  disabled={isPending}
                  onClick={() => move(null)}
                >
                  <span>Banco</span>
                  <span className="label">{benchLabel(players, sel.user_id)}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
