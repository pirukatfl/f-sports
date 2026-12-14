'use client';

import { GameBoard } from '@/components/GameBoard';
import type { GameSummary, Presence } from '@/lib/game';
import type { Player, SportConfig } from '@/lib/types';
import { endGame, markPresence, saveGame } from './actions';

/**
 * Seção 02 (D-08): o mesmo quadro da aba Jogo do dono, com as actions do admin. Sem `meId` nem `answer`:
 * a resposta do próprio admin se dá na página do time, mesmo que ele seja do elenco.
 */
export function GameSection({
  teamId,
  game,
  list,
  past,
  players,
  config,
  now,
}: {
  teamId: string;
  game: GameSummary | null;
  list: Presence[];
  /** Resultado de readPlaces. */
  past: { places: string[]; cancelled: boolean };
  players: Player[];
  /** Esporte já com a formação do time (teamConfig). */
  config: SportConfig;
  /** localValue(new Date()) do servidor. */
  now: string;
}) {
  return (
    // A linha de baixo é desta seção: dentro do quadro, a última .section não tem.
    // scrollMarginTop: "Ver jogo" do sorteio traz até aqui, e a barra do topo, fixa, cobriria o título.
    <section id="jogo" style={{ borderBottom: '1px solid var(--outline-variant)', scrollMarginTop: 'var(--section)' }}>
      <div className="section roomy" style={{ borderBottom: 0 }}>
        <h2 className="label accent">02 // Jogo</h2>
      </div>
      <div className="draw-panel" style={{ maxWidth: 640 }}>
        <GameBoard
          game={game}
          list={list}
          players={players}
          sport={config}
          now={now}
          manage={{
            ...past,
            save: saveGame.bind(null, teamId),
            end: endGame.bind(null, teamId),
            mark: markPresence.bind(null, teamId),
          }}
          heading="h3"
          submitClassName="btn btn-dark btn-block"
        />
      </div>
    </section>
  );
}
