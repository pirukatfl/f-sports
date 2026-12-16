'use client';

import { useRef, useState } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { inviteBy, invitesTitle, inviteUntil, revokeAllQuestion, revokeQuestion } from '@/lib/admin-text';
import { revokeAllInvites, revokeInvites } from './actions';

export type InviteLine = {
  /** Os últimos 12 caracteres do link: o link inteiro nunca chega aqui (D-13). */
  ref: string;
  by: string;
  /** Já formatado no servidor (gameDate). */
  created: string;
  until: string;
};

/**
 * Aba Convites (D-08, ADM-03). O painel só vê e revoga: não há botão de copiar nem de criar link (D-13).
 * Depois de revogar, a lista nova vem do servidor (a action revalida a página), o resultado vai para uma região
 * `role="status"` sempre montada e o foco vai para o h2, porque o botão tocado some junto com o cartão.
 */
export function InvitesTab({
  teamId,
  teamName,
  invites,
  before,
}: {
  teamId: string;
  teamName: string;
  invites: InviteLine[];
  /** O created_at do link mais novo da lista, no texto do banco: "Revogar todos" não passa dele. */
  before: string | null;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  /** `ref` = um link; null = todos os da lista que a tela mostra (e só eles). */
  async function revoke(ref: string | null): Promise<string | void> {
    setResult(null);
    const r = ref === null ? await revokeAllInvites(teamId, invites.map((i) => i.ref), before) : await revokeInvites(teamId, ref);
    // Falha de verdade: o texto aparece junto do botão e o foco volta a ele (ConfirmInline).
    if (!r.ok && !r.gone) return r.msg;
    setResult(r);
    title.current?.focus();
  }

  return (
    <section className="section roomy">
      <div className="stack" style={{ maxWidth: 960 }}>
        <div className="row between">
          <h2 ref={title} tabIndex={-1} className="label accent" style={{ scrollMarginTop: 'var(--section)' }}>
            {invitesTitle(invites.length)}
          </h2>
          {invites.length >= 2 && before !== null && (
            <ConfirmInline
              tall
              trigger="Revogar todos"
              question={revokeAllQuestion(invites.length, teamName)}
              confirmLabel="Revogar todos"
              cancelLabel="Manter links"
              pendingLabel="Revogando…"
              groupLabel={`Confirmar a revogação dos ${invites.length} links`}
              onConfirm={() => revoke(null)}
            />
          )}
        </div>
        <p className="muted">Só os links que ainda valem. O painel mostra o final de cada um; o link inteiro fica com quem criou.</p>

        {/* Sempre montada: o leitor de tela anuncia o resultado; o aviso visível repete o texto. */}
        <p className="sr-only" role="status" aria-live="polite">
          {result?.msg ?? ''}
        </p>
        {result && (
          <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
            {result.msg}
          </p>
        )}

        {invites.length === 0 ? (
          <p className="muted">Nenhum link valendo. Quem é do time cria um novo na página do time.</p>
        ) : (
          <ul className="list cards">
            {invites.map((i) => (
              <li key={i.ref}>
                <div className="entry">
                  <div className="stack-xs" style={{ minWidth: 0 }}>
                    <span className="num" style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{`…${i.ref}`}</span>
                    <span className="muted" style={{ overflowWrap: 'anywhere' }}>{inviteBy(i.by, i.created)}</span>
                    <span className="muted num">{inviteUntil(i.until)}</span>
                  </div>
                  {/* A chave é o final do link: a confirmação de um cartão nunca fica pendente em outro. */}
                  <ConfirmInline
                    key={i.ref}
                    tall
                    trigger="Revogar"
                    triggerLabel={`Revogar o link terminado em ${i.ref}`}
                    question={revokeQuestion(i.ref)}
                    confirmLabel="Revogar"
                    cancelLabel="Manter link"
                    pendingLabel="Revogando…"
                    groupLabel={`Confirmar a revogação do link terminado em ${i.ref}`}
                    onConfirm={() => revoke(i.ref)}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
