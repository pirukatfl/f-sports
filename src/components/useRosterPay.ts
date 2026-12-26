'use client';

import { useTransition } from 'react';
import { useToast } from '@/components/Toaster';
import type { PayResult } from '@/lib/payments';
import type { Player } from '@/lib/types';

type PayState = 'owes' | 'monthly' | 'free' | 'none';

/** Coluna "Pagou" do elenco: só o que o navegador precisa, tudo serializável. `rows` cobre o elenco todo. */
export type PayColumn = {
  teamId: string;
  /** O último jogo que já começou e não foi cancelado: é dele a coluna, não do próximo jogo. */
  game: { id: string; label: string; closed: boolean };
  /** owes = deve neste jogo (caixa); monthly = mensalista, paga pela mensalidade; free = goleiro isento; none = não deve. */
  rows: { id: string; state: PayState; paid: boolean }[];
  /** Jogos anteriores com cobrança ainda aberta e gente sem pagar (ficam na Gestão). */
  older: number;
  mark: (teamId: string, gameId: string, userId: string, paid: boolean) => Promise<PayResult>;
  close: (teamId: string, gameId: string, closed: boolean) => Promise<PayResult>;
};

export type RosterPay = {
  game: PayColumn['game'];
  older: number;
  rows: ReadonlyMap<string, { state: PayState; paid: boolean }>;
  pending: boolean;
  mark: (who: Pick<Player, 'user_id'>, paid: boolean) => void;
  close: () => void;
};

/** Marca quem pagou o último jogo e encerra a cobrança dele. Quem decide é o banco; aqui só o resultado vira aviso. */
export function useRosterPay(col: PayColumn | undefined): RosterPay | undefined {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  if (!col) return undefined;
  const { teamId, game } = col;

  function run(call: () => Promise<PayResult>, ok?: string) {
    startTransition(async () => {
      let r: PayResult;
      try {
        r = await call();
      } catch {
        r = { ok: false, msg: 'Não foi possível salvar agora. Verifique a conexão e tente de novo.' };
      }
      startTransition(() => {
        if (!r.ok) return toast.error(r.msg);
        if (ok) toast.success(r.msg ?? ok);
      });
    });
  }

  return {
    game,
    older: col.older,
    rows: new Map(col.rows.map((r) => [r.id, r])),
    pending,
    mark: (who, paid) => !pending && !game.closed && run(() => col.mark(teamId, game.id, who.user_id, paid)),
    close: () => !pending && run(() => col.close(teamId, game.id, true), 'Cobrança encerrada.'),
  };
}
