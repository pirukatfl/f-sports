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
export type QuickResult = { teams: QuickPlayer[][]; bench: QuickPlayer[] };

// Marca de goleiro: * no começo ou no fim, ou (g) (gol) (goleiro) [g] no fim.
const TAIL = /\s*(\*+|[([](?:g|gk|gol|goleiro)[)\]])\s*$/i;
const HEAD = /^\s*\*+\s*/;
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

/** Texto de erro, ou null se dá para sortear. */
export function quickIssue(players: readonly QuickPlayer[], teams: number): string | null {
  if (!Number.isInteger(teams) || teams < MIN_TEAMS || teams > MAX_TEAMS) return `Escolha de ${MIN_TEAMS} a ${MAX_TEAMS} times.`;
  if (players.length > MAX_NAMES) return `A lista passa de ${MAX_NAMES} nomes.`;
  if (players.length < teams) return `Faltam nomes: para ${teams} times a lista precisa de pelo menos ${teams}.`;
  return null;
}

/**
 * Divide em `teams` times de até `perTeam`. Os goleiros se espalham primeiro, um por time (só se o esporte tem goleiro);
 * o resto vai para o time com menos gente, então todos ficam com tamanhos parecidos. Quem não cabe vai para as reservas.
 */
export function quickDraw(players: readonly QuickPlayer[], teams: number, perTeam: number, goalkeeper: boolean, rng: Rng): QuickResult {
  const out: QuickPlayer[][] = Array.from({ length: teams }, () => []);
  const pool = shuffle(players.map((p) => ({ ...p, keeper: goalkeeper && p.keeper })), rng);
  const keepers = pool.filter((p) => p.keeper);
  const rest = pool.filter((p) => !p.keeper);
  const order = shuffle(Array.from({ length: teams }, (_, i) => i), rng);
  const bench: QuickPlayer[] = [];
  // Um goleiro por time; os que sobram voltam para o sorteio comum, sem a marca.
  keepers.slice(0, teams).forEach((k, i) => out[order[i]].push(k));
  for (const k of keepers.slice(teams)) rest.push({ ...k, keeper: false });
  for (const p of shuffle(rest, rng)) {
    let t = -1;
    for (let i = 0; i < teams; i++) if (out[i].length < perTeam && (t < 0 || out[i].length < out[t].length)) t = i;
    if (t < 0) bench.push(p);
    else out[t].push(p);
  }
  // Goleiro primeiro em cada lista.
  for (const t of out) t.sort((a, b) => Number(b.keeper) - Number(a.keeper));
  return { teams: out, bench };
}

/** Endereço que vai no fim do texto compartilhado. */
export const QUICK_SITE = 'https://f-sports.app.br';

/** "Time 1:\n*Ana\nBeto\n\nReservas:\n..." para colar no WhatsApp. */
export function quickShareText(result: QuickResult, sportLabel: string): string {
  const blocks = result.teams.map((t, i) => [`*Time ${i + 1}*`, ...t.map((p) => (p.keeper ? `🧤 ${p.name}` : p.name))].join('\n'));
  if (result.bench.length) blocks.push(['*Reservas*', ...result.bench.map((p) => p.name)].join('\n'));
  return `Sorteio de ${sportLabel}\n\n${blocks.join('\n\n')}\n\nSorteio feito no ${QUICK_SITE}`;
}
