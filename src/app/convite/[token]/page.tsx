import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient, getUser } from '@/lib/supabase/server';

type Props = { params: Promise<{ token: string }> };

async function accept(token: string) {
  'use server';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('accept_invite', { invite: token });
  if (error) redirect(`/times?erro=${encodeURIComponent('Convite inválido ou expirado')}`);
  redirect(`/times/${data}`);
}

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  const { data: teamName } = user
    ? await supabase.rpc('invite_team_name', { invite: token })
    : { data: null };

  return (
    <main className="screen center">
      <section className="panel stack center-text" style={{ width: 'min(100%, 360px)' }}>
        <h1 className="title">CONVITE</h1>
        {!user ? (
          <>
            <p>Entre para aceitar o convite.</p>
            <Link className="btn" href={`/login?next=/convite/${token}`}>Entrar</Link>
          </>
        ) : teamName ? (
          <>
            <p>Você foi chamado para <b>{teamName}</b>.</p>
            <form action={accept.bind(null, token)}>
              <button className="btn btn-primary btn-block">Entrar no time</button>
            </form>
          </>
        ) : (
          <p className="alert">Convite inválido ou expirado.</p>
        )}
      </section>
    </main>
  );
}
