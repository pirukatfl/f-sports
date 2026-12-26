import { ImageResponse } from 'next/og';

/** Prévia de link 1200x630 (WhatsApp e afins), com a mesma arte do cartaz dos times: fundo escuro, vermelho x azul. */
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_TYPE = 'image/png';

export function ogImage({ kicker, title, lines = [] }: { kicker: string; title: string; lines?: string[] }) {
  return new ImageResponse(
    (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: '100%', height: '100%', background: '#0f172a', color: '#fff', padding: 72 }}>
        <div style={{ display: 'flex', fontSize: 34, letterSpacing: 8, color: '#94a3b8' }}>{kicker.toUpperCase()}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div style={{ display: 'flex', fontSize: title.length > 28 ? 68 : 92, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
          {lines.map((l) => (
            <div key={l} style={{ display: 'flex', fontSize: 38, color: '#cbd5e1' }}>{l}</div>
          ))}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ display: 'flex', width: 96, height: 16, background: '#dc2626' }} />
          <div style={{ display: 'flex', width: 96, height: 16, background: '#1d4ed8' }} />
          <div style={{ display: 'flex', fontSize: 34, fontWeight: 800, marginLeft: 16 }}>F-sports</div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
