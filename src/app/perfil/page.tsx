import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import { createClient, getUser } from '@/lib/supabase/server';
import { updateName } from './actions';
import { PhotoControls } from './PhotoControls';

export const metadata: Metadata = { title: 'Meu perfil' };

// Só códigos fixos viram texto: o valor cru da URL nunca é renderizado.
const ERROS: Record<string, string> = {
  nome: 'O nome precisa ter de 2 a 40 caracteres.',
  salvar: 'Não foi possível salvar o nome. Tente de novo.',
};
const OKS: Record<string, string> = {
  nome: 'Nome salvo.',
};

type Props = { searchParams: Promise<{ ok?: string; erro?: string }> };

export default async function PerfilPage({ searchParams }: Props) {
  const [{ ok, erro }, supabase, user] = await Promise.all([searchParams, createClient(), getUser()]);
  if (!user) redirect('/login?next=/perfil');

  const [{ data: profile }, { count }] = await Promise.all([
    supabase.from('profiles').select('name, avatar_url').eq('id', user.id).single(),
    supabase.from('team_members').select('team_id', { count: 'exact', head: true }).eq('user_id', user.id),
  ]);

  const name = profile?.name ?? '';
  const via = user.app_metadata.provider === 'google' ? 'Google' : 'e-mail';
  const times = !count ? 'Ainda sem times' : count === 1 ? 'Participa de 1 time' : `Participa de ${count} times`;
  const erroMsg = erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined;
  const okMsg = ok && Object.hasOwn(OKS, ok) ? OKS[ok] : undefined;

  return (
    <div className="frame">
      <TopBar current="perfil" />
      <main className="grow">
        <section className="section strong tinted roomy">
          <PhotoControls userId={user.id} name={name} avatarUrl={profile?.avatar_url ?? null}>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent">Meu perfil</span>
              <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>{name}</h1>
              <span className="muted">{`Conectado via ${via} · ${times}`}</span>
            </div>
          </PhotoControls>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <span className="label accent">01 // Nome de exibição</span>
            {erroMsg && <p className="alert" role="alert">{erroMsg}</p>}
            {okMsg && <p className="alert ok" role="status">{okMsg}</p>}
            <form action={updateName} className="stack">
              <label className="field">
                <span>Nome de exibição</span>
                <input
                  className="input"
                  name="name"
                  required
                  minLength={2}
                  maxLength={40}
                  autoComplete="name"
                  defaultValue={name}
                  placeholder="Ex: Rafael Mendes"
                />
              </label>
              <p className="muted">De 2 a 40 caracteres. É assim que o time vê você no elenco e no campinho.</p>
              <SubmitButton className="btn btn-accent btn-block" pendingText="Salvando…">
                Salvar nome
              </SubmitButton>
            </form>
          </div>
        </section>
      </main>
      <BottomNav current="perfil" />
    </div>
  );
}
