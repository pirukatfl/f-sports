'use client';

import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { goalText, sideName, type NightMatch, type NightPlayer, type NightSide } from '@/lib/night';

type Avatars = Record<string, string | null>;
/** Sem toque, a pergunta some sozinha na quadra (cada passo ganha o seu tempo). */
const GONE_AFTER = 8000;

/** Quem fez e, depois, quem deu o passe. Cada toque já grava; pular sempre pode. */
export function GoalAuthor({
  players,
  avatars,
  timed,
  save,
  done,
}: {
  players: readonly NightPlayer[];
  avatars?: Avatars;
  timed?: boolean;
  save: (scorer: string | null, assist: string | null, own: boolean) => void;
  done: () => void;
}) {
  const [scorer, setScorer] = useState<string | null>(null);
  const close = useRef(done);
  close.current = done;
  useEffect(() => {
    if (!timed) return;
    const t = window.setTimeout(() => close.current(), GONE_AFTER);
    return () => window.clearTimeout(t);
  }, [timed, scorer]);

  function pick(id: string) {
    if (scorer) {
      save(scorer, id, false);
      return done();
    }
    save(id, null, false);
    if (players.length < 2) return done();
    setScorer(id);
  }

  const question = scorer ? 'Passe de quem?' : 'Quem fez?';
  return (
    <div className="scorer" role="group" aria-label={question}>
      <strong aria-live="polite">{question}</strong>
      <div className="row">
        {players
          .filter((p) => p.id !== scorer)
          .map((p) => (
            <button key={p.id} type="button" className="btn" onClick={() => pick(p.id)}>
              <Avatar src={avatars?.[p.id] ?? null} name={p.name} size="sm" />
              {p.name}
            </button>
          ))}
      </div>
      <div className="row">
        {!scorer && (
          <button type="button" className="btn btn-sm" onClick={() => { save(null, null, true); done(); }}>
            Gol contra
          </button>
        )}
        <button type="button" className="btn btn-sm" onClick={done}>
          Pular
        </button>
      </div>
    </div>
  );
}

/** Os gols de uma partida, com quem fez. Com `save`, dá para dizer ou trocar o autor. */
export function GoalList({
  sides,
  match,
  avatars,
  save,
}: {
  sides: readonly NightSide[];
  match: NightMatch;
  avatars?: Avatars;
  save?: (goalId: string, scorer: string | null, assist: string | null, own: boolean) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="goals" aria-label={`Gols da partida ${match.seq}`}>
      {match.goals.map((g) => (
        <li key={g.id} className="stack-xs">
          <span className="row between">
            <span className="small">{`${sideName(sides, g.side)}: ${goalText(sides, g)}`}</span>
            {save && (
              <button type="button" className="btn btn-sm" aria-expanded={open === g.id} onClick={() => setOpen(open === g.id ? null : g.id)}>
                {g.scorer || g.own_goal ? 'Trocar' : 'Quem fez?'}
              </button>
            )}
          </span>
          {save && open === g.id && (
            <GoalAuthor
              players={sides.find((s) => s.side === g.side)?.players ?? []}
              avatars={avatars}
              save={(scorer, assist, own) => save(g.id, scorer, assist, own)}
              done={() => setOpen(null)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
