'use client';

import { useId } from 'react';

/**
 * Posição principal e as outras ("também joga") de um jogador. Cada toque já pede para salvar (`onPick`), como os outros
 * controles do painel; quem grava e avisa é quem usa. Só as posições ativas do esporte aparecem; uma desativada que o
 * jogador ainda tem continua no texto da ficha, mas não tem botão.
 */
export function PositionsEditor({
  positions,
  main,
  extra,
  pending,
  onPick,
}: {
  positions: { key: string; label: string }[];
  main: string | null;
  extra: readonly string[];
  pending: boolean;
  onPick: (main: string, extra: string[]) => void;
}) {
  const mainId = useId();
  const extraId = useId();
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--gs)' };

  function pickMain(key: string) {
    if (pending || key === main) return;
    onPick(key, extra.filter((k) => k !== key));
  }

  function toggleExtra(key: string) {
    if (pending || main === null || key === main) return;
    onPick(main, extra.includes(key) ? extra.filter((k) => k !== key) : [...extra, key]);
  }

  return (
    <div className="stack-xs">
      <span className="label muted" id={mainId}>Posição principal</span>
      <div role="group" aria-labelledby={mainId} style={grid}>
        {positions.map((p) => (
          <button
            key={p.key}
            type="button"
            className="btn"
            style={{ minHeight: 44 }}
            aria-label={`${p.key}, ${p.label}`}
            aria-pressed={main === p.key}
            aria-disabled={pending || undefined}
            onClick={() => pickMain(p.key)}
          >
            {p.key}
          </button>
        ))}
      </div>
      {main === null ? (
        <p className="muted">Escolha a principal primeiro. Depois, marque as outras posições em que o jogador também joga.</p>
      ) : (
        <>
          <span className="label muted" id={extraId}>Também joga</span>
          {/* Sem a principal: ela não se repete nas outras. */}
          <div role="group" aria-labelledby={extraId} style={grid}>
            {positions
              .filter((p) => p.key !== main)
              .map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className="btn"
                  style={{ minHeight: 44 }}
                  aria-label={`${p.key}, ${p.label}`}
                  aria-pressed={extra.includes(p.key)}
                  aria-disabled={pending || undefined}
                  onClick={() => toggleExtra(p.key)}
                >
                  {p.key}
                </button>
              ))}
          </div>
          <p className="muted">O sorteio tenta a principal primeiro. O gol é de quem tem a posição de goleiro.</p>
        </>
      )}
    </div>
  );
}
