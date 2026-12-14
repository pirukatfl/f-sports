'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin';
import { FORMATION_COPY, checkFormation, formationIssue, formationText } from '@/lib/formation';
import { isSportKey } from '@/lib/ratings';
import {
  MAX_ACTIVE,
  SKILL_KEY_TRIES,
  activation,
  adminErro,
  adminOk,
  adminError,
  duplicateMsg,
  entryMsg,
  formationSavedMsg,
  isEntryKey,
  lastActiveMsg,
  limitMsg,
  moveOrder,
  movedMsg,
  parseLabel,
  parsePositionKey,
  parseShort,
  skillKey,
  skillKeyVariant,
  slotGroups,
  slotSuggestion,
  sportKey,
  sportWriteError,
  SHAPE_INVALID,
  type EntryKind,
} from '@/lib/sports';
import { parseShape } from '@/lib/courts';

/**
 * Resposta das actions chamadas por componentes cliente do editor: texto fixo em pt-BR. `saved` = falhou só uma
 * parte e o resto já está gravado (saveFormation: formação salva, sugestões não).
 */
export type AdminResult = { ok: boolean; msg: string; saved?: boolean };

const GENERIC = adminError(undefined);
const fail = (msg: string): AdminResult => ({ ok: false, msg });

// Tipo de item do formulário -> tabela. Map (e não objeto): '__proto__' ou 'toString' não encontram nada.
const ENTRY_TABLE = new Map<string, { kind: EntryKind; table: 'positions' | 'skills' }>([
  ['posicao', { kind: 'posicao', table: 'positions' }],
  ['habilidade', { kind: 'habilidade', table: 'skills' }],
]);
const entryOf = (kind: unknown) => (typeof kind === 'string' ? ENTRY_TABLE.get(kind) : undefined);
const sameName = (a: string, b: string) => a.toLocaleLowerCase('pt-BR') === b.toLocaleLowerCase('pt-BR');

// Toda action exportada começa com requireAdmin(): Server Actions são endpoints POST públicos.
// A barreira real é a RLS de admin no banco; nada de service role nem upsert (grants por coluna).

/**
 * Card "Novo esporte" (chamado pelo NewSportForm, sem `<form action>`; WR-05): devolve o erro como texto fixo,
 * para o formulário manter o que foi digitado, ou a chave do esporte criado para o cliente abrir o editor.
 */
export async function createSport(form: FormData): Promise<AdminResult & { key?: string }> {
  const supabase = await requireAdmin();

  const label = parseLabel(form.get('label'), 2, 40);
  if (!label) return fail(adminErro('nome') ?? GENERIC);
  const goalkeeper = form.get('goalkeeper') === 'on';
  const issue = formationIssue(form.get('formation'), goalkeeper);
  if (issue) return fail(FORMATION_COPY.get(issue) ?? GENERIC);
  const key = sportKey(label);
  if (!key) return fail(adminErro('letras') ?? GENERIC);
  const formation = checkFormation(form.get('formation'), goalkeeper);
  if (!formation) return fail(GENERIC);
  const shape = parseShape(form.get('shape'));
  if (!shape) return fail(SHAPE_INVALID);

  // Novo esporte vai para o fim da lista.
  const { data: last, error: lastError } = await supabase
    .from('sports')
    .select('sort')
    .order('sort', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) return fail(adminError(lastError.code));
  const sort = (typeof last?.sort === 'number' ? last.sort : 0) + 1;

  // Nasce desativado (default do banco) e com o desenho escolhido; a formação vai aparada (só linhas de linha).
  const { error } = await supabase
    .from('sports')
    .insert({ key, label, formation: formation.lines.join('-'), has_goalkeeper: goalkeeper, shape, sort })
    .select('key')
    .single();
  // 23505 = chave repetida (sports_pkey); 42501 = RLS/grant de admin; 23514 = desenho que o banco ainda não aceita.
  if (error) return fail(error.code === '23505' ? (adminErro('repetido') ?? GENERIC) : sportWriteError(error));

  revalidatePath('/admin');
  return { ok: true, msg: adminOk('criado', label) ?? '', key };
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
  if (!shape) return fail(SHAPE_INVALID);

  // 1. Toda leitura e validação antes de escrever: um erro aqui não muda nada no banco (WR-03).
  const [sportRes, positionsRes, storedRes] = await Promise.all([
    supabase.from('sports').select('starters, has_goalkeeper').eq('key', sport).maybeSingle(),
    supabase.from('positions').select('key').eq('sport', sport).eq('active', true),
    // Sugestões gravadas antes de mudar a formação (o gatilho apaga as vagas que somem): as que apontam para
    // posição desativada continuam valendo quando o editor as reenvia (WR-06).
    supabase.from('sport_slots').select('position').eq('sport', sport),
  ]);
  const readError = sportRes.error ?? positionsRes.error ?? storedRes.error;
  if (readError) return fail(adminError(readError.code));
  const current = sportRes.data;
  if (!current) return fail(GENERIC);

  // Com times no esporte, o goleiro não liga nem desliga (WR-01): as vagas de linha mudariam de número,
  // mas os jogadores continuam no número da vaga. O checkbox desabilitado não é barreira; a contagem é de um RPC definer.
  if (goalkeeper !== current.has_goalkeeper) {
    const { data: counts, error: countError } = await supabase.rpc('sport_team_counts');
    if (countError) return fail(adminError(countError.code));
    const rows: { sport: string; teams: number }[] = counts ?? [];
    if (Number(rows.find((c) => c.sport === sport)?.teams ?? 0) > 0) return fail(adminErro('goleiro') ?? GENERIC);
  }

  // Menos titulares: o servidor confere de novo se algum time perde titulares (a contagem vem de um RPC definer).
  if (f.starters < current.starters) {
    const { data: over, error: overError } = await supabase.rpc('sport_teams_over', { p_sport: sport, p_starters: f.starters });
    if (overError) return fail(adminError(overError.code));
    if (Number(over ?? 0) > 0 && form.get('confirm') !== '1') return fail(adminErro('confirmar') ?? GENERIC);
  }

  // Sugestões: posições ativas do esporte ou uma já gravada (WR-06); o resto vira "Sem sugestão" (null).
  const allowed = new Set<string>((positionsRes.data ?? []).map((p) => p.key));
  for (const s of storedRes.data ?? []) if (typeof s.position === 'string') allowed.add(s.position);
  const groups = slotGroups(
    Array.from({ length: f.starters }, (_, i) => slotSuggestion(form.get(`suggest.${i + 1}`), allowed)),
  );

  // 2. A formação. Daqui em diante o cache é revalidado em qualquer desfecho: o gatilho já pode ter criado
  // ou apagado vagas (e mandado jogadores para o banco), e o editor e as páginas de time precisam ver isso.
  const { data, error } = await supabase
    .from('sports')
    .update({ formation: f.lines.join('-'), has_goalkeeper: goalkeeper, shape })
    .eq('key', sport)
    .select('starters');
  if (error || !data?.length) {
    revalidatePath('/', 'layout');
    // A RLS transforma o UPDATE de quem não é admin em 0 linhas (RESEARCH Pitfall 8).
    return fail(error ? sportWriteError(error) : adminError('42501'));
  }

  // 3. As sugestões, só depois: as vagas novas nascem no gatilho do passo 2. Cada grupo confere as linhas gravadas;
  // se algum falhar, a formação já está salva e a mensagem diz isso (sem RPC transacional: decisão do orquestrador).
  let suggestionsOk = true;
  for (const [position, slots] of groups) {
    const { data: rows, error: slotError } = await supabase
      .from('sport_slots')
      .update({ position })
      .eq('sport', sport)
      .in('slot', slots)
      .select('slot');
    if (slotError || (rows ?? []).length !== slots.length) {
      suggestionsOk = false;
      break;
    }
  }

  revalidatePath('/', 'layout');
  if (!suggestionsOk) return { ok: false, msg: adminErro('sugestoes') ?? GENERIC, saved: true };
  return { ok: true, msg: formationSavedMsg(formationText(f.lines, goalkeeper), f.starters) };
}

/**
 * Seções 03 e 04 (D-03, ESP-03): adiciona uma posição (sigla imutável + nome) ou uma habilidade (nome + sigla
 * curta opcional; chave `${esporte}_${slug}`, com `_2`, `_3`… se já existir). Entra no fim da lista. Limite de MAX_ACTIVE ativas por esporte.
 */
export async function addEntry(sport: string, kind: string, form: FormData): Promise<AdminResult> {
  const supabase = await requireAdmin();
  if (!isSportKey(sport)) return fail(GENERIC);
  const entry = entryOf(kind);
  if (!entry) return fail(GENERIC);

  const label = parseLabel(form.get('label'), 2, 30);
  if (!label) return fail(adminErro('nome-item') ?? GENERIC);

  let key: string;
  let short: string | null = null;
  if (entry.kind === 'posicao') {
    const sigla = parsePositionKey(form.get('key'));
    if (!sigla) return fail(adminErro('sigla') ?? GENERIC);
    key = sigla;
  } else {
    const parsed = parseShort(form.get('short'));
    if (parsed === undefined) return fail(adminErro('sigla') ?? GENERIC);
    short = parsed;
    const k = skillKey(sport, label);
    if (!k) return fail(adminErro('nome-item') ?? GENERIC);
    key = k;
  }
  const name = entry.kind === 'posicao' ? key : label;

  const { data: rows, error: readError } = await supabase.from(entry.table).select('key, label, sort, active').eq('sport', sport);
  if (readError) return fail(adminError(readError.code));
  const list: { key: string; label: string; sort: number; active: boolean }[] = rows ?? [];
  // Habilidade: o banco não tem nome único; a sigla da posição é a chave primária (23505 abaixo).
  if (entry.kind === 'habilidade' && list.some((r) => sameName(r.label, label))) return fail(duplicateMsg(entry.kind, label));
  if (entry.kind === 'posicao' && list.some((r) => r.key === key)) return fail(duplicateMsg(entry.kind, key));
  if (list.filter((r) => r.active).length >= MAX_ACTIVE) return fail(limitMsg(entry.kind));
  const sort = list.reduce((max, r) => Math.max(max, r.sort), 0) + 1;

  if (entry.kind === 'posicao') {
    const { error } = await supabase.from('positions').insert({ sport, key, label, sort });
    if (error) return fail(error.code === '23505' ? duplicateMsg(entry.kind, name) : adminError(error.code));
  } else {
    // skills.key é única no app inteiro: o nome já foi conferido acima, então 23505 aqui é só a chave batendo
    // com a de outro esporte (ou um corte em 40 caracteres). Tenta `_2`, `_3`… (WR-04).
    let saved = false;
    for (let attempt = 1; attempt <= SKILL_KEY_TRIES && !saved; attempt++) {
      const candidate = skillKeyVariant(key, attempt);
      if (!candidate) break;
      const { error } = await supabase.from('skills').insert({ sport, key: candidate, label, short, sort });
      if (!error) saved = true;
      else if (error.code !== '23505') return fail(adminError(error.code));
    }
    if (!saved) return fail(GENERIC);
  }

  revalidatePath('/', 'layout');
  return { ok: true, msg: entryMsg(entry.kind, 'adicionada', name) };
}

/** Renomeia (e, na habilidade, troca ou tira a sigla curta). A sigla da posição e a chave nunca mudam. */
export async function saveEntry(sport: string, kind: string, key: string, form: FormData): Promise<AdminResult> {
  const supabase = await requireAdmin();
  if (!isSportKey(sport)) return fail(GENERIC);
  const entry = entryOf(kind);
  if (!entry || !isEntryKey(entry.kind, key)) return fail(GENERIC);

  const label = parseLabel(form.get('label'), 2, 30);
  if (!label) return fail(adminErro('nome-item') ?? GENERIC);

  let patch: { label: string; short?: string | null } = { label };
  if (entry.kind === 'habilidade') {
    const short = parseShort(form.get('short'));
    if (short === undefined) return fail(adminErro('sigla') ?? GENERIC);
    patch = { label, short };
    const { data: others, error: readError } = await supabase.from('skills').select('key, label').eq('sport', sport).neq('key', key);
    if (readError) return fail(adminError(readError.code));
    if ((others ?? []).some((r: { label: string }) => sameName(r.label, label))) return fail(duplicateMsg(entry.kind, label));
  }

  const { data, error } = await supabase.from(entry.table).update(patch).eq('sport', sport).eq('key', key).select('key');
  if (error) return fail(adminError(error.code));
  if (!data?.length) return fail(adminError('42501'));

  revalidatePath('/', 'layout');
  return { ok: true, msg: entryMsg(entry.kind, 'salva', entry.kind === 'posicao' ? key : label) };
}

/**
 * Desativa ou reativa (D-05: nada é apagado). Um esporte ativo mantém pelo menos 1 posição e 1 habilidade ativas;
 * reativar respeita o limite de MAX_ACTIVE.
 */
export async function setEntryActive(sport: string, kind: string, key: string, active: boolean): Promise<AdminResult> {
  const supabase = await requireAdmin();
  if (!isSportKey(sport)) return fail(GENERIC);
  const entry = entryOf(kind);
  if (!entry || !isEntryKey(entry.kind, key) || typeof active !== 'boolean') return fail(GENERIC);

  const [sportRes, rowRes, countRes] = await Promise.all([
    supabase.from('sports').select('active').eq('key', sport).maybeSingle(),
    supabase.from(entry.table).select('label, active').eq('sport', sport).eq('key', key).maybeSingle(),
    supabase.from(entry.table).select('key', { count: 'exact', head: true }).eq('sport', sport).eq('active', true),
  ]);
  const readError = sportRes.error ?? rowRes.error ?? countRes.error;
  if (readError) return fail(adminError(readError.code));
  if (!sportRes.data || !rowRes.data) return fail(GENERIC);
  const activeCount = countRes.count ?? 0;

  if (!active && rowRes.data.active && sportRes.data.active && activeCount <= 1) return fail(lastActiveMsg(entry.kind));
  if (active && !rowRes.data.active && activeCount >= MAX_ACTIVE) return fail(limitMsg(entry.kind));

  const { data, error } = await supabase.from(entry.table).update({ active }).eq('sport', sport).eq('key', key).select('key');
  if (error) return fail(adminError(error.code));
  if (!data?.length) return fail(adminError('42501'));

  revalidatePath('/', 'layout');
  const name = entry.kind === 'posicao' ? key : (rowRes.data.label as string);
  return { ok: true, msg: entryMsg(entry.kind, active ? 'reativada' : 'desativada', name) };
}

/**
 * Subir (-1) ou descer (+1) uma posição ou habilidade (decisão 4 do orquestrador). Ordem = sort e depois chave;
 * grava só as linhas cujo sort muda. Ativas e desativadas reordenam juntas.
 */
export async function moveEntry(sport: string, kind: string, key: string, dir: number): Promise<AdminResult> {
  const supabase = await requireAdmin();
  if (!isSportKey(sport)) return fail(GENERIC);
  const entry = entryOf(kind);
  if (!entry || !isEntryKey(entry.kind, key)) return fail(GENERIC);
  if (dir !== -1 && dir !== 1) return fail(GENERIC);

  const { data: rows, error: readError } = await supabase
    .from(entry.table)
    .select('key, label, sort')
    .eq('sport', sport)
    .order('sort')
    .order('key');
  if (readError) return fail(adminError(readError.code));
  const list: { key: string; label: string; sort: number }[] = rows ?? [];
  const moved = list.find((r) => r.key === key);
  const r = moveOrder(list, key, dir);
  if (!moved || !r) return fail(GENERIC);

  for (const u of r.updates) {
    const { data, error } = await supabase
      .from(entry.table)
      .update({ sort: u.sort })
      .eq('sport', sport)
      .eq('key', u.key)
      .select('key');
    if (error) return fail(adminError(error.code));
    if (!data?.length) return fail(adminError('42501'));
  }

  revalidatePath('/', 'layout');
  return { ok: true, msg: movedMsg(moved.label, r.place) };
}
