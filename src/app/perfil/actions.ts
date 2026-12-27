'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { BLOCKED_PATH, isBlockedNow } from '@/lib/blocked';
import { selfFitting } from '@/lib/fitting';
import { sendTest } from '@/lib/push';
import { createClient } from '@/lib/supabase/server';
import { AVATAR_FILE } from '@/lib/avatar-image';
import { cleanName } from '@/lib/profile';
import { isClubKey } from '@/lib/clubs';
import { NOTHING_RATED, PARTIAL_SAVE, SESSION_EXPIRED, isSportKey, parseRatings, ratingError, type RatingState } from '@/lib/ratings';

export async function updateName(form: FormData) {
  const supabase = await createClient();
  // Server Actions são endpoints POST públicos: autentica aqui dentro.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/perfil');
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);

  const name = cleanName(form.get('name'));
  if (!name) redirect('/perfil?erro=nome');

  // RLS "edita o próprio perfil" (id = auth.uid()) é a barreira real.
  const { error } = await supabase.from('profiles').update({ name }).eq('id', user.id);
  // 23514 = check_violation (regra de tamanho no banco).
  if (error) redirect(error.code === '23514' ? '/perfil?erro=nome' : '/perfil?erro=salvar');

  revalidatePath('/', 'layout');
  redirect('/perfil?ok=nome');
}

// A URL é montada aqui: o cliente nunca informa qual URL gravar (D-04).
export async function saveAvatar(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);

  const { publicUrl } = supabase.storage.from('avatars').getPublicUrl(`${user.id}/${AVATAR_FILE}`).data;
  // ?v= força o CDN e o navegador a buscar a foto nova no mesmo caminho.
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: `${publicUrl}?v=${Date.now()}` })
    .eq('id', user.id);
  if (error) return { ok: false };

  revalidatePath('/', 'layout');
  return { ok: true };
}

// Remove o arquivo e depois zera a coluna. Nunca volta para a foto do Google.
// Se a coluna falhar, a URL antiga dá 404 e o Avatar cai para as iniciais.
export async function removeAvatar(): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);

  // Remover um arquivo que não existe (só tinha foto do Google) não é erro.
  const { error: storageError } = await supabase.storage.from('avatars').remove([`${user.id}/${AVATAR_FILE}`]);
  if (storageError) return { ok: false };

  const { error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', user.id);
  if (error) return { ok: false };

  revalidatePath('/', 'layout');
  return { ok: true };
}

/**
 * Autoavaliação de um esporte (D-03, D-04). Habilidades com nota são gravadas (upsert);
 * as marcadas "Não sei" deste esporte são apagadas. Erros voltam como texto fixo,
 * sem redirect, para o formulário manter os valores que o usuário deixou.
 */
export async function saveSelfRatings(sport: string, _prev: RatingState, form: FormData): Promise<RatingState> {
  const supabase = await createClient();
  // Server Actions são endpoints POST públicos: autentica aqui dentro.
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: SESSION_EXPIRED };
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);
  if (!isSportKey(sport)) return { ok: false, error: ratingError(undefined, 'self') };

  // Só as habilidades ATIVAS deste esporte: o formulário de um esporte nunca apaga notas de outro,
  // e notas de habilidade desativada ficam guardadas.
  const { data: skills, error: skillsError } = await supabase
    .from('skills')
    .select('key')
    .eq('sport', sport)
    .eq('active', true);
  if (skillsError) return { ok: false, error: ratingError(skillsError.code, 'self') };
  // Goleiro/líbero só com a posição principal (regra do banco); o formulário só traz as que valem.
  const { data: myTeams, error: teamsError } = await supabase.from('teams').select('id').eq('sport', sport);
  if (teamsError) return { ok: false, error: ratingError(teamsError.code, 'self') };
  const { keys: fit, code: fitCode } = await selfFitting(supabase, user.id, (myTeams ?? []).map((t) => t.id));
  if (!fit) return { ok: false, error: ratingError(fitCode, 'self') };
  const keys = (skills ?? []).map((s) => s.key).filter((k): k is string => typeof k === 'string' && fit.has(k));
  if (keys.length === 0) return { ok: false, error: ratingError(undefined, 'self') };

  const parsed = parseRatings(form, keys);
  if (!parsed) return { ok: false, error: ratingError('23514', 'self') };

  // RLS "autoavaliação própria" (user_id = auth.uid()) e o check 40..99 são a barreira real.
  if (parsed.set.length > 0) {
    const rows = parsed.set.map((r) => ({ user_id: user.id, skill: r.skill, score: r.score }));
    const { error } = await supabase.from('self_ratings').upsert(rows, { onConflict: 'user_id,skill' });
    if (error) return { ok: false, error: ratingError(error.code, 'self') };
  }
  // Duas requisições, sem transação (WR-02): se o delete falhar depois do upsert, revalida o que foi
  // gravado e o texto diz exatamente o que faltou.
  let deleted = 0;
  if (parsed.clear.length > 0) {
    const { data, error } = await supabase
      .from('self_ratings')
      .delete()
      .eq('user_id', user.id)
      .in('skill', parsed.clear)
      .select('skill');
    if (error) {
      if (parsed.set.length === 0) return { ok: false, error: ratingError(error.code, 'self') };
      revalidatePath('/', 'layout');
      return { ok: false, error: PARTIAL_SAVE };
    }
    deleted = data?.length ?? 0;
  }

  // Nada gravado e nada apagado: não diz "salva" (igual ao fluxo dos colegas, IN-04).
  if (parsed.set.length === 0 && deleted === 0) return { ok: false, error: NOTHING_RATED };

  // A autoavaliação também aparece na ficha e em /avaliar.
  revalidatePath('/', 'layout');
  return { ok: true, cleared: parsed.set.length === 0 };
}

// Time do coração: vazio tira a escolha. O banco recusa clube que não existe (FK) e RLS limita ao próprio perfil.
export async function saveClub(form: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/perfil');
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);

  const raw = form.get('club');
  const club = raw === '' || raw === null ? null : isClubKey(raw) ? raw : undefined;
  if (club === undefined) redirect('/perfil?erro=time');

  const { error } = await supabase.from('profiles').update({ club_id: club }).eq('id', user.id);
  if (error) redirect('/perfil?erro=time');

  revalidatePath('/', 'layout');
  redirect('/perfil?ok=time');
}

/** Liga ou desliga a pausa de quem está machucado: jogo perdido na pausa não quebra a sequência. */
export async function setInjured(on: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/perfil');
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);

  const { error } = await supabase.rpc('set_injured', { p_on: on === true });
  if (error) redirect('/perfil?erro=pausa#conquistas');

  revalidatePath('/perfil');
  redirect(`/perfil?ok=${on ? 'pausa' : 'volta'}#conquistas`);
}

/** Manda um aviso de teste para este aparelho, só se ele está salvo na conta de quem chama (a RLS só mostra os próprios). */
export async function testPush(target: { endpoint: string; p256dh: string; auth: string }): Promise<number> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/perfil');
  if (await isBlockedNow(supabase)) redirect(BLOCKED_PATH);

  const { endpoint, p256dh, auth } = target ?? {};
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string' || !endpoint.startsWith('https://')) return -1;
  const { data } = await supabase.from('push_subscriptions').select('endpoint').eq('endpoint', endpoint).maybeSingle();
  if (!data) return -1;
  return sendTest({ endpoint, p256dh, auth });
}
