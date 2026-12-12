// Escritas da formação e do tamanho do time, iguais para o dono e para o admin (fase 04.1, D-07).
// Módulo comum de servidor, sem a diretiva de Server Actions: só actions que já autenticaram chamam estas funções.
// Quem pode gravar é decidido no banco (42501), e quem vai para o banco de reservas também.
import { FORMATION_COPY, checkFormation, formationIssue } from './formation';
import type { createClient } from './supabase/server';
import { CONFIRM_SHRINK, formationReset, formationSaved, teamError, type TeamResult, type Who } from './team';

type Db = Awaited<ReturnType<typeof createClient>>;
/** O dono lê esta linha de `teams` (RLS); o admin, de admin_team(). */
export type TeamRow = { id: string; sport: string; formation: string | null };

const fail = (msg: string): TeamResult => ({ ok: false, msg });

async function readSport(db: Db, key: string) {
  const { data } = await db.from('sports').select('formation, has_goalkeeper').eq('key', key).maybeSingle();
  return data as { formation: string; has_goalkeeper: boolean } | null;
}

/** Campos: formation e, para mandar alguém para o banco, confirm = "1". */
export async function writeFormation(db: Db, team: TeamRow, form: FormData, who: Who): Promise<TeamResult> {
  const generic = teamError(undefined, who, 'time');
  const sport = await readSport(db, team.sport);
  if (!sport) return fail(generic);

  const typed = form.get('formation');
  const next = checkFormation(typed, sport.has_goalkeeper);
  if (!next) return fail(FORMATION_COPY.get(formationIssue(typed, sport.has_goalkeeper) ?? '') ?? generic);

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

  const formation = next.lines.join('-');
  const { error } = await db.rpc('set_team_formation', { p_team: team.id, p_formation: formation });
  if (error) return fail(teamError(error.code, who, 'time'));
  const reset = team.formation !== null && formation === sport.formation;
  return { ok: true, msg: reset ? formationReset(formation) : formationSaved(formation, next.starters) };
}
