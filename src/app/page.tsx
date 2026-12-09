import Link from 'next/link';

export default function Home() {
  return (
    <main className="screen center">
      <div className="stack center-text">
        <h1 className="title" style={{ fontSize: 28 }}>F-SPORTS</h1>
        <p className="muted">FUTSAL CLUB</p>
        <Link href="/times" className="blink">PRESS START</Link>
      </div>
    </main>
  );
}
