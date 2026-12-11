import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import { requireAdmin } from '@/lib/admin';
import { sportConfig } from '@/lib/formation';
import { isSportKey } from '@/lib/ratings';
import { activation, adminErro, adminOk, plural } from '@/lib/sports';
import { saveSportStatus } from '../../actions';
import { EntryList } from './EntryList';
import { FormationEditor } from './FormationEditor';

export const metadata: Metadata = { title: 'Admin · Esporte' };

const STATUS_HELP =
  'Ativo: aparece para quem cria um time. Desativado: os times que já existem continuam funcionando; ninguém cria time novo com ele.';

type Props = {
  params: Promise<{ key: string }>;
  searchParams: Promise<{ ok?: string | string[]; erro?: string | string[] }>;
};

export default async function SportEditorPage({ params, searchParams }: Props) {
  const supabase = await requireAdmin();
  const [{ key }, { ok, erro }] = await Promise.all([params, searchParams]);
  if (!isSportKey(key)) notFound();

  const [sportRes, countsRes, positionsRes, skillsRes, activeRes, positionRowsRes, slotsRes, skillRowsRes] = await Promise.all([
    supabase
      .from('sports')
      .select('key, label, active, formation, has_goalkeeper, shape, starters, sort')
      .eq('key', key)
      .maybeSingle(),
    // Contagem de todos os times do esporte: a RLS só mostraria os times do admin (RESEARCH Pitfall 4).
    supabase.rpc('sport_team_counts'),
    supabase.from('positions').select('key', { count: 'exact', head: true }).eq('sport', key).eq('active', true),
    supabase.from('skills').select('key', { count: 'exact', head: true }).eq('sport', key).eq('active', true),
    supabase.from('sports').select('key', { count: 'exact', head: true }).eq('active', true),
    // Todas as posições (ativas e desativadas), na ordem do esporte; desempate pela chave.
    supabase.from('positions').select('key, label, sort, active').eq('sport', key).order('sort').order('key'),
    supabase.from('sport_slots').select('slot, position').eq('sport', key).order('slot'),
    supabase.from('skills').select('key, label, short, sort, active').eq('sport', key).order('sort').order('key'),
  ]);
  if (
    sportRes.error ||
    countsRes.error ||
    positionsRes.error ||
    skillsRes.error ||
    activeRes.error ||
    positionRowsRes.error ||
    slotsRes.error ||
    skillRowsRes.error
  ) {
    throw new Error('admin: leitura falhou');
  }
  const sport = sportRes.data;
  if (!sport) notFound();
  const positionRows = positionRowsRes.data ?? [];
  const cfg = sportConfig(sport, positionRows, slotsRes.data ?? []);
  if (!cfg) throw new Error('admin: formação do esporte inválida');
  // Sugestões gravadas, inclusive as de posição desativada (WR-06): o editor as mostra como "Sem sugestão" e as
  // reenvia sem mudar, para salvar a formação não apagá-las. cfg.suggest (só ativas) fica para as páginas de time.
  const stored: Record<number, string | null> = {};
  for (const s of slotsRes.data ?? []) stored[s.slot] = s.position;
  type Row = { key: string; label: string; short?: string | null; active: boolean };
  const entries = (rows: Row[]) => rows.map((r) => ({ key: r.key, label: r.label, short: r.short ?? null, active: r.active }));

  const counts: { sport: string; teams: number }[] = countsRes.data ?? [];
  const teamCount = Number(counts.find((c) => c.sport === key)?.teams ?? 0);
  // Diminuir para n titulares: quantos times têm alguém nas vagas que somem (IN-01). Só com times; no máximo 14 RPCs.
  const over: Record<number, number> = {};
  if (teamCount > 0) {
    const targets = Array.from({ length: cfg.starters - 1 }, (_, i) => i + 1);
    const res = await Promise.all(targets.map((n) => supabase.rpc('sport_teams_over', { p_sport: key, p_starters: n })));
    res.forEach((r, i) => {
      if (r.error) throw new Error('admin: leitura falhou');
      over[targets[i]] = Number(r.data ?? 0);
    });
  }
  const createdMsg = ok === 'criado' ? adminOk('criado', sport.label) : null;

  // Seção 01: só códigos fixos da URL viram texto.
  const statusOk = ok === 'salvo' || ok === 'ativado' || ok === 'desativado' ? adminOk(ok, sport.label) : null;
  const statusErro = erro === 'nome' || erro === 'ativar' || erro === 'permissao' || erro === 'generico' ? adminErro(erro) : null;
  const check = activation(positionsRes.count ?? 0, skillsRes.count ?? 0);
  const blocked = !sport.active && !check.ready;
  // Aviso só (decisão do orquestrador 3): o banco não impede desativar o único esporte ativo.
  const onlyActive = sport.active && (activeRes.count ?? 0) === 1;

  return (
    <div className="frame">
      <TopBar />
      <main className="grow">
        <section className="section strong tinted roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div>
              <Link className="btn btn-sm" href="/admin">
                Voltar aos esportes
              </Link>
            </div>
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent">Admin // Esporte</span>
              <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>
                {sport.label}
              </h1>
            </div>
            <div className="row" style={{ gap: 8 }}>
              {sport.active ? <span className="tag tag-dark">Ativo</span> : <span className="tag tag-outline">Desativado</span>}
              <span className="tag tag-soft num">{plural(teamCount, 'time', 'times')}</span>
              <span className="label muted">{`Chave: ${key}`}</span>
            </div>
            {createdMsg && (
              <p className="alert ok" role="status">
                {createdMsg}
              </p>
            )}
          </div>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <form action={saveSportStatus.bind(null, key)} className="stack">
              <h2 className="label accent">01 // Nome e status</h2>
              <label className="field">
                <span>Nome</span>
                <input className="input" name="label" minLength={2} maxLength={40} required defaultValue={sport.label} />
              </label>
              <div className="stack-xs">
                <label className="check">
                  <input
                    type="checkbox"
                    name="active"
                    defaultChecked={sport.active}
                    disabled={blocked}
                    aria-describedby="status-ajuda"
                  />
                  <span>Ativo</span>
                </label>
                <p className="muted" id="status-ajuda">
                  {STATUS_HELP}
                  {blocked && ' Complete a lista para ativar.'}
                </p>
              </div>
              {blocked && (
                <ul className="list">
                  {check.items.map((item) => (
                    <li key={item.label}>
                      <div className="item">
                        <span>{item.label}</span>
                        {item.ok ? <span className="label accent">OK</span> : <span className="label muted">Falta</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {onlyActive && <p className="muted">Este é o único esporte ativo. Desativado, ninguém consegue criar time novo.</p>}
              {statusOk && (
                <p className="alert ok" role="status">
                  {statusOk}
                </p>
              )}
              {statusErro && (
                <p className="alert" role="alert">
                  {statusErro}
                </p>
              )}
              <div>
                <SubmitButton className="btn btn-dark" pendingText="Salvando…">
                  Salvar nome e status
                </SubmitButton>
              </div>
            </form>
          </div>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <h2 className="label accent">02 // Formação</h2>
            <FormationEditor
              sportKey={key}
              formation={cfg.formation}
              goalkeeper={cfg.goalkeeper}
              shape={cfg.shape}
              starters={cfg.starters}
              suggest={stored}
              positions={cfg.positions}
              teams={teamCount}
              over={over}
            />
          </div>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div className="stack-xs">
              <h2 className="label accent">03 // Posições</h2>
              <p className="muted">A sigla aparece no campinho e no elenco e não muda depois de criada.</p>
            </div>
            <EntryList sport={key} kind="posicao" items={entries(positionRows)} />
          </div>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <div className="stack-xs">
              <h2 className="label accent">04 // Habilidades</h2>
              <p className="muted">
                Na ordem desta lista, as habilidades aparecem na autoavaliação, na avaliação dos colegas e na ficha.
              </p>
            </div>
            <EntryList sport={key} kind="habilidade" items={entries(skillRowsRes.data ?? [])} />
          </div>
        </section>
      </main>
      <BottomNav />
    </div>
  );
}
