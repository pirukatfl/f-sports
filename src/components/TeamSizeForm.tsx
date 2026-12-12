'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { RESERVES_ERROR, parseReserves, rosterText, teamError, totalText, type TeamResult } from '@/lib/team';

/**
 * Tamanho do time (D-02), igual para o dono e para o admin: cada página passa a sua action em `save`.
 * Nada aqui é destrutivo: um limite menor que o elenco só impede gente nova de entrar.
 */
export function TeamSizeForm({
  starters,
  members,
  reserves,
  save,
  className,
  title,
  submitClassName,
}: {
  starters: number;
  members: number;
  /** null = sem limite. */
  reserves: number | null;
  save: (form: FormData) => Promise<TeamResult>;
  className: string;
  title: React.ReactNode;
  submitClassName: string;
}) {
  const id = useId();
  const [limited, setLimited] = useState(reserves !== null);
  const [text, setText] = useState(reserves === null ? '' : String(reserves));
  const [result, setResult] = useState<TeamResult | null>(null);
  const [isPending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const n = parseReserves(text);
  const error = result && !result.ok ? result.msg : null;

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    if (limited && n === undefined) {
      setResult({ ok: false, msg: RESERVES_ERROR });
      inputRef.current?.focus();
      return;
    }
    const fd = new FormData();
    if (limited) {
      fd.set('limit', 'on');
      fd.set('reserves', text);
    }
    setResult(null);
    startTransition(async () => {
      let r: TeamResult;
      try {
        r = await save(fd);
      } catch {
        r = { ok: false, msg: teamError(undefined, 'dono', 'time') }; // rede ou 5xx: texto genérico
      }
      startTransition(() => setResult(r));
    });
  }

  return (
    <form noValidate className={className} style={{ gap: 'var(--gm)' }} onSubmit={submit}>
      {title}
      <label className="check">
        <input
          type="checkbox"
          checked={limited}
          onChange={(e) => {
            if (isPending) return;
            setLimited(e.target.checked);
            setResult(null);
          }}
        />
        <span>Limitar o tamanho do time</span>
      </label>

      {limited ? (
        <>
          <div className="stack-xs">
            <label className="field">
              <span>Reservas</span>
              <input
                ref={inputRef}
                className="input short"
                name="reserves"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={2}
                autoComplete="off"
                placeholder="0"
                value={text}
                readOnly={isPending}
                aria-describedby={error ? `${id}-ajuda ${id}-erro` : `${id}-ajuda`}
                aria-invalid={error ? true : undefined}
                onChange={(e) => {
                  setText(e.target.value);
                  setResult(null);
                }}
              />
            </label>
            <p className="muted" id={`${id}-ajuda`}>De 0 a 30.</p>
          </div>
          <div className="stack-xs">
            <p className={n === undefined ? 'num muted' : 'num'} style={n === undefined ? undefined : { fontWeight: 500 }} aria-live="polite">
              {n === undefined ? 'Total: -- jogadores' : totalText(starters, n)}
            </p>
            {n !== undefined && <p className="muted num">{rosterText(members, starters + n)}</p>}
          </div>
        </>
      ) : (
        <p className="muted">Sem limite: qualquer pessoa com o link entra.</p>
      )}

      {error && <p className="alert" role="alert" id={`${id}-erro`}>{error}</p>}
      <div className="stack" style={{ gap: 'var(--gs)' }}>
        {/* Região sempre montada: um role="status" que já nasce com texto costuma não ser lido. */}
        <div role="status" aria-live="polite">
          {result?.ok && <p className="alert ok">{result.msg}</p>}
        </div>
        {/* Só aria-disabled: `disabled` tiraria o foco do botão durante o envio. */}
        <button type="submit" className={submitClassName} style={{ minHeight: 44 }} aria-disabled={isPending || undefined}>
          {isPending ? 'Salvando…' : 'Salvar tamanho'}
        </button>
      </div>
    </form>
  );
}
