/** Esqueleto mostrado pelos loading.tsx: a página responde ao toque antes de o banco responder. */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="frame" aria-busy="true">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <span className="label muted" role="status">Carregando…</span>
      </header>
      <main className="grow" aria-hidden="true">
        <section className="section strong tinted roomy">
          <div className="bone" style={{ width: 120, height: 14 }} />
          <div className="bone" style={{ width: '60%', maxWidth: 360, height: 32 }} />
        </section>
        <section className="section roomy">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="bone" style={{ height: 72 }} />
          ))}
        </section>
      </main>
    </div>
  );
}
