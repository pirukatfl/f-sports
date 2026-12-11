'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { checkFormation, formationIssue } from '@/lib/formation';
import { isSportKey } from '@/lib/ratings';
import { activation, parseLabel, sportKey } from '@/lib/sports';

// Toda action exportada começa com requireAdmin(): Server Actions são endpoints POST públicos.
// A barreira real é a RLS de admin no banco; nada de service role nem upsert (grants por coluna).

export async function createSport(form: FormData) {
  const supabase = await requireAdmin();

  const label = parseLabel(form.get('label'), 2, 40);
  if (!label) redirect('/admin?erro=nome');
  const goalkeeper = form.get('goalkeeper') === 'on';
  const issue = formationIssue(form.get('formation'), goalkeeper);
  if (issue) redirect(`/admin?erro=formacao-${issue}`);
  const key = sportKey(label);
  if (!key) redirect('/admin?erro=letras');
  const formation = checkFormation(form.get('formation'), goalkeeper);
  if (!formation) redirect('/admin?erro=formacao-caracteres');

  // Novo esporte vai para o fim da lista.
  const { data: last, error: lastError } = await supabase
    .from('sports')
    .select('sort')
    .order('sort', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) redirect('/admin?erro=generico');
  const sort = (typeof last?.sort === 'number' ? last.sort : 0) + 1;

  // Nasce desativado (default do banco) e com desenho quadra; a formação vai aparada (só linhas de linha).
  const { error } = await supabase
    .from('sports')
    .insert({ key, label, formation: formation.lines.join('-'), has_goalkeeper: goalkeeper, shape: 'quadra', sort })
    .select('key')
    .single();
  if (error) {
    // 23505 = chave repetida (sports_pkey); 42501 = RLS/grant de admin.
    redirect(`/admin?erro=${error.code === '23505' ? 'repetido' : error.code === '42501' ? 'permissao' : 'generico'}`);
  }

  revalidatePath('/admin');
  redirect(`/admin/esportes/${key}?ok=criado`);
}

/** Seção 01 do editor (D-05): renomeia e ativa/desativa. Ativar exige o checklist; desativar não pede nada. */
export async function saveSportStatus(key: string, form: FormData) {
  const supabase = await requireAdmin();
  if (!isSportKey(key)) redirect('/admin');
  const back = `/admin/esportes/${key}`;

  const label = parseLabel(form.get('label'), 2, 40);
  if (!label) redirect(`${back}?erro=nome`);
  const wantActive = form.get('active') === 'on';

  const { data: current, error: readError } = await supabase.from('sports').select('active').eq('key', key).maybeSingle();
  if (readError) redirect(`${back}?erro=generico`);
  if (!current) notFound();

  // O servidor confere o checklist de novo (o checkbox desabilitado não é barreira).
  if (wantActive && !current.active) {
    const [positions, skills] = await Promise.all([
      supabase.from('positions').select('key', { count: 'exact', head: true }).eq('sport', key).eq('active', true),
      supabase.from('skills').select('key', { count: 'exact', head: true }).eq('sport', key).eq('active', true),
    ]);
    if (positions.error || skills.error) redirect(`${back}?erro=generico`);
    if (!activation(positions.count ?? 0, skills.count ?? 0).ready) redirect(`${back}?erro=ativar`);
  }

  const { data, error } = await supabase.from('sports').update({ label, active: wantActive }).eq('key', key).select('key');
  // A RLS transforma o UPDATE de quem não é admin em 0 linhas, não em erro (RESEARCH Pitfall 8).
  if (error) redirect(`${back}?erro=${error.code === '42501' ? 'permissao' : 'generico'}`);
  if (!data?.length) redirect(`${back}?erro=permissao`);

  // Nome e status aparecem em /times, na criação de time e nas páginas dos times.
  revalidatePath('/', 'layout');
  const ok = wantActive === current.active ? 'salvo' : wantActive ? 'ativado' : 'desativado';
  redirect(`${back}?ok=${ok}`);
}
