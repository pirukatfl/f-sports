import Link from 'next/link';
import { Flash } from '@/components/Flash';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/Avatar';
import { INVITE_COOKIE } from '@/lib/invite-cookie';
import { createClient, getUser } from '@/lib/supabase/server';

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ erro?: string | string[] }> };

type Preview = {
  team_name: string;
  sport_label: string;
  inviter_name: string | null;
  inviter_avatar: string | null;
  members: number;
};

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

/** Guarda a escolha e manda para o login; na volta, /entrar aceita sozinho. */
async function loginToAccept(token: string) {
  'use server';
  const store = await cookies();
  store.set(INVITE_COOKIE, token, { path: '/', maxAge: 3600, sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production' });
  redirect(`/login?next=${encodeURIComponent(`/convite/${encodeURIComponent(token)}/entrar`)}`);
}

export default async function InvitePage({ params, searchParams }: Props) {
  const [{ token }, { erro }] = await Promise.all([params, searchParams]);
  const [user, supabase] = await Promise.all([getUser(), createClient()]);

  // Sem linha = link inválido ou expirado.
  const { data, error } = await supabase.rpc('invite_preview', { invite: token });
  let preview = (Array.isArray(data) ? (data as Preview[])[0] : undefined) ?? null;
  // PGRST202 = a função ainda não foi criada no banco (migration 20261217): mostra o que já dava para mostrar.
  const missing = error?.code === 'PGRST202';
  let name = preview?.team_name ?? null;
  if (missing && user) {
    const old = await supabase.rpc('invite_team_name', { invite: token });
    if (old.error && old.error.code !== '22P02') throw new Error('convite: leitura falhou');
    name = old.data as string | null;
    preview = null;
  }
  // 22P02 = o código da URL não é um uuid. Qualquer outra falha é de leitura: não é verdade que o link expirou.
  if (error && !missing && error.code !== '22P02') throw new Error('convite: leitura falhou');
  const unknown = missing && !user;
  const invalid = !name && !unknown;

  return (
    <div className="frame narrow">
      <header className="topbar">
        <span className="brand label-lg">F-sports</span>
        <span className="label muted">Convite de time</span>
      </header>
      <main className="section grow" style={{ justifyContent: 'space-between', gap: 'var(--gl)' }}>
        <div className="stack cascade" style={{ gap: 'var(--gs)', paddingTop: 'var(--gm)' }}>
          <span className="label accent">{invalid ? 'Convite' : 'Você foi convidado'}</span>
          <h1 className="display" style={{ overflowWrap: 'anywhere' }}>{name ?? (invalid ? 'Convite inválido' : 'Entre para ver o time')}</h1>
          {preview && (
            <>
              <div className="row">
                <span className="tag tag-soft">{preview.sport_label}</span>
                <span className="tag tag-soft num">
                  {preview.members === 1 ? '1 jogador' : `${preview.members} jogadores`}
                </span>
              </div>
              {preview.inviter_name && (
                <div className="row" style={{ flexWrap: 'nowrap' }}>
                  <Avatar src={preview.inviter_avatar} name={preview.inviter_name} size="lg" />
                  <p>
                    <strong>{preview.inviter_name}</strong> chamou você para jogar.
                  </p>
                </div>
              )}
            </>
          )}
          <p className="muted">
            {invalid
              ? 'Este link expirou ou não existe mais. Peça um novo link para quem te convidou.'
              : 'Entre no grupo para aparecer na escalação do campinho, dar notas para a galera e receber sua média neste time.'}
          </p>
        </div>

        <div className="stack" style={{ gap: 'var(--gs)', paddingBottom: 'var(--gm)' }}>
          {invalid ? (
            <Link className="btn btn-block" href="/times">Ir para meus times</Link>
          ) : user ? (
            <>
              {erro === 'entrar' && <Flash kind="error" text="Não foi possível entrar no time. Verifique a conexão e tente de novo." />}
              <form action={accept.bind(null, token)}>
                <button className="btn btn-accent btn-block">Aceitar e entrar no time</button>
              </form>
            </>
          ) : (
            <form action={loginToAccept.bind(null, token)}>
              <button className="btn btn-accent btn-block">Entrar para aceitar</button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
