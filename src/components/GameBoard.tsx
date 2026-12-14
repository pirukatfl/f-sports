'use client';

import { useEffect, useRef, useState } from 'react';
import {
  GAME_STARTED,
  cancelledText,
  confirmedText,
  fullNotice,
  fullTag,
  gameBlocks,
  gameSpots,
  gameTitle,
  lastGameNote,
  mySituation,
  myStatus,
  placesTotal,
  savedText,
  type Answer,
  type GameForm as GameValues,
  type GameResult,
  type GameSummary,
  type Presence,
  type PresenceResult,
} from '@/lib/game';
import type { Player, SportConfig } from '@/lib/types';
import { Avatar } from './Avatar';
import { GameForm } from './GameForm';
import { PresenceButtons } from './PresenceButtons';

type Mark = (gameId: string, userId: string, answer: Answer | null) => Promise<PresenceResult>;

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
  list,
  players,
  sport,
  now,
  meId,
  answer,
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
  /** Quem está olhando e a action da própria resposta; ausentes no painel do admin. */
  meId?: string;
  answer?: Mark;
  manage?: Manage;
  heading?: 'h2' | 'h3';
  submitClassName?: string;
}) {
  // `n` troca o parágrafo a cada aviso: um texto repetido precisa ser lido outra vez.
  const [status, setStatus] = useState({ text: '', n: 0 });
  const [problem, setProblem] = useState<string | null>(null);
  // Estado, e não ref: definido na transição da página revalidada, o efeito só roda com a tela nova no lugar.
  const [focus, setFocus] = useState<{ to: 'topo' | 'perdido' } | null>(null);
  const headRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!focus) return;
    // 'perdido': só se o botão com o foco saiu da tela com a atualização.
    if (focus.to === 'perdido' && document.activeElement !== document.body) return;
    headRef.current?.focus();
  }, [focus]);

  // Quem sai do app encerra o aviso: na volta a lista é outra, e "Você está em 2º" poderia não valer mais.
  useEffect(() => {
    function onChange() {
      if (document.visibilityState === 'hidden') begin();
    }
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  const live = game && (game.phase === 'open' || game.phase === 'started') ? game : null;
  const names = new Map(players.map((p) => [p.user_id, p.name]));
  const say = (text: string) => setStatus((s) => ({ text, n: s.n + 1 }));

  function begin(text = '') {
    setProblem(null);
    say(text);
  }

  function refused(msg: string) {
    setProblem(msg);
    say('');
    setFocus({ to: 'perdido' });
  }

  function answered(r: PresenceResult, next: Answer, seen: GameSummary) {
    if (!r.ok) return refused(r.msg);
    say(myStatus(seen, next, r.wait, r.promoted.flatMap((id) => names.get(id) ?? [])));
    setFocus({ to: 'perdido' });
  }

  const alert = problem && <p className="alert" role="alert">{problem}</p>;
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
          {meId && answer && (
            <>
              <div className="stack-xs">
                <p style={{ fontWeight: 500 }}>{mySituation(live)}</p>
                {live.phase === 'started' && problem !== GAME_STARTED && <p className="muted">{GAME_STARTED}</p>}
                {live.phase === 'open' && live.my_answer === null && fullNotice(live) && <p className="muted">{fullNotice(live)}</p>}
                {live.phase === 'open' && Boolean(live.my_wait) && (
                  <p className="muted">Se abrir vaga, sua presença é confirmada sozinha.</p>
                )}
              </div>
              {live.phase === 'open' && (
                <PresenceButtons
                  game={live}
                  list={list}
                  names={names}
                  meId={meId}
                  save={(next) => answer(live.game_id, meId, next)}
                  onStart={() => begin('Salvando…')}
                  onDone={answered}
                />
              )}
            </>
          )}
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
          onStart={() => begin()}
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
            game?.phase === 'cancelled' ? (
              <p className="num">{cancelledText(game.starts_at)}</p>
            ) : (
              game && !manage.cancelled && (
                <p className="muted num">{lastGameNote(game.starts_at, game.line_in + game.goal_in)}</p>
              )
            )
          }
          alert={alert}
          submitClassName={submitClassName}
        />
      ) : (
        <section className="section">
          <Heading className="num" style={{ font: 'inherit', fontWeight: 500 }} tabIndex={-1} ref={headRef}>
            {game?.phase === 'cancelled' ? cancelledText(game.starts_at) : 'Nenhum jogo aberto'}
          </Heading>
          <p className="muted">Quando o dono abrir o próximo, você confirma sua presença aqui.</p>
          {alert}
        </section>
      )}

      {/* Uma região só, sempre montada: "Jogo aberto: …" continua aqui quando o formulário dá lugar ao jogo.
          Com o formulário, aparece acima dele; com o jogo, entre os botões e as listas. */}
      <div role="status" aria-live="polite" style={{ order: live ? undefined : -1 }}>
        {status.text && <p key={status.n} className="num" style={{ padding: 'var(--gm)' }}>{status.text}</p>}
      </div>

      {live && (
        <section className="section" style={status.text ? { borderTop: '1px solid var(--outline-variant)' } : undefined}>
          <Heading className="label accent">Quem vai</Heading>
          <div className="teams">
            {gameBlocks(players, list, live).map((block) => (
              <ul key={block.key} className="list" aria-label={block.label} style={{ alignSelf: 'start' }}>
                <li>
                  <div className="item" style={{ background: 'var(--surface-low)' }}>
                    <span className="label num">{block.title}</span>
                  </div>
                </li>
                {block.people.map((p, i) => (
                  <li key={p.user_id}>
                    <div className="item">
                      {block.key !== 'none' && block.key !== 'out' && (
                        <span className="num muted">{block.waiting ? `${p.wait}º` : String(i + 1).padStart(2, '0')}</span>
                      )}
                      <Avatar src={p.avatar_url} name={p.name} size="sm" />
                      <span className="grow" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                        {p.name}
                        {p.user_id === meId && <span className="muted"> (você)</span>}
                      </span>
                      {p.position && <span className="tag tag-soft">{p.position}</span>}
                    </div>
                  </li>
                ))}
                {block.people.length === 0 && (
                  <li>
                    <p className="item muted">Ninguém ainda.</p>
                  </li>
                )}
              </ul>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
