// Escritas da formação e do sorteio do time, iguais para o dono e para o admin (fase 04.1, D-07).
// Módulo comum de servidor, sem a diretiva de Server Actions: só actions que já autenticaram chamam estas funções.
// Quem pode gravar é decidido no banco (42501), e quem vai para o banco de reservas também.
import { DRAW_PRESENCE, DRAW_SAVED, DRAW_STALE, drawStale, leftText, parseMode, parsePicks, type DrawSaveResult } from './draw';
import { FORMATION_COPY, checkFormation, formationIssue } from './formation';
import { presenceStale } from './game';
import { readGame } from './game-write';
import type { createClient } from './supabase/server';
import {
  CONFIRM_SHRINK,
  formationMoved,
  formationReset,
  formationSaved,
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

/**
 * Troca o último sorteio do time. Modo, lista e formação da prévia vêm do navegador: aqui só o formato; vagas, elenco e
 * permissão são do banco. Uma prévia de outra formação é recusada aqui, sem ir ao banco, e de novo lá, com o time travado.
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
  const formation = team.formation ?? sport.formation;
  const goalkeeper = sport.has_goalkeeper;
  if (drawStale(drawn, formation, goalkeeper)) return fail(DRAW_STALE);

  // Prévia feita com a lista de presença de um jogo: confere se quem está confirmado, e no gol, continua o mesmo.
  // drawStale já garantiu que `drawn` é um objeto. Sem `game` (sorteio sem jogo) nada é lido.
  // Corrida que sobra, sem migration: isto e save_team_draw são duas chamadas, sem transação entre elas. Quem confirma
  // ou desiste nesta janela (milissegundos) passa. O custo é um sorteio salvo com a lista de um instante antes; o dono
  // vê a lista nova ao voltar à tela e pode sortear de novo. Fechar a janela pede passar a lista à função do banco.
  if ((drawn as { game?: unknown }).game != null) {
    const read = await readGame(db, team.id).catch(() => null);
    if (!read) return fail(teamError(undefined, who, 'sorteio'));
    const live = read.game?.phase === 'open' || read.game?.phase === 'started' ? read.game : null;
    if (presenceStale((drawn as { game?: unknown }).game, live && { id: live.game_id, list: read.list })) {
      return fail(DRAW_PRESENCE);
    }
  }

  const teamId = team.id;
  const { error } = await db.rpc('save_team_draw', {
    p_team: teamId,
    p_mode: m,
    p_picks: list,
    p_formation: formation,
    p_goalkeeper: goalkeeper,
  });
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
