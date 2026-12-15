'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { ConfirmInline } from '@/components/ConfirmInline';
import { BLOCK_KEEPS, accessSince, adminFail, blockQuestion, ownsTeams } from '@/lib/admin-text';
import { setBlocked, type AccessResult } from './actions';

const GENERIC = adminFail(undefined, 'acesso');

const HELP_FREE =
  'Com o acesso bloqueado, a pessoa entra no app e só vê um aviso. Nada é apagado, e você pode desbloquear quando quiser.';
const HELP_BLOCKED = 'A pessoa só vê o aviso de conta bloqueada. Ao desbloquear, tudo volta como estava.';

/** Quem vê o cartão: conta comum (pode bloquear), outro admin ou a própria conta do admin (sem botão, D-02). */
export type AccessMode = 'common' | 'admin' | 'self';

/**
 * Cartão "Acesso" da página de uma pessoa (D-02, D-10, D-11). `mode` vem do servidor: para admin e para a própria
 * conta o botão nem existe no HTML (o banco também recusa, PT409). O estado vem do servidor (`blockedAt`); depois de bloquear ou
 * desbloquear a página é revalidada e o cartão troca de estado. O botão que abriu a confirmação deixa de existir, então
 * o foco vai para o h2 "Acesso". A região de status fica sempre montada para o leitor de tela anunciar o resultado.
 */
export function AccessCard({
  userId,
  name,
  blockedAt,
  mode,
  owned,
}: {
  userId: string;
  name: string;
  blockedAt: string | null;
  mode: AccessMode;
  /** Times de que a pessoa é dona, com o nome lido no servidor (D-11). */
  owned: { id: string; name: string }[];
}) {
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
      {mode !== 'common' ? (
        <p className="muted">
          {mode === 'self' ? 'Esta é a sua conta. Você não pode se bloquear.' : 'Conta de admin. Não pode ser bloqueada.'}
        </p>
      ) : (
        <>
          <p style={{ fontWeight: 500 }}>{blocked ? accessSince(blockedAt) : 'Acesso liberado.'}</p>
          <p className="muted">{blocked ? HELP_BLOCKED : HELP_FREE}</p>
          <p className="muted">{BLOCK_KEEPS}</p>
          {owned.length > 0 && (
            <>
              {!blocked && <p>{ownsTeams(name, owned.length)}</p>}
              <ul className="list" aria-label={`Passar os times de ${name}`}>
                {owned.map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/admin/times/${t.id}?ver=time#dono`}
                      prefetch={false}
                      style={{ minHeight: 44, overflowWrap: 'anywhere' }}
                    >
                      {`Passar ${t.name}`}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      {mode !== 'common' ? null : blocked ? (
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
