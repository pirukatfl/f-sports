'use client';

import { useRef } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { useToast } from '@/components/Toaster';
import {
  MONTH_ADMIN_TITLE,
  MVP_ADMIN_TITLE,
  MVP_NOT_MANUAL,
  MVP_READ_FAILED,
  NO_MVP_ADMIN,
  NO_VOTES_ADMIN,
  VOTE_CLOSED_TAG,
  VOTE_NOT_COUNTED,
  VOTE_OPEN_TAG,
  deleteVoteLabel,
  deleteVoteQuestion,
  mvpAdminLine,
  voteLine,
} from '@/lib/admin-text';
import { crownsText, dayLabel, monthLabel, votesText, type AdminMvp } from '@/lib/mvp';
import { deleteMvpVote } from './actions';

/**
 * MVP das partidas na aba Jogo do admin (D-19). É o único lugar do app que diz quem votou em quem (D-09).
 * Não há controle para escolher um MVP: ele sai só dos votos. Depois de apagar um voto, a lista nova vem do servidor
 * (a action revalida a página), o resultado vira toast e o foco vai para o título, porque o botão tocado some junto com a linha.
 */
export function MvpSection({ teamId, data }: { teamId: string; data: AdminMvp | null }) {
  const title = useRef<HTMLHeadingElement>(null);
  const toast = useToast();

  async function remove(gameId: string, voterId: string): Promise<string | void> {
    const r = await deleteMvpVote(teamId, gameId, voterId);
    // Falha de verdade: o texto fica junto do botão e o foco volta a ele (ConfirmInline).
    if (!r.ok && !r.gone) return r.msg;
    toast.show(r.ok ? 'success' : 'info', r.msg);
    title.current?.focus();
  }

  return (
    <section className="section roomy" aria-labelledby="mvp-admin-title">
      <div className="stack" style={{ maxWidth: 960, width: '100%' }}>
        <div className="stack-xs">
          <h2 ref={title} id="mvp-admin-title" tabIndex={-1} className="headline-md" style={{ scrollMarginTop: 'var(--section)' }}>
            {MVP_ADMIN_TITLE}
          </h2>
          <p className="muted">{MVP_NOT_MANUAL}</p>
        </div>

        {data === null ? (
          <p className="muted">{MVP_READ_FAILED}</p>
        ) : (
          <>
            {data.months.length > 0 && (
              <div className="stack-xs">
                <span className="label accent">{MONTH_ADMIN_TITLE}</span>
                <ul className="list">
                  {data.months.map((m) => (
                    <li key={m.month}>
                      <div className="item" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
                        <span style={{ fontWeight: 500 }}>{monthLabel(m.month)}</span>
                        {m.mvps.map((p) => (
                          <span key={p.user_id} className="small muted" style={{ overflowWrap: 'anywhere' }}>
                            {p.name} · {crownsText(p.crowns)} · {votesText(p.votes)}
                          </span>
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {data.games.length === 0 ? (
              <p className="muted">{NO_VOTES_ADMIN}</p>
            ) : (
              data.games.map((g) => (
                <div key={g.gameId} className="stack-xs">
                  <div className="row">
                    <span className="label accent num">{dayLabel(g.day)}</span>
                    <span className={g.phase === 'open' ? 'tag tag-soft' : 'tag tag-outline'}>
                      {g.phase === 'open' ? VOTE_OPEN_TAG : VOTE_CLOSED_TAG}
                    </span>
                  </div>
                  {g.mvps.length > 0 ? (
                    <p style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>
                      {mvpAdminLine(
                        g.mvps.map((p) => p.name),
                        g.mvps[0].votes,
                      )}
                    </p>
                  ) : (
                    g.phase === 'closed' && <p className="muted">{NO_MVP_ADMIN}</p>
                  )}
                  <ul className="list">
                    {g.votes.map((v) => (
                      <li key={v.voterId}>
                        <div className="item" style={{ flexWrap: 'wrap' }}>
                          <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{voteLine(v.voterName, v.votedName)}</span>
                          {!v.counted && <span className="tag tag-outline">{VOTE_NOT_COUNTED}</span>}
                          {/* A chave é o voto: a confirmação de uma linha nunca fica pendente em outra. */}
                          <ConfirmInline
                            key={`${g.gameId}:${v.voterId}`}
                            tall
                            trigger="Apagar voto"
                            triggerLabel={deleteVoteLabel(v.voterName, v.votedName)}
                            question={deleteVoteQuestion(v.voterName, v.votedName)}
                            confirmLabel="Apagar voto"
                            cancelLabel="Cancelar"
                            pendingLabel="Apagando…"
                            groupLabel={`Confirmar: ${deleteVoteLabel(v.voterName, v.votedName)}`}
                            onConfirm={() => remove(g.gameId, v.voterId)}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </section>
  );
}
