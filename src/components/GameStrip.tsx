'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  cancelledText,
  confirmedText,
  fullNotice,
  gameTitle,
  mySituation,
  myStatus,
  type Answer,
  type GameSummary,
  type Presence,
  type PresenceResult,
} from '@/lib/game';
import type { Player } from '@/lib/types';
import { Avatar } from './Avatar';
import { PresenceButtons } from './PresenceButtons';

/** Jogo e resposta de quem está olhando, num texto só: o aviso vale enquanto a página mostrar exatamente isto. */
const moment = (gameId: string, answer: Answer | null, wait: number | null) => `${gameId}:${answer}:${wait}`;

/**
 * Faixa "Próximo jogo" acima do campinho (D-03): quem abre o time responde num toque, sem procurar a aba. Respondeu,
 * ela encolhe para a situação e "Ver jogo"; mudar de ideia é na aba Jogo.
 */
export function GameStrip({
  game,
  list,
  players,
  now,
  meId,
  canOpen,
  save,
  base = '',
  title,
}: {
  game: GameSummary | null;
  list: Presence[];
  players: Player[];
  /** localValue(new Date()) do servidor. */
  now: string;
  meId: string;
  /** Dono: sem jogo, vê "Abrir jogo". */
  canOpen: boolean;
  save: (gameId: string, userId: string, answer: Answer) => Promise<PresenceResult>;
  /** Fora da página do time: o caminho dele, para os links. */
  base?: string;
  /** Nome do time, quando a faixa aparece na lista de times. */
  title?: string;
}) {
  const [said, setSaid] = useState<{ text: string; at: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [answers, setAnswers] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);

  // Contado na transição da página revalidada: aqui os botões já saíram da tela, se for o caso, e levaram o foco junto.
  useEffect(() => {
    if (answers > 0 && document.activeElement === document.body) (linkRef.current ?? sectionRef.current)?.focus();
  }, [answers]);

  // Quem sai do app encerra o aviso: na volta a página se atualiza e ele pode não valer mais.
  useEffect(() => {
    function onChange() {
      if (document.visibilityState !== 'hidden') return;
      setSaid(null);
      setProblem(null);
    }
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  const live = game && (game.phase === 'open' || game.phase === 'started') ? game : null;
  const cancelled = !live && game?.phase === 'cancelled';
  // Sem jogo, o membro não vê nada, a não ser o motivo de a resposta dele não ter valido.
  if (!live && !cancelled && !canOpen && !problem) return null;

  const asking = live?.phase === 'open' && live.my_answer === null;
  const notice = live && asking && fullNotice(live);
  const openLink = canOpen && (
    <Link href={`${base}?ver=jogo`} className="btn btn-sm" style={{ minHeight: 44, flex: 'none' }} ref={linkRef}>Abrir jogo</Link>
  );

  const going = players.filter((p) => list.some((x) => x.user_id === p.user_id && x.wait === 0 && x.answer !== 'out'));

  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Próximo jogo" tabIndex={-1} ref={sectionRef}>
      {live ? (
        <>
          <div className="row between">
            <span className="label accent">{live.phase === 'open' ? 'Próximo jogo' : 'Jogo de agora'}{title ? ` · ${title}` : ''}</span>
            <span className="tag tag-soft num">{confirmedText(live)}</span>
          </div>
          <div className="stack-xs">
            <h2 className="headline-md num">{gameTitle(live.starts_at, now)}</h2>
            <p className="muted" style={{ overflowWrap: 'anywhere' }}>{live.place}</p>
          </div>
          {going.length > 0 && (
            <div className="faces" role="img" aria-label={`Confirmados: ${going.map((p) => p.name).join(', ')}`}>
              {going.slice(0, 8).map((p) => (
                <Avatar key={p.user_id} src={p.avatar_url} name={p.name} />
              ))}
              {going.length > 8 && <span className="label muted num">+{going.length - 8}</span>}
            </div>
          )}
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            {/* Uma região só, sempre montada: pergunta, "Salvando…" e resultado trocam de texto no mesmo lugar. */}
            <div role="status" aria-live="polite" className="grow num" style={{ minWidth: 0, fontWeight: 500 }}>
              {said?.at === moment(live.game_id, live.my_answer, live.my_wait) ? said.text : mySituation(live)}
            </div>
            {!asking && (
              <Link href={`${base}?ver=jogo`} className="btn btn-sm" style={{ minHeight: 44, flex: 'none' }} ref={linkRef}>Ver jogo</Link>
            )}
          </div>
          {notice && <p className="muted">{notice}</p>}
          {asking && (
            <PresenceButtons
              game={live}
              list={list}
              names={new Map(players.map((p) => [p.user_id, p.name]))}
              meId={meId}
              save={(answer) => save(live.game_id, meId, answer)}
              onStart={() => {
                setProblem(null);
                setSaid({ text: 'Salvando…', at: moment(live.game_id, null, null) });
              }}
              onDone={(r, answer, seen) => {
                // Sem resposta anterior ninguém sobe da espera por causa deste toque: não há nomes a dizer.
                setSaid(r.ok ? { text: myStatus(seen, answer, r.wait, []), at: moment(seen.game_id, answer, r.wait) } : null);
                setProblem(r.ok ? null : r.msg);
                setAnswers((n) => n + 1);
              }}
            />
          )}
        </>
      ) : cancelled ? (
        <div className="row between">
          <p className="num">{cancelledText(game.starts_at)}</p>
          {openLink}
        </div>
      ) : (
        canOpen && (
          <div className="row between">
            <p className="muted">Nenhum jogo aberto.</p>
            {openLink}
          </div>
        )
      )}
      {problem && <p className="alert" role="alert">{problem}</p>}
    </section>
  );
}
