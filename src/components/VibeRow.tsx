'use client';

import { useState, useTransition } from 'react';
import { Avatar } from '@/components/Avatar';
import { useToast } from '@/components/Toaster';
import type { MvpPerson, MvpResult } from '@/lib/mvp';
import { VIBES, VIBE_TITLE, VIBE_WHO, vibeError } from '@/lib/vibes';

/** Boca de cada rosto, de "abaixo" a "voou". O texto vai sempre junto. */
const MOUTH = ['M8 16q4-3.5 8 0', 'M8 15h8', 'M7.5 13.5q4.5 6 9 0z'];

/** Três rostos por colega, opcionais, gravados na hora. Tocar no marcado tira a nota. */
export function VibeRow({
  people,
  given,
  save,
}: {
  people: readonly MvpPerson[];
  given: Record<string, number>;
  save: (ratedId: string, vibe: number | null) => Promise<MvpResult>;
}) {
  const toast = useToast();
  const [mine, setMine] = useState(given);
  const [pending, start] = useTransition();

  function pick(id: string, value: number) {
    if (pending) return;
    const before = mine[id];
    const next = before === value ? null : value;
    setMine((m) => ({ ...m, [id]: next ?? 0 }));
    start(async () => {
      let r: MvpResult;
      try {
        r = await save(id, next);
      } catch {
        r = { ok: false, msg: vibeError(undefined) };
      }
      if (r.ok) return;
      setMine((m) => ({ ...m, [id]: before ?? 0 }));
      toast.error(r.msg);
    });
  }

  return (
    <section className="section" aria-label="Nota rápida">
      <details className="fold">
        <summary>
          <span className="label">{VIBE_TITLE}</span>
        </summary>
        <div className="stack" style={{ paddingTop: 'var(--gs)' }}>
          <p className="small muted">{VIBE_WHO}</p>
          <ul className="list">
            {people.map((p) => (
              <li key={p.user_id} className="entry">
                <span className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                  <Avatar src={p.avatar_url} name={p.name} size="sm" />
                  <span style={{ overflowWrap: 'anywhere' }}>{p.name}</span>
                </span>
                <span className="row" role="group" aria-label={`Como foi ${p.name}`}>
                  {VIBES.map((v, i) => (
                    <button key={v.value} type="button" className="btn btn-sm" aria-pressed={mine[p.user_id] === v.value} onClick={() => pick(p.user_id, v.value)}>
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M9 9.5h.01M15 9.5h.01" />
                        <path d={MOUTH[i]} />
                      </svg>
                      {v.label}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </details>
    </section>
  );
}
