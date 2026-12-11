'use client';

import { useActionState, useState, useTransition } from 'react';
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
  const [guard, setGuard] = useState<string | null>(null);
  // Mexeu depois do último envio: o sucesso anterior não vale mais para os valores na tela (IN-06).
  const [dirty, setDirty] = useState(false);
  const [state, dispatch, isPending] = useActionState(async (prev: RatingState, fd: FormData): Promise<RatingState> => {
    try {
      return await saveSelfRatings(sport, prev, fd);
    } catch {
      // Falha de rede ou 5xx: a action rejeita; mostra o texto fixo.
      return { ok: false, error: ratingError(undefined, 'self') };
    }
  }, INITIAL);
  const [, startTransition] = useTransition();
  const keys = skills.map((s) => s.key);
  const error = guard ?? (state.ok === false ? state.error : null);
  const saved = !guard && !dirty && state.ok === true ? (state.cleared ? SELF_CLEARED : SELF_SAVED) : null;

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        setGuard(null);
        setDirty(false);
        // Lido antes do fieldset ficar disabled (campos desabilitados não entram no FormData).
        const fd = new FormData(e.currentTarget);
        // Nenhuma nota e nenhum "Não sei" sobre nota salva: não há o que enviar (IN-04).
        if (!hasRatingFields(fd)) {
          setGuard(NOTHING_RATED);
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
          setDirty(true);
          setGuard(null);
        }}
        disabled={isPending}
        idPrefix={`self-${sport}`}
        legend={`Autoavaliação de ${sportLabel}`}
      />
      {/* Regiões vivas sempre montadas (só o texto muda) para o leitor de tela anunciar (IN-05);
          esvaziam durante o envio, para o mesmo texto ser anunciado de novo. Os .alert visíveis repetem o texto. */}
      <p className="sr-only" role="alert">
        {isPending ? '' : error}
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {isPending ? '' : saved}
      </p>
      {error && (
        <p className="alert" aria-hidden="true">
          {error}
        </p>
      )}
      {saved && (
        <p className="alert ok" aria-hidden="true">
          {saved}
        </p>
      )}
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
