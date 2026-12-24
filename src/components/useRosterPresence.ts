'use client';

import { useTransition } from 'react';
import { useToast } from '@/components/Toaster';
import {
  gameError,
  goneText,
  theirStatus,
  type Answer,
  type GameSummary,
  type Presence,
  type PresenceResult,
} from '@/lib/game';
import type { Player } from '@/lib/types';

export type PresenceAction = (gameId: string, userId: string, answer: Answer | null) => Promise<PresenceResult>;

/** O que o elenco precisa para mostrar e (quem administra) marcar quem vai. */
export type RosterPresence = {
  game: GameSummary;
  answers: ReadonlyMap<string, Presence>;
  /** Só quem administra marca por alguém; o jogador responde por si nos botões do próximo jogo. */
  canMark: boolean;
  pending: boolean;
  mark: (who: Pick<Player, 'user_id' | 'name'>, next: Answer | null) => void;
  /** "3 vão · 1 na espera · 2 não vão · 8 sem resposta" */
  summary: string;
};

/** Presença no elenco (D-03): um toque salva, o banco diz se foi vaga ou espera, e o toast conta o resultado. */
export function useRosterPresence({
  game,
  list,
  players,
  canManage,
  action,
}: {
  game: GameSummary | null;
  list: Presence[];
  players: Pick<Player, 'user_id' | 'name'>[];
  canManage: boolean;
  action?: PresenceAction;
}): RosterPresence | undefined {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  if (!game) return undefined;

  const answers = new Map(list.map((p) => [p.user_id, p]));
  const names = new Map(players.map((p) => [p.user_id, p.name]));
  const going = list.filter((p) => p.answer !== 'out' && !p.wait).length;
  const waiting = list.filter((p) => p.answer !== 'out' && !!p.wait).length;
  const out = list.filter((p) => p.answer === 'out').length;
  const none = players.filter((p) => !answers.has(p.user_id)).length;
  const summary = [
    `${going} ${going === 1 ? 'vai' : 'vão'}`,
    ...(waiting ? [`${waiting} na espera`] : []),
    `${out} ${out === 1 ? 'não vai' : 'não vão'}`,
    `${none} sem resposta`,
  ].join(' · ');

  function mark(who: Pick<Player, 'user_id' | 'name'>, next: Answer | null) {
    if (!action || !canManage || pending || answers.get(who.user_id)?.answer === (next ?? undefined)) return;
    const goalkeeper = game!.goal_spots > 0;
    startTransition(async () => {
      let r: PresenceResult;
      try {
        r = await action(game!.game_id, who.user_id, next);
      } catch {
        r = { ok: false, msg: gameError(undefined, 'dono', 'presenca') }; // rede ou 5xx: texto genérico
      }
      // Na mesma transição da página revalidada: a marca já aparece no lugar certo quando o aviso sai.
      startTransition(() => {
        if (!r.ok) return r.gone ? toast.warning(goneText(who.name)) : toast.error(r.msg);
        toast.success(theirStatus(who.name, next, r.wait, r.promoted.flatMap((up) => names.get(up) ?? []), goalkeeper));
      });
    });
  }

  return { game, answers, canMark: canManage && !!action, pending, mark, summary };
}
