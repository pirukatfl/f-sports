import type { Metadata } from 'next';
import Link from 'next/link';
import { BottomNav } from '@/components/BottomNav';
import { Flash } from '@/components/Flash';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { AdminTabs } from '../AdminTabs';
import { cleanTrash, saveLimits, setInstagramOpen } from './actions';

export const metadata: Metadata = { title: 'Admin · Fotos e vídeos' };

const ERROS: Record<string, string> = {
  dados: 'Confira os limites: vídeo de 1 a 50 MB e de 3 a 60 segundos.',
  salvar: 'Não foi possível salvar. Tente de novo.',
};
const OKS: Record<string, string> = { salvo: 'Limites salvos.', limpo: 'Limpeza feita.', instagram: 'Liberação do Instagram salva.' };
const mb = (bytes: number) => Math.ceil(bytes / 1048576);

type Props = { searchParams: Promise<{ ok?: string; erro?: string }> };

export default async function AdminMediaPage({ searchParams }: Props) {
  const supabase = await requireAdmin();
  const [{ ok, erro }, settings, usage, trash, instagram] = await Promise.all([
    searchParams,
    supabase.from('media_settings').select('team_mb, total_mb, video_mb, video_seconds').maybeSingle(),
    supabase.rpc('admin_media_usage'),
    supabase.rpc('my_media_trash'),
    supabase.from('instagram_settings').select('open_to_all').maybeSingle(),
  ]);
  const missing = settings.error?.code === 'PGRST205' || settings.error?.code === '42P01';
  if (!missing && (settings.error || usage.error || trash.error)) throw new Error('admin: leitura falhou');
  const s = settings.data;
  const teams = (usage.data ?? []) as { team_id: string; team_name: string; items: number; bytes: number }[];
  const pending = ((trash.data ?? []) as string[]).length;
  const total = teams.reduce((sum, t) => sum + Number(t.bytes), 0);
  const erroMsg = erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined;
  const okMsg = ok && Object.hasOwn(OKS, ok) ? OKS[ok] : undefined;

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        {erroMsg && <Flash kind="error" text={erroMsg} />}
        {okMsg && <Flash kind="success" text={okMsg} />}
        <AdminTabs current="midia" />
        {missing || !s ? (
          <section className="section roomy">
            <p className="muted">Falta aplicar a migration das fotos no banco.</p>
          </section>
        ) : (
          <>
            <section className="section roomy">
              <form action={saveLimits} className="stack" style={{ maxWidth: 480, width: '100%' }}>
                <h1 className="headline-md">Limites</h1>
                <label className="field"><span>Espaço por time (MB)</span><input className="input" name="team" type="number" min={0} max={100000} required defaultValue={s.team_mb} /></label>
                <label className="field"><span>Espaço no app inteiro (MB)</span><input className="input" name="total" type="number" min={0} max={1000000} required defaultValue={s.total_mb} /></label>
                <label className="field"><span>Maior vídeo (MB, até 50)</span><input className="input" name="video" type="number" min={1} max={50} required defaultValue={s.video_mb} /></label>
                <label className="field"><span>Duração do vídeo (segundos, até 60)</span><input className="input" name="seconds" type="number" min={3} max={60} required defaultValue={s.video_seconds} /></label>
                <SubmitButton className="btn btn-accent" pendingText="Salvando…">Salvar limites</SubmitButton>
              </form>
            </section>
            <section className="section roomy">
              <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
                <h2 className="headline-md">Uso</h2>
                <p>{`${mb(total)} de ${s.total_mb} MB usados.`}</p>
                {teams.length === 0 ? (
                  <p className="muted">Nenhum time enviou fotos ainda.</p>
                ) : (
                  <ul className="list">
                    {teams.map((t) => (
                      <li key={t.team_id}>
                        <Link href={`/admin/times/${t.team_id}?ver=fotos`}>
                          <span>{t.team_name}</span>
                          <span className="muted num">{`${t.items} · ${mb(Number(t.bytes))} MB`}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
            <section className="section roomy">
              <form action={cleanTrash} className="stack" style={{ maxWidth: 480 }}>
                <p>{pending === 0 ? 'Nenhum arquivo apagado esperando remoção.' : `Arquivos por apagar: ${pending >= 200 ? '200 ou mais' : pending}`}</p>
                {pending > 0 && <SubmitButton className="btn btn-sm" pendingText="Limpando…">Limpar agora</SubmitButton>}
              </form>
            </section>
            {instagram.data && (
              <section className="section roomy">
                <form action={setInstagramOpen} className="stack" style={{ maxWidth: 480 }}>
                  <h2 className="headline-md">Instagram</h2>
                  <p className="muted">Ligue para todos os times só depois que a Meta aprovar o app. Antes disso, libere time por time na aba Fotos de cada um.</p>
                  <label className="row" style={{ flexWrap: 'nowrap', minHeight: 44 }}>
                    <input type="checkbox" name="open" defaultChecked={instagram.data.open_to_all === true} />
                    <span>Liberar para todos os times</span>
                  </label>
                  <SubmitButton className="btn btn-sm" pendingText="Salvando…">Salvar</SubmitButton>
                </form>
              </section>
            )}
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
