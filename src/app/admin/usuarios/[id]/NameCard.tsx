'use client';

import { useRef, useState, useTransition } from 'react';
import { adminFail } from '@/lib/admin-text';
import { renameUser, type RenameResult } from './actions';

const GENERIC = adminFail(undefined, 'usuario');

/**
 * Cartão "Nome" da página de uma pessoa (D-08). Envio manual (onSubmit + transição), como o EntryList: um
 * `<form action>` limparia o campo também no erro. Com erro o texto digitado fica e o foco vai para o campo; com
 * sucesso o h1 muda (a página é revalidada) e o foco fica no botão.
 */
export function NameCard({ userId, name }: { userId: string; name: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<RenameResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const failed = result !== null && !result.ok;

  return (
    <form
      className="card strong"
      style={{ gap: 'var(--gm)' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        const fd = new FormData(e.currentTarget);
        setResult(null);
        startTransition(async () => {
          let r: RenameResult;
          try {
            r = await renameUser(userId, fd);
          } catch {
            r = { ok: false, msg: GENERIC };
          }
          startTransition(() => {
            setResult(r);
            if (!r.ok) field.current?.focus();
          });
        });
      }}
    >
      <h2 className="label muted">Nome</h2>
      <label className="field">
        <span>Nome de exibição</span>
        <input
          ref={field}
          className="input"
          name="name"
          required
          minLength={2}
          maxLength={40}
          autoComplete="off"
          defaultValue={name}
          readOnly={isPending}
          aria-invalid={failed || undefined}
          aria-describedby={failed ? 'nome-ajuda nome-erro' : 'nome-ajuda'}
          style={{ minHeight: 44 }}
        />
      </label>
      <p className="muted" id="nome-ajuda">
        De 2 a 40 caracteres. É assim que os times veem esta pessoa.
      </p>
      {/* Região sempre montada anuncia o resultado; o .alert visível repete o texto (padrão do EntryList). */}
      <p className="sr-only" id="nome-erro" role="status" aria-live="polite">
        {isPending ? '' : (result?.msg ?? '')}
      </p>
      {!isPending && result && (
        <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
          {result.msg}
        </p>
      )}
      <button
        type="submit"
        className="btn btn-dark"
        aria-disabled={isPending}
        style={{ minHeight: 44, ...(isPending ? { cursor: 'progress' } : {}) }}
      >
        {isPending ? 'Salvando…' : 'Salvar nome'}
      </button>
    </form>
  );
}
