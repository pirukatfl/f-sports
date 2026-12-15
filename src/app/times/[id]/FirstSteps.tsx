import Link from 'next/link';
import { InviteButton } from '@/components/InviteButton';

/** Primeiro uso do dono. Cada item vem do que já está no banco; com tudo feito, o cartão some. */
export function FirstSteps({ base, photo, rated, invited, lineup, invite }: {
  base: string;
  photo: boolean;
  rated: boolean;
  invited: boolean;
  lineup: boolean;
  invite: { teamId: string; teamName: string; sport: string; url: string | null };
}) {
  const items = [
    { done: photo, label: 'Coloque sua foto no perfil', href: '/perfil' },
    { done: rated, label: 'Faça sua autoavaliação', href: '/perfil#autoavaliacao' },
    { done: invited, label: 'Convide a galera', href: null },
    { done: lineup, label: 'Escale os titulares', href: `${base}?ver=escalacao` },
  ];
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return null;
  return (
    <section className="section" style={{ gap: 'var(--gs)' }} aria-label="Primeiros passos">
      <span className="label accent num">Primeiros passos · {done} de {items.length}</span>
      <ul className="todo">
        {items.map((i) => (
          <li key={i.label}>
            {i.done ? (
              <span className="done">✓ {i.label}</span>
            ) : i.href ? (
              <Link href={i.href}>○ {i.label} →</Link>
            ) : (
              <InviteButton {...invite} className="btn btn-sm" label={i.label} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
