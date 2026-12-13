'use client';

import { useRef, useState, useTransition } from 'react';
import {
  DRAW_DONE,
  DRAW_FEW,
  DRAW_MODES,
  DRAW_SAVED,
  draw,
  drawDate,
  leftText,
  presenceIssue,
  type DrawMode,
  type DrawPick,
  type DrawSaveResult,
  type DrawnWith,
  type SavedDraw,
} from '@/lib/draw';
import { SOURCE_LABEL, START, fmt } from '@/lib/ratings';
import { teamError } from '@/lib/team';
import type { Player, SportConfig } from '@/lib/types';
import { Avatar } from './Avatar';
import { DrawPitch, DrawTeams } from './DrawResult';

/** Sorteio na tela, ainda não salvo. `names` guarda quem estava no elenco: quem sai depois some dos dados da página. */
type Preview = Omit<SavedDraw, 'createdAt'> & { names: Map<string, string> };

const plainFieldset = { border: 0, padding: 0, margin: 0, minWidth: 0 };

/**
 * Sorteio do time (D-04, D-05), igual para o dono e para o admin: cada página passa a sua action em `save`.
 * O sorteio roda aqui, no toque do botão (nunca no render nem no servidor); só "Salvar sorteio" grava.
 */
export function DrawBoard({
  players,
  sport,
  config,
  saved,
  save,
  emptyNote,
}: {
  players: Player[];
  /** O esporte como ele é: a sugestão da vaga 1 diz qual posição é a do goleiro, mesmo com formação própria do time. */
  sport: SportConfig;
  /** O esporte com a formação do time (teamConfig): titulares e sugestões das vagas. */
  config: SportConfig;
  saved: SavedDraw | null;
  /** `drawn` = formação da prévia: o servidor recusa se a do time mudou depois do sorteio. */
  save: (mode: DrawMode, picks: DrawPick[], drawn: DrawnWith) => Promise<DrawSaveResult>;
  /** Aviso acima do painel enquanto não há sorteio. */
  emptyNote?: string;
}) {
  const [mode, setMode] = useState<DrawMode>('equilibrado');
  // Quem NÃO vem: quem entrar no time depois já começa marcado. Não vai para o servidor.
  const [absent, setAbsent] = useState<ReadonlySet<string>>(new Set());
  // Guarda a formação do momento do sorteio: dados novos da página não redesenham a prévia.
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  // `n` troca o parágrafo a cada aviso: sortear de novo repete o texto e o leitor de tela precisa ler outra vez.
  const [status, setStatus] = useState({ text: '', n: 0 });
  const [isPending, startTransition] = useTransition();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const drawRef = useRef<HTMLButtonElement>(null);

  const shown = preview ?? saved;
  const roster = [...players].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const present = players.filter((p) => !absent.has(p.user_id));
  const few = players.length < 2;
  const blocked = isPending || (few && mode !== 'melhores');
  // No /admin o sorteio salvo pode ser apagado em seguida: o aviso de salvo não vale mais.
  const said = status.text === DRAW_SAVED && !saved ? '' : status.text;
  const say = (text: string) => setStatus((s) => ({ text, n: s.n + 1 }));

  function mark(ids: string[], coming: boolean) {
    const next = new Set(absent);
    for (const id of ids) {
      if (coming) next.delete(id);
      else next.add(id);
    }
    setAbsent(next);
    setError(null);
  }

  function sortear() {
    if (blocked) return;
    const issue = presenceIssue(present.length, mode);
    setError(issue);
    if (issue) return say('');
    const setup = {
      starters: config.starters,
      gkKey: sport.goalkeeper ? (sport.suggest[1] ?? null) : null,
      suggest: config.suggest,
      neutral: START,
    };
    const people = present.map((p) => ({ id: p.user_id, score: p.overall, position: p.position }));
    setPreview({
      mode,
      formation: config.formation,
      goalkeeper: config.goalkeeper,
      picks: draw(people, mode, setup, Math.random),
      names: new Map(players.map((p) => [p.user_id, p.name])),
    });
    say(DRAW_DONE);
  }

  function descartar() {
    if (isPending) return;
    setPreview(null);
    setError(null);
    say('');
    // O botão "Descartar" some: sem isto o foco cairia no body.
    drawRef.current?.focus();
  }

  function salvar() {
    if (!preview || isPending) return;
    setError(null);
    say('');
    startTransition(async () => {
      let r: DrawSaveResult;
      try {
        r = await save(preview.mode, preview.picks, { formation: preview.formation, goalkeeper: preview.goalkeeper });
      } catch {
        r = { ok: false, msg: teamError(undefined, 'dono', 'sorteio') }; // rede ou 5xx: texto genérico
      }
      const gone = r.left?.map((id) => preview.names.get(id)).find((name) => name !== undefined);
      // Na mesma transição da página revalidada: a prévia sai quando o sorteio salvo chega, sem piscar o anterior.
      startTransition(() => {
        if (r.ok) {
          setPreview(null);
          say(DRAW_SAVED);
        } else setError(gone === undefined ? r.msg : leftText(gone));
      });
      if (r.ok) titleRef.current?.focus();
    });
  }

  return (
    <>
      <DrawPitch
        picks={shown?.picks ?? []}
        mode={shown?.mode ?? 'equilibrado'}
        formation={shown?.formation ?? config.formation}
        goalkeeper={shown?.goalkeeper ?? config.goalkeeper}
        shape={sport.shape}
        players={players}
        status={
          preview ? (
            <span className="tag tag-outline">Prévia · não salvo</span>
          ) : (
            saved && <span className="tag tag-soft num">Salvo em {drawDate(saved.createdAt)}</span>
          )
        }
      >
        {!shown && <p className="muted">Escolha o modo e toque em Sortear.</p>}
      </DrawPitch>

      <section className="section">
        {!shown && emptyNote && <p className="muted">{emptyNote}</p>}
        <h2 className="label accent" tabIndex={-1} ref={titleRef}>Como sortear</h2>

        <fieldset style={plainFieldset}>
          <legend className="label muted">Modo</legend>
          {DRAW_MODES.map((m) => (
            <label key={m.key} className="check" style={{ display: 'flex', alignItems: 'flex-start', paddingBlock: 'var(--gs)' }}>
              <input
                type="radio"
                name="modo"
                style={{ flex: 'none' }}
                checked={mode === m.key}
                onChange={() => {
                  setMode(m.key);
                  setError(null);
                }}
              />
              <span className="stack-xs">
                <span style={{ fontWeight: 500 }}>{m.name}</span>
                <span className="muted">{m.help(config.starters)}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <details>
          <summary className="num" style={{ fontWeight: 500, paddingBlock: 12, cursor: 'pointer' }}>
            Quem vai jogar ({present.length} de {players.length})
          </summary>
          <div className="stack" style={{ gap: 'var(--gs)' }}>
            <p className="muted">Desmarque quem não vem hoje. Sem nota conta como {START}.</p>
            <div className="row">
              <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => mark(players.map((p) => p.user_id), true)}>
                Marcar todos
              </button>
              <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} onClick={() => mark(players.map((p) => p.user_id), false)}>
                Desmarcar todos
              </button>
            </div>
            <fieldset style={plainFieldset}>
              <legend className="sr-only">Presença</legend>
              {roster.map((p) => (
                <label key={p.user_id} className="check" style={{ display: 'flex' }}>
                  <input
                    type="checkbox"
                    style={{ flex: 'none' }}
                    checked={!absent.has(p.user_id)}
                    onChange={(e) => mark([p.user_id], e.target.checked)}
                  />
                  <Avatar src={p.avatar_url} name={p.name} size="sm" />
                  <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</span>
                  {p.source && <span className="tag tag-outline">{SOURCE_LABEL[p.source]}</span>}
                  <span className="num">{fmt(p.overall)}</span>
                </label>
              ))}
            </fieldset>
          </div>
        </details>

        {few && <p className="muted" id="sorteio-pouca-gente">{DRAW_FEW}</p>}
        {/* Região sempre montada: um role="status" que já nasce com texto costuma não ser lido. */}
        <div role="status" aria-live="polite">{said && <p key={status.n}>{said}</p>}</div>
        {error && <p className="alert" role="alert">{error}</p>}

        {/* Um só botão em acento por estado. Só aria-disabled: `disabled` tiraria o foco do botão. */}
        <div className="row">
          {preview && (
            <button
              key="salvar"
              type="button"
              className="btn btn-accent"
              aria-disabled={isPending || undefined}
              // Este botão nasce onde estava "Sortear": o segundo toque de um toque duplo não pode salvar.
              onClick={(e) => e.detail < 2 && salvar()}
            >
              {isPending ? 'Salvando…' : 'Salvar sorteio'}
            </button>
          )}
          <button
            key="sortear"
            ref={drawRef}
            type="button"
            className={preview ? 'btn' : 'btn btn-accent'}
            aria-disabled={blocked || undefined}
            aria-describedby={few ? 'sorteio-pouca-gente' : undefined}
            onClick={sortear}
          >
            {shown ? 'Sortear de novo' : 'Sortear'}
          </button>
          {preview && (
            <button key="descartar" type="button" className="btn" aria-disabled={isPending || undefined} onClick={descartar}>
              Descartar
            </button>
          )}
        </div>
        {shown && (
          <p className="muted">
            {preview ? 'Salvar troca o sorteio que o time vê. A escalação não muda.' : 'O time vê este sorteio na aba Último sorteio.'}
          </p>
        )}
      </section>

      {shown && <DrawTeams picks={shown.picks} mode={shown.mode} players={players} />}
    </>
  );
}
