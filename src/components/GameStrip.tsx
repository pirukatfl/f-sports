'use client';

import { useToast } from '@/components/Toaster';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  cancelledText,
  confirmedText,
  fullNotice,
  gameTitle,
  mySituation,
  myStatus,
  cheerText,
  skippedNote,
  weeklyTag,
  type Answer,
  type GameSummary,
  type Presence,
  type PresenceResult,
} from '@/lib/game';
import type { Player } from '@/lib/types';
import { Avatar } from './Avatar';
import { PresenceButtons } from './PresenceButtons';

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
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [answers, setAnswers] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);

  // Contado na transição da página revalidada: aqui os botões já saíram da tela, se for o caso, e levaram o foco junto.
  useEffect(() => {
    if (answers > 0 && document.activeElement === document.body) (linkRef.current ?? sectionRef.current)?.focus();
  }, [answers]);

  const live = game && (game.phase === 'open' || game.phase === 'started') ? game : null;
  const cancelled = !live && game?.phase === 'cancelled';
  if (!live && !cancelled && !canOpen) return null;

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
            {live.weekly && <p className="label muted">{weeklyTag(live.starts_at)}</p>}
            <p className="muted" style={{ overflowWrap: 'anywhere' }}>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(live.place)}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}>
                {live.place}
              </a>
            </p>
            {live.weekly && skippedNote(live.starts_at, now) && <p className="small muted">{skippedNote(live.starts_at, now)}</p>}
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
              {saving ? 'Salvando…' : mySituation(live)}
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
              onStart={() => setSaving(true)}
              onDone={(r, answer, seen) => {
                // Sem resposta anterior ninguém sobe da espera por causa deste toque: não há nomes a dizer.
                setSaving(false);
                if (r.ok) toast.success(myStatus(seen, answer, r.wait, []) + cheerText(seen, answer, r.wait));
                else toast.error(r.msg);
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
    </section>
  );
}
