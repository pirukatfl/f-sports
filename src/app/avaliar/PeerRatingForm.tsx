'use client';

import Link from 'next/link';
import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { SkillRatings } from '@/components/SkillRatings';
import { firstName } from '@/lib/lineup';
import {
  NOTHING_RATED,
  fmt,
  hasRatingFields,
  liveScore,
  peerSaved,
  raterNotice,
  ratingError,
  shirtLine,
  type RatingState,
  type RatingValues,
  type Skill,
} from '@/lib/ratings';
import { savePeerRatings } from './actions';

const INITIAL: RatingState = { ok: null };

type Props = {
  teamId: string;
  teamName: string;
  /** D-15: o dono do time abriu as notas, então quem recebe vê o nome de quem deu. */
  ratingsOpen: boolean;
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
 * Cabeçalho e notas para um colega num time. A página monta com key = time:colega, então trocar
 * de colega remonta tudo (nenhum valor de range vaza, Pitfall 4). Envio manual, como na
 * autoavaliação: sem `<form action>`, para o React não resetar os "Não sei" controlados.
 */
export function PeerRatingForm({
  teamId,
  teamName,
  ratingsOpen,
  rated,
  skills,
  initial,
  hints,
  selfOverall,
  teamOverall,
  hadRatings,
  next,
}: Props) {
  const [values, setValues] = useState<RatingValues>(initial);
  const [guard, setGuard] = useState<string | null>(null);
  // Mexeu depois do último envio: o sucesso anterior não vale mais para os valores na tela (IN-06).
  const [dirty, setDirty] = useState(false);
  const [state, dispatch, isPending] = useActionState(async (prev: RatingState, fd: FormData): Promise<RatingState> => {
    try {
      return await savePeerRatings(teamId, rated.user_id, prev, fd);
    } catch {
      // Falha de rede ou 5xx: a action rejeita; mostra o texto fixo.
      return { ok: false, error: ratingError(undefined, 'peer') };
    }
  }, INITIAL);
  const heading = useRef<HTMLHeadingElement>(null);
  const keys = skills.map((s) => s.key);
  const first = firstName(rated.name);
  const error = guard ?? (state.ok === false ? state.error : null);
  const saved = !guard && !dirty && state.ok === true ? peerSaved(first, state.cleared) : null;

  // Remonta a cada colega: abrir pela lista leva o foco ao nome (UI-SPEC, Acessibilidade).
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <>
      <section className="section strong roomy">
        <Link
          className="btn btn-sm mobile-only"
          href={`/avaliar?time=${teamId}`}
          style={{ minHeight: 44, alignSelf: 'flex-start' }}
        >
          Voltar aos colegas
        </Link>
        <div className="stack-xs">
          <span className="label accent">{`Avaliando // ${shirtLine(rated.number, rated.position)}`}</span>
          <h2 ref={heading} tabIndex={-1} className="headline" style={{ overflowWrap: 'anywhere' }}>
            {rated.name}
          </h2>
        </div>
        <div className="row">
          <div className="stat">
            <span className="label">Autoavaliação</span>
            <span className="headline-md num">{fmt(selfOverall, '--')}</span>
          </div>
          <div className="stat">
            <span className="label">Média time</span>
            <span className="headline-md num">{fmt(teamOverall)}</span>
          </div>
          {/* Sem aria-live: mudaria a cada passo do range. */}
          <div className="stat mine">
            <span className="label">Sua nota</span>
            <span className="headline-md num">{fmt(liveScore(values, keys), '--')}</span>
          </div>
        </div>
      </section>
      <section className="section roomy">
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (isPending) return;
            setGuard(null);
            setDirty(false);
            // Lido antes do fieldset ficar disabled (campos desabilitados não entram no FormData).
            const fd = new FormData(e.currentTarget);
            // Nenhuma nota e nenhum "Não sei" sobre nota salva: não há o que enviar (sem chamada ao servidor).
            if (!hasRatingFields(fd)) {
              setGuard(NOTHING_RATED);
              return;
            }
            startTransition(() => dispatch(fd));
          }}
        >
          <SkillRatings
            skills={skills}
            value={values}
            onChange={(k, v) => {
              setValues((cur) => ({ ...cur, [k]: v }));
              setDirty(true);
              setGuard(null);
            }}
            hints={hints}
            disabled={isPending}
            idPrefix="peer"
            legend={`Notas para ${rated.name}`}
          />
          <p className="muted">{`Sua avaliação entra na média de ${first} apenas neste time (${teamName}).`}</p>
          {/* D-07/D-15: quem avalia sabe quem vê o autor da nota. Cor normal (não .muted), sempre, sem fechar. */}
          <p id="quem-ve">{raterNotice(ratingsOpen, first)}</p>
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
            <>
              <p className="alert ok" aria-hidden="true">
                {saved}
              </p>
              {next && (
                <Link className="btn btn-sm" href={next.href} style={{ minHeight: 44, alignSelf: 'flex-start' }}>
                  {`Avaliar ${next.first}`}
                </Link>
              )}
            </>
          )}
          <button
            type="submit"
            className="btn btn-accent btn-block"
            // Só aria-disabled: `disabled` tiraria o foco do botão a cada envio (WR-04); o onSubmit ignora o clique.
            aria-disabled={isPending}
            aria-describedby="quem-ve"
            style={isPending ? { opacity: 0.5, cursor: 'progress' } : undefined}
          >
            {isPending ? 'Enviando…' : hadRatings ? 'Atualizar avaliação' : 'Enviar avaliação'}
          </button>
        </form>
      </section>
    </>
  );
}
