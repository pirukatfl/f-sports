'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { CopyButton } from '@/components/ShareButton';
import { GoalAuthor, GoalList } from '@/components/GoalAuthors';
import { useToast } from '@/components/Toaster';
import {
  REJECTED, applyEvents, clockText, dueReason, elapsedMs, nextMatch, nightSummaryText, sideName,
  type EndReason, type NightEvent, type NightState,
} from '@/lib/night';
import { backoff, nightQueue, type Sent, type Stored } from '@/lib/night-queue';
import type { TeamResult } from '@/lib/team';

export type QuadraActions = {
  load: (gameId: string) => Promise<NightState | null>;
  send: (gameId: string, events: NightEvent[]) => Promise<Sent>;
  take: (gameId: string) => Promise<TeamResult>;
  finish: (gameId: string) => Promise<TeamResult>;
};

const NOTHING: Stored = { pending: [], rejected: [] };
/** De quanto em quanto quem só acompanha (ou espera) relê o placar. */
const POLL = 10_000;

/** Modo quadra: placar e cronômetro em tela cheia. O toque vale na hora; o envio vai pela fila do aparelho. */
export function Quadra({
  initial,
  userId,
  canManage,
  teamName,
  day,
  backHref,
  actions,
  avatars,
}: {
  initial: NightState;
  userId: string;
  canManage: boolean;
  teamName: string;
  day: string;
  backHref: string;
  actions: QuadraActions;
  /** Foto por id de jogador; convidado não tem. */
  avatars?: Record<string, string | null>;
}) {
  const toast = useToast();
  const gameId = initial.game_id;
  const [server, setServer] = useState(initial);
  const [stored, setStored] = useState<Stored>(NOTHING);
  const [skew, setSkew] = useState(0);
  const [now, setNow] = useState(() => Date.parse(initial.now));
  const [pick, setPick] = useState<[number, number] | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [noWake, setNoWake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<{ goal: string; side: number } | null>(null);
  const queue = useRef<ReturnType<typeof nightQueue> | null>(null);
  const sending = useRef(false);
  const tries = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const audio = useRef<AudioContext | null>(null);

  const view = applyEvents(server, stored.pending);
  const operator = view.operator_id === userId && view.can_score && !view.closed;
  const match = view.matches.find((m) => !m.ended_at) ?? null;
  const running = match !== null && !match.paused_at;
  const due = match ? dueReason(match, view.rules, now) : null;
  const dueKey = match && due ? `${match.id}:${due}` : null;
  const suggestion = view.ended_at ? null : nextMatch(view.sides, view.matches, view.rules);
  const next = pick ?? suggestion;

  const receive = useCallback((s: NightState) => {
    // Uma leitura velha que chega atrasada não apaga o que já veio depois.
    setServer((prev) => (Date.parse(s.now) >= Date.parse(prev.now) ? s : prev));
    setSkew(Date.parse(s.now) - Date.now());
  }, []);

  const reload = useCallback(async () => {
    try {
      const s = await actions.load(gameId);
      if (s) receive(s);
    } catch {
      // Sem sinal: fica o último placar conhecido.
    }
  }, [actions, gameId, receive]);

  const flush = useCallback(async function run() {
    const q = queue.current;
    if (!q || sending.current) return;
    sending.current = true;
    window.clearTimeout(timer.current);
    let result: Awaited<ReturnType<typeof q.flush>> = 'sent';
    while (result === 'sent') {
      let sent: NightEvent[] = [];
      result = await q.flush(async (events) => {
        const res = await actions.send(gameId, events);
        if (res.ok) sent = events.filter((e) => res.done.includes(e.id));
        return res;
      });
      // Os dois juntos: o toque confirmado passa da fila para o placar sem sumir da tela nem por um instante.
      setServer((s) => applyEvents(s, sent));
      setStored(q.read());
      if (result === 'sent') {
        tries.current = 0;
        const fresh = await actions.load(gameId).catch(() => null);
        if (fresh) receive(fresh);
      }
    }
    sending.current = false;
    setStuck(result === 'stopped');
    if (result === 'retry') timer.current = window.setTimeout(run, backoff(++tries.current));
  }, [actions, gameId, receive]);

  useEffect(() => {
    let store: Storage | null = null;
    try {
      store = window.localStorage;
    } catch {
      // Navegação privada sem armazenamento: a fila fica na memória e a tela avisa.
    }
    queue.current = nightQueue(store, gameId);
    setStored(queue.current.read());
    setSkew(Date.parse(initial.now) - Date.now());
    void flush();
    const again = () => {
      if (document.visibilityState !== 'visible') return;
      void flush();
      void reload();
    };
    window.addEventListener('online', again);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.removeEventListener('online', again);
      document.removeEventListener('visibilitychange', again);
      window.clearTimeout(timer.current);
    };
  }, [flush, reload, gameId, initial.now]);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now() + skew), 500);
    return () => window.clearInterval(tick);
  }, [skew]);

  const waiting = stored.pending.length;
  useEffect(() => {
    if (waiting > 0) return;
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reload();
    }, POLL);
    return () => window.clearInterval(poll);
  }, [waiting, reload]);

  // Tela acesa enquanto há partida; o navegador solta a trava quando a tela sai, por isso o pedido volta junto.
  useEffect(() => {
    if (!match?.id) return;
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        if (!('wakeLock' in navigator)) return setNoWake(true);
        lock = await navigator.wakeLock.request('screen');
        if (gone) void lock.release();
      } catch {
        setNoWake(true);
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', ask);
      void lock?.release().catch(() => {});
    };
  }, [match?.id]);

  // Aviso de fim: primeiro na tela; o som só toca se o navegador liberou no toque em "Começar".
  const warn = operator && dueKey !== null && kept !== dueKey;
  useEffect(() => {
    const ctx = audio.current;
    if (!warn || !ctx) return;
    for (const at of [0, 0.35, 0.7]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = 880;
      osc.connect(ctx.destination);
      osc.start(ctx.currentTime + at);
      osc.stop(ctx.currentTime + at + 0.2);
    }
  }, [warn, dueKey]);

  type Draft = NightEvent extends infer E ? (E extends NightEvent ? Omit<E, 'id' | 'at'> : never) : never;
  function tap(event: Draft) {
    const q = queue.current;
    if (!q) return;
    const id = crypto.randomUUID();
    q.push({ ...event, id, at: new Date(Date.now() + skew).toISOString() } as NightEvent);
    setNow(Date.now() + skew);
    setStored(q.read());
    setUnsaved(!q.saved());
    void flush();
    return id;
  }

  /** O gol conta na hora; a pergunta de quem fez vem depois e pode ser ignorada. */
  function goal(matchId: string, side: number) {
    const id = tap({ kind: 'goal', match_id: matchId, side });
    if (id) setAsking({ goal: id, side });
  }
  const author = (ref: string, scorer: string | null, assist: string | null, own_goal: boolean) =>
    void tap({ kind: 'author', ref, scorer, assist, own_goal });
  const canName = (operator || canManage) && !view.closed;
  // Gol desfeito fecha a pergunta junto.
  const asked = asking && view.matches.some((m) => m.goals.some((g) => g.id === asking.goal)) ? asking : null;

  function begin() {
    if (!next) return;
    try {
      audio.current ??= new AudioContext();
      void audio.current.resume();
    } catch {
      // Sem som neste navegador: o aviso na tela basta.
    }
    tap({ kind: 'start', match_id: crypto.randomUUID(), side: next[0], other: next[1] });
    setPick(null);
  }

  const end = (reason: EndReason) => match && tap({ kind: 'end', match_id: match.id, reason });
  const last = match?.goals[match.goals.length - 1] ?? [...view.matches].reverse().find((m) => m.goals.length > 0)?.goals.at(-1);

  async function assume() {
    setBusy(true);
    try {
      const r = await actions.take(gameId);
      if (r.ok) await reload();
      else toast.error(r.msg);
    } catch {
      toast.error('Sem sinal: tente de novo.');
    }
    setBusy(false);
  }

  const half = (side: number, score: number) => {
    const s = view.sides.find((x) => x.side === side);
    return (
      <div className="quadra-half">
        <span className="quadra-vest" style={{ background: s?.color }} aria-hidden="true" />
        <span className="quadra-team">{s?.name}</span>
        <strong className="quadra-score num" aria-live="polite">{score}</strong>
        {operator && match && (
          <button type="button" className="btn quadra-goal" aria-label={`Gol do ${s?.name}`} onClick={() => goal(match.id, side)}>
            + Gol
          </button>
        )}
      </div>
    );
  };

  return (
    <main className="modo-quadra">
      <div className="row between">
        <Link className="btn" href={backHref}>
          Voltar
        </Link>
        <span className="small muted">
          {view.closed ? 'Noite encerrada' : operator ? 'Você marca o placar' : view.operator_name ? `Placar com ${view.operator_name}` : 'Placar livre'}
        </span>
        {!operator && view.can_score && !view.closed && (
          <button type="button" className="btn" disabled={busy} onClick={assume}>
            Assumir o placar
          </button>
        )}
      </div>

      {waiting > 0 && (
        <p className="quadra-note" role="status">
          {waiting === 1 ? '1 toque para enviar' : `${waiting} toques para enviar`}
        </p>
      )}
      {unsaved && <p className="quadra-note">O aparelho não guardou os toques: não feche esta tela até enviar.</p>}
      {noWake && match && <p className="small muted">Este aparelho não segura a tela acesa. Toque nela de vez em quando.</p>}
      {(stuck || stored.rejected.length > 0) && (
        <div className="quadra-note stack-xs" role="alert">
          <span>
            {stuck
              ? 'O banco não aceita mais toques desta noite. O que falta enviar continua no aparelho.'
              : `${stored.rejected.length} ${stored.rejected.length === 1 ? 'toque não entrou' : 'toques não entraram'}: ${REJECTED[stored.rejected[0].why] ?? REJECTED.invalid}.`}
          </span>
          <span className="row">
            <CopyButton text={nightSummaryText(teamName, day, view)} label="Copiar placar" />
            {!stuck && (
              <button type="button" className="btn" onClick={() => { queue.current?.clearRejected(); setStored(queue.current?.read() ?? NOTHING); }}>
                Entendi
              </button>
            )}
          </span>
        </div>
      )}

      {match ? (
        <>
          <div className="quadra-board">
            {half(match.side_a, match.score_a)}
            {half(match.side_b, match.score_b)}
          </div>
          {/* Abaixo dos botões: a pergunta nunca tira o "+ Gol" de baixo do dedo. */}
          {asked && operator && (
            <GoalAuthor
              key={asked.goal}
              players={view.sides.find((s) => s.side === asked.side)?.players ?? []}
              avatars={avatars}
              timed
              save={(scorer, assist, own) => author(asked.goal, scorer, assist, own)}
              done={() => setAsking((a) => (a?.goal === asked.goal ? null : a))}
            />
          )}
          <p className="quadra-clock num" role="timer">
            {clockText(elapsedMs(match, now))}
            {match.paused_at && <span className="small"> pausado</span>}
          </p>
          {due && (
            <div className="quadra-due" role="alert">
              <strong>{due === 'time' ? 'Fim do tempo!' : 'Fechou em gols!'}</strong>
              {operator && (
                <span className="row">
                  <button type="button" className="btn btn-primary" onClick={() => end(due)}>
                    Encerrar partida
                  </button>
                  {kept !== dueKey && (
                    <button type="button" className="btn" onClick={() => setKept(dueKey)}>
                      Continuar jogando
                    </button>
                  )}
                </span>
              )}
            </div>
          )}
          {operator && (
            <div className="quadra-controls">
              <button type="button" className="btn" onClick={() => tap({ kind: running ? 'pause' : 'resume', match_id: match.id })}>
                {running ? 'Pausar' : 'Retomar'}
              </button>
              <button type="button" className="btn" disabled={!last} onClick={() => last && tap({ kind: 'void', ref: last.id })}>
                Desfazer gol
              </button>
              {!due && (
                <button type="button" className="btn" onClick={() => end('manual')}>
                  Encerrar partida
                </button>
              )}
            </div>
          )}
          {match.goals.length > 0 && (
            <details className="fold">
              <summary>
                <span className="label">Gols da partida</span>
              </summary>
              <GoalList sides={view.sides} match={match} avatars={avatars} save={canName ? author : undefined} />
            </details>
          )}
        </>
      ) : (
        <div className="stack quadra-next">
          {view.ended_at || view.closed ? (
            <p className="headline-md">A noite acabou.</p>
          ) : next ? (
            <>
              <span className="label muted">{view.matches.length ? 'Próxima partida' : 'Primeira partida'}</span>
              <p className="headline-md">{`${sideName(view.sides, next[0])} × ${sideName(view.sides, next[1])}`}</p>
              {operator && (
                <>
                  {view.sides.length > 2 && (
                    <details>
                      <summary>Trocar os times</summary>
                      <div className="row" style={{ paddingTop: 'var(--gs)' }}>
                        {[0, 1].map((i) => (
                          <select key={i} className="input" style={{ width: 'auto' }} aria-label={i ? 'Segundo time' : 'Primeiro time'} value={next[i]}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              const other = next[1 - i] === v ? next[i] : next[1 - i];
                              setPick(i ? [other, v] : [v, other]);
                            }}>
                            {view.sides.map((s) => (
                              <option key={s.side} value={s.side}>{s.name}</option>
                            ))}
                          </select>
                        ))}
                      </div>
                    </details>
                  )}
                  <button type="button" className="btn btn-primary quadra-goal" onClick={begin}>
                    Começar
                  </button>
                </>
              )}
            </>
          ) : null}
          {view.matches.length > 0 && (
            <ul className="quadra-log">
              {[...view.matches].reverse().map((m) => (
                <li key={m.id}>
                  <span className="num">{`${m.seq}. ${sideName(view.sides, m.side_a)} ${m.score_a} × ${m.score_b} ${sideName(view.sides, m.side_b)}`}</span>
                  {m.goals.length > 0 && <GoalList sides={view.sides} match={m} avatars={avatars} save={canName ? author : undefined} />}
                </li>
              ))}
            </ul>
          )}
          {operator && last && (
            <button type="button" className="btn" onClick={() => tap({ kind: 'void', ref: last.id })}>
              Desfazer o último gol
            </button>
          )}
          {canManage && !view.ended_at && !view.closed && waiting === 0 && view.matches.length > 0 && (
            <ConfirmInline
              trigger="Encerrar a noite"
              question="Encerrar a noite? Ninguém começa outra partida."
              confirmLabel="Encerrar"
              cancelLabel="Voltar"
              pendingLabel="Encerrando…"
              groupLabel="Encerrar a noite"
              triggerClassName="btn"
              tall
              onConfirm={async () => {
                const r = await actions.finish(gameId);
                if (!r.ok) return r.msg;
                await reload();
                toast.success(r.msg);
              }}
            />
          )}
        </div>
      )}
    </main>
  );
}
