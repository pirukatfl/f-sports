import Link from 'next/link';
import { createClient, getUser } from '@/lib/supabase/server';
import { campinhoTeam } from '@/lib/campinho';
import { Avatar } from './Avatar';

type Props = { current?: 'times' | 'campinho' | 'avaliar' | 'sorteio' | 'perfil'; teamHref?: string };

/** Barra superior de 5 células (no mobile: marca + usuário). "Sair" fica na célula do usuário em toda largura. */
export async function TopBar({ current, teamHref }: Props) {
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  // Sem time na página, o menu leva ao último time aberto e diz qual é; sem nenhum time, ao Meus times.
  const last = user ? await campinhoTeam(supabase) : null;
  const { data: me } = user
    ? await supabase.from('profiles').select('name, avatar_url, club:clubs(key, name, pattern, colors, crest_url)').eq('id', user.id).maybeSingle()
    : { data: null };
  const fullName = me?.name ?? 'Jogador';
  const firstName = fullName.split(' ')[0];
  const page = (key: Props['current']) => (current === key ? { 'aria-current': 'page' as const } : {});

  return (
    <header className="topbar">
      <Link href="/times" className="brand label-lg">F-sports</Link>
      <Link
        href={teamHref ?? (last ? `/times/${last.id}` : '/times')}
        className="wide label-lg"
        title={last ? `Campinho: ${last.name}` : undefined}
        {...page('campinho')}
      >
        <span style={{ display: 'grid', minWidth: 0, textAlign: 'center' }}>
          <span>Campinho</span>
          {last && <span className="small muted" style={{ maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{last.name}</span>}
        </span>
      </Link>
      <Link href="/times" className="wide label-lg" {...page('times')}>Meus times</Link>
      <Link href="/avaliar" className="wide label-lg" {...page('avaliar')}>Avaliar</Link>
      <Link href="/sorteio" className="wide label-lg" {...page('sorteio')}>Sorteio</Link>
      <span className="label-lg">
        <Link href="/perfil" aria-label="Meu perfil" className="row" style={{ flexWrap: 'nowrap' }} {...page('perfil')}>
          <Avatar src={me?.avatar_url ?? null} name={fullName} size="sm" club={(Array.isArray(me?.club) ? me?.club[0] : me?.club) ?? null} />
          <span style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {firstName}
          </span>
        </Link>
        <form action="/auth/signout" method="post">
          <button className="linkbtn label muted">Sair</button>
        </form>
      </span>
    </header>
  );
}
