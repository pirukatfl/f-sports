import type { Metadata } from 'next';
import Link from 'next/link';
import { QuickDraw } from '@/components/QuickDraw';

export const metadata: Metadata = { title: 'Sorteio de times', description: 'Cole a lista de nomes e sorteie os times. Sem cadastro.' };

/** Tela pública (sem login): sorteia times a partir de uma lista colada. Nada é gravado. */
export default function QuickDrawPage() {
  return (
    <div className="frame">
      <header className="topbar">
        <Link href="/" className="brand label-lg">f-sport</Link>
        <span className="label muted">Sorteio de times</span>
      </header>
      <main className="grow">
        <QuickDraw />
      </main>
    </div>
  );
}
