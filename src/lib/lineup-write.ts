// Escritas do elenco do time (escalação, posições, número, remoção), iguais para o dono e para o admin (fase 04.3, D-08).
// Módulo comum de servidor, sem a diretiva de Server Actions: só actions que já autenticaram chamam estas funções, e
// quem atualiza a página depois é a action. Quem pode gravar é decidido no banco (RLS e 42501), nunca aqui.
import {
  isUuid,
  LINEUP_TWO_BENCH,
  lineupError,
  managerError,
  numberTaken,
  parseNumber,
  parsePositions,
  parseSlot,
  positionsError,
  type LineupResult,
} from './lineup';
import type { createClient } from './supabase/server';
import type { Who } from './team';

type Db = Awaited<ReturnType<typeof createClient>>;

const fail = (error: string, gone?: true): LineupResult => (gone ? { ok: false, error, gone } : { ok: false, error });

/**
 * Nenhuma linha mudou. Para o dono quer dizer "não é o dono" (a RLS filtrou; 42501, como sempre foi). O admin passa pela
 * RLS dele, então para ele quer dizer que a pessoa saiu do time enquanto a tela estava aberta (P0002, com `gone`).
 */
function noRows(who: Who): LineupResult {
  return who === 'admin' ? fail(lineupError('P0002', who), true) : fail(lineupError('42501', who));
}

/**
 * Manda o jogador para uma vaga (1..titulares do esporte do time) ou para o banco (null), no Time A (`side` 1) ou no B (2).
 * Troca com o ocupante numa única chamada ao banco. O formato é checado aqui; a vaga real é do banco (set_lineup_slot
 * responde 22023 se ela não existe).
 */
export async function writeSlot(
  db: Db,
  teamId: string,
  userId: string,
  slot: unknown,
  side: unknown,
  who: Who,
): Promise<LineupResult> {
  const s = parseSlot(slot);
  if (!isUuid(teamId) || !isUuid(userId) || s === undefined) return fail(lineupError(undefined, who));

  // Argumentos nomeados iguais aos parâmetros do SQL. Quem pode é checado dentro da função (RLS/42501).
  const { error } = await db.rpc('set_lineup_slot', { p_team: teamId, p_user: userId, p_slot: s, p_side: side === 2 ? 2 : 1 });
  if (error) {
    if (error.code === 'P0002') return fail(lineupError(error.code, who), true);
    // 23503 aqui é a FK da vaga (team_members_team_slot_fkey): os titulares diminuíram entre a checagem e o
    // UPDATE (IN-02). As posições gravadas por set_lineup_slot vêm de sport_slots, que já tem FK para positions.
    // A vaga sumiu (a formação do time ou do esporte diminuiu): a action atualiza a página com as vagas de agora.
    if (error.code === '22023' || error.code === '23503') return fail(lineupError('22023', who));
    return fail(lineupError(error.code, who));
  }
  return { ok: true };
}

/**
 * Define a posição principal e as outras ("também joga") do jogador, de uma vez (set_member_positions). Quem pode é
 * decidido no banco: o próprio jogador, o dono, os administradores do time e o admin (42501 nos outros casos). Sigla fora
 * do esporte ou desativada (quem já a tinha continua com ela) volta 23503; a action atualiza a página.
 */
export async function writePositions(
  db: Db,
  teamId: string,
  userId: string,
  main: unknown,
  extra: unknown,
  who: Who,
): Promise<LineupResult> {
  const parsed = parsePositions(main, extra);
  if (!isUuid(teamId) || !isUuid(userId) || parsed === null) return fail(positionsError(undefined, who));
  const { error } = await db.rpc('set_member_positions', {
    p_team: teamId,
    p_user: userId,
    p_main: parsed.main,
    p_extra: parsed.extra,
  });
  if (error) return fail(positionsError(error.code, who), error.code === 'P0002' ? true : undefined);
  return { ok: true };
}

/** Define (1..99) ou tira (vazio) o número. Sem checagem prévia: só a unique (team_id, number) é livre de corrida. */
export async function writeNumber(db: Db, teamId: string, userId: string, raw: unknown, who: Who): Promise<LineupResult> {
  if (!isUuid(teamId) || !isUuid(userId)) return fail(lineupError(undefined, who));
  const n = parseNumber(raw);
  if (n === undefined) return fail(lineupError('23514', who));

  const { data, error } = await db
    .from('team_members')
    .update({ number: n })
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .select('user_id');
  if (error) {
    if (error.code === '23505' && n !== null) {
      // Número repetido (team_members_team_number_key): só agora consulta quem o tem, para dizer o nome.
      const { data: other } = await db
        .from('team_members')
        .select('profiles!team_members_user_id_fkey(name)')
        .eq('team_id', teamId)
        .eq('number', n)
        .neq('user_id', userId)
        .maybeSingle();
      const prof = (Array.isArray(other?.profiles) ? other.profiles[0] : other?.profiles) as { name: string } | null | undefined;
      return fail(numberTaken(prof?.name ?? 'outro jogador'));
    }
    return fail(lineupError(error.code, who));
  }
  if (!data || data.length === 0) return noRows(who);
  return { ok: true };
}

/**
 * Tira um jogador do time. O filtro de role nunca apaga a linha do dono (a policy também não deixa). As notas do
 * jogador neste time saem junto (cascade). "Sem erro" com 0 linhas não é sucesso. Quem impede o dono de remover a si
 * mesmo é a action do dono: o admin que joga pode sair de um time.
 */
export async function writeRemoval(db: Db, teamId: string, userId: string): Promise<{ ok: boolean }> {
  if (!isUuid(teamId) || !isUuid(userId)) return { ok: false };
  const { data, error } = await db
    .from('team_members')
    .delete()
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .neq('role', 'owner')
    .select('user_id');
  return { ok: !error && Boolean(data?.length) };
}

/**
 * Guarda no time o modo 1 time / 2 times do campinho (teams.lineup_two, via set_lineup_two; dono ou admin). O banco
 * recusa voltar para 1 time com gente no Time B (23514).
 */
export async function writeLineupTwo(db: Db, teamId: string, two: unknown, who: Who): Promise<LineupResult> {
  if (!isUuid(teamId) || typeof two !== 'boolean') return fail(lineupError(undefined, who));
  const { error } = await db.rpc('set_lineup_two', { p_team: teamId, p_two: two });
  if (error) return fail(error.code === '23514' ? LINEUP_TWO_BENCH : lineupError(error.code, who));
  return { ok: true };
}

/**
 * Marca (`on` true) ou desmarca um jogador como administrador do time (D-14, set_team_manager). Só o dono do time e o
 * admin passam, decidido no banco (42501); PT409 = a pessoa virou dona, P0002 = o time ou a pessoa saiu.
 */
export async function writeManager(db: Db, teamId: string, userId: string, on: unknown, who: Who): Promise<LineupResult> {
  if (!isUuid(teamId) || !isUuid(userId) || typeof on !== 'boolean') return fail(lineupError(undefined, who));
  const { error } = await db.rpc('set_team_manager', { p_team: teamId, p_user: userId, p_manager: on });
  if (error) return fail(managerError(error.code, who), error.code === 'P0002' ? true : undefined);
  return { ok: true };
}
