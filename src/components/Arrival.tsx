'use client';

import { useTransition } from 'react';
import { useToast } from '@/components/Toaster';
import { arrivalError, arrivalOrder, arrivalTime, type ArrivalData, type ArrivalResult } from '@/lib/arrival';

export type ArrivalActions = {
  arrive: (gameId: string, player: string | null, arrived: boolean) => Promise<ArrivalResult>;
  noShow?: (gameId: string, player: string, noShow: boolean) => Promise<ArrivalResult>;
};

/**
 * Chegada (fase 16): "Cheguei" é a ação principal 1 h antes; a lista mostra a ordem. Quem administra marca por
 * qualquer um e, depois do começo, quem faltou. Sem GPS.
 */
export function Arrival({
  data,
  meId,
  names,
  canManage,
  actions,
}: {
  data: ArrivalData;
  meId: string | null;
  names: Record<string, string>;
  canManage: boolean;
  actions: ArrivalActions;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const { gameId, confirmed, marks, selfOpen, started } = data;
  const byPlayer = new Map(marks.map((m) => [m.player, m]));
  const nameOf = (id: string) => names[id] ?? confirmed.find((c) => c.id === id)?.name ?? '?';
  const arrived = arrivalOrder(marks);
  const missing = confirmed.filter((c) => !byPlayer.get(c.id)?.arrived_at);
  const mine = meId ? byPlayer.get(meId) : undefined;

  function run(write: () => Promise<ArrivalResult>) {
    if (pending) return;
    start(async () => {
      let r: ArrivalResult;
      try {
        r = await write();
      } catch {
        r = { ok: false, msg: arrivalError(undefined) };
      }
      if (r.ok) toast.success(r.msg);
      else toast.error(r.msg);
    });
  }

  const small = (label: string, aria: string, onClick: () => void, pressed?: boolean) => (
    <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} aria-label={aria} aria-pressed={pressed} aria-disabled={pending || undefined} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Chegada">
      <span className="label accent num">{`Chegada · ${arrived.length} de ${confirmed.length}`}</span>
      {selfOpen && !mine?.arrived_at && (
        <button type="button" className="btn btn-accent btn-block" style={{ minHeight: 48 }} aria-disabled={pending || undefined}
          onClick={() => run(() => actions.arrive(gameId, null, true))}>
          Cheguei
        </button>
      )}
      {mine?.no_show && <p className="muted">Falta registrada para você neste jogo.</p>}
      {arrived.length > 0 && (
        <ol className="list" aria-label="Ordem de chegada">
          {arrived.map((m, i) => (
            <li key={m.player} className="entry">
              <span className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
                <span className="num muted">{`${i + 1}º`}</span>
                <span style={{ overflowWrap: 'anywhere' }}>{nameOf(m.player)}</span>
              </span>
              <span className="row">
                <span className="num small muted">{arrivalTime(m.arrived_at!)}</span>
                {(canManage || (selfOpen && m.player === meId)) &&
                  small('Desfazer', `Desmarcar a chegada de ${nameOf(m.player)}`, () => run(() => actions.arrive(gameId, m.player === meId && !canManage ? null : m.player, false)))}
              </span>
            </li>
          ))}
        </ol>
      )}
      {canManage && missing.length > 0 && (
        <details className="fold">
          <summary>
            <span className="label">{`Ainda não chegaram (${missing.length})`}</span>
          </summary>
          <ul className="list">
            {missing.map((c) => {
              const faltou = byPlayer.get(c.id)?.no_show === true;
              return (
                <li key={c.id} className="entry">
                  <span style={{ overflowWrap: 'anywhere' }}>{nameOf(c.id)}</span>
                  <span className="row">
                    {small('Chegou', `Marcar que ${nameOf(c.id)} chegou`, () => run(() => actions.arrive(gameId, c.id, true)))}
                    {started && actions.noShow &&
                      small('Faltou', `Marcar falta de ${nameOf(c.id)}`, () => run(() => actions.noShow!(gameId, c.id, !faltou)), faltou)}
                  </span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
