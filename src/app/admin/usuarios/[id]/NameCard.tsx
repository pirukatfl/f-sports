'use client';

import { useToast } from '@/components/Toaster';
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
  const toast = useToast();
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <form
      className="card strong"
      style={{ gap: 'var(--gm)' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        const fd = new FormData(e.currentTarget);
        setFailed(false);
        startTransition(async () => {
          let r: RenameResult;
          try {
            r = await renameUser(userId, fd);
          } catch {
            r = { ok: false, msg: GENERIC };
          }
          startTransition(() => {
            toast.show(r.ok ? 'success' : 'error', r.msg);
            setFailed(!r.ok);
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
          aria-describedby="nome-ajuda"
          style={{ minHeight: 44 }}
        />
      </label>
      <p className="muted" id="nome-ajuda">
        De 2 a 40 caracteres. É assim que os times veem esta pessoa.
      </p>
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
