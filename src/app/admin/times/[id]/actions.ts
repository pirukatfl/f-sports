'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin';
import { DRAW_CLEARED, type DrawSaveResult } from '@/lib/draw';
import { isUuid } from '@/lib/lineup';
import { teamError, type TeamResult } from '@/lib/team';
import { writeDraw, writeFormation, type TeamRow } from '@/lib/team-write';

// Toda action exportada começa com requireAdmin(): Server Actions são endpoints POST públicos.
// A barreira real está nas funções do banco, que conferem is_admin() de novo.

type Db = Awaited<ReturnType<typeof requireAdmin>>;

/** Qualquer time, por admin_team(): a RLS de `teams` só mostra os times de quem está logado. */
async function anyTeam(supabase: Db, teamId: string): Promise<TeamRow | null> {
  if (!isUuid(teamId)) return null;
  const { data } = await supabase.rpc('admin_team', { p_team: teamId }).maybeSingle();
  return data as TeamRow | null;
}

/** Depois de cada escrita, com ou sem sucesso: o painel, a página do admin e a do time leem os dados de agora. */
function refresh(teamId: string) {
  if (!isUuid(teamId)) return;
  revalidatePath('/admin');
  revalidatePath(`/admin/times/${teamId}`);
  revalidatePath(`/times/${teamId}`);
}

/** Formação de qualquer time (D-07), com as mesmas regras e textos do dono. */
export async function saveTeamFormation(teamId: string, form: FormData): Promise<TeamResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  const result = team
    ? await writeFormation(supabase, team, form, 'admin')
    : { ok: false, msg: teamError('P0002', 'admin', 'time') };
  refresh(teamId);
  return result;
}

/** Salva o sorteio de qualquer time (D-07). Não muda a escalação. */
export async function saveDraw(teamId: string, mode: unknown, picks: unknown, drawn: unknown): Promise<DrawSaveResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  const result = team
    ? await writeDraw(supabase, team, mode, picks, drawn, 'admin')
    : { ok: false, msg: teamError('P0002', 'admin', 'sorteio') };
  refresh(teamId);
  return result;
}

/** Apaga o último sorteio: o time perde a aba "Último sorteio". Só o painel tem este botão. */
export async function clearDraw(teamId: string): Promise<TeamResult> {
  const supabase = await requireAdmin();
  const team = await anyTeam(supabase, teamId);
  // clear_team_draw não reclama de time que não existe: quem confere é a leitura acima.
  const { error } = team ? await supabase.rpc('clear_team_draw', { p_team: team.id }) : { error: { code: 'P0002' } };
  refresh(teamId);
  return error ? { ok: false, msg: teamError(error.code, 'admin', 'sorteio') } : { ok: true, msg: DRAW_CLEARED };
}
