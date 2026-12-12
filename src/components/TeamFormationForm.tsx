'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { FORMATION_COPY, checkFormation, countLabel, formationIssue } from '@/lib/formation';
import { firstName } from '@/lib/lineup';
import { CONFIRM_SHRINK, benchText, benchedBy, teamError, teamShrinkQuestion, type TeamResult } from '@/lib/team';

/** Formação digitada, para a prévia do campinho: as últimas linhas válidas. */
export type FormationDraft = { lines: number[]; valid: boolean };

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
}: {
  current: string;
  sportFormation: string;
  goalkeeper: boolean;
  /** Titulares do time hoje. */
  starters: number;
  players: { name: string; slot: number | null }[];
  save: (form: FormData) => Promise<TeamResult>;
  onDraft: (draft: FormationDraft) => void;
  onSaved: (msg: string) => void;
  onCancel?: () => void;
  submitClassName: string;
}) {
  const id = useId();
  const [text, setText] = useState(current);
  const [lastValid, setLastValid] = useState<number[]>(() => checkFormation(current, goalkeeper)?.lines ?? [1]);
  const [showIssue, setShowIssue] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);

  const parsed = checkFormation(text, goalkeeper);
  const issue = formationIssue(text, goalkeeper);
  const error = (showIssue && issue && FORMATION_COPY.get(issue)) || failure;
  const benched = parsed
    ? benchedBy(players.map((p) => ({ name: firstName(p.name), slot: p.slot })), parsed.starters)
    : [];
  const shrinking = benched.length > 0;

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
    onDraft({ lines: next?.lines ?? lastValid, valid: next !== null });
  }

  /** onSaved vai na mesma transição da página revalidada: a formação nova e o fim da edição aparecem juntos. */
  function send(confirmed: boolean): Promise<TeamResult> {
    const fd = new FormData();
    fd.set('formation', text);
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
    setFailure(r.msg);
    // Alguém entrou numa vaga que some: a página atualizada troca este botão pela confirmação e o foco se perderia.
    if (r.msg === CONFIRM_SHRINK) inputRef.current?.focus();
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
        if (e.key === 'Escape') cancel();
      }}
    >
      <label className="field">
        <span>Formação do time</span>
        <input
          ref={inputRef}
          className="input"
          name="formation"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          placeholder={sportFormation}
          value={text}
          readOnly={isPending}
          aria-describedby={error ? `${id}-ajuda ${id}-erro` : `${id}-ajuda`}
          aria-invalid={error ? true : undefined}
          onChange={(e) => change(e.target.value)}
          onBlur={() => {
            if (!parsed) setShowIssue(true);
          }}
        />
      </label>
      <p className="muted" id={`${id}-ajuda`}>
        {goalkeeper
          ? 'Só os jogadores de linha, de trás para a frente. O goleiro segue o esporte.'
          : 'Só os jogadores de linha, de trás para a frente, separados por hífen.'}
      </p>
      <p className={parsed ? 'num' : 'num muted'} style={parsed ? { fontWeight: 500 } : undefined} aria-live="polite">
        {countLabel(parsed?.lines ?? null, goalkeeper)}
      </p>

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
      {error && <p className="alert" role="alert" id={`${id}-erro`}>{error}</p>}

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
                refocus.current = true; // antes do await: a página revalidada pode desmontar a confirmação
                const r = await send(true);
                if (r.ok) return null;
                refocus.current = false;
                return r.msg;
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
