'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { GoalList } from '@/components/GoalAuthors';
import { RoundImage } from '@/components/RoundImage';
import { ShareButton } from '@/components/ShareButton';
import { useToast } from '@/components/Toaster';
import {
  DEFAULT_RULES, VESTS, arrivalTeams, balanceTeams, maxSides, nightSummaryText, nightTeamsText, rulesText, sideName, standings,
  type NightEvent, type NightRules, type NightState,
} from '@/lib/night';
import type { NewSide } from '@/lib/night-write';
import type { TeamResult } from '@/lib/team';

/** Um confirmado do jogo; convidado tem id "g:uuid". */
export type NightCandidate = { id: string; name: string; score: number | null; keeper: boolean };
export type NightActions = {
  build: (gameId: string, sides: NewSide[], presence: string) => Promise<TeamResult>;
  rules: (rules: NightRules) => Promise<TeamResult>;
  correct: (gameId: string, events: NightEvent[]) => Promise<TeamResult>;
  finish: (gameId: string) => Promise<TeamResult>;
};

type Draft = { name: string; color: string; ids: string[] };
const toSides = (draft: Draft[], by: Map<string, NightCandidate>): NewSide[] =>
  draft.map((t) => ({
    name: t.name.trim(),
    color: t.color,
    players: t.ids.map((id) => ({
      ...(id.startsWith('g:') ? { guest_id: id.slice(2) } : { user_id: id }),
      keeper: by.get(id)?.keeper ?? false,
    })),
  }));

/**
 * Noite de pelada no bloco do jogo: os times, a tabela e o caminho para o modo quadra. Quem administra (e o admin)
 * monta os times, escolhe as regras, corrige gols e encerra; o elenco só vê.
 */
export function NightSection({
  teamName,
  day,
  gameId,
  state,
  candidates,
  presence,
  starters,
  rules,
  saved,
  arrived,
  actions,
  boardHref,
  imageHref,
}: {
  teamName: string;
  day: string;
  gameId: string;
  state: NightState | null;
  /** Quem tem vaga no jogo; vazio = não dá mais para montar. */
  candidates: NightCandidate[];
  presence: string;
  /** Titulares por time no esporte: só sugere quantos times. */
  starters: number;
  rules: NightRules | null;
  /** O sorteio salvo (Time A e Time B), para começar a noite com os mesmos dois times. */
  saved?: string[][];
  /** Quem já chegou, em ordem (fase 16). */
  arrived?: string[];
  actions?: NightActions;
  boardHref?: string;
  /** Endereço da imagem da rodada (só na página do time: o admin não lê o nome do time por ela). */
  imageHref?: string;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const most = maxSides(candidates.length);
  const [count, setCount] = useState(() => Math.min(Math.max(2, Math.floor(candidates.length / Math.max(1, starters))), Math.max(2, most)));
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [rebuild, setRebuild] = useState(false);
  const by = new Map(candidates.map((c) => [c.id, c]));

  if (!state && !actions) return null;

  function run(write: () => Promise<TeamResult>, done?: () => void) {
    start(async () => {
      let r: TeamResult;
      try {
        r = await write();
      } catch {
        r = { ok: false, msg: 'Não foi possível salvar. Verifique a conexão e tente de novo.' };
      }
      if (!r.ok) return void toast.error(r.msg);
      toast.success(r.msg);
      done?.();
    });
  }

  const vest = (i: number) => ({ name: VESTS[i].name, color: VESTS[i].color });
  const shuffleTeams = () => {
    setPicked(null);
    setDraft(balanceTeams(candidates, count, Math.random).map((t, i) => ({ ...vest(i), ids: t.map((p) => p.id) })));
  };
  const fromSaved = () => {
    setPicked(null);
    setDraft((saved ?? []).map((ids, i) => ({ ...vest(i), ids: ids.filter((id) => by.has(id)) })));
  };
  const fromArrival = () => {
    setPicked(null);
    setDraft(arrivalTeams(candidates, arrived ?? [], count, starters).map((t, i) => ({ ...vest(i), ids: t.map((p) => p.id) })));
  };
  const edit = (i: number, part: Partial<Draft>) => setDraft((d) => d && d.map((t, k) => (k === i ? { ...t, ...part } : t)));
  // Toque em um jogador e depois em outro de outro time troca os dois; o botão "Trazer para cá" só move.
  function touch(id: string) {
    if (!draft || !picked || picked === id) return setPicked(picked === id ? null : id);
    const from = draft.findIndex((t) => t.ids.includes(picked));
    const to = draft.findIndex((t) => t.ids.includes(id));
    if (from === to) return setPicked(id);
    setDraft(draft.map((t) => ({ ...t, ids: t.ids.map((x) => (x === picked ? id : x === id ? picked : x)) })));
    setPicked(null);
  }
  function bring(to: number) {
    if (!draft || !picked) return;
    setDraft(draft.map((t, k) => ({ ...t, ids: [...t.ids.filter((x) => x !== picked), ...(k === to ? [picked] : [])] })));
    setPicked(null);
  }

  const started = (state?.matches.length ?? 0) > 0;
  const setup = actions && (!state || rebuild) && !started;
  const table = state ? standings(state).filter((s) => s.played > 0) : [];
  const open = state && !state.closed && !state.ended_at;

  function saveRules(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!actions || pending) return;
    const f = new FormData(e.currentTarget);
    run(() =>
      actions.rules({
        minutes: Number(f.get('minutes')),
        goals: Number(f.get('goals')),
        tie: f.get('tie') === 'champion' ? 'champion' : 'both',
        max_wins: Number(f.get('max_wins')),
        scorers: f.get('scorers') === 'members' ? 'members' : 'managers',
      }),
    );
  }
  const current = state?.rules ?? rules ?? DEFAULT_RULES;

  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Times da noite">
      <span className="label accent">Times da noite</span>

      {state && boardHref && !state.closed && (
        <Link className="btn btn-accent btn-block" href={boardHref} style={{ minHeight: 48 }}>
          Abrir modo quadra
        </Link>
      )}

      {state && !rebuild && (
        <>
          <ul className="list">
            {state.sides.map((s) => {
              const row = table.find((t) => t.side === s.side);
              return (
                <li key={s.side} className="entry">
                  <span className="stack-xs" style={{ minWidth: 0 }}>
                    <span className="row" style={{ flexWrap: 'nowrap' }}>
                      <span className="vest" style={{ background: s.color }} aria-hidden="true" />
                      <strong>{s.name}</strong>
                    </span>
                    <span className="small muted">{s.players.map((p) => p.name).join(', ') || 'sem jogadores'}</span>
                  </span>
                  {row && <span className="num small">{`${row.wins} V · ${row.draws} E · ${row.goals} gols`}</span>}
                </li>
              );
            })}
          </ul>
          {state.matches.length > 0 && (
            <ul className="list" aria-label="Partidas">
              {state.matches.map((m) => (
                <li key={m.id} className="entry">
                  <span className="num">{`${m.seq}. ${sideName(state.sides, m.side_a)} ${m.score_a} × ${m.score_b} ${sideName(state.sides, m.side_b)}`}</span>
                  {!m.ended_at && <span className="tag tag-soft">Em jogo</span>}
                  {actions && !state.closed && (
                    <span className="row">
                      {([m.side_a, m.side_b] as const).map((side) => (
                        <button key={side} type="button" className="btn btn-sm" disabled={pending}
                          onClick={() => run(() => actions.correct(gameId, [{ id: crypto.randomUUID(), kind: 'goal', match_id: m.id, side, at: '' }]))}>
                          {`+1 ${sideName(state.sides, side)}`}
                        </button>
                      ))}
                      {m.goals.length > 0 && (
                        <button type="button" className="btn btn-sm" disabled={pending}
                          onClick={() => run(() => actions.correct(gameId, [{ id: crypto.randomUUID(), kind: 'void', ref: m.goals[m.goals.length - 1].id, at: '' }]))}>
                          Desfazer gol
                        </button>
                      )}
                      {!m.ended_at && (
                        <button type="button" className="btn btn-sm" disabled={pending}
                          onClick={() => run(() => actions.correct(gameId, [{ id: crypto.randomUUID(), kind: 'end', match_id: m.id, reason: 'manual', at: '' }]))}>
                          Encerrar partida
                        </button>
                      )}
                    </span>
                  )}
                  {m.goals.length > 0 && (
                    <GoalList
                      sides={state.sides}
                      match={m}
                      save={
                        actions && !state.closed
                          ? (ref, scorer, assist, own_goal) =>
                              run(() => actions.correct(gameId, [{ id: crypto.randomUUID(), kind: 'author', ref, scorer, assist, own_goal, at: '' }]))
                          : undefined
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          {started ? (
            <ShareButton text={nightSummaryText(teamName, day, state)} label="Compartilhar resumo da noite" />
          ) : (
            <ShareButton text={nightTeamsText(teamName, state.sides)} label="Compartilhar os times" className="btn btn-block" />
          )}
          {imageHref && state.matches.some((m) => m.ended_at) && <RoundImage href={imageHref} />}
          {actions && open && (
            <div className="row">
              {!started && candidates.length >= 4 && (
                <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => setRebuild(true)}>
                  Montar de novo
                </button>
              )}
              <ConfirmInline
                trigger="Encerrar a noite"
                question="Encerrar a noite? A partida aberta termina e ninguém começa outra."
                confirmLabel="Encerrar"
                cancelLabel="Voltar"
                pendingLabel="Encerrando…"
                groupLabel="Encerrar a noite"
                tall
                onConfirm={async () => {
                  const r = await actions.finish(gameId);
                  if (!r.ok) return r.msg;
                  toast.success(r.msg);
                }}
              />
            </div>
          )}
        </>
      )}

      {setup && candidates.length < 4 && <p className="small muted">Com 4 confirmados ou mais dá para montar os times da noite.</p>}
      {setup && candidates.length >= 4 && (
        <>
          <p className="small muted">Para jogar partidas curtas, com placar e fila de quem entra.</p>
          <div className="row">
            <label className="row" style={{ flexWrap: 'nowrap' }}>
              <span className="small">Quantos times</span>
              <select className="input" style={{ width: 'auto', minHeight: 44 }} value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {Array.from({ length: most - 1 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>
            <button type="button" className="btn" style={{ minHeight: 44 }} onClick={shuffleTeams}>
              {draft ? 'Sortear de novo' : 'Sortear times'}
            </button>
            {arrived && arrived.length >= 2 && (
              <button type="button" className="btn" style={{ minHeight: 44 }} onClick={fromArrival}>
                Primeiros times por ordem de chegada
              </button>
            )}
            {saved && saved.length === 2 && (
              <button type="button" className="btn" style={{ minHeight: 44 }} onClick={fromSaved}>
                Usar o sorteio salvo
              </button>
            )}
          </div>
          {draft && (
            <>
              <p className="small muted">Toque em um jogador e depois em outro para trocar os dois.</p>
              {draft.map((t, i) => (
                <fieldset key={i} className="card">
                  <legend className="sr-only">{`Time ${i + 1}`}</legend>
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <span className="vest" style={{ background: t.color }} aria-hidden="true" />
                    <input className="input" aria-label={`Nome do time ${i + 1}`} value={t.name} maxLength={20} onChange={(e) => edit(i, { name: e.target.value })} />
                    <select className="input" style={{ width: 'auto' }} aria-label={`Cor do colete do time ${i + 1}`} value={t.color} onChange={(e) => edit(i, { color: e.target.value })}>
                      {VESTS.map((v) => (
                        <option key={v.color} value={v.color}>{v.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="row">
                    {t.ids.map((id) => (
                      <button key={id} type="button" className="btn btn-sm" style={{ minHeight: 44 }} aria-pressed={picked === id} onClick={() => touch(id)}>
                        {by.get(id)?.keeper ? `${by.get(id)?.name} (gol)` : by.get(id)?.name}
                      </button>
                    ))}
                    {picked && !t.ids.includes(picked) && (
                      <button type="button" className="btn btn-sm btn-dark" style={{ minHeight: 44 }} onClick={() => bring(i)}>
                        Trazer para cá
                      </button>
                    )}
                  </div>
                </fieldset>
              ))}
              <button
                type="button"
                className="btn btn-accent btn-block"
                style={{ minHeight: 48 }}
                disabled={pending || draft.some((t) => !t.name.trim() || t.ids.length === 0)}
                onClick={() => actions && run(() => actions.build(gameId, toSides(draft, by), presence), () => { setDraft(null); setRebuild(false); })}
              >
                {pending ? 'Salvando…' : 'Começar a noite'}
              </button>
            </>
          )}
          {rebuild && (
            <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => { setRebuild(false); setDraft(null); }}>
              Cancelar
            </button>
          )}
        </>
      )}

      {actions && (
        <details className="fold">
          <summary>
            <span className="label">Regras</span>
            <span className="small muted">{rulesText(current)}</span>
          </summary>
          <form className="stack" key={JSON.stringify(current)} onSubmit={saveRules} style={{ paddingTop: 'var(--gs)' }}>
            <label className="field">
              <span>Minutos por partida (0 = sem tempo)</span>
              <input className="input" name="minutes" type="number" min={0} max={60} defaultValue={current.minutes} required />
            </label>
            <label className="field">
              <span>Gols para acabar (0 = sem limite)</span>
              <input className="input" name="goals" type="number" min={0} max={20} defaultValue={current.goals} required />
            </label>
            <label className="field">
              <span>No empate</span>
              <select className="input" name="tie" defaultValue={current.tie}>
                <option value="both">Saem os dois</option>
                <option value="champion">Fica quem já estava em quadra</option>
              </select>
            </label>
            <label className="field">
              <span>Vitórias seguidas até sair (0 = sem limite)</span>
              <input className="input" name="max_wins" type="number" min={0} max={20} defaultValue={current.max_wins} required />
            </label>
            <label className="field">
              <span>Quem mexe no placar</span>
              <select className="input" name="scorers" defaultValue={current.scorers}>
                <option value="managers">Só quem administra o time</option>
                <option value="members">Qualquer um que vai jogar</option>
              </select>
            </label>
            {started && <p className="small muted">A noite já começou: a mudança vale a partir da próxima.</p>}
            <button type="submit" className="btn" style={{ minHeight: 44 }} disabled={pending}>
              Salvar regras
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
