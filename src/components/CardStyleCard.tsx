'use client';

import { useState, useTransition } from 'react';
import { CARD_SHAPES, DEFAULT_CARD_STYLE, SHAPE_PATH, darken, type CardShape, type CardStyle } from '@/lib/card-style';
import type { TeamResult } from '@/lib/team';
import { useToast } from './Toaster';

/** Miniatura do escudo no quadro 1080x1350 do cartão, com as cores escolhidas. */
function Shield({ shape, fill, edge, size }: { shape: CardShape; fill: string; edge: string; size: number }) {
  return (
    <svg width={size} height={(size * 1350) / 1080} viewBox="0 0 1080 1350" aria-hidden="true" focusable="false">
      <path d={SHAPE_PATH[shape].d} fill={fill} stroke={edge} strokeWidth="40" strokeLinejoin="round" />
      <path d={SHAPE_PATH[shape].d} transform="translate(540 700) scale(0.93) translate(-540 -700)" fill={darken(fill, 0.12)} stroke={edge} strokeOpacity="0.7" strokeWidth="12" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Cartão "Escudo do cartão": o dono, o administrador do time e o admin escolhem o formato do escudo e as cores do cartão
 * de todos os jogadores do time. Quem decide de verdade é set_team_card_style; a action chega por props.
 */
export function CardStyleCard({
  teamId,
  current,
  action,
}: {
  teamId: string;
  current: CardStyle;
  action: (teamId: string, style: CardStyle) => Promise<TeamResult>;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(current);
  const [sel, setSel] = useState(current);
  const same = (a: CardStyle, b: CardStyle) => a.shape === b.shape && a.fill === b.fill && a.edge === b.edge && a.text === b.text;

  function save(next: CardStyle) {
    start(async () => {
      const r = await action(teamId, next);
      if (r.ok) {
        setSaved(next);
        setSel(next);
        toast.success(r.msg);
      } else toast.error(r.msg);
    });
  }

  const colors: { key: 'fill' | 'edge' | 'text'; label: string }[] = [
    { key: 'fill', label: 'Fundo' },
    { key: 'edge', label: 'Borda e destaques' },
    { key: 'text', label: 'Texto' },
  ];

  return (
    <section className="card strong stack" style={{ gap: 'var(--gm)' }} aria-labelledby={`escudo-${teamId}`}>
      <span className="label accent" id={`escudo-${teamId}`}>Escudo do cartão</span>
      <p className="muted">Vale para o cartão de todos os jogadores do time.</p>
      <div role="radiogroup" aria-label="Formato do escudo" className="row" style={{ gap: 'var(--gs)', flexWrap: 'wrap' }}>
        {CARD_SHAPES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={sel.shape === s}
            aria-label={SHAPE_PATH[s].label}
            className="btn"
            style={{ padding: 8, flexDirection: 'column', gap: 4, borderColor: sel.shape === s ? 'var(--accent)' : undefined, borderWidth: sel.shape === s ? 2 : undefined }}
            onClick={() => setSel({ ...sel, shape: s })}
          >
            <Shield shape={s} fill={sel.fill} edge={sel.edge} size={52} />
            <span className="small">{SHAPE_PATH[s].label}</span>
          </button>
        ))}
      </div>
      <div className="stack" style={{ gap: 'var(--gs)' }}>
        {colors.map((c) => (
          <label key={c.key} className="row" style={{ justifyContent: 'space-between', gap: 'var(--gm)' }}>
            <span>{c.label}</span>
            <input type="color" value={sel[c.key]} onChange={(e) => setSel({ ...sel, [c.key]: e.target.value.toLowerCase() })} aria-label={c.label} style={{ width: 56, height: 36 }} />
          </label>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'center', padding: 'var(--gs)', borderRadius: 'var(--r)', background: 'var(--surface-low)' }}>
        <div style={{ position: 'relative', width: 160 }}>
          <Shield shape={sel.shape} fill={sel.fill} edge={sel.edge} size={160} />
          <span className="num" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: sel.text, font: '700 40px/1 var(--font-display), sans-serif' }}>8.3</span>
        </div>
      </div>
      <button type="button" className="btn btn-accent btn-block" disabled={pending || same(sel, saved)} onClick={() => save(sel)}>
        {pending ? 'Salvando…' : 'Salvar escudo'}
      </button>
      <button type="button" className="btn btn-block" disabled={pending || same(saved, DEFAULT_CARD_STYLE)} onClick={() => save(DEFAULT_CARD_STYLE)}>
        Voltar ao padrão
      </button>
    </section>
  );
}
