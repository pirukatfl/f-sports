"use client";

import { useState, useTransition } from "react";
import { Avatar } from "@/components/Avatar";
import { useToast } from "@/components/Toaster";
import {
  NOT_VOTER,
  VOTE_UNTIL,
  mvpError,
  voteDone,
  votersText,
  type MvpGame,
  type MvpResult,
} from "@/lib/mvp";

const first = (name: string) => name.trim().split(/\s+/)[0] || name;

/**
 * Cartão de voto do MVP (D-11). Só contagens e o voto de quem olha: quem votou em quem nunca chega aqui. Quem não
 * jogou com vaga confirmada vê só o aviso (D-08). A escolha vale na hora e volta atrás se o banco recusar.
 */
export function MvpVote({
  game,
  vote,
}: {
  game: MvpGame;
  vote: (gameId: string, votedId: string) => Promise<MvpResult>;
}) {
  const toast = useToast();
  const [choice, setChoice] = useState<string | null>(game.myVote);
  const [isPending, startTransition] = useTransition();
  const chosen = game.candidates.find((c) => c.user_id === choice);
  const count = votersText(game.voters, game.eligible);

  function pick(id: string, name: string) {
    if (isPending || id === choice) return;
    const before = choice;
    setChoice(id);
    startTransition(async () => {
      let r: MvpResult;
      try {
        r = await vote(game.gameId, id);
      } catch {
        r = { ok: false, msg: mvpError(undefined) }; // rede ou 5xx: texto genérico
      }
      if (r.ok) return toast.success(voteDone(name));
      setChoice(before);
      toast.error(r.msg);
    });
  }

  return (
    <section
      className="section"
      style={{ gap: "var(--gs)" }}
      aria-label="MVP da partida"
    >
      <span className="label accent">MVP da partida</span>
      <h2 className="headline-md">Quem foi o melhor em campo?</h2>
      <p className="small muted" aria-live="polite">
        {count && `${count}. `}
        {VOTE_UNTIL}
      </p>
      {game.canVote ? (
        game.candidates.length === 0 ? (
          <p className="muted">
            Ainda não há mais ninguém com vaga confirmada neste jogo para
            receber seu voto.
          </p>
        ) : (
          <>
            <div
              className="vote"
              role="group"
              aria-label="Escolha o MVP da partida"
            >
              {game.candidates.map((c) => (
                <button
                  key={c.user_id}
                  type="button"
                  className="btn"
                  aria-pressed={c.user_id === choice}
                  aria-disabled={isPending || undefined}
                  onClick={() => pick(c.user_id, c.name)}
                >
                  <Avatar src={c.avatar_url} name={c.name} size="sm" />
                  {first(c.name)}
                </button>
              ))}
            </div>
            {chosen && <p className="small">Seu voto: {first(chosen.name)}</p>}
          </>
        )
      ) : (
        <p className="muted">{NOT_VOTER}</p>
      )}
    </section>
  );
}
