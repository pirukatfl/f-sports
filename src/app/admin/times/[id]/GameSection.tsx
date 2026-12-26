'use client';

import { GameBoard } from '@/components/GameBoard';
import type { GameSummary, Presence } from '@/lib/game';
import type { Player, SportConfig } from '@/lib/types';
import { RemindButton } from '@/components/RemindButton';
import { ShareButton } from '@/components/ShareButton';
import { endGame, markPresence, remindTeam, saveGame } from './actions';

/**
 * Aba Jogo (D-08): o mesmo quadro da aba Jogo do dono, com as actions do admin. Sem `meId` nem `answer`:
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
  top,
  aside,
  listText,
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
  /** Caixa do clássico, no começo do bloco do jogo. */
  top?: React.ReactNode;
  /** Presença nos últimos jogos, ao lado de "Quem vai". */
  aside?: React.ReactNode;
  /** Lista numerada para o grupo; null sem jogo aberto. */
  listText: string | null;
}) {
  return (
    <div className="draw-panel">
      {game?.phase === 'open' && <RemindButton remind={remindTeam.bind(null, teamId)} />}
      {listText && <ShareButton text={listText} label="Mandar a lista no grupo" className="btn btn-block" />}
      <GameBoard
        game={game}
        list={list}
        players={players}
        sport={config}
        positions={config.positions}
        now={now}
        top={top}
        aside={aside}
        manage={{
          ...past,
          save: saveGame.bind(null, teamId),
          end: endGame.bind(null, teamId),
          mark: markPresence.bind(null, teamId),
        }}
        submitClassName="btn btn-dark btn-block"
      />
    </div>
  );
}
