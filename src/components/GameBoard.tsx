'use client';

import { useEffect, useRef, useState } from 'react';
import {
  cancelledText,
  confirmedText,
  fullTag,
  gameSpots,
  gameTitle,
  lastGameNote,
  placesTotal,
  savedText,
  type GameForm as GameValues,
  type GameResult,
  type GameSummary,
  type Presence,
} from '@/lib/game';
import type { Player, SportConfig } from '@/lib/types';
import { GameForm } from './GameForm';

/** O que o dono e o admin podem fazer. Ausente para o membro: nada disto vai para o HTML dele. */
type Manage = {
  places: string[];
  /** O último jogo foi cancelado: a lista dele não existe mais, então não há contagem a mostrar. */
  cancelled: boolean;
  save: (gameId: string | null, form: GameValues) => Promise<GameResult>;
};

/**
 * A aba Jogo inteira (D-02 a D-06), igual para jogador, dono e admin: cada página passa as suas actions.
 * Fase, vagas e ordem da fila vêm prontas do banco; aqui nada compara datas com o relógio.
 */
export function GameBoard({
  game,
  sport,
  now,
  manage,
  heading: Heading = 'h2',
  submitClassName = 'btn btn-accent btn-block',
}: {
  game: GameSummary | null;
  list: Presence[];
  players: Player[];
  /** Esporte já com a formação do time (teamConfig). */
  sport: Pick<SportConfig, 'starters' | 'goalkeeper' | 'formation'>;
  /** localValue(new Date()) do servidor. */
  now: string;
  manage?: Manage;
  heading?: 'h2' | 'h3';
  submitClassName?: string;
}) {
  // `n` troca o parágrafo a cada aviso: um texto repetido precisa ser lido outra vez.
  const [status, setStatus] = useState({ text: '', n: 0 });
  const [problem, setProblem] = useState<string | null>(null);
  // Estado, e não ref: definido na transição da página revalidada, o efeito só roda com a tela nova no lugar.
  const [focus, setFocus] = useState<{ to: 'topo' } | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focus) headRef.current?.focus();
  }, [focus]);

  const live = game && (game.phase === 'open' || game.phase === 'started') ? game : null;
  const say = (text: string) => setStatus((s) => ({ text, n: s.n + 1 }));

  function begin() {
    setProblem(null);
    say('');
  }

  const alert = problem && <p className="alert" role="alert">{problem}</p>;
  const cancelled = game?.phase === 'cancelled' && <p className="num">{cancelledText(game.starts_at)}</p>;
  const full = live && fullTag(live);

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {live ? (
        <section className="section strong">
          <div className="row between">
            <span className="label accent">{live.phase === 'open' ? 'Próximo jogo' : 'Jogo de agora'}</span>
            <div className="row">
              <span className="tag tag-soft num">{confirmedText(live)}</span>
              {full && <span className="tag tag-dark">{full}</span>}
            </div>
          </div>
          <div className="stack-xs">
            <Heading className="headline-md num" tabIndex={-1} ref={headRef}>{gameTitle(live.starts_at, now)}</Heading>
            <p className="muted" style={{ overflowWrap: 'anywhere' }}>{live.place}</p>
          </div>
          <p className="num">{placesTotal(sport.starters, sport.goalkeeper, live.reserves)}</p>
          {alert}
        </section>
      ) : manage ? (
        <GameForm
          key={`abrir-${game?.game_id}`}
          last={game}
          places={manage.places}
          sport={sport}
          now={now}
          save={(form) => manage.save(null, form)}
          onStart={begin}
          onSaved={({ local, reserves }) => {
            const { line, goal } = gameSpots(sport.starters, sport.goalkeeper, reserves);
            say(savedText('aberto', local, line + goal));
            setFocus({ to: 'topo' });
          }}
          onFail={(msg) => {
            setProblem(msg);
            setFocus({ to: 'topo' });
          }}
          heading={Heading}
          titleRef={headRef}
          note={
            cancelled ||
            (game && !manage.cancelled && (
              <p className="muted num">{lastGameNote(game.starts_at, game.line_in + game.goal_in)}</p>
            ))
          }
          alert={alert}
          submitClassName={submitClassName}
        />
      ) : (
        <section className="section">
          {cancelled || <Heading style={{ font: 'inherit', fontWeight: 500 }} tabIndex={-1} ref={headRef}>Nenhum jogo aberto</Heading>}
          <p className="muted">Quando o dono abrir o próximo, você confirma sua presença aqui.</p>
          {alert}
        </section>
      )}

      {/* Uma região só, sempre montada: "Jogo aberto: …" continua aqui quando o formulário dá lugar ao jogo.
          Com o formulário, aparece acima dele; com o jogo, entre os botões e as listas. */}
      <div role="status" aria-live="polite" style={{ order: live ? undefined : -1 }}>
        {status.text && <p key={status.n} className="num" style={{ padding: 'var(--gm)' }}>{status.text}</p>}
      </div>
    </div>
  );
}
