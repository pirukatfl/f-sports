'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { checkFormation, formationIssue } from '@/lib/formation';
import { parseLabel, sportKey } from '@/lib/sports';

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
