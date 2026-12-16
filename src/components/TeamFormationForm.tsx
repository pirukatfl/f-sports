'use client';

import { useToast } from '@/components/Toaster';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { FormationSelect } from '@/components/FormationSelect';
import { FORMATION_COPY, checkFormation, countLabel, formationIssue } from '@/lib/formation';
import { gameSpots, lineShift, placesChange, shiftText, type Presence } from '@/lib/game';
import { firstName } from '@/lib/lineup';
import { CONFIRM_SHRINK, benchText, benchedBy, formationMoved, teamError, teamShrinkQuestion, type TeamResult } from '@/lib/team';

/** Formação escolhida, para a prévia do campinho: as últimas linhas válidas, ou null = a formação de hoje do time. */
export type FormationDraft = { lines: number[] | null; valid: boolean };
/** Jogo aberto ou começado do time: as vagas dele seguem a formação. */
export type FormationGame = { list: Presence[]; reserves: number };
export const NO_DRAFT: FormationDraft = { lines: null, valid: true };

/**
 * Formação do time (D-01), igual para o dono e para o admin: cada página passa a sua action em `save`.
 * Envio manual (onSubmit + transição), sem `<form action>`: o React resetaria o campo controlado após o envio.
 */
export function TeamFormationForm({
  current,
  sportFormation,
  goalkeeper,
  starters,
  players,
  save,
  onDraft,
  onSaved,
  onCancel,
  submitClassName,
  game,
}: {
  current: string;
  sportFormation: string;
  goalkeeper: boolean;
  /** Titulares do time hoje. */
  starters: number;
  players: { user_id: string; name: string; slot: number | null }[];
  save: (form: FormData) => Promise<TeamResult>;
  onDraft: (draft: FormationDraft) => void;
  onSaved: (msg: string) => void;
  onCancel?: () => void;
  submitClassName: string;
  /** Ausente sem jogo. */
  game?: FormationGame;
}) {
  const id = useId();
  const [text, setText] = useState(current);
  const [lastValid, setLastValid] = useState<number[]>(() => checkFormation(current, goalkeeper)?.lines ?? [1]);
  const [showIssue, setShowIssue] = useState(false);
  const toast = useToast();
  // Só a formação que mudou por fora fica no formulário; as outras falhas são toast.
  const [failure, setFailure] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLSelectElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  const parsed = checkFormation(text, goalkeeper);
  // A página atualizada trouxe outra formação: sem edição, o campo a acompanha; com edição, ela fica e o aviso aparece.
  const [base, setBase] = useState(current);
  if (current !== base) {
    const mine = parsed ? parsed.lines.join('-') : text;
    setBase(current);
    if (mine === base) {
      setText(current);
      setLastValid(checkFormation(current, goalkeeper)?.lines ?? lastValid);
    } else setFailure(mine === current ? null : formationMoved(current));
  }
  const issue = formationIssue(text, goalkeeper);
  const invalidText = showIssue && issue ? FORMATION_COPY.get(issue) : undefined;
  const error = invalidText || failure;
  const benched = parsed
    ? benchedBy(players.map((p) => ({ name: firstName(p.name), slot: p.slot })), parsed.starters)
    : [];
  const shrinking = benched.length > 0;

  // Jogo com lista (D-04): o total novo de vagas e quem muda de situação, antes de salvar. Ninguém sai da lista.
  const spots = (n: number) => gameSpots(n, goalkeeper, game?.reserves ?? 0);
  const total = (n: number) => spots(n).line + spots(n).goal;
  const places = game && parsed && placesChange(total(starters), total(parsed.starters));
  const shift =
    game && parsed && places &&
    shiftText(lineShift(game.list, spots(parsed.starters).line), new Map(players.map((p) => [p.user_id, p.name])));

  // Salvou e o formulário continua na tela (admin): a confirmação some e o foco vai para "Salvar formação".
  const refocus = useRef(false);
  useEffect(() => {
    if (!shrinking && refocus.current) {
      refocus.current = false;
      submitRef.current?.focus();
    }
  }, [shrinking]);

  function change(v: string) {
    const next = checkFormation(v, goalkeeper);
    setText(v);
    setFailure(null);
    if (next) {
      setShowIssue(false);
      setLastValid(next.lines);
    }
    onDraft(next?.lines.join('-') === current ? NO_DRAFT : { lines: next?.lines ?? lastValid, valid: next !== null });
  }

  /** onSaved vai na mesma transição da página revalidada: a formação nova e o fim da edição aparecem juntos. */
  function send(confirmed: boolean): Promise<TeamResult> {
    const fd = new FormData();
    fd.set('formation', text);
    fd.set('base', current);
    if (confirmed) fd.set('confirm', '1');
    return new Promise((resolve) => {
      startTransition(async () => {
        let r: TeamResult;
        try {
          r = await save(fd);
        } catch {
          r = { ok: false, msg: teamError(undefined, 'dono', 'time') }; // rede ou 5xx: texto genérico
        }
        if (r.ok) startTransition(() => onSaved(r.msg));
        resolve(r);
      });
    });
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    if (!parsed) {
      setShowIssue(true);
      return;
    }
    // Com gente nas vagas que somem, só a confirmação salva: Enter no campo abre a pergunta ou volta o foco a ela.
    if (shrinking) {
      const box = confirmRef.current;
      const question = box?.querySelector('[role="group"]');
      if (question) question.querySelector<HTMLButtonElement>('button:not(.danger)')?.focus();
      else box?.querySelector('button')?.click();
      return;
    }
    setFailure(null);
    const r = await send(false);
    if (r.ok) return;
    if (r.moved) setFailure(r.msg);
    else toast.error(r.msg);
    // Alguém entrou numa vaga que some, ou a formação mudou: a página atualizada pode trocar este botão pela
    // confirmação e o foco se perderia.
    if (r.moved || r.msg === CONFIRM_SHRINK) inputRef.current?.focus();
  }

  function cancel() {
    if (!isPending) onCancel?.();
  }

  return (
    <form
      noValidate
      className="stack"
      style={{ gap: 'var(--gs)' }}
      onSubmit={submit}
      onKeyDown={(e) => {
        // Na lista, Esc fecha as opções: não pode descartar a edição junto.
        if (e.key === 'Escape' && !(e.target instanceof HTMLSelectElement)) cancel();
      }}
    >
      <FormationSelect
        label="Formação do time"
        value={text}
        onChange={change}
        goalkeeper={goalkeeper}
        initial={current}
        standard={sportFormation}
        selectRef={inputRef}
        pending={isPending}
        describedBy={error ? `${id}-ajuda ${id}-erro` : `${id}-ajuda`}
        invalid={Boolean(error)}
        onBlur={() => {
          if (!parsed) setShowIssue(true);
        }}
      />
      <p className="muted" id={`${id}-ajuda`}>
        {goalkeeper
          ? 'Só os jogadores de linha, de trás para a frente. O goleiro segue o esporte.'
          : 'Só os jogadores de linha, de trás para a frente, separados por hífen.'}
      </p>
      <div className="stack-xs num" aria-live="polite">
        <p className={parsed ? undefined : 'muted'} style={parsed ? { fontWeight: 500 } : undefined}>
          {countLabel(parsed?.lines ?? null, goalkeeper)}
        </p>
        {places && <p>{places}</p>}
        {shift && <p>{shift}</p>}
      </div>

      {/* onMouseDown: sem tirar o foco do campo, o erro do onBlur não empurra o botão para baixo no meio do clique. */}
      {(parsed ? parsed.lines.join('-') : text) !== sportFormation && (
        <div className="row">
          <button
            type="button"
            className="btn btn-sm"
            style={{ minHeight: 44 }}
            aria-disabled={isPending || undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (isPending) return;
              change(sportFormation);
              inputRef.current?.focus(); // este botão some
            }}
          >
            Usar padrão do esporte: {sportFormation}
          </button>
        </div>
      )}

      <p className="num" aria-live="polite">{benchText(benched)}</p>
      {error && <p className={invalidText ? 'alert' : 'alert warn'} role="alert" id={`${id}-erro`}>{error}</p>}

      <div className="row">
        {shrinking && parsed ? (
          <div ref={confirmRef} className="stack-xs">
            <ConfirmInline
              trigger="Salvar formação"
              triggerClassName={submitClassName}
              question={teamShrinkQuestion(parsed.starters, benched.map((p) => p.name))}
              confirmLabel="Diminuir titulares"
              cancelLabel={`Manter ${starters} titulares`}
              pendingLabel="Salvando…"
              groupLabel="Confirmar diminuir titulares"
              onConfirm={async () => {
                setFailure(null);
                refocus.current = true; // antes do await: a página revalidada pode desmontar a confirmação
                const r = await send(true);
                if (r.ok) return null;
                refocus.current = false;
                if (!r.moved) return r.msg;
                // O aviso fica no formulário, que continua na tela se a confirmação sumir: aqui só fecha a pergunta.
                setFailure(r.msg);
                inputRef.current?.focus();
                return '';
              }}
            />
          </div>
        ) : (
          // Só aria-disabled: `disabled` tiraria o foco do botão durante o envio.
          <button ref={submitRef} type="submit" className={submitClassName} aria-disabled={isPending || undefined}>
            {isPending ? 'Salvando…' : 'Salvar formação'}
          </button>
        )}
        {onCancel && (
          <button
            type="button"
            className="btn"
            aria-disabled={isPending || undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={cancel}
          >
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
