// Regras puras da escalação (fases 2 e 4). Só import de tipo: este módulo é carregado direto pelo Node nos testes.
// Vagas, sugestões e posições vêm do esporte do time (SportConfig); aqui não há lista fixa de nenhum esporte.
import type { Who } from './team';
import type { Player, Position } from './types';

/** Resultado da Server Action moveToSlot. `gone` = o jogador saiu do time enquanto estava selecionado. */
export type LineupResult = { ok: true } | { ok: false; error: string; gone?: boolean };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

const SIGLA = /^[A-Z]{2,4}$/; // mesma regra de positions_key_check

/** Sigla no formato certo ou null. Só o formato: o banco decide se ela existe no esporte do time (FK, 23503). */
export function parsePosition(v: unknown): Position | null {
  return typeof v === 'string' && SIGLA.test(v) ? v : null;
}

/**
 * As outras posições ("também joga") de um jogador, na ordem do esporte; a principal e repetidas saem. `order` = as siglas
 * do esporte em ordem; sigla fora dela (desativada) vai para o fim, em ordem alfabética.
 */
export function extraPositions(rows: readonly string[], main: string | null, order: readonly string[]): string[] {
  const rank = (k: string) => {
    const i = order.indexOf(k);
    return i < 0 ? order.length : i;
  };
  return [...new Set(rows)].filter((k) => k !== main).sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

/** "Também joga ALA e GOL." ou null sem outras posições. */
export function alsoPlays(extra: readonly string[] | undefined): string | null {
  if (!extra || extra.length === 0) return null;
  const list = extra.length === 1 ? extra[0] : `${extra.slice(0, -1).join(', ')} e ${extra[extra.length - 1]}`;
  return `Também joga ${list}.`;
}

/**
 * Siglas que podem ser escolhidas e mandadas para set_member_positions: principal no formato certo e as outras sem ela
 * nem repetidas. null = formato errado. O banco confere se elas são do esporte e estão ativas (23503).
 */
export function parsePositions(main: unknown, extra: unknown): { main: Position; extra: Position[] } | null {
  const m = parsePosition(main);
  if (m === null || !Array.isArray(extra) || extra.length > 15) return null;
  const out: Position[] = [];
  for (const e of extra as unknown[]) {
    const k = parsePosition(e);
    if (k === null) return null;
    if (k !== m && !out.includes(k)) out.push(k);
  }
  return { main: m, extra: out };
}

/** Texto de sucesso de salvar as posições: a principal primeiro. */
export function positionsDone(main: string, extra: readonly string[]): string {
  return extra.length ? `Posições salvas: ${[main, ...extra].join(', ')}.` : `Posição salva: ${main}.`;
}

/** Número da camisa digitado: null = vazio (tira o número); 1..99; undefined = inválido. Só dígitos ASCII. */
export function parseNumber(v: unknown): number | null | undefined {
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  if (t === '') return null;
  if (!/^[0-9]{1,2}$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= 99 ? n : undefined;
}

/** Erro de número repetido no time (D-05). */
export function numberTaken(name: string): string {
  return `Número já usado por ${name}. Escolha outro.`;
}

/** null = banco; 1..15 = titular; undefined = inválido. Mesmo teto de sports_starters_check; o banco decide a vaga real (22023). */
export function parseSlot(v: unknown): number | null | undefined {
  if (v === null) return null;
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 15) return v;
  return undefined;
}

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada. Onde o texto depende de quem usa,
// a chave é código:quem (como em team.ts); a busca tenta essa primeiro.
const ERRORS = new Map<string, string>([
  ['42501:dono', 'Só o dono e os administradores do time podem mudar a escalação.'],
  ['42501:admin', 'Só o admin pode mudar este time.'],
  ['P0002', 'Esse jogador não está mais no time. A lista foi atualizada.'],
  ['23514', 'O número vai de 1 a 99.'],
  ['22023', 'Essa vaga não existe mais. A lista foi atualizada.'],
  ['23503', 'Essa posição não existe neste esporte. A lista foi atualizada.'],
]);

/** Texto fixo em pt-BR para um código SQLSTATE; nunca devolve texto do banco. */
export function lineupError(code: string | undefined, who: Who = 'dono'): string {
  if (code === undefined) return GENERIC;
  return ERRORS.get(`${code}:${who}`) ?? ERRORS.get(code) ?? GENERIC;
}

/** Texto fixo em pt-BR para o erro de set_member_positions; nunca devolve texto do banco. */
export function positionsError(code: string | undefined, who: Who = 'dono'): string {
  if (code === '42501' && who === 'dono') return 'Só o próprio jogador, o dono e os administradores do time mudam as posições.';
  if (code === '22023') return 'Escolha a posição principal.';
  return lineupError(code, who);
}

// Erros de set_team_manager (D-14). Chave código:quem, como acima; P0002 e PT409 valem para os dois.
const MANAGER_ERRORS = new Map<string, string>([
  ['42501:dono', 'Só o dono pode escolher os administradores do time.'],
  ['42501:admin', 'Só o admin pode mudar este time.'],
  ['P0002', 'Esse jogador não está mais no time. A lista foi atualizada.'],
  ['PT409', 'O dono do time mudou. A lista foi atualizada.'],
]);

/** Texto fixo em pt-BR para o erro de marcar ou desmarcar um administrador do time; nunca devolve texto do banco. */
export function managerError(code: string | undefined, who: Who = 'dono'): string {
  if (code === undefined) return GENERIC;
  return MANAGER_ERRORS.get(`${code}:${who}`) ?? MANAGER_ERRORS.get(code) ?? GENERIC;
}

/** Texto de sucesso da caixa "Administrador do time" (nome inteiro, como a ajuda dela). */
export function managerDone(name: string, on: boolean): string {
  return on ? `${name} agora administra o time.` : `${name} não administra mais o time.`;
}

type Target = { user_id: string; role: string };

/**
 * "Remover do time" aparece? Nunca para o dono nem para a própria linha. Quem escolhe administradores (dono do time ou
 * admin, `chooses`) remove qualquer um dos outros; quem só administra remove só jogador comum (a policy do banco também).
 */
export function canRemove(target: Target, meId: string | undefined, chooses: boolean): boolean {
  if (target.role === 'owner' || target.user_id === meId) return false;
  return chooses || target.role !== 'manager';
}

/** Frase no lugar do botão quando quem administra seleciona outro administrador; null nos demais casos. */
export function removeNote(target: Target, meId: string | undefined, chooses: boolean): string | null {
  return !chooses && target.role === 'manager' && target.user_id !== meId ? 'Só o dono remove um administrador do time.' : null;
}

/** Recusa de voltar para 1 time com gente no Time B (set_lineup_two, 23514). */
export const LINEUP_TWO_BENCH = 'Mande o Time B para o banco antes de voltar para 1 time.';

/** Pergunta de "Remover do time", igual para o dono e para o admin: diz tudo o que sai junto com o jogador. */
export function removeQuestion(name: string): string {
  return `Remover ${name} do time? ${firstName(name)} sai do elenco e do campinho. As notas dadas e recebidas neste time, a presença no jogo e o lugar no último sorteio também são apagados.`;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

/** Contagem de reservas, sem contar o jogador selecionado. */
export function benchLabel(players: Player[], selectedId: string): string {
  const n = players.filter((p) => p.slot == null && p.user_id !== selectedId).length;
  return n === 0 ? 'vazio' : n === 1 ? '1 reserva' : `${n} reservas`;
}

/** Texto de sucesso, calculado do estado ANTES da jogada, com a mesma regra de set_lineup_slot (D-03). */
export function describeMove(players: Player[], userId: string, slot: number | null): string {
  const mover = players.find((p) => p.user_id === userId);
  const first = firstName(mover?.name ?? '');
  if (slot === null) return `${first} foi para o banco.`;
  const occupant = players.find((p) => p.slot === slot && p.user_id !== userId);
  if (!occupant) return `${first} no slot ${slot}.`;
  const firstQ = firstName(occupant.name);
  const old = mover?.slot ?? null;
  return old === null
    ? `Troca feita: ${first} no slot ${slot}, ${firstQ} no banco.`
    : `Troca feita: ${first} no slot ${slot}, ${firstQ} no slot ${old}.`;
}

/** Linha "Agora" do painel (UI-SPEC §6). */
export function nowLine(p: Player): string {
  const where = p.slot ? `slot ${p.slot}` : 'banco';
  return `Agora: ${where} · ${p.position ?? 'sem posição'} · ${p.number != null ? `nº ${p.number}` : 'sem número'}`;
}

/** Nome acessível de um slot do campinho. `role` = sigla sugerida da vaga; sem sugestão a posição some do texto. */
export function spotLabel(slot: number, role: string | null, occupant: Player | undefined, selected: Player | undefined): string {
  const r = role ? `, ${role}` : '';
  if (!selected) {
    if (!occupant) return `Slot ${slot}${r}: vago.`;
    const num = occupant.number != null ? `, número ${occupant.number}` : '';
    const mvp = occupant.crown ? ', MVP da partida' : '';
    return `Slot ${slot}${r}: ${occupant.name}${num}${mvp}. Selecionar.`;
  }
  if (!occupant) return `Mandar ${selected.name} para o slot ${slot}${r} (vago).`;
  if (occupant.user_id === selected.user_id) return `Slot ${slot}${r}: ${occupant.name}, selecionado.`;
  return `Mandar ${selected.name} para o slot ${slot}${r}. Troca com ${occupant.name}.`;
}

/** Nome acessível de um botão de destino do painel (null = banco). `role` = sigla sugerida da vaga ou null. */
export function destLabel(players: Player[], selected: Player, slot: number | null, role: string | null): string {
  const first = firstName(selected.name);
  const where = slot === null ? 'Banco' : role ? `Slot ${slot}, ${role}` : `Slot ${slot}`;
  if ((selected.slot ?? null) === slot) return `${where}, onde ${first} está.`;
  if (slot === null) return `Banco, ${benchLabel(players, selected.user_id)}.`;
  const occupant = players.find((p) => p.slot === slot);
  return occupant ? `${where}, ocupado por ${firstName(occupant.name)}. Troca de lugar.` : `${where}, vago.`;
}

/** Dica sob o campinho para o dono ou para o admin (UI-SPEC §7). */
export function ownerHint(players: Player[], selected: Player | undefined, who: Who = 'dono'): string {
  if (selected) return `Escolha o destino de ${firstName(selected.name)}: um slot do campinho ou o banco.`;
  if (players.length <= 1) {
    if (who === 'dono') return 'Só você no elenco por enquanto. Chame a pelada com o link de convite.';
    return players.length === 1
      ? `Só ${players[0].name} no elenco. O time cresce pelos links de convite.`
      : 'Elenco vazio. O time cresce pelos links de convite.';
  }
  if (!players.some((p) => p.slot)) return 'Nenhum titular ainda. Escolha um jogador e mande para um slot.';
  return 'Arraste um jogador para uma vaga, ou toque nele para escalar.';
}

// ───────── A vaga do gol ─────────

/** A vaga 1 de cada lado é o gol; dentro da tela o Time B é vaga + 100 (lib/sides). */
const isGoal = (slot: number | null) => slot === 1 || slot === 101;

type Keeper = { user_id: string; name: string; position: string | null; extra?: readonly string[]; slot: number | null };

/**
 * Jogada que põe no gol quem não é goleiro, havendo goleiro disponível fora do gol: devolve o aviso; senão, null.
 * Goleiro = quem tem a posição de goleiro do esporte, como principal ou entre as outras, ou, com jogo aberto, quem
 * confirmou no gol (quem confirmou na linha não conta). Com
 * jogo, só quem tem vaga confirmada está disponível. `before` e `after` = o elenco antes e depois da jogada.
 */
export function goalBlock(
  before: readonly Keeper[],
  after: readonly Keeper[],
  gkKey: string | null,
  list: readonly { user_id: string; answer: string; wait: number | null }[] | null,
): string | null {
  const answers = new Map((list ?? []).map((p) => [p.user_id, p]));
  const keeps = (p: Keeper) => {
    const a = answers.get(p.user_id);
    const has = gkKey !== null && (p.position === gkKey || (p.extra ?? []).includes(gkKey));
    return a?.answer === 'goal' || (has && a?.answer !== 'line');
  };
  const available = (p: Keeper) => {
    if (!keeps(p)) return false;
    if (list === null) return true;
    const a = answers.get(p.user_id);
    return a !== undefined && a.answer !== 'out' && a.wait === 0;
  };
  const was = new Map(before.map((p) => [p.user_id, p.slot]));
  const intruder = after.find((p) => isGoal(p.slot) && was.get(p.user_id) !== p.slot && !keeps(p));
  if (!intruder) return null;
  const free = after.find((p) => !isGoal(p.slot) && available(p));
  return free ? `A vaga do gol é do goleiro. ${firstName(free.name)} está disponível para o gol.` : null;
}

