// Escritas da formação, do tamanho e do sorteio do time, iguais para o dono e para o admin (fase 04.1, D-07).
// Módulo comum de servidor, sem a diretiva de Server Actions: só actions que já autenticaram chamam estas funções.
// Quem pode gravar é decidido no banco (42501), e quem vai para o banco de reservas também.
import { DRAW_SAVED, DRAW_STALE, drawStale, leftText, parseMode, parsePicks, type DrawSaveResult } from './draw';
import { FORMATION_COPY, checkFormation, formationIssue } from './formation';
import type { createClient } from './supabase/server';
import {
  CONFIRM_SHRINK,
  RESERVES_ERROR,
  formationMoved,
  formationReset,
  formationSaved,
  maxPlayers,
  parseReserves,
  sizeSaved,
  teamError,
  type TeamResult,
  type Who,
} from './team';

type Db = Awaited<ReturnType<typeof createClient>>;
/** O dono lê esta linha de `teams` (RLS); o admin, de admin_team(). */
export type TeamRow = { id: string; sport: string; formation: string | null };

const fail = (msg: string): TeamResult => ({ ok: false, msg });

async function readSport(db: Db, key: string) {
  const { data } = await db.from('sports').select('formation, has_goalkeeper').eq('key', key).maybeSingle();
  return data as { formation: string; has_goalkeeper: boolean } | null;
}

/** Campos: formation, base (a formação que a tela mostrava) e, para mandar alguém para o banco, confirm = "1". */
export async function writeFormation(db: Db, team: TeamRow, form: FormData, who: Who): Promise<TeamResult> {
  const generic = teamError(undefined, who, 'time');
  const sport = await readSport(db, team.sport);
  if (!sport) return fail(generic);

  const typed = form.get('formation');
  const next = checkFormation(typed, sport.has_goalkeeper);
  if (!next) return fail(FORMATION_COPY.get(formationIssue(typed, sport.has_goalkeeper) ?? '') ?? generic);
  const formation = next.lines.join('-');

  // Dono e admin mexem no mesmo time: uma tela aberta antes da mudança do outro não a desfaz sem avisar.
  const base = form.get('base');
  const now = team.formation ?? sport.formation;
  if (base !== null && base !== now && formation !== now) return { ok: false, msg: formationMoved(now), moved: true };

  if (form.get('confirm') !== '1') {
    // Só decide se precisa perguntar; quem tira os jogadores das vagas que somem é o banco (team_slots).
    const { data: benched, error } = await db
      .from('team_members')
      .select('user_id')
      .eq('team_id', team.id)
      .gt('slot', next.starters)
      .limit(1);
    if (error) return fail(generic);
    if (benched.length > 0) return fail(CONFIRM_SHRINK);
  }

  const { error } = await db.rpc('set_team_formation', { p_team: team.id, p_formation: formation });
  if (error) return fail(teamError(error.code, who, 'time'));
  const reset = team.formation !== null && formation === sport.formation;
  return { ok: true, msg: reset ? formationReset(formation) : formationSaved(formation, next.starters) };
}

/** Campos: limit = "on" e reserves. Sem limit, o time aceita qualquer número de pessoas. Ninguém sai por causa do limite. */
export async function writeReserves(db: Db, team: TeamRow, form: FormData, who: Who): Promise<TeamResult> {
  const reserves = form.get('limit') === 'on' ? parseReserves(form.get('reserves')) : null;
  if (reserves === undefined) return fail(RESERVES_ERROR);

  // Total só para a mensagem: o banco guarda as reservas, e o limite acompanha a formação.
  let max: number | null = null;
  if (reserves !== null) {
    const sport = await readSport(db, team.sport);
    const now = sport && checkFormation(team.formation ?? sport.formation, sport.has_goalkeeper);
    if (!now) return fail(teamError(undefined, who, 'time'));
    max = maxPlayers(now.starters, reserves);
  }

  const { error } = await db.rpc('set_team_reserves', { p_team: team.id, p_reserves: reserves });
  if (error) return fail(teamError(error.code, who, 'time'));
  return { ok: true, msg: sizeSaved(max) };
}

/**
 * Troca o último sorteio do time. Modo, lista e formação da prévia vêm do navegador: aqui só o formato; vagas, elenco e
 * permissão são do banco. O banco grava a formação do time naquele instante, então uma prévia de outra formação é recusada.
 */
export async function writeDraw(
  db: Db,
  team: TeamRow,
  mode: unknown,
  picks: unknown,
  drawn: unknown,
  who: Who,
): Promise<DrawSaveResult> {
  const m = parseMode(mode);
  const list = parsePicks(picks);
  if (!m || !list) return fail(teamError(undefined, who, 'sorteio'));
  const sport = await readSport(db, team.sport);
  if (!sport) return fail(teamError(undefined, who, 'sorteio'));
  if (drawStale(drawn, team.formation ?? sport.formation, sport.has_goalkeeper)) return fail(DRAW_STALE);

  const teamId = team.id;
  const { error } = await db.rpc('save_team_draw', { p_team: teamId, p_mode: m, p_picks: list });
  if (error?.code === '23503') {
    // Alguém saiu entre a prévia e o salvamento. O servidor não vê mais o nome: devolve os ids e o painel põe o nome.
    const { data: members } = await db.from('team_members').select('user_id').eq('team_id', teamId);
    const now = new Set((members ?? []).map((x) => x.user_id as string));
    const left = members ? list.map((p) => p.user_id).filter((id) => !now.has(id)) : [];
    if (left.length > 0) return { ok: false, msg: leftText('Alguém'), left };
  }
  if (error) return fail(teamError(error.code, who, 'sorteio'));
  return { ok: true, msg: DRAW_SAVED };
}
