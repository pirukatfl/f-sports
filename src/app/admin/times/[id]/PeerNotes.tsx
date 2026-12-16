'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { deleteRatingsLabel, deleteRatingsQuestion, ratingsListLabel, ratingsTitle } from '@/lib/admin-text';
import { fmt } from '@/lib/ratings';
import { deleteRatings } from './actions';

/** Uma nota em tag ("PAS 80"). O texto visível é curto; quem usa leitor de tela ouve o nome inteiro da habilidade. */
export function RatingTag({ text, read, active = true }: { text: string; read: string; active?: boolean }) {
  return (
    <span className={active ? 'tag tag-soft num' : 'tag tag-outline num'}>
      <span aria-hidden="true">{text}</span>
      <span className="sr-only">{read}</span>
    </span>
  );
}

/** Nome da pessoa aberta: recebe o foco quando a pessoa abre (a página monta de novo a cada pessoa, por key). */
export function OpenHeading({ name }: { name: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <h2 ref={ref} tabIndex={-1} className="headline-md" style={{ overflowWrap: 'anywhere' }}>
      {name}
    </h2>
  );
}

export type NoteAuthor = {
  id: string;
  name: string;
  /** Já formatado no servidor ("Atualizadas em 14/12/2026 às 20:15"). */
  updated: string;
  /** Média inteira do que a pessoa deu, só das habilidades ativas; null sem nenhuma. */
  avg: number | null;
  /** Ativas primeiro, desativadas por último. */
  tags: { text: string; read: string; active: boolean }[];
};

/**
 * Notas dos colegas de uma pessoa, uma por autor (D-07). Só o painel chega aqui: o autor da nota nunca vai para o time.
 * Depois de apagar, a lista nova vem do servidor (a action revalida a página), o resultado vai para a região
 * `role="status"` sempre montada e o foco vai para o título da lista, porque o botão tocado some junto com o cartão.
 */
export function PeerNotes({
  teamId,
  ratedId,
  ratedName,
  authors,
  empty,
}: {
  teamId: string;
  ratedId: string;
  ratedName: string;
  authors: NoteAuthor[];
  /** O que dizer sem nenhum autor (ninguém avaliou, ou o elenco só tem esta pessoa). */
  empty: string;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null);

  async function remove(raterId: string): Promise<string | void> {
    setResult(null);
    const r = await deleteRatings(teamId, raterId, ratedId);
    // Falha de verdade: o texto aparece junto do botão e o foco volta a ele (ConfirmInline).
    if (!r.ok && !r.gone) return r.msg;
    setResult(r);
    title.current?.focus();
  }

  return (
    <section className="section roomy">
      <h3 ref={title} tabIndex={-1} className="label accent" style={{ scrollMarginTop: 'var(--section)' }}>
        {ratingsTitle(authors.length)}
      </h3>

      {/* Sempre montada: o leitor de tela anuncia o resultado; o aviso visível repete o texto. */}
      <p className="sr-only" role="status" aria-live="polite">
        {result?.msg ?? ''}
      </p>
      {result && (
        <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
          {result.msg}
        </p>
      )}

      {authors.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="list cards" aria-label={ratingsListLabel(authors.length)}>
          {authors.map((a) => (
            <li key={a.id}>
              <div className="stack" style={{ padding: 'var(--gm)' }}>
                <div className="row between" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                  <Link
                    href={`/admin/usuarios/${a.id}`}
                    style={{ fontWeight: 500, textDecoration: 'underline', minHeight: 44, display: 'inline-flex', alignItems: 'center', overflowWrap: 'anywhere', minWidth: 0 }}
                  >
                    {a.name}
                  </Link>
                  <span className="headline-md num">{fmt(a.avg)}</span>
                </div>
                <span className="muted num">{a.updated}</span>
                <div className="row">
                  {a.tags.map((t) => (
                    <RatingTag key={t.read} {...t} />
                  ))}
                </div>
                {/* A chave é o autor: a confirmação de um cartão nunca fica pendente em outro. */}
                <ConfirmInline
                  key={a.id}
                  tall
                  trigger="Apagar notas"
                  triggerLabel={deleteRatingsLabel(a.name, ratedName)}
                  question={deleteRatingsQuestion(a.name, ratedName)}
                  confirmLabel="Apagar notas"
                  cancelLabel="Manter notas"
                  pendingLabel="Apagando…"
                  groupLabel={`Confirmar: ${deleteRatingsLabel(a.name, ratedName)}`}
                  onConfirm={() => remove(a.id)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
