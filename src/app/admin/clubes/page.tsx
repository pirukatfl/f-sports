import type { Metadata } from 'next';
import { BottomNav } from '@/components/BottomNav';
import { ClubFlag } from '@/components/ClubFlag';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { CLUB_FIELDS, PATTERNS, PATTERN_LABEL, type Club } from '@/lib/clubs';
import { AdminTabs } from '../AdminTabs';
import { createClub, deleteClub, updateClub } from './actions';

export const metadata: Metadata = { title: 'Admin · Times do coração' };

const ERROS: Record<string, string> = {
  dados: 'Confira nome, estado (2 letras), padrão e cores.',
  duplicado: 'Já existe um time com essa chave.',
  salvar: 'Não foi possível salvar. Tente de novo.',
};
const OKS: Record<string, string> = { criado: 'Time criado.', salvo: 'Time salvo.', removido: 'Time removido.' };

function Fields({ c }: { c?: Club }) {
  const cols = c?.colors ?? ['#5A6472', '#FFFFFF'];
  return (
    <>
      <label className="field"><span>Nome</span><input className="input" name="name" required minLength={2} maxLength={60} defaultValue={c?.name} /></label>
      <div className="row">
        <label className="field"><span>Estado</span><input className="input" name="state" required maxLength={2} defaultValue={c?.state} style={{ width: 70 }} /></label>
        <label className="field"><span>Cidade</span><input className="input" name="city" maxLength={60} defaultValue={c?.city} /></label>
      </div>
      <label className="field">
        <span>Padrão da bandeira</span>
        <select className="input" name="pattern" defaultValue={c?.pattern ?? 'solid'}>
          {PATTERNS.map((p) => <option key={p} value={p}>{PATTERN_LABEL[p]}</option>)}
        </select>
      </label>
      <div className="row">
        {[0, 1, 2].map((i) => (
          <label key={i} className="field"><span>{`Cor ${i + 1}${i === 2 ? ' (opcional)' : ''}`}</span>
            <input type="color" name={`c${i + 1}`} defaultValue={cols[i] ?? cols[0]} aria-label={`Cor ${i + 1}`} />
          </label>
        ))}
      </div>
      <label className="field"><span>Escudo (opcional: /escudos/chave.svg ou https)</span><input className="input" name="crest" maxLength={200} defaultValue={c?.crest_url ?? ''} /></label>
      <label className="row"><input type="checkbox" name="active" defaultChecked={c ? c.active : true} /><span>Aparece na escolha do perfil</span></label>
    </>
  );
}

type Props = { searchParams: Promise<{ ok?: string; erro?: string }> };

export default async function AdminClubsPage({ searchParams }: Props) {
  const supabase = await requireAdmin();
  const [{ ok, erro }, { data, error }] = await Promise.all([searchParams, supabase.from('clubs').select(CLUB_FIELDS).order('state').order('name')]);
  if (error) throw new Error('admin: leitura falhou');
  const clubs = (data ?? []) as Club[];
  const erroMsg = erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined;
  const okMsg = ok && Object.hasOwn(OKS, ok) ? OKS[ok] : undefined;

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack-xs">
            <span className="label muted">Admin // Times do coração</span>
            <h1 className="headline">Times do coração</h1>
            <p className="muted">{`${clubs.length} times. A bandeira é desenhada com padrão e cores, sem escudo oficial.`}</p>
          </div>
        </section>
        <AdminTabs current="clubes" />
        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            {erroMsg && <Flash kind="error" text={erroMsg} />}
            {okMsg && <Flash kind="success" text={okMsg} />}
            <details>
              <summary className="btn" style={{ minHeight: 44 }}>Novo time</summary>
              <form action={createClub} className="stack">
                <label className="field"><span>Chave (a-z, 0-9, hífen; não muda)</span><input className="input" name="key" required maxLength={60} pattern="[a-z0-9][a-z0-9\-]*" /></label>
                <Fields />
                <SubmitButton className="btn btn-accent" pendingText="Criando…">Criar time</SubmitButton>
              </form>
            </details>
            <ul className="list">
              {clubs.map((c) => (
                <li key={c.key}>
                  <details>
                    <summary className="row" style={{ minHeight: 44, flexWrap: 'nowrap', gap: 12 }}>
                      <ClubFlag pattern={c.pattern} colors={c.colors} crest={c.crest_url} />
                      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{c.name}</span>
                      <span className="muted">{c.active ? c.state : `${c.state} · oculto`}</span>
                    </summary>
                    <form action={updateClub} className="stack">
                      <input type="hidden" name="key" value={c.key} />
                      <Fields c={c} />
                      <SubmitButton className="btn btn-accent" pendingText="Salvando…">Salvar</SubmitButton>
                    </form>
                    <form action={deleteClub}>
                      <input type="hidden" name="key" value={c.key} />
                      <SubmitButton className="btn" pendingText="Removendo…">Remover time</SubmitButton>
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
