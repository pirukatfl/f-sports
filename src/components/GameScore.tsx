'use client';

import { useState, useTransition } from 'react';
import { clampScore, scoreText, type Score } from '@/lib/score';
import type { TeamResult } from '@/lib/team';
import { useToast } from './Toaster';

/**
 * Placar do jogo em andamento (vermelho x azul). Quem administra ajusta com os botões e salva; o jogador comum só vê.
 * Quem decide é set_game_score; a action chega por props. `null` apaga o placar.
 */
export function GameScore({
  gameId,
  value,
  canSet,
  action,
}: {
  gameId: string;
  value: Score | null;
  canSet: boolean;
  action: (gameId: string, score: Score | null) => Promise<TeamResult>;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<Score>(value ?? { a: 0, b: 0 });
  const [seen, setSeen] = useState(value);
  if (value?.a !== seen?.a || value?.b !== seen?.b) {
    setSeen(value);
    setDraft(value ?? { a: 0, b: 0 });
  }

  if (!canSet) {
    return value ? (
      <section className="section">
        <span className="label accent">Placar</span>
        <p className="headline-md" aria-label={scoreText(value)}>{`Vermelho ${value.a} × ${value.b} Azul`}</p>
      </section>
    ) : null;
  }

  const save = (score: Score | null) =>
    start(async () => {
      const r = await action(gameId, score);
      if (r.ok) toast.success(r.msg);
      else toast.error(r.msg);
    });
  const step = (side: 'a' | 'b', by: number) => setDraft((d) => ({ ...d, [side]: clampScore(d[side] + by) }));
  const dirty = !value || value.a !== draft.a || value.b !== draft.b;

  return (
    <section className="section stack" style={{ gap: 'var(--gs)' }}>
      <span className="label accent">Placar</span>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        {(['a', 'b'] as const).map((side) => (
          <div key={side} className="stack-xs" style={{ alignItems: 'center' }}>
            <span className={`tag ${side === 'a' ? 'tag-home' : 'tag-dark'}`}>{side === 'a' ? 'Vermelho' : 'Azul'}</span>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <button type="button" className="btn btn-sm" disabled={pending} aria-label={`Tirar um gol do ${side === 'a' ? 'vermelho' : 'azul'}`} onClick={() => step(side, -1)}>
                −
              </button>
              <strong className="headline-md" style={{ minWidth: '2ch', textAlign: 'center' }} aria-live="polite">
                {draft[side]}
              </strong>
              <button type="button" className="btn btn-sm" disabled={pending} aria-label={`Somar um gol ao ${side === 'a' ? 'vermelho' : 'azul'}`} onClick={() => step(side, 1)}>
                +
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="row">
        <button type="button" className="btn btn-primary" style={{ minHeight: 44 }} disabled={pending || !dirty} onClick={() => save(draft)}>
          Salvar placar
        </button>
        {value && (
          <button type="button" className="btn" style={{ minHeight: 44 }} disabled={pending} onClick={() => save(null)}>
            Apagar placar
          </button>
        )}
      </div>
    </section>
  );
}
