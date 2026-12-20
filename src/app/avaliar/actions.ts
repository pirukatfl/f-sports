'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { BLOCKED_PATH, isBlockedNow } from '@/lib/blocked';
import { teamFitting } from '@/lib/fitting';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/lineup';
import { NOTHING_RATED, PARTIAL_SAVE, SELF_RATE, SESSION_EXPIRED, parseRatings, ratingError, type RatingState } from '@/lib/ratings';

/**
 * Notas de um colega num time (D-03, HAB-02). Habilidades com nota são gravadas (upsert);
 * as marcadas "Não sei" são apagadas. Pertinência, esporte do time e autor são decididos
 * pelo RLS (03-01); aqui só autentica, valida o formato e traduz o código do erro.
 */
export async function savePeerRatings(
  teamId: string,
  ratedId: string,
  _prev: RatingState,
  form: FormData,
): Promise<RatingState> {
  const supabase = await createClient();
  // Server Actions são endpoints POST públicos: autentica aqui dentro.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: SESSION_EXPIRED };
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);
  if (!isUuid(teamId) || !isUuid(ratedId)) return { ok: false, error: ratingError(undefined, 'peer') };
  // D-08: nem chega ao banco (que também recusa pelo check peer_ratings_check).
  if (ratedId === user.id) return { ok: false, error: SELF_RATE };

  // RLS esconde times dos quais o usuário não participa ("membros veem elenco" libera a leitura do colega).
  const [{ data: team, error: teamError }, { data: member, error: memberError }] = await Promise.all([
    supabase.from('teams').select('sport').eq('id', teamId).maybeSingle(),
    supabase.from('team_members').select('user_id').eq('team_id', teamId).eq('user_id', ratedId).maybeSingle(),
  ]);
  if (teamError) return { ok: false, error: ratingError(teamError.code, 'peer') };
  if (!team) return { ok: false, error: ratingError('42501', 'peer') };
  if (memberError) return { ok: false, error: ratingError(memberError.code, 'peer') };
  // O colega saiu do time: o WITH CHECK do RLS recusaria com 42501 antes da FK (23503),
  // então a checagem vem antes de gravar, com o texto certo e a lista atualizada.
  if (!member) return fail('23503');

  // Só as habilidades ATIVAS do esporte do time: nunca as chaves que o formulário trouxer.
  // "Não sei" só apaga chaves ativas; notas de habilidade desativada ficam guardadas.
  const { data: skills, error: skillsError } = await supabase
    .from('skills')
    .select('key')
    .eq('sport', team.sport)
    .eq('active', true);
  if (skillsError) return { ok: false, error: ratingError(skillsError.code, 'peer') };
  // Goleiro/líbero só para quem tem essa posição principal (regra do banco); o formulário só traz as que valem.
  const { fitting, code: fitCode } = await teamFitting(supabase, teamId);
  if (!fitting) return { ok: false, error: ratingError(fitCode, 'peer') };
  const fit = fitting.get(ratedId) ?? new Set<string>();
  const keys = (skills ?? []).map((s) => s.key).filter((k): k is string => typeof k === 'string' && fit.has(k));
  if (keys.length === 0) return { ok: false, error: ratingError(undefined, 'peer') };

  const parsed = parseRatings(form, keys);
  if (!parsed) return { ok: false, error: ratingError('23514', 'peer') };

  if (parsed.set.length > 0) {
    // DO UPDATE não reaplica o default: updated_at vai explícito (Pitfall 6).
    const now = new Date().toISOString();
    const rows = parsed.set.map((r) => ({
      team_id: teamId,
      rater_id: user.id,
      rated_id: ratedId,
      skill: r.skill,
      score: r.score,
      updated_at: now,
    }));
    const { error } = await supabase
      .from('peer_ratings')
      .upsert(rows, { onConflict: 'team_id,rater_id,rated_id,skill' });
    if (error) return fail(error.code);
  }

  // Upsert e delete são duas requisições (sem transação, sem migration nova): se o delete falhar
  // depois do upsert, o que foi gravado aparece na lista e o texto diz exatamente o que faltou (WR-02).
  let deleted = 0;
  if (parsed.clear.length > 0) {
    const { data, error } = await supabase
      .from('peer_ratings')
      .delete()
      .eq('team_id', teamId)
      .eq('rater_id', user.id)
      .eq('rated_id', ratedId)
      .in('skill', parsed.clear)
      .select('skill');
    if (error) {
      if (parsed.set.length === 0) return fail(error.code);
      refresh(teamId);
      return { ok: false, error: PARTIAL_SAVE };
    }
    deleted = data?.length ?? 0;
  }

  // Backstop da regra do cliente: nenhuma nota e nada apagado não muda nada.
  if (parsed.set.length === 0 && deleted === 0) return { ok: false, error: NOTHING_RATED };

  refresh(teamId);
  return { ok: true, cleared: parsed.set.length === 0 };
}

/** Telas que mostram as notas dadas e as médias do time. */
function refresh(teamId: string) {
  revalidatePath('/avaliar');
  revalidatePath(`/times/${teamId}`);
}

/**
 * Texto fixo para o código. 23503 = o colega saiu do time; 42501 na gravação = o RLS recusou
 * (em geral pelo mesmo motivo, numa corrida com a checagem acima). Nos dois a lista precisa atualizar.
 */
function fail(code: string | undefined): RatingState {
  if (code === '23503' || code === '42501') revalidatePath('/avaliar');
  return { ok: false, error: ratingError(code, 'peer') };
}
