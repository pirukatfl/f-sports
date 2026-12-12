import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient, getUser } from '@/lib/supabase/server';
import { inviteFullText } from '@/lib/team';

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ erro?: string | string[] }> };

// PT409 = time cheio; P0001 = link inválido, expirado ou sem sessão. A própria página já mostra esses estados.
const EXPLAINED = new Set(['PT409', 'P0001']);

async function accept(token: string) {
  'use server';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('accept_invite', { invite: token });
  if (error) {
    // Volta sempre ao convite, que explica a recusa. Na URL vai só um código fixo, nunca o texto.
    redirect(`/convite/${encodeURIComponent(token)}${EXPLAINED.has(error.code) ? '' : '?erro=entrar'}`);
  }
  redirect(`/times/${data}`);
}

export default async function InvitePage({ params, searchParams }: Props) {
  const [{ token }, { erro }] = await Promise.all([params, searchParams]);
  const [user, supabase] = await Promise.all([getUser(), createClient()]);
  // No máximo uma linha; nenhuma = link inválido ou expirado. `full` é sempre false para quem já é do time.
  const { data, error } = user
    ? await supabase.rpc('invite_team_status', { invite: token }).maybeSingle()
    : { data: null, error: null };
  // 22P02 = o código da URL não é um uuid. Qualquer outra falha é de leitura: não é verdade que o link expirou.
  if (error && error.code !== '22P02') throw new Error('convite: leitura falhou');
  const team = data as { name: string; max_players: number | null; full: boolean } | null;
  const invalid = user && !team;
  const fullMax = team?.full ? team.max_players : null;

  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">f-sport</span>
        <span className="label muted">Convite de time</span>
      </header>
      <main className="section grow" style={{ justifyContent: 'space-between', gap: 'var(--gl)' }}>
        <div className="stack" style={{ gap: 'var(--gs)', paddingTop: 'var(--gm)' }}>
          <span className="label accent">{invalid ? 'Convite' : fullMax !== null ? 'Time cheio' : 'Você foi convidado'}</span>
          <h1 className="display">{team?.name ?? (invalid ? 'Convite inválido' : 'Entre para ver o time')}</h1>
          <p className="muted">
            {invalid
              ? 'Este link expirou ou não existe mais. Peça um novo link para quem te convidou.'
              : fullMax !== null
                ? inviteFullText(fullMax)
                : 'Entre no grupo para aparecer na escalação do campinho, dar notas para a galera e receber sua média neste time.'}
          </p>
        </div>

        <div className="stack" style={{ gap: 'var(--gs)', paddingBottom: 'var(--gm)' }}>
          {!user ? (
            <Link className="btn btn-accent btn-block" href={`/login?next=/convite/${token}`}>Entrar para aceitar</Link>
          ) : team && fullMax === null ? (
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
