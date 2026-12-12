'use client';

import { useState, useTransition } from 'react';
import { draw, drawDate, type DrawMode, type DrawPick, type DrawSaveResult, type SavedDraw } from '@/lib/draw';
import { START } from '@/lib/ratings';
import { teamError } from '@/lib/team';
import type { Player, SportConfig } from '@/lib/types';
import { DrawPitch } from './DrawResult';

type Preview = Omit<SavedDraw, 'createdAt'>;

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
}: {
  players: Player[];
  /** O esporte como ele é: a sugestão da vaga 1 diz qual posição é a do goleiro, mesmo com formação própria do time. */
  sport: SportConfig;
  /** O esporte com a formação do time (teamConfig): titulares e sugestões das vagas. */
  config: SportConfig;
  saved: SavedDraw | null;
  save: (mode: DrawMode, picks: DrawPick[]) => Promise<DrawSaveResult>;
}) {
  // Guarda a formação do momento do sorteio: dados novos da página não redesenham a prévia.
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const shown = preview ?? saved;

  function sortear() {
    if (isPending) return;
    const mode: DrawMode = 'equilibrado';
    const setup = {
      starters: config.starters,
      gkKey: sport.goalkeeper ? (sport.suggest[1] ?? null) : null,
      suggest: config.suggest,
      neutral: START,
    };
    const people = players.map((p) => ({ id: p.user_id, score: p.overall, position: p.position }));
    setError(null);
    setPreview({ mode, formation: config.formation, goalkeeper: config.goalkeeper, picks: draw(people, mode, setup, Math.random) });
  }

  function salvar() {
    if (!preview || isPending) return;
    setError(null);
    startTransition(async () => {
      let r: DrawSaveResult;
      try {
        r = await save(preview.mode, preview.picks);
      } catch {
        r = { ok: false, msg: teamError(undefined, 'dono', 'sorteio') }; // rede ou 5xx: texto genérico
      }
      // Na mesma transição da página revalidada: a prévia sai quando o sorteio salvo chega, sem piscar o anterior.
      startTransition(() => {
        if (r.ok) setPreview(null);
        else setError(r.msg);
      });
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
      />
      <section className="section">
        {error && <p className="alert" role="alert">{error}</p>}
        <div className="row">
          {preview && (
            <button type="button" className="btn btn-accent" aria-disabled={isPending || undefined} onClick={salvar}>
              {isPending ? 'Salvando…' : 'Salvar sorteio'}
            </button>
          )}
          <button type="button" className={preview ? 'btn' : 'btn btn-accent'} aria-disabled={isPending || undefined} onClick={sortear}>
            {shown ? 'Sortear de novo' : 'Sortear'}
          </button>
        </div>
      </section>
    </>
  );
}
