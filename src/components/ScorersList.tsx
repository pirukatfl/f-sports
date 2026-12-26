'use client';

import { useState } from 'react';
import { MIN_KEEPING, keeperText, scorerText, topKeepers, topScorers, type Ranked, type ScorerRow } from '@/lib/scorers';

/** Artilharia e Paredão do mês e do ano, fechados. */
export function ScorersList({ data, me }: { data: { month: ScorerRow[]; year: ScorerRow[] } | null; me: string | null }) {
  const [tab, setTab] = useState<'month' | 'year'>('month');
  // Sem gol nenhum no ano, não há o que mostrar.
  if (!data || (topScorers(data.year, me).length === 0 && topKeepers(data.year, me).length === 0)) return null;
  const goals = topScorers(data[tab], me);
  const keepers = topKeepers(data[tab], me);

  const list = (rows: Ranked[], text: (r: ScorerRow) => string, label: string) => (
    <ol className="list" aria-label={label}>
      {rows.map((r) => (
        <li key={r.user_id} className="entry" aria-current={r.user_id === me ? 'true' : undefined}>
          <span style={{ minWidth: 0, overflowWrap: 'anywhere', fontWeight: r.user_id === me ? 600 : undefined }}>
            <span className="num">{`${r.rank}º `}</span>
            {r.name}
          </span>
          <span className="num small">{text(r)}</span>
        </li>
      ))}
    </ol>
  );

  return (
    <section className="section" aria-label="Artilharia">
      <details className="fold">
        <summary>
          <span className="label">Artilharia</span>
        </summary>
        <div className="stack" style={{ paddingTop: 'var(--gs)' }}>
          <div className="row" role="group" aria-label="Período">
            {(['month', 'year'] as const).map((t) => (
              <button key={t} type="button" className="btn btn-sm" style={{ minHeight: 44 }} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t === 'month' ? 'Mês' : 'Ano'}
              </button>
            ))}
          </div>
          {goals.length > 0 ? list(goals, scorerText, 'Gols e passes') : <p className="muted">Sem gols com autor neste período.</p>}
          {keepers.length > 0 && (
            <div className="stack-xs">
              <span className="label accent">Paredão</span>
              {list(keepers, keeperText, `Goleiros com ${MIN_KEEPING} partidas ou mais`)}
            </div>
          )}
        </div>
      </details>
    </section>
  );
}
