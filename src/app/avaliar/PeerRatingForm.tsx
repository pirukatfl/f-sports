'use client';

import { useActionState, useState, useTransition } from 'react';
import { SkillRatings } from '@/components/SkillRatings';
import { firstName } from '@/lib/lineup';
import {
  NOTHING_RATED,
  peerSaved,
  ratingError,
  type RatingState,
  type RatingValues,
  type Skill,
} from '@/lib/ratings';
import { savePeerRatings } from './actions';

const INITIAL: RatingState = { ok: null };

type Props = {
  teamId: string;
  teamName: string;
  rated: { user_id: string; name: string; number: number | null; position: string | null };
  skills: Skill[];
  initial: RatingValues;
  hints: Record<string, string>;
  selfOverall: number | null;
  teamOverall: number | null;
  hadRatings: boolean;
  next: { href: string; first: string } | null;
};

/**
 * Notas para um colega num time. A página monta com key = time:colega, então trocar de colega
 * remonta tudo (nenhum valor de range vaza). Envio manual, como na autoavaliação: sem reset do form.
 */
export function PeerRatingForm({ teamId, teamName, rated, skills, initial, hints, hadRatings }: Props) {
  const [values, setValues] = useState<RatingValues>(initial);
  const [guard, setGuard] = useState<string | null>(null);
  const [state, dispatch, isPending] = useActionState(async (prev: RatingState, fd: FormData): Promise<RatingState> => {
    try {
      return await savePeerRatings(teamId, rated.user_id, prev, fd);
    } catch {
      // Falha de rede ou 5xx: a action rejeita; mostra o texto fixo.
      return { ok: false, error: ratingError(undefined, 'peer') };
    }
  }, INITIAL);
  const [, startTransition] = useTransition();
  const first = firstName(rated.name);
  const error = guard ?? (state.ok === false ? state.error : null);

  return (
    <>
      <h2 className="headline" style={{ overflowWrap: 'anywhere' }}>
        {rated.name}
      </h2>
      <section className="section roomy">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            setGuard(null);
            // Tudo "Não sei" e nada salvo antes: não há o que enviar (sem chamada ao servidor).
            if (!hadRatings && Object.values(values).every((v) => v === null)) {
              setGuard(NOTHING_RATED);
              return;
            }
            // Lido antes do fieldset ficar disabled (campos desabilitados não entram no FormData).
            const fd = new FormData(e.currentTarget);
            startTransition(() => dispatch(fd));
          }}
        >
          <SkillRatings
            skills={skills}
            value={values}
            onChange={(k, v) => setValues((cur) => ({ ...cur, [k]: v }))}
            hints={hints}
            disabled={isPending}
            idPrefix="peer"
            legend={`Notas para ${rated.name}`}
          />
          <p className="muted">{`Sua avaliação entra na média de ${first} apenas dentro do ${teamName}.`}</p>
          {error && (
            <p className="alert" role="alert">
              {error}
            </p>
          )}
          {!guard && state.ok === true && (
            <p className="alert ok" role="status">
              {peerSaved(first, state.cleared)}
            </p>
          )}
          <button
            type="submit"
            className="btn btn-accent btn-block"
            disabled={isPending}
            aria-disabled={isPending}
            style={isPending ? { opacity: 0.5, cursor: 'progress' } : undefined}
          >
            {isPending ? 'Enviando…' : 'Enviar avaliação'}
          </button>
        </form>
      </section>
    </>
  );
}
