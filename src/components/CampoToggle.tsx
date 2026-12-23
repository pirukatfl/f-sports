'use client';

import { useState } from 'react';

/** Um campinho por vez: a escalação do time ou o sorteio do dia. Os dois ficam montados (o estado de cada um se mantém) e a troca nunca mexe na escalação salva. */
export function CampoToggle({ initial, escalacao, sorteio, sorteioLabel }: {
  initial: 'escalacao' | 'sorteio';
  escalacao: React.ReactNode;
  sorteio: React.ReactNode;
  sorteioLabel: string;
}) {
  const [view, setView] = useState(initial);
  const tab = (key: 'escalacao' | 'sorteio', label: string) => (
    <button type="button" role="tab" aria-selected={view === key} onClick={() => setView(key)}>{label}</button>
  );
  return (
    <>
      <div className="section">
        <div className="tabs" role="tablist" aria-label="O que mostrar no campinho">
          {tab('escalacao', 'Escalação')}
          {tab('sorteio', sorteioLabel)}
        </div>
      </div>
      <div hidden={view !== 'escalacao'}>{escalacao}</div>
      <div hidden={view !== 'sorteio'}>{sorteio}</div>
    </>
  );
}
