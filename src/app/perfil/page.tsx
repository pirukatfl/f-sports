import type { Metadata } from 'next';
import { Flash } from '@/components/Flash';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BottomNav } from '@/components/BottomNav';
import { PhotoControls } from '@/components/PhotoControls';
import { SubmitButton } from '@/components/SubmitButton';
import { TopBar } from '@/components/TopBar';
import { countedAverages, fmt, initialValues, overall, teamVotes, type Skill } from '@/lib/ratings';
import { createClient, getUser } from '@/lib/supabase/server';
import { removeAvatar, saveAvatar, updateName } from './actions';
import { SelfRatingForm } from './SelfRatingForm';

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

  const [
    { data: profile },
    { count },
    { data: teamRows },
    { data: selfData, error: selfError },
    { data: avgData },
    { data: adminData, error: adminError },
  ] = await Promise.all([
    supabase.from('profiles').select('name, avatar_url').eq('id', user.id).single(),
    supabase.from('team_members').select('team_id', { count: 'exact', head: true }).eq('user_id', user.id),
    // RLS devolve só os times do usuário.
    supabase.from('teams').select('id, name, sport').order('created_at'),
    supabase.from('self_ratings').select('skill, score').eq('user_id', user.id),
    // Só agregados (média e votos), só dos times do usuário.
    supabase.from('team_skill_averages').select('team_id, skill, avg_score, votes').eq('user_id', user.id),
    // A função do banco decide; quem não é admin não recebe a seção no HTML.
    supabase.rpc('is_admin'),
  ]);
  // Nunca montar a autoavaliação de uma leitura que falhou: notas salvas apareceriam como "Não sei" (CR-01).
  if (selfError) throw new Error('perfil: leitura falhou');

  const teams: { id: string; name: string; sport: string }[] = teamRows ?? [];
  const selfRows: { skill: string; score: number }[] = selfData ?? [];
  const avgRows: { team_id: string; skill: string; avg_score: number | string; votes: number }[] = avgData ?? [];

  // Autoavaliação por esporte (D-07): só os esportes dos times do usuário, por nome.
  const sportKeys = [...new Set(teams.map((t) => t.sport).filter((s): s is string => typeof s === 'string'))];
  let groups: { key: string; label: string; skills: Skill[] }[] = [];
  const activeKeys = new Set<string>();
  if (sportKeys.length > 0) {
    const [{ data: sports }, { data: skillRows, error: skillsError }] = await Promise.all([
      supabase.from('sports').select('key, label').in('key', sportKeys),
      // Só habilidades ativas (ESP-05); a chave é única entre esportes.
      supabase
        .from('skills')
        .select('key, label, short, sort, sport')
        .in('sport', sportKeys)
        .eq('active', true)
        .order('sort')
        .order('key'),
    ]);
    if (skillsError) throw new Error('perfil: leitura falhou');
    const sportList: { key: string; label: string }[] = sports ?? [];
    const skillList: { key: string; label: string; short: string | null; sport: string }[] = skillRows ?? [];
    for (const s of skillList) activeKeys.add(s.key);
    groups = sportKeys
      .map((key) => ({
        key,
        label: sportList.find((s) => s.key === key)?.label ?? key,
        skills: skillList
          .filter((s) => s.sport === key)
          .map((s) => ({ key: s.key, label: s.label, short: s.short ?? null })),
      }))
      .filter((g) => g.skills.length > 0)
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }

  // Média por time (D-02, HAB-05): inteira, das médias sem arredondar daquele time.
  // A view ainda devolve habilidades desativadas (RESEARCH K5): só as ativas contam.
  const teamAverages = teams.map((t) => {
    const rows = avgRows.filter((r) => r.team_id === t.id && activeKeys.has(r.skill));
    // Só habilidades com 2+ votos contam (MIN_VOTES).
    return { ...t, score: overall(countedAverages(rows)), votes: rows.reduce((m, r) => Math.max(m, r.votes), 0) };
  });
  const isAdmin = !adminError && adminData === true;

  const name = profile?.name ?? '';
  const via = user.app_metadata.provider === 'google' ? 'Google' : 'e-mail';
  const times = !count ? 'Ainda sem times' : count === 1 ? 'Participa de 1 time' : `Participa de ${count} times`;
  const erroMsg = erro && Object.hasOwn(ERROS, erro) ? ERROS[erro] : undefined;
  const okMsg = ok && Object.hasOwn(OKS, ok) ? OKS[ok] : undefined;

  return (
    <div className="frame">
      <TopBar current="perfil" />
      <main className="grow profile-grid">
        <section className="section strong tinted roomy">
          <PhotoControls
            userId={user.id}
            name={name}
            avatarUrl={profile?.avatar_url ?? null}
            save={saveAvatar}
            remove={removeAvatar}
            copy={{
              alt: 'Sua foto de perfil',
              question: 'Remover sua foto? Você volta a aparecer com as iniciais.',
              removed: 'Foto removida.',
            }}
          >
            <div className="stack-xs" style={{ minWidth: 0 }}>
              <span className="label accent">Meu perfil</span>
              <h1 className="headline" style={{ overflowWrap: 'anywhere' }}>{name}</h1>
              <span className="muted">{`Conectado via ${via} · ${times}`}</span>
            </div>
          </PhotoControls>
        </section>

        <section className="section roomy">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <span className="label accent">Seu nome</span>
            {erroMsg && <Flash kind="error" text={erroMsg} />}
            {okMsg && <Flash kind="success" text={okMsg} />}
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
                  placeholder="Ex.: Rafael Mendes"
                />
              </label>
              <p className="muted">De 2 a 40 caracteres. É assim que o time vê você no elenco e no campinho.</p>
              <SubmitButton className="btn btn-accent btn-block" pendingText="Salvando…">
                Salvar nome
              </SubmitButton>
            </form>
          </div>
        </section>

        <section className="section roomy" id="autoavaliacao">
          <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
            <span className="label accent">Autoavaliação</span>
            <h2 className="headline-md">Como você pontua seu próprio jogo</h2>
            <p className="muted">Escala de 40 a 99. Quem usa o app pode ver estas notas; seus colegas as veem na sua ficha.</p>
            {groups.length > 0 ? (
              groups.map((g) => (
                <SelfRatingForm
                  key={g.key}
                  sport={g.key}
                  sportLabel={g.label}
                  skills={g.skills}
                  initial={initialValues(g.skills.map((s) => s.key), selfRows)}
                  submitLabel={groups.length > 1 ? `Salvar autoavaliação de ${g.label}` : 'Salvar autoavaliação'}
                />
              ))
            ) : (
              <>
                <p className="muted">Entre num time para se autoavaliar. As habilidades dependem do esporte do time.</p>
                <Link className="btn" href="/times">
                  Ir para Meus times
                </Link>
              </>
            )}
          </div>
        </section>

        {teamAverages.length > 0 && (
          <section className="section roomy">
            <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
              <span className="label accent">Média por time</span>
              <p className="muted">Cada time calcula a sua média só com as notas dos colegas daquele time, e uma habilidade só entra quando 2 ou mais colegas deram nota.</p>
              <ul className="list">
                {teamAverages.map((t) => (
                  <li key={t.id}>
                    <Link href={`/times/${t.id}`} style={{ minHeight: 44 }}>
                      <div className="stack-xs" style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{t.name}</span>
                        <span className="muted">{teamVotes(t.votes)}</span>
                      </div>
                      <div className="stack-xs" style={{ alignItems: 'flex-end' }}>
                        <span className="label muted">Média do time</span>
                        <span className="headline-md num accent">{fmt(t.score)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {isAdmin && (
          <section className="section roomy">
            <div className="stack" style={{ maxWidth: 640, width: '100%' }}>
              <h2 className="label accent">Admin</h2>
              <p className="muted">Esportes, times e usuários do app.</p>
              <Link className="btn" href="/admin">
                Abrir painel admin
              </Link>
            </div>
          </section>
        )}
      </main>
      <BottomNav current="perfil" />
    </div>
  );
}
