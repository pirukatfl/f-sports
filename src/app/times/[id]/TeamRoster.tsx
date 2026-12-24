'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Avatar } from '@/components/Avatar';
import { CROWN_LABEL, Crowned } from '@/components/Crown';
import { PlayerSheet } from '@/components/PlayerSheet';
import { PositionsEditor } from '@/components/PositionsEditor';
import { RosterPanel } from '@/components/RosterPanel';
import { useRosterPresence } from '@/components/useRosterPresence';
import type { GameSummary, Presence } from '@/lib/game';
import { useToast } from '@/components/Toaster';
import { alsoPlays, positionsDone, positionsError, type LineupResult } from '@/lib/lineup';
import { shirtLine, type SheetData } from '@/lib/ratings';
import type { Player } from '@/lib/types';

/**
 * Elenco do membro (D-05): tocar num jogador só abre a ficha, num painel não modal. A única escrita é a das próprias
 * posições, na própria ficha (`positions` = as posições ativas do esporte; `savePositions` = a Server Action).
 */
export function TeamRoster({
  players,
  meId,
  rosterHead,
  sheets,
  teamId,
  teamName,
  positions,
  savePositions,
  game,
  list,
}: {
  players: Player[];
  meId?: string;
  rosterHead: React.ReactNode;
  sheets: Record<string, SheetData>;
  teamId: string;
  teamName: string;
  positions: { key: string; label: string }[];
  savePositions: (teamId: string, userId: string, main: string, extra: string[]) => Promise<LineupResult>;
  /** Jogo aberto ou começado: a lista mostra quem vai (só leitura; a própria resposta é nos botões do próximo jogo). */
  game?: GameSummary | null;
  list?: Presence[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const toast = useToast();
  const presence = useRosterPresence({ game: game ?? null, list: list ?? [], players, canManage: false });
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openerRef = useRef<Element | null>(null);

  // Derivado a cada render: quem saiu do time fecha o painel.
  const sel = players.find((p) => p.user_id === selected);
  const data = sel ? sheets[sel.user_id] : undefined;

  // Ao abrir (ou trocar) a ficha, o foco vai para o nome no painel.
  useEffect(() => {
    if (selected) titleRef.current?.focus();
  }, [selected]);

  function close() {
    setSelected(null);
    const opener = openerRef.current;
    openerRef.current = null;
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
  }

  // Esc fecha a ficha; sempre chama a versão mais recente de close(), sem religar o listener a cada render.
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  const open = sel !== undefined && data !== undefined;
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') closeRef.current();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function changePositions(main: string, extra: string[]) {
    if (!sel || isPending) return;
    const userId = sel.user_id;
    startTransition(async () => {
      let res: LineupResult;
      try {
        res = await savePositions(teamId, userId, main, extra);
      } catch {
        res = { ok: false, error: positionsError(undefined) }; // rede ou 5xx
      }
      if (res.ok) toast.success(positionsDone(main, extra));
      else toast.show(res.gone ? 'warning' : 'error', res.error);
    });
  }

  // Mesma linha fecha; outra linha troca a ficha.
  function toggle(userId: string) {
    if (userId === selected) {
      close();
      return;
    }
    openerRef.current = document.activeElement;
    setSelected(userId);
  }

  return (
    <>
      <section className="section">
        {rosterHead}
        <p className="muted">Toque num jogador para ver a ficha.</p>
        <RosterPanel players={players} meId={meId} selectedId={selected} onSelect={toggle} presence={presence} />
      </section>

      {sel && data && (
        <section className="picker" role="region" aria-label={`Ficha de ${sel.name}`}>
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div className="row">
              {sel.crown ? (
                <Crowned src={sel.avatar_url} name={sel.name} kind="partida" label={CROWN_LABEL} />
              ) : (
                <Avatar src={sel.avatar_url} name={sel.name} decorative club={sel.club} />
              )}
              <div className="stack-xs">
                <span className="label accent">Ficha</span>
                <h2 ref={titleRef} tabIndex={-1}>{sel.name}</h2>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={close}>Fechar</button>
          </div>

          <p className="muted">{shirtLine(sel.number, sel.position)}</p>
          {alsoPlays(sel.extra) && <p className="muted">{alsoPlays(sel.extra)}</p>}

          {/* Só na própria ficha: o jogador escolhe as posições dele. As dos outros, só quem administra o time. */}
          {sel.user_id === meId && (
            <>
              <p role="status" aria-live="polite">{isPending ? 'Salvando…' : ''}</p>
              <PositionsEditor positions={positions} main={sel.position} extra={sel.extra ?? []} pending={isPending} onPick={changePositions} />
            </>
          )}

          <PlayerSheet teamId={teamId} teamName={teamName} userId={sel.user_id} name={sel.name} meId={meId} data={data} />
        </section>
      )}
    </>
  );
}
