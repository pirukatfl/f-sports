// Sorteio público e avulso (sem conta, sem banco). Sem imports de runtime: carregado direto pelo Node nos testes.
import type { PitchShape } from './courts.ts';

/** `shape` = desenho do campinho; `lines` = linhas de linha do esporte (sem o goleiro), usadas quando batem com `perTeam`. */
export type QuickSport = { key: string; label: string; perTeam: number; goalkeeper: boolean; keeperLabel: string; shape: PitchShape; lines?: number[] };

/** Esportes da tela pública. `perTeam` é o padrão de jogadores por time e pode ser mudado na tela. */
export const QUICK_SPORTS: readonly QuickSport[] = [
  { key: 'futsal', label: 'Futsal', perTeam: 5, goalkeeper: true, keeperLabel: 'Goleiro', shape: 'quadra', lines: [1, 2, 1] },
  { key: 'society', label: 'Society', perTeam: 7, goalkeeper: true, keeperLabel: 'Goleiro', shape: 'society', lines: [2, 3, 1] },
  { key: 'campo', label: 'Futebol de campo', perTeam: 11, goalkeeper: true, keeperLabel: 'Goleiro', shape: 'campo', lines: [4, 4, 2] },
  { key: 'handebol', label: 'Handebol', perTeam: 7, goalkeeper: true, keeperLabel: 'Goleiro', shape: 'handebol', lines: [3, 3] },
  { key: 'volei', label: 'Vôlei', perTeam: 6, goalkeeper: false, keeperLabel: '', shape: 'volei', lines: [3, 3] },
  { key: 'basquete', label: 'Basquete', perTeam: 5, goalkeeper: false, keeperLabel: '', shape: 'basquete', lines: [2, 1, 2] },
  { key: 'futebol_areia', label: 'Futebol de areia', perTeam: 5, goalkeeper: true, keeperLabel: 'Goleiro', shape: 'futebol_areia', lines: [1, 2, 1] },
  { key: 'volei_areia', label: 'Vôlei de areia', perTeam: 2, goalkeeper: false, keeperLabel: '', shape: 'areia' },
  { key: 'futevolei', label: 'Futevôlei', perTeam: 2, goalkeeper: false, keeperLabel: '', shape: 'areia' },
  { key: 'outro', label: 'Outro esporte', perTeam: 4, goalkeeper: false, keeperLabel: '', shape: 'quadra' },
];

/** Linhas de linha para `perTeam` jogadores (goleiro à parte): a do esporte quando bate, senão uma divisão em linhas de até 4. */
export function quickLines(perTeam: number, goalkeeper: boolean, preferred?: readonly number[]): number[] {
  const field = perTeam - (goalkeeper ? 1 : 0);
  if (field < 1) return [1];
  if (preferred && preferred.reduce((a, b) => a + b, 0) === field) return [...preferred];
  const k = field <= 3 ? 1 : Math.min(5, Math.max(3, Math.ceil(field / 4)));
  const lines = Array.from({ length: k }, () => Math.floor(field / k));
  // O que sobra vai para as linhas do meio.
  let rest = field - lines.reduce((a, b) => a + b, 0);
  for (let i = 0; rest > 0; i++, rest--) lines[Math.floor(k / 2) + (i % 2 ? -Math.ceil(i / 2) : Math.ceil(i / 2))]++;
  return lines;
}

export const MIN_TEAMS = 2;
export const MAX_TEAMS = 8;
export const MAX_PER_TEAM = 15; // o mesmo teto de titulares do app
export const MAX_NAMES = 200;

export type QuickPlayer = { name: string; keeper: boolean };
/** `teams` = titulares de cada time; `benches` = as reservas de cada time (mesma ordem). */
export type QuickResult = { teams: QuickPlayer[][]; benches: QuickPlayer[][] };

// Marca de goleiro: * no começo ou no fim, ou (g) (gol) (goleiro) [g] no fim.
const TAIL = /\s*(\*+|[([](?:g|gk|gol|goleiro)[)\]])\s*$/i;
const HEAD = /^\s*\*+\s*/;
// Palavra solta GK, gol ou goleiro (com ou sem parênteses, em qualquer caixa e posição): "Ana GK", "gol Beto", "Davi - goleiro".
// Só palavra inteira: "Golias" e "Gabriel" não contam. Leva junto os parênteses e o traço em volta.
const WORD = /[\s\-–:/]*[(\[]?\s*(?<![\p{L}\p{N}_])(?:gk|gol|goleiro)(?![\p{L}\p{N}_])\s*[)\]]?[\s\-–:/]*/iu;
// Numeração e marcadores de lista colados do WhatsApp: "1. ", "2) ", "3 - ", "- ", "• ".
const LEAD = /^\s*(?:\d{1,3}\s*[.)\-–:]\s+|[-–•·▪●]\s+)/;

/** Nomes separados por linha, vírgula, ponto e vírgula ou numeração ("1. Ana 2. Beto"), em qualquer mistura. */
export function parseNames(text: string): QuickPlayer[] {
  const raw = text.replace(/\r/g, '');
  const parts = raw.split(/[\n,;]|\s(?=\d{1,3}[.)]\s)/);
  const out: QuickPlayer[] = [];
  for (const line of parts) {
    let t = line.replace(LEAD, '').trim();
    let keeper = false;
    if (HEAD.test(t)) {
      keeper = true;
      t = t.replace(HEAD, '');
    }
    if (TAIL.test(t)) {
      keeper = true;
      t = t.replace(TAIL, '');
    }
    if (WORD.test(t)) {
      keeper = true;
      t = t.replace(WORD, ' ');
    }
    t = t.replace(/\s+/g, ' ').trim();
    if (t) out.push({ name: t.slice(0, 40), keeper });
  }
  return out;
}

export type Rng = () => number;
function shuffle<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Texto de erro, ou null se dá para sortear. `reserves` = quantos da lista ficam de reserva (0 = nenhum de propósito). */
export function quickIssue(players: readonly QuickPlayer[], teams: number, reserves = 0): string | null {
  if (!Number.isInteger(teams) || teams < MIN_TEAMS || teams > MAX_TEAMS) return `Escolha de ${MIN_TEAMS} a ${MAX_TEAMS} times.`;
  if (!Number.isInteger(reserves) || reserves < 0) return 'Reservas: use 0 ou mais.';
  if (players.length > MAX_NAMES) return `A lista passa de ${MAX_NAMES} nomes.`;
  if (players.length < teams) return `Faltam nomes: para ${teams} times a lista precisa de pelo menos ${teams}.`;
  if (players.length - reserves < teams) return `Com ${reserves} ${reserves === 1 ? 'reserva' : 'reservas'} sobram poucos para jogar: cada time precisa de pelo menos 1 jogador.`;
  return null;
}

/**
 * Divide em `teams` times de até `perTeam` titulares e separa as reservas entre os times. Os goleiros se espalham
 * primeiro, um por time (só se o esporte tem goleiro); os titulares vão para o time com menos gente, então todos ficam
 * com tamanhos parecidos. Ficam de reserva `reserves` pessoas, mais quem passar de `teams * perTeam` titulares; cada
 * reserva vai para o banco do time que tem menos, então os bancos também ficam parecidos.
 */
export function quickDraw(players: readonly QuickPlayer[], teams: number, perTeam: number, goalkeeper: boolean, reserves: number, rng: Rng): QuickResult {
  const out: QuickPlayer[][] = Array.from({ length: teams }, () => []);
  const benches: QuickPlayer[][] = Array.from({ length: teams }, () => []);
  const starters = Math.min(players.length - Math.max(0, reserves), teams * perTeam);
  const pool = shuffle(players.map((p) => ({ ...p, keeper: goalkeeper && p.keeper })), rng);
  const keepers = pool.filter((p) => p.keeper);
  const rest = pool.filter((p) => !p.keeper);
  const order = shuffle(Array.from({ length: teams }, (_, i) => i), rng);
  // Um goleiro por time, enquanto houver vaga de titular; os que sobram voltam para o sorteio comum, sem a marca.
  const kept = keepers.slice(0, Math.min(teams, starters));
  kept.forEach((k, i) => out[order[i]].push(k));
  for (const k of keepers.slice(kept.length)) rest.push({ ...k, keeper: false });
  const least = (lists: QuickPlayer[][], cap: number) => {
    let t = -1;
    for (let i = 0; i < teams; i++) if (lists[i].length < cap && (t < 0 || lists[i].length < lists[t].length)) t = i;
    return t;
  };
  let left = starters - kept.length;
  for (const p of shuffle(rest, rng)) {
    if (left > 0) {
      out[least(out, perTeam)].push(p);
      left--;
    } else benches[least(benches, Infinity)].push(p);
  }
  // Goleiro primeiro em cada lista.
  for (const t of out) t.sort((a, b) => Number(b.keeper) - Number(a.keeper));
  return { teams: out, benches };
}

/** Endereço que vai no fim do texto compartilhado. */
export const QUICK_SITE = 'https://f-sports.app.br';

/** "*Time 1*\n🧤 Ana\nBeto\n..." para colar no WhatsApp; as reservas seguem os titulares na lista do time. */
export function quickShareText(result: QuickResult, sportLabel: string): string {
  const blocks = result.teams.map((t, i) =>
    [`*Time ${i + 1}*`, ...t.map((p) => (p.keeper ? `🧤 ${p.name}` : p.name)), ...result.benches[i].map((p) => p.name)].join('\n'),
  );
  return `Sorteio de ${sportLabel}\n\n${blocks.join('\n\n')}\n\nSorteio feito no ${QUICK_SITE}`;
}

/** Onde a última lista fica guardada, só no aparelho (D-03). */
export const SAVE_KEY = 'fs_sorteio';
/** O que se guarda da tela: os campos como estão digitados. O resultado do sorteio não é guardado. */
export type QuickSaved = { sport: string; perTeam: string; teams: string; reserves: string; text: string };
/** Folga para MAX_NAMES nomes com numeração e marcadores. */
const MAX_TEXT = 20000;

/** Lê o que está no aparelho; qualquer coisa fora do formato ou dos limites é ignorada (null). */
export function parseSaved(raw: string | null): QuickSaved | null {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? '');
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const int = (x: unknown, min: number, max: number) =>
    typeof x === 'string' && /^\d{1,3}$/.test(x) && Number(x) >= min && Number(x) <= max;
  if (!QUICK_SPORTS.some((s) => s.key === o.sport)) return null;
  if (!int(o.perTeam, 1, MAX_PER_TEAM) || !int(o.teams, MIN_TEAMS, MAX_TEAMS) || !int(o.reserves, 0, MAX_NAMES)) return null;
  if (typeof o.text !== 'string' || o.text.length > MAX_TEXT) return null;
  return { sport: o.sport as string, perTeam: o.perTeam as string, teams: o.teams as string, reserves: o.reserves as string, text: o.text };
}
