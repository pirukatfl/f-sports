import Link from 'next/link';
import { createClient, getUser } from '@/lib/supabase/server';
import { Avatar } from './Avatar';

type Props = { current?: 'times' | 'campinho' | 'perfil'; teamHref?: string };

/** Barra superior de 5 células (no mobile: marca + usuário). */
export async function TopBar({ current, teamHref }: Props) {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  const { data: me } = user
    ? await supabase.from('profiles').select('name, avatar_url').eq('id', user.id).maybeSingle()
    : { data: null };
  const fullName = me?.name ?? 'Jogador';
  const firstName = fullName.split(' ')[0];
  const page = (key: Props['current']) => (current === key ? { 'aria-current': 'page' as const } : {});

  return (
    <header className="topbar">
      <Link href="/times" className="brand label-lg">f-sport</Link>
      {teamHref ? (
        <Link href={teamHref} className="wide label-lg" {...page('campinho')}>Campinho</Link>
      ) : (
        <span className="wide label muted">Futsal semanal</span>
      )}
      <Link href="/times" className="wide label-lg" {...page('times')}>Meus times</Link>
      <form action="/auth/signout" method="post" className="wide">
        <button className="linkbtn label-lg">Sair</button>
      </form>
      <span className="label-lg">
        <Link href="/perfil" aria-label="Meu perfil" className="row" style={{ flexWrap: 'nowrap' }} {...page('perfil')}>
          <Avatar src={me?.avatar_url ?? null} name={fullName} size="sm" />
          <span style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {firstName}
          </span>
        </Link>
        <form action="/auth/signout" method="post" className="mobile-only">
          <button className="linkbtn label muted">Sair</button>
        </form>
      </span>
    </header>
  );
}
