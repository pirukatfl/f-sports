'use client';

import { useState, useTransition } from 'react';
import { Avatar } from '@/components/Avatar';
import { CopyPix } from './CopyPix';
import { useToast } from '@/components/Toaster';
import {
  PAY,
  billingLine,
  formatMoney,
  moneyField,
  lateReminder,
  monthState,
  monthSummary,
  owingCount,
  owingText,
  paysMonthly,
  payError,
  statusLabel,
  type Plan,
  type PayResult,
} from '@/lib/payments';
import type { PaymentsData } from '@/lib/payments-write';
import { monthLabel } from '@/lib/mvp';

export type PaymentActions = {
  billing: (teamId: string, form: FormData) => Promise<PayResult>;
  pix: (teamId: string, key: unknown) => Promise<PayResult>;
  plan: (teamId: string, userId: string, plan: Plan) => Promise<PayResult>;
  monthly: (teamId: string, userId: string, paid: boolean) => Promise<PayResult>;
  game: (teamId: string, gameId: string, userId: string, paid: boolean) => Promise<PayResult>;
  close: (teamId: string, gameId: string, closed: boolean) => Promise<PayResult>;
};

/**
 * Pagamentos do time (fase 9), o mesmo para o jogador, o dono, o administrador do time e o admin; as actions chegam por
 * props. Quem administra define como o time cobra e marca, jogador por jogador, quem pagou. O jogador só vê a própria
 * situação (a leitura já vem filtrada pelo banco). Quem decide de verdade é o banco: aqui há só os controles e o resultado.
 */
export function Payments({
  teamId,
  teamName = 'Time',
  manage,
  me,
  data,
  actions,
}: {
  teamId: string;
  teamName?: string;
  manage: boolean;
  /** Quem olha: o jogador vê só as próprias linhas. */
  me: string | null;
  data: PaymentsData | null;
  actions: PaymentActions;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);

  if (data === null) return <p className="muted">{PAY.offline}</p>;
  const { billing, today } = data;

  /** Roda uma escrita; o resultado vira toast. A página nova vem do servidor (a action revalida o caminho). */
  function run(write: () => Promise<PayResult>, done?: () => void) {
    if (pending) return;
    startTransition(async () => {
      let r: PayResult;
      try {
        r = await write();
      } catch {
        r = { ok: false, msg: payError(undefined) };
      }
      if (r.ok) {
        if (r.msg) toast.success(r.msg);
        done?.();
      } else toast.error(r.msg);
    });
  }

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    run(() => actions.billing(teamId, form), () => setEditing(false));
  };

  const mine = data.members.filter((m) => manage || m.id === me);
  const monthly = billing?.mode === 'monthly' ? mine.filter((m) => paysMonthly(billing.mode, m.plan)) : [];
  // Goleiro isento fica na lista com a etiqueta, fora das somas e da cobrança.
  const due = monthly.filter((m) => !m.exempt);
  const perGame = billing?.mode === 'monthly' ? mine.filter((m) => m.plan === 'game') : [];

  return (
    <div className="stack">
      <section className="stack-xs" aria-label={PAY.configTitle}>
        <span className="label accent">{PAY.configTitle}</span>
        {billing ? <p className="num">{billingLine(billing)}</p> : <p className="muted">{manage ? PAY.offManager : PAY.off}</p>}
        {manage && !editing && (
          <button type="button" className="btn btn-sm" style={{ minHeight: 44, alignSelf: 'flex-start' }} onClick={() => setEditing(true)}>
            {billing ? 'Mudar' : 'Definir cobrança'}
          </button>
        )}
        {billing && billing.pixKey && (
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <p style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
              <span className="label muted">{PAY.pixTitle}</span>
              <br />
              <span className="num">{billing.pixKey}</span>
            </p>
            <CopyPix value={billing.pixKey} />
          </div>
        )}
        {billing && manage && !editing && (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const key = new FormData(e.currentTarget).get('pix');
              run(() => actions.pix(teamId, key));
            }}
          >
            <input className="input" name="pix" defaultValue={billing.pixKey ?? ''} placeholder="Chave Pix (opcional)" aria-label={PAY.pixTitle} maxLength={140} style={{ minHeight: 44, flex: 1, minWidth: 160 }} />
            <button type="submit" className="btn btn-sm" style={{ minHeight: 44 }} aria-disabled={pending || undefined}>Salvar chave</button>
          </form>
        )}
        {manage && editing && <BillingForm billing={billing} pending={pending} onSubmit={submit} onCancel={() => setEditing(false)} />}
      </section>

      {billing?.mode === 'monthly' && (
        <section className="stack-xs" aria-label={PAY.monthlyTitle}>
          <span className="label accent">
            {PAY.monthlyTitle} · {monthLabel(data.month)}
          </span>
          {due.length > 0 && billing.monthCents > 0 && manage && (
            <p className="num" style={{ fontWeight: 500 }}>
              {monthSummary(due.filter((m) => m.monthPaid).length, due.length, billing.monthCents)}
            </p>
          )}
          {manage && (() => {
            const late = due.filter((m) => monthState(m.monthPaid, billing.dueDay, today) === 'late').map((m) => m.name.split(' ')[0]);
            return late.length > 0 ? (
              <>
              <a
                className="btn btn-sm"
                style={{ minHeight: 44, alignSelf: 'flex-start' }}
                href={`https://wa.me/?text=${encodeURIComponent(lateReminder(teamName, late, monthLabel(data.month)))}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Lembrar no WhatsApp ({late.length})
              </a>
              <p className="muted">No WhatsApp, apague a palavra @todos e escolha Todos na lista que aparece: só assim o grupo recebe o aviso.</p>
              </>
            ) : null;
          })()}
          {monthly.length === 0 ? (
            <p className="muted">Nenhum mensalista no time.</p>
          ) : (
            <ul className="list cards" aria-label={`Mensalistas, ${monthly.length}`}>
              {monthly.map((m) => {
                const state = monthState(m.monthPaid, billing.dueDay, today);
                if (m.exempt && !m.monthPaid) {
                  return (
                    <li key={m.id}>
                      <Row name={m.name} avatar={m.avatar}>
                        <span className="tag tag-soft" title={PAY.freeTitle}>{PAY.free}</span>
                        {manage && <PlanButton name={m.name} plan={m.plan} pending={pending} onPick={(p) => run(() => actions.plan(teamId, m.id, p))} />}
                      </Row>
                    </li>
                  );
                }
                return (
                  <li key={m.id}>
                    <Row name={m.name} avatar={m.avatar}>
                      <span className={state === 'paid' ? 'tag tag-soft' : state === 'late' ? 'tag tag-late' : 'tag tag-outline'}>{state === 'late' ? '⚠ ' : ''}{statusLabel(state)}</span>
                      {manage && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ minHeight: 44 }}
                            aria-pressed={m.monthPaid}
                            aria-disabled={pending || undefined}
                            aria-label={`${m.monthPaid ? PAY.markUnpaid : PAY.markPaid}: ${m.name}`}
                            onClick={() => run(() => actions.monthly(teamId, m.id, !m.monthPaid))}
                          >
                            {m.monthPaid ? PAY.markUnpaid : PAY.markPaid}
                          </button>
                          <PlanButton name={m.name} plan={m.plan} pending={pending} onPick={(p) => run(() => actions.plan(teamId, m.id, p))} />
                        </>
                      )}
                    </Row>
                  </li>
                );
              })}
            </ul>
          )}
          {perGame.length > 0 && (
            <>
              <span className="label muted">Pagam por jogo ({perGame.length})</span>
              <ul className="list cards" aria-label={`Pagam por jogo, ${perGame.length}`}>
                {perGame.map((m) => (
                  <li key={m.id}>
                    <Row name={m.name} avatar={m.avatar}>
                      <span className="tag tag-outline">{PAY.perGame}</span>
                      {manage && <PlanButton name={m.name} plan={m.plan} pending={pending} onPick={(p) => run(() => actions.plan(teamId, m.id, p))} />}
                    </Row>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {billing && (
        <section className="stack-xs" aria-label={PAY.gamesTitle}>
          <span className="label accent">{PAY.gamesTitle}</span>
          {data.games.length === 0 ? (
            <p className="muted">{PAY.noGames}</p>
          ) : (
            data.games.map((g, i) => {
              const head = (
                <>
                  <span style={{ fontWeight: 500 }}>{g.label}</span>
                  <span className="small muted num">
                    {formatMoney(billing.gameCents)} · {owingText(owingCount(g.rows))}
                  </span>
                </>
              );
              const body = (
                <>
                {manage && (
                  <div className="row">
                    {g.closed && <span className="tag tag-soft">{PAY.closed}</span>}
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ minHeight: 44 }}
                      aria-disabled={pending || undefined}
                      aria-label={`${g.closed ? PAY.reopenBilling : PAY.closeBilling}: ${g.label}`}
                      onClick={() => run(() => actions.close(teamId, g.id, !g.closed))}
                    >
                      {g.closed ? PAY.reopenBilling : PAY.closeBilling}
                    </button>
                  </div>
                )}
                {g.rows.length === 0 ? (
                  <p className="muted small">{PAY.noOwing}</p>
                ) : (
                  <ul className="list cards" aria-label={`${g.label}, ${g.rows.length}`}>
                    {g.rows.map((r) => (
                      <li key={r.id}>
                        <Row name={r.name} avatar={r.avatar}>
                          {r.free && !r.paid ? (
                            <span className="tag tag-soft" title={PAY.freeTitle}>{PAY.free}</span>
                          ) : (
                          <>
                          <span className={r.paid ? 'tag tag-soft' : 'tag tag-outline'}>{r.paid ? PAY.paid : PAY.unpaid}</span>
                          {manage && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ minHeight: 44 }}
                              aria-pressed={r.paid}
                              disabled={g.closed}
                              aria-disabled={pending || undefined}
                              aria-label={`${r.paid ? PAY.markUnpaid : PAY.markPaid}: ${r.name}, ${g.label}`}
                              onClick={() => run(() => actions.game(teamId, g.id, r.id, !r.paid))}
                            >
                              {r.paid ? PAY.markUnpaid : PAY.markPaid}
                            </button>
                          )}
                          </>
                          )}
                        </Row>
                      </li>
                    ))}
                  </ul>
                )}
                </>
              );
              // Só o último jogo abre; os anteriores mostram a data e quantos faltam (D-15).
              return i === 0 ? (
                <div key={g.id} className="stack-xs">
                  <div className="row between">{head}</div>
                  {body}
                </div>
              ) : (
                <details key={g.id} className="fold">
                  <summary>{head}</summary>
                  <div className="stack-xs" style={{ paddingBlock: 'var(--gs)' }}>{body}</div>
                </details>
              );
            })
          )}
        </section>
      )}
    </div>
  );
}

function Row({ name, avatar, children }: { name: string; avatar: string | null; children: React.ReactNode }) {
  return (
    <div className="row between" style={{ padding: 'var(--gm)', flexWrap: 'wrap', gap: 'var(--gs)' }}>
      <span className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
        <Avatar src={avatar} name={name} />
        <span style={{ overflowWrap: 'anywhere' }}>{name}</span>
      </span>
      <span className="row">{children}</span>
    </div>
  );
}

function PlanButton({ name, plan, pending, onPick }: { name: string; plan: Plan; pending: boolean; onPick: (p: Plan) => void }) {
  const next: Plan = plan === 'monthly' ? 'game' : 'monthly';
  return (
    <button
      type="button"
      className="btn btn-sm"
      style={{ minHeight: 44 }}
      aria-disabled={pending || undefined}
      aria-label={`${next === 'game' ? 'Passar para pagamento por jogo' : 'Passar para mensalista'}: ${name}`}
      onClick={() => onPick(next)}
    >
      {next === 'game' ? PAY.perGame : PAY.monthly}
    </button>
  );
}

function BillingForm({
  billing,
  pending,
  onSubmit,
  onCancel,
}: {
  billing: PaymentsData['billing'];
  pending: boolean;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<'game' | 'monthly' | 'off'>(billing?.mode ?? 'game');
  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <label className="stack-xs">
        <span className="label">Cobrança</span>
        <select className="input" name="mode" value={mode} style={{ minHeight: 44 }} onChange={(e) => setMode(e.target.value as typeof mode)}>
          <option value="game">Por jogo</option>
          <option value="monthly">Mensal</option>
          <option value="off">Sem controle de pagamentos</option>
        </select>
      </label>
      {mode === 'monthly' && (
        <>
          <label className="stack-xs">
            <span className="label">Dia limite do pagamento (1 a 28)</span>
            <input className="input" name="due" inputMode="numeric" defaultValue={billing?.dueDay ?? 10} style={{ minHeight: 44 }} />
          </label>
          <label className="stack-xs">
            <span className="label">Valor da mensalidade (R$, opcional)</span>
            <input className="input" name="month" inputMode="decimal" defaultValue={moneyField(billing?.monthCents ?? 0)} style={{ minHeight: 44 }} />
          </label>
        </>
      )}
      {mode !== 'off' && (
        <label className="stack-xs">
          <span className="label">{mode === 'monthly' ? 'Valor de cada jogo, para quem não é mensalista (R$)' : 'Valor do jogo (R$)'}</span>
          <input className="input" name="game" inputMode="decimal" defaultValue={moneyField(billing?.gameCents ?? 0)} style={{ minHeight: 44 }} />
        </label>
      )}
      <div className="row">
        <button type="submit" className="btn btn-sm" style={{ minHeight: 44 }} aria-disabled={pending || undefined}>
          {PAY.save}
        </button>
        <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

