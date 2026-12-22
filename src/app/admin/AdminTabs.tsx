import Link from 'next/link';

export type AdminTab = 'esportes' | 'times' | 'usuarios' | 'clubes' | 'classicos' | 'midia';

const TABS: { key: AdminTab; href: string; label: string }[] = [
  { key: 'esportes', href: '/admin', label: 'Esportes' },
  { key: 'times', href: '/admin/times', label: 'Times' },
  { key: 'usuarios', href: '/admin/usuarios', label: 'Usuários' },
  { key: 'clubes', href: '/admin/clubes', label: 'Times do coração' },
  { key: 'classicos', href: '/admin/classicos', label: 'Clássicos' },
  { key: 'midia', href: '/admin/midia', label: 'Fotos' },
];

/** Navegação das três listas do painel. Cada aba é uma página: links com aria-current, sem role="tab". */
export function AdminTabs({ current }: { current: AdminTab }) {
  return (
    <section className="section roomy">
      <nav className="tabs six label-lg" aria-label="Painel admin" style={{ maxWidth: 640 }}>
        {TABS.map((t) => (
          <Link key={t.key} href={t.href} aria-current={t.key === current ? 'page' : undefined}>
            {t.label}
          </Link>
        ))}
      </nav>
    </section>
  );
}
