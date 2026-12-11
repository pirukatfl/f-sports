'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { FORMATION_COPY, checkFormation, formationIssue, formationText } from '@/lib/formation';
import { isSportKey } from '@/lib/ratings';
import {
  activation,
  adminErro,
  adminError,
  formationSavedMsg,
  parseLabel,
  parsePositionKey,
  parseShape,
  sportKey,
} from '@/lib/sports';

/** Resposta das actions chamadas por componentes cliente do editor: texto fixo em pt-BR. */
export type AdminResult = { ok: boolean; msg: string };

const GENERIC = adminError(undefined);
const fail = (msg: string): AdminResult => ({ ok: false, msg });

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

/**
 * Seção 02 do editor (D-02 revisado, D-03, D-06): formação, goleiro, desenho e sugestão por vaga, juntos.
 * O gatilho sync_sport_slots cria e apaga as vagas (quem estava numa vaga que some vai para o banco pela FK);
 * o app só atualiza sport_slots.position. Diminuir titulares com times exige confirm=1 (RESEARCH Pitfall 5).
 */
export async function saveFormation(sport: string, form: FormData): Promise<AdminResult> {
  const supabase = await requireAdmin();
  if (!isSportKey(sport)) return fail(GENERIC);

  const goalkeeper = form.get('goalkeeper') === 'on';
  const issue = formationIssue(form.get('formation'), goalkeeper);
  if (issue) return fail(FORMATION_COPY.get(issue) ?? GENERIC);
  const f = checkFormation(form.get('formation'), goalkeeper);
  if (!f) return fail(GENERIC);
  const shape = parseShape(form.get('shape'));
  if (!shape) return fail(GENERIC);

  const { data: current, error: readError } = await supabase.from('sports').select('starters').eq('key', sport).maybeSingle();
  if (readError) return fail(adminError(readError.code));
  if (!current) return fail(GENERIC);

  // Menos titulares: o servidor confere de novo se algum time perde titulares (a contagem vem de um RPC definer).
  if (f.starters < current.starters) {
    const { data: over, error: overError } = await supabase.rpc('sport_teams_over', { p_sport: sport, p_starters: f.starters });
    if (overError) return fail(adminError(overError.code));
    if (Number(over ?? 0) > 0 && form.get('confirm') !== '1') return fail(adminErro('confirmar') ?? GENERIC);
  }

  const { data, error } = await supabase
    .from('sports')
    .update({ formation: f.lines.join('-'), has_goalkeeper: goalkeeper, shape })
    .eq('key', sport)
    .select('starters');
  if (error) return fail(adminError(error.code));
  // A RLS transforma o UPDATE de quem não é admin em 0 linhas (RESEARCH Pitfall 8).
  if (!data?.length) return fail(adminError('42501'));

  // Sugestões: só posições ativas do esporte; o resto vira "Sem sugestão" (null), como set_lineup_slot.
  const { data: positions, error: posError } = await supabase
    .from('positions')
    .select('key')
    .eq('sport', sport)
    .eq('active', true);
  if (posError) return fail(adminError(posError.code));
  const active = new Set((positions ?? []).map((p) => p.key));
  const groups = new Map<string | null, number[]>();
  for (let n = 1; n <= f.starters; n++) {
    const raw = form.get(`suggest.${n}`);
    const key = raw === null || raw === '' ? null : parsePositionKey(raw);
    const value = key !== null && active.has(key) ? key : null;
    const slots = groups.get(value);
    if (slots) slots.push(n);
    else groups.set(value, [n]);
  }
  for (const [position, slots] of groups) {
    const { error: slotError } = await supabase
      .from('sport_slots')
      .update({ position })
      .eq('sport', sport)
      .in('slot', slots);
    if (slotError) return fail(adminError(slotError.code));
  }

  // O editor e todas as páginas de time do esporte mudam.
  revalidatePath('/', 'layout');
  return { ok: true, msg: formationSavedMsg(formationText(f.lines, goalkeeper), f.starters) };
}
