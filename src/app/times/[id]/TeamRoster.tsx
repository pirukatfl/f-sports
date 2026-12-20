'use client';

import { useEffect, useRef, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { CROWN_LABEL, Crowned } from '@/components/Crown';
import { PlayerSheet } from '@/components/PlayerSheet';
import { RosterPanel } from '@/components/RosterPanel';
import { shirtLine, type SheetData } from '@/lib/ratings';
import type { Player } from '@/lib/types';

/** Elenco do membro (D-05): tocar num jogador só abre a ficha, num painel não modal. Sem ações de escrita. */
export function TeamRoster({
  players,
  meId,
  rosterHead,
  sheets,
  teamId,
  teamName,
}: {
  players: Player[];
  meId?: string;
  rosterHead: React.ReactNode;
  sheets: Record<string, SheetData>;
  teamId: string;
  teamName: string;
}) {
  const [selected, setSelected] = useState<string | null>(null);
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
        <RosterPanel players={players} meId={meId} selectedId={selected} onSelect={toggle} />
      </section>

      {sel && data && (
        <section className="picker" role="region" aria-label={`Ficha de ${sel.name}`}>
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <div className="row">
              {sel.crown ? (
                <Crowned src={sel.avatar_url} name={sel.name} kind="partida" label={CROWN_LABEL} />
              ) : (
                <Avatar src={sel.avatar_url} name={sel.name} decorative />
              )}
              <div className="stack-xs">
                <span className="label accent">Ficha</span>
                <h2 ref={titleRef} tabIndex={-1}>{sel.name}</h2>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={close}>Fechar</button>
          </div>

          <p className="muted">{shirtLine(sel.number, sel.position)}</p>

          <PlayerSheet teamId={teamId} teamName={teamName} userId={sel.user_id} name={sel.name} meId={meId} data={data} />
        </section>
      )}
    </>
  );
}
