import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient, getUser } from '@/lib/supabase/server';

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ erro?: string | string[] }> };

async function accept(token: string) {
  'use server';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('accept_invite', { invite: token });
  if (error) {
    // Volta sempre ao convite. P0001 = link inválido, expirado ou sem sessão: a própria página já mostra isso.
    // Para o resto vai na URL só um código fixo, nunca o texto do banco.
    redirect(`/convite/${encodeURIComponent(token)}${error.code === 'P0001' ? '' : '?erro=entrar'}`);
  }
  redirect(`/times/${data}`);
}

export default async function InvitePage({ params, searchParams }: Props) {
  const [{ token }, { erro }] = await Promise.all([params, searchParams]);
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  // Nome do time; null = link inválido ou expirado.
  const { data, error } = user
    ? await supabase.rpc('invite_team_name', { invite: token })
    : { data: null, error: null };
  // 22P02 = o código da URL não é um uuid. Qualquer outra falha é de leitura: não é verdade que o link expirou.
  if (error && error.code !== '22P02') throw new Error('convite: leitura falhou');
  const name = data as string | null;
  const invalid = user && !name;

  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">f-sport</span>
        <span className="label muted">Convite de time</span>
      </header>
      <main className="section grow" style={{ justifyContent: 'space-between', gap: 'var(--gl)' }}>
        <div className="stack" style={{ gap: 'var(--gs)', paddingTop: 'var(--gm)' }}>
          <span className="label accent">{invalid ? 'Convite' : 'Você foi convidado'}</span>
          <h1 className="display">{name ?? (invalid ? 'Convite inválido' : 'Entre para ver o time')}</h1>
          <p className="muted">
            {invalid
              ? 'Este link expirou ou não existe mais. Peça um novo link para quem te convidou.'
              : 'Entre no grupo para aparecer na escalação do campinho, dar notas para a galera e receber sua média neste time.'}
          </p>
        </div>

        <div className="stack" style={{ gap: 'var(--gs)', paddingBottom: 'var(--gm)' }}>
          {!user ? (
            <Link className="btn btn-accent btn-block" href={`/login?next=/convite/${token}`}>Entrar para aceitar</Link>
          ) : name ? (
            <>
              {erro === 'entrar' && (
                <p className="alert" role="alert">Não foi possível entrar no time. Verifique a conexão e tente de novo.</p>
              )}
              <form action={accept.bind(null, token)}>
                <button className="btn btn-accent btn-block">Aceitar e entrar no time</button>
              </form>
            </>
          ) : (
            <Link className="btn btn-block" href="/times">Ir para meus times</Link>
          )}
        </div>
      </main>
    </div>
  );
}
