'use client';

import { useToast } from '@/components/Toaster';
import { useRef } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { DrawBoard, type DrawGame } from '@/components/DrawBoard';
import { DRAW_CLEARED, type SavedDraw } from '@/lib/draw';
import type { Player, SportConfig } from '@/lib/types';
import { clearDraw, saveDraw } from './actions';

/** Aba Sorteio: o mesmo painel de sorteio do dono e, só aqui, "Apagar sorteio". */
export function DrawSection({
  teamId,
  teamName,
  players,
  sport,
  config,
  saved,
  game,
  classic,
}: {
  teamId: string;
  teamName: string;
  players: Player[];
  sport: SportConfig;
  config: SportConfig;
  saved: SavedDraw | null;
  /** Jogo aberto ou começado: o sorteio parte de quem confirmou (D-07). */
  game?: Omit<DrawGame, 'href'>;
  classic?: { a: string; b: string } | null;
}) {
  const toast = useToast();
  const statusRef = useRef<HTMLDivElement>(null);

  return (
    <>
      {/* Recebe o foco ao apagar o sorteio. */}
      <div tabIndex={-1} ref={statusRef} />
      <div className="draw-panel">
        <DrawBoard
          players={players}
          sport={sport}
          config={config}
          saved={saved}
          save={(mode, picks, drawn) => saveDraw(teamId, mode, picks, drawn)}
          emptyNote="Nenhum sorteio salvo."
          game={game && { ...game, href: '?ver=jogo' }}
          classic={classic}
        />
        {saved && (
          <div className="section">
            <div className="stack-xs" style={{ alignItems: 'flex-start' }}>
              {/* key: se a dona salvar outro sorteio enquanto este é apagado, a pergunta não fica presa em "Apagando…". */}
              <ConfirmInline
                key={saved.createdAt}
                trigger="Apagar sorteio"
                question={`Apagar o último sorteio do ${teamName}? O time deixa de ver estes times.`}
                confirmLabel="Apagar sorteio"
                cancelLabel="Manter sorteio"
                pendingLabel="Apagando…"
                groupLabel="Confirmar apagar sorteio"
                onConfirm={async () => {
                  const r = await clearDraw(teamId);
                  if (!r.ok) return r.msg;
                  toast.success(DRAW_CLEARED);
                  statusRef.current?.focus(); // o botão some com o sorteio; o alvo fica
                  return null;
                }}
              />
            </div>
          </div>
        )}
      </div>
    </>
  );
}
