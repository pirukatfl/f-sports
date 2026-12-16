'use client';

import { useToast } from '@/components/Toaster';
import { startTransition, useActionState, useState } from 'react';
import { SkillRatings } from '@/components/SkillRatings';
import {
  NOTHING_RATED,
  SELF_CLEARED,
  SELF_SAVED,
  fmt,
  hasRatingFields,
  liveScore,
  ratingError,
  type RatingState,
  type RatingValues,
  type Skill,
} from '@/lib/ratings';
import { saveSelfRatings } from './actions';

const INITIAL: RatingState = { ok: null };

/**
 * Autoavaliação de um esporte. Envio manual (onSubmit + startTransition), sem `<form action>`:
 * o React resetaria o formulário após o sucesso e os "Não sei" controlados voltariam ao estado inicial.
 */
export function SelfRatingForm({
  sport,
  sportLabel,
  skills,
  initial,
  submitLabel,
}: {
  sport: string;
  sportLabel: string;
  skills: Skill[];
  initial: RatingValues;
  submitLabel: string;
}) {
  const [values, setValues] = useState<RatingValues>(initial);
  const toast = useToast();
  const [, dispatch, isPending] = useActionState(async (prev: RatingState, fd: FormData): Promise<RatingState> => {
    // O aviso sai daqui, e não de um efeito, para o StrictMode não repetir.
    let r: RatingState;
    try {
      r = await saveSelfRatings(sport, prev, fd);
    } catch {
      // Falha de rede ou 5xx: a action rejeita; mostra o texto fixo.
      r = { ok: false, error: ratingError(undefined, 'self') };
    }
    if (r.ok === true) toast.success(r.cleared ? SELF_CLEARED : SELF_SAVED);
    else if (r.ok === false) toast.error(r.error);
    return r;
  }, INITIAL);
  const keys = skills.map((s) => s.key);

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        // Lido antes do fieldset ficar disabled (campos desabilitados não entram no FormData).
        const fd = new FormData(e.currentTarget);
        // Nenhuma nota e nenhum "Não sei" sobre nota salva: não há o que enviar (IN-04).
        if (!hasRatingFields(fd)) {
          toast.warning(NOTHING_RATED);
          return;
        }
        startTransition(() => dispatch(fd));
      }}
    >
      <div className="row between">
        <span className="label">{sportLabel}</span>
        <div className="stat">
          <span className="label">Sua nota geral</span>
          <span className="headline-md num">{fmt(liveScore(values, keys), '--')}</span>
        </div>
      </div>
      <SkillRatings
        skills={skills}
        value={values}
        onChange={(k, v) => {
          setValues((cur) => ({ ...cur, [k]: v }));
        }}
        disabled={isPending}
        idPrefix={`self-${sport}`}
        legend={`Autoavaliação de ${sportLabel}`}
      />
      <button
        type="submit"
        className="btn btn-accent btn-block"
        // Só aria-disabled: `disabled` tiraria o foco do botão a cada envio (WR-04); o onSubmit ignora o clique.
        aria-disabled={isPending}
        style={isPending ? { opacity: 0.5, cursor: 'progress' } : undefined}
      >
        {isPending ? 'Salvando…' : submitLabel}
      </button>
    </form>
  );
}
