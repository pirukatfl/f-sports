import Link from 'next/link';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { LAST_TEAM_COOKIE } from '@/lib/nav';

type Props = { current?: 'campinho' | 'times' | 'avaliar' | 'sorteio' | 'perfil'; teamId?: string };

const svg = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, 'aria-hidden': true } as const;

const BallIcon = () => (
  <svg {...svg}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8.5l3.2 2.3-1.2 3.7h-4l-1.2-3.7z" />
  </svg>
);
const TeamsIcon = () => (
  <svg {...svg}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5" />
    <circle cx="17" cy="9" r="2.3" />
    <path d="M17 14c2.2 0 4 1.6 4 4" />
  </svg>
);
const RateIcon = () => (
  <svg {...svg}>
    <path d="M4 6h16M4 12h16M4 18h16" />
    <circle cx="9" cy="6" r="1.8" fill="var(--surface)" />
    <circle cx="15" cy="12" r="1.8" fill="var(--surface)" />
    <circle cx="7" cy="18" r="1.8" fill="var(--surface)" />
  </svg>
);
const DrawIcon = () => (
  <svg {...svg}>
    <rect x="4" y="4" width="7" height="7" rx="1" />
    <rect x="13" y="13" width="7" height="7" rx="1" />
    <path d="M14 7h6M17 4v6M4 17h6" />
  </svg>
);
const ProfileIcon = () => (
  <svg {...svg}>
    <circle cx="12" cy="8" r="3.5" />
    <path d="M5 20c0-3.9 3.1-6.5 7-6.5s7 2.6 7 6.5" />
  </svg>
);

/** Barra inferior mobile (some a partir de 1024px). Só páginas privadas a renderizam. */
export async function BottomNav({ current, teamId }: Props) {
  let campinho = '/times';
  if (teamId) {
    campinho = `/times/${teamId}`;
  } else {
    const [store, supabase] = await Promise.all([cookies(), createClient()]);
    const { data: teams } = await supabase.from('teams').select('id').order('created_at');
    // O cookie só vale se for um id da lista (RLS); o href vem sempre do banco.
    const saved = store.get(LAST_TEAM_COOKIE)?.value;
    const pick = teams?.find((t) => t.id === saved) ?? teams?.[0];
    if (pick) campinho = `/times/${pick.id}`;
  }
  const cur = (key: Props['current']) => (current === key ? { 'aria-current': 'page' as const } : {});

  return (
    <nav className="bottomnav" aria-label="Navegação principal">
      <Link href={campinho} {...cur('campinho')}>
        <BallIcon />
        <span className="label">Campinho</span>
      </Link>
      <Link href="/times" {...cur('times')}>
        <TeamsIcon />
        <span className="label">Times</span>
      </Link>
      <Link href="/avaliar" {...cur('avaliar')}>
        <RateIcon />
        <span className="label">Avaliar</span>
      </Link>
      <Link href="/sorteio" {...cur('sorteio')}>
        <DrawIcon />
        <span className="label">Sorteio</span>
      </Link>
      <Link href="/perfil" {...cur('perfil')}>
        <ProfileIcon />
        <span className="label">Perfil</span>
      </Link>
    </nav>
  );
}
