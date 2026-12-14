'use client';

import { useRef, useState } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { DrawBoard, type DrawGame } from '@/components/DrawBoard';
import { DRAW_CLEARED, type SavedDraw } from '@/lib/draw';
import type { Player, SportConfig } from '@/lib/types';
import { clearDraw, saveDraw } from './actions';

/** Seção 03: o mesmo painel de sorteio do dono e, só aqui, "Apagar sorteio". */
export function DrawSection({
  teamId,
  teamName,
  players,
  sport,
  config,
  saved,
  game,
}: {
  teamId: string;
  teamName: string;
  players: Player[];
  sport: SportConfig;
  config: SportConfig;
  saved: SavedDraw | null;
  /** Jogo aberto ou começado: o sorteio parte de quem confirmou (D-07). */
  game?: Omit<DrawGame, 'href'>;
}) {
  const [cleared, setCleared] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <section className="section roomy" style={{ borderBottom: 0 }}>
        <h2 className="label accent" tabIndex={-1} ref={titleRef}>03 // Último sorteio</h2>
        {/* Região sempre montada: um role="status" que já nasce com texto costuma não ser lido. */}
        <div role="status" aria-live="polite" style={{ maxWidth: 640 }}>
          {cleared && !saved && <p className="alert ok">{DRAW_CLEARED}</p>}
        </div>
      </section>
      <div className="draw-panel">
        <DrawBoard
          players={players}
          sport={sport}
          config={config}
          saved={saved}
          save={(mode, picks, drawn) => {
            setCleared(false);
            return saveDraw(teamId, mode, picks, drawn);
          }}
          emptyNote="Nenhum sorteio salvo."
          game={game && { ...game, href: '#jogo' }}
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
                  setCleared(true);
                  titleRef.current?.focus(); // o botão some com o sorteio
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
