'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { accessSince, adminFail, blockQuestion } from '@/lib/admin-text';
import { setBlocked, type AccessResult } from './actions';

const GENERIC = adminFail(undefined, 'acesso');

const HELP_FREE =
  'Com o acesso bloqueado, a pessoa entra no app e só vê um aviso. Nada é apagado, e você pode desbloquear quando quiser.';
const HELP_BLOCKED = 'A pessoa só vê o aviso de conta bloqueada. Ao desbloquear, tudo volta como estava.';

/**
 * Cartão "Acesso" da página de uma pessoa (D-02). O estado vem do servidor (`blockedAt`); depois de bloquear ou
 * desbloquear a página é revalidada e o cartão troca de estado. O botão que abriu a confirmação deixa de existir, então
 * o foco vai para o h2 "Acesso". A região de status fica sempre montada para o leitor de tela anunciar o resultado.
 */
export function AccessCard({ userId, name, blockedAt }: { userId: string; name: string; blockedAt: string | null }) {
  const title = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<AccessResult | null>(null);
  // Conta cada resultado de sucesso: o foco vai para o título depois que o cartão já trocou de estado.
  const [done, setDone] = useState(0);
  const [isPending, startTransition] = useTransition();
  const blocked = blockedAt !== null;

  useEffect(() => {
    if (done > 0) title.current?.focus();
  }, [done]);

  async function run(next: boolean): Promise<AccessResult> {
    try {
      return await setBlocked(userId, next);
    } catch {
      return { ok: false, msg: GENERIC };
    }
  }

  return (
    <section className="card strong" style={{ gap: 'var(--gm)' }} aria-labelledby="acesso-titulo">
      <h2 id="acesso-titulo" ref={title} tabIndex={-1} className="label muted">
        Acesso
      </h2>
      <p style={{ fontWeight: 500 }}>{blocked ? accessSince(blockedAt) : 'Acesso liberado.'}</p>
      <p className="muted">{blocked ? HELP_BLOCKED : HELP_FREE}</p>

      {blocked ? (
        <button
          type="button"
          className="btn btn-dark"
          aria-disabled={isPending}
          style={{ minHeight: 44, ...(isPending ? { cursor: 'progress' } : {}) }}
          onClick={() => {
            if (isPending) return;
            setResult(null);
            startTransition(async () => {
              const r = await run(false);
              startTransition(() => {
                setResult(r);
                if (r.ok) setDone((n) => n + 1);
              });
            });
          }}
        >
          {isPending ? 'Desbloqueando…' : 'Desbloquear acesso'}
        </button>
      ) : (
        <ConfirmInline
          tall
          trigger="Bloquear acesso"
          question={blockQuestion(name)}
          confirmLabel="Bloquear acesso"
          cancelLabel="Manter acesso"
          pendingLabel="Bloqueando…"
          groupLabel={`Bloquear o acesso de ${name}`}
          onConfirm={async () => {
            setResult(null);
            const r = await run(true);
            if (!r.ok) return r.msg;
            setResult(r);
            setDone((n) => n + 1);
          }}
        />
      )}

      {/* Região sempre montada anuncia o resultado; o .alert visível repete o texto (padrão do NameCard). */}
      <p className="sr-only" role="status" aria-live="polite">
        {isPending ? '' : (result?.msg ?? '')}
      </p>
      {!isPending && result && (
        <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
          {result.msg}
        </p>
      )}
    </section>
  );
}
