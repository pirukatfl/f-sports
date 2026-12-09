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
  const invalid = user && !teamName;

  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">f-sport</span>
        <span className="label muted">Convite de time</span>
      </header>
      <main className="section grow" style={{ justifyContent: 'space-between', gap: 'var(--gl)' }}>
        <div className="stack" style={{ gap: 'var(--gs)', paddingTop: 'var(--gm)' }}>
          <span className="label accent">{invalid ? 'Convite' : 'Você foi convidado'}</span>
          <h1 className="display">{teamName ?? (invalid ? 'Convite inválido' : 'Entre para ver o time')}</h1>
          <p className="muted">
            {invalid
              ? 'Este link expirou ou não existe mais. Peça um novo link para quem te convidou.'
              : 'Entre no grupo para aparecer na escalação do campinho, dar notas para a galera e receber sua média neste time.'}
          </p>
        </div>

        <div className="stack" style={{ gap: 'var(--gs)', paddingBottom: 'var(--gm)' }}>
          {!user ? (
            <Link className="btn btn-accent btn-block" href={`/login?next=/convite/${token}`}>Entrar para aceitar</Link>
          ) : teamName ? (
            <form action={accept.bind(null, token)}>
              <button className="btn btn-accent btn-block">Aceitar e entrar no time</button>
            </form>
          ) : (
            <Link className="btn btn-block" href="/times">Ir para meus times</Link>
          )}
        </div>
      </main>
    </div>
  );
}
