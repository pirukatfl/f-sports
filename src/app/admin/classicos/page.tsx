import type { Metadata } from 'next';
import { BottomNav } from '@/components/BottomNav';
import { ClubMark } from '@/components/ClubFlag';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { CLASSIC_SELECT, SCOPES, SCOPE_LABEL, normalizeClassics, versus, type Classic } from '@/lib/classics';
import { AdminTabs } from '../AdminTabs';
import { createClassic, deleteClassic, updateClassic } from './actions';

export const metadata: Metadata = { title: 'Admin · Clássicos' };

const ERROS: Record<string, string> = {
  dados: 'Confira o nome, os dois times (diferentes), o estado e o alcance.',
  salvar: 'Não foi possível salvar. Tente de novo.',
};
const OKS: Record<string, string> = { criado: 'Clássico criado.', salvo: 'Clássico salvo.', removido: 'Clássico removido.' };

type ClubOpt = { key: string; name: string; state: string };

function Fields({ clubs, c }: { clubs: ClubOpt[]; c?: Classic & { club_a: string; club_b: string } }) {
  const sel = (name: 'club_a' | 'club_b', label: string) => (
    <label className="field">
      <span>{label}</span>
      <select className="input" name={name} required defaultValue={c?.[name] ?? ''}>
        <option value="" disabled>Escolha o time</option>
        {clubs.map((k) => (
          <option key={k.key} value={k.key}>{`${k.name} (${k.state})`}</option>
        ))}
      </select>
    </label>
  );
  return (
    <>
      <label className="field"><span>Nome do clássico</span><input className="input" name="name" required minLength={2} maxLength={80} defaultValue={c?.name} /></label>
      {sel('club_a', 'Time A')}
      {sel('club_b', 'Time B')}
      <div className="row">
        <label className="field"><span>Estado</span><input className="input" name="state" required maxLength={2} defaultValue={c?.state} style={{ width: 70 }} /></label>
        <label className="field">
          <span>Alcance</span>
          <select className="input" name="scope" defaultValue={c?.scope ?? 'estadual'}>
            {SCOPES.map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}
          </select>
        </label>
      </div>
    </>
  );
}

type Props = { searchParams: Promise<{ ok?: string; erro?: string }> };

export default async function AdminClassicsPage({ searchParams }: Props) {
  const supabase = await requireAdmin();
  const [{ ok, erro }, cRes, kRes, rawRes] = await Promise.all([
    searchParams,
    supabase.from('classics').select(CLASSIC_SELECT).order('state').order('name'),
    supabase.from('clubs').select('key, name, state').order('name'),
    supabase.from('classics').select('id, club_a, club_b'),
  ]);
  if (cRes.error || kRes.error || rawRes.error) throw new Error('admin: leitura falhou');
  const keys = new Map((rawRes.data ?? []).map((r: { id: string; club_a: string; club_b: string }) => [r.id, r]));
  const classics = normalizeClassics(cRes.data).map((c) => ({ ...c, club_a: keys.get(c.id)?.club_a ?? '', club_b: keys.get(c.id)?.club_b ?? '' }));
  const clubs = (kRes.data ?? []) as ClubOpt[];
  const erroMsg = erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined;
  const okMsg = ok && Object.hasOwn(OKS, ok) ? OKS[ok] : undefined;

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack-xs">
            <span className="label muted">Admin // Clássicos</span>
            <h1 className="headline">Clássicos</h1>
            <p className="muted">{`${classics.length} clássicos. O dono ou administrador de cada time escolhe um deles.`}</p>
          </div>
        </section>
        <AdminTabs current="classicos" />
        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            {erroMsg && <Flash kind="error" text={erroMsg} />}
            {okMsg && <Flash kind="success" text={okMsg} />}
            <details>
              <summary className="btn" style={{ minHeight: 44 }}>Novo clássico</summary>
              <form action={createClassic} className="stack">
                <Fields clubs={clubs} />
                <SubmitButton className="btn btn-accent" pendingText="Criando…">Criar clássico</SubmitButton>
              </form>
            </details>
            <ul className="list">
              {classics.map((c) => (
                <li key={c.id}>
                  <details>
                    <summary className="row" style={{ minHeight: 44, flexWrap: 'nowrap', gap: 12 }}>
                      <ClubMark club={c.a} />
                      <ClubMark club={c.b} />
                      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{`${c.name} · ${versus(c)}`}</span>
                      <span className="muted">{c.state}</span>
                    </summary>
                    <form action={updateClassic} className="stack">
                      <input type="hidden" name="id" value={c.id} />
                      <Fields clubs={clubs} c={c} />
                      <SubmitButton className="btn btn-accent" pendingText="Salvando…">Salvar</SubmitButton>
                    </form>
                    <form action={deleteClassic}>
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton className="btn" pendingText="Removendo…">Remover clássico</SubmitButton>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
