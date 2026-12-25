import type { Metadata } from 'next';
import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';
import { QuickDraw } from '@/components/QuickDraw';
import { TopBar } from '@/components/TopBar';
import { getUser } from '@/lib/supabase/server';

const title = 'Sorteio de times';
const description = 'Cole a lista de nomes e sorteie os times. Sem cadastro.';
export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, type: 'website', locale: 'pt_BR', images: ['/opengraph-image'] },
};

/** Tela pública (sem login): sorteia times a partir de uma lista colada. Nada é gravado. Logado, ganha o menu do app. */
export default async function QuickDrawPage() {
  const user = await getUser();
  return (
    <div className="frame">
      {user ? (
        <TopBar current="sorteio" />
      ) : (
        <header className="topbar">
          <Link href="/" className="brand label-lg">F-sports</Link>
          <Link href="/login" className="label-lg">Entrar</Link>
        </header>
      )}
      <main className="grow">
        <QuickDraw signedIn={Boolean(user)} />
      </main>
      {user && <BottomNav current="sorteio" />}
    </div>
  );
}
