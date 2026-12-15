'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CUT_SEARCH, clearedText, countTitle, emptyHelp, ownerLine, teamPlayers } from '@/lib/admin-text';
import { SearchBox } from '../SearchBox';
import { searchTeams } from './actions';
import type { TeamList } from './read';

/**
 * Busca e lista de times (D-12, UI-SPEC §5). A lista sem busca vem pronta da página; a busca a troca, só na memória
 * desta tela. Não há páginas: a lista vem inteira (até 1000 times).
 */
export function TeamSearch({ initial, deleted = false }: { initial: TeamList; deleted?: boolean }) {
  // "Time apagado." (04.3-09, D-06): com o foco ao abrir, até a primeira busca.
  const [showDeleted, setShowDeleted] = useState(deleted);
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (deleted) notice.current?.focus();
  }, [deleted]);

  return (
    <div className="stack" onSubmitCapture={() => setShowDeleted(false)}>
      {showDeleted && (
        <p ref={notice} tabIndex={-1} className="alert ok">
          Time apagado.
        </p>
      )}
      <SearchBox
        label="Nome do time ou do dono"
        submitLabel="Buscar times"
        initial={initial}
        cleared={clearedText('times', initial.found)}
        search={searchTeams}
      >
        {({ list, q, titleRef }) => (
          <div className="stack">
            <h2
              ref={titleRef}
              tabIndex={-1}
              className="num"
              style={{ fontSize: 14, fontWeight: 500, scrollMarginTop: 'var(--section)' }}
            >
              {countTitle('times', list.found, q)}
            </h2>
            {list.found === 0 && q !== '' && <p className="muted">{emptyHelp('times')}</p>}
            {list.cut && <p className="muted">{q === '' ? list.cut : `${list.cut} ${CUT_SEARCH}`}</p>}
            {list.groups.map((g) => (
              <div className="stack-xs" key={g.key}>
                <h3 className="label accent">{`${g.label} (${g.teams.length})`}</h3>
                <ul className="list cards">
                  {g.teams.map((t) => {
                    const players = teamPlayers(t.players);
                    return (
                      <li key={t.id}>
                        {/* Sem prefetch: podem ser centenas de cartões, e cada página adiantada lê o banco de novo. */}
                        <Link
                          href={`/admin/times/${t.id}`}
                          prefetch={false}
                          style={{ minHeight: 44 }}
                          aria-label={[t.name, t.owner && ownerLine(t.owner), players, `formação ${t.formation}`]
                            .filter(Boolean)
                            .join(', ')}
                        >
                          <div className="stack-xs" style={{ minWidth: 0 }}>
                            <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.name}</span>
                            {t.owner && <span className="muted">{ownerLine(t.owner)}</span>}
                          </div>
                          <span className="stack-xs" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <span className="muted num">{players}</span>
                            <span className="label muted num">{t.formation}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </SearchBox>
    </div>
  );
}
