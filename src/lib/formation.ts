// Regras puras da formação (fase 4). Sem imports de runtime: carregado direto pelo Node nos testes.
import { shapeOf } from './courts.ts';
import type { SportConfig } from './types';

export const MAX_STARTERS = 15;
const FORMATION = /^[1-6](-[1-6]){0,4}$/; // mesma regra de sports_formation_check

/** Linhas de linha (sem o goleiro) ou null. */
export function parseFormation(v: unknown): number[] | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return FORMATION.test(t) ? t.split('-').map(Number) : null;
}

/** Titulares = soma das linhas + 1 com goleiro (mesma conta da coluna gerada sports.starters). */
export function startersOf(lines: readonly number[], goalkeeper: boolean): number {
  return lines.reduce((a, b) => a + b, 0) + (goalkeeper ? 1 : 0);
}

export function checkFormation(v: unknown, goalkeeper: boolean): { lines: number[]; starters: number } | null {
  const lines = parseFormation(v);
  if (!lines) return null;
  const starters = startersOf(lines, goalkeeper);
  return starters >= 1 && starters <= MAX_STARTERS ? { lines, starters } : null;
}

/** Formações comuns oferecidas na lista, só jogadores de linha. O que não está aqui entra por "Outra (digitar)". */
const COMMON = [
  '1',
  '1-1 2',
  '1-2 2-1 1-1-1 3',
  '1-2-1 2-2 3-1 1-3 2-1-1 1-1-2',
  '2-2-1 2-1-2 1-3-1 3-2 2-3 1-2-2 3-1-1',
  '3-3 2-3-1 3-2-1 2-2-2 3-1-2 1-3-2',
  '3-3-1 2-3-2 3-2-2 2-4-1 4-2-1 3-1-2-1',
  '3-3-2 3-4-1 4-3-1 3-2-3 2-4-2 4-2-2',
  '4-3-2 3-4-2 4-4-1 3-3-3 4-2-3 5-3-1',
  '4-4-2 4-3-3 4-2-3-1 3-5-2 4-5-1 5-3-2 3-4-3 5-4-1 4-1-4-1 4-3-2-1 4-3-1-2',
  '4-4-3 5-4-2 4-3-4',
  '4-4-4 5-4-3 6-6',
  '5-5-3 5-4-4 4-5-4',
  '5-5-4 5-4-5 4-5-5',
  '5-5-5 6-5-4',
].flatMap((g) => g.split(' '));

/**
 * Formações da lista por total de titulares, do menor para o maior, até MAX_STARTERS. `extra` (a atual, a do
 * esporte) entra no grupo dela quando não é das comuns; texto inválido é ignorado.
 */
export function formationGroups(
  goalkeeper: boolean,
  extra: readonly (string | undefined)[] = [],
): { starters: number; formations: string[] }[] {
  const groups = new Map<number, string[]>();
  for (const v of new Set([...COMMON, ...extra])) {
    const f = checkFormation(v, goalkeeper);
    if (!f) continue;
    const text = f.lines.join('-');
    const list = groups.get(f.starters) ?? [];
    if (!list.includes(text)) groups.set(f.starters, [...list, text]);
  }
  return [...groups].sort(([a], [b]) => a - b).map(([starters, formations]) => ({ starters, formations }));
}

export type FormationIssue = 'vazia' | 'caracteres' | 'linha' | 'linhas' | 'titulares';

/** Primeiro problema da formação digitada, na ordem da UI-SPEC; null = válida (o mesmo que checkFormation !== null). */
export function formationIssue(v: unknown, goalkeeper: boolean): FormationIssue | null {
  if (typeof v !== 'string') return 'vazia';
  const t = v.trim();
  if (t === '') return 'vazia';
  if (!/^[0-9]+(-[0-9]+)*$/.test(t)) return 'caracteres';
  const parts = t.split('-');
  if (parts.some((p) => !/^[1-6]$/.test(p))) return 'linha';
  if (parts.length > 5) return 'linhas';
  if (startersOf(parts.map(Number), goalkeeper) > MAX_STARTERS) return 'titulares';
  return null;
}

// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
export const FORMATION_COPY: ReadonlyMap<string, string> = new Map<string, string>([
  ['vazia', 'Escolha ou digite a formação, ex.: 1-2-1.'],
  ['caracteres', 'Use só números separados por hífen, ex.: 4-4-2.'],
  ['linha', 'Cada linha vai de 1 a 6 jogadores.'],
  ['linhas', 'Use no máximo 5 linhas.'],
  ['titulares', 'A formação passa de 15 titulares.'],
]);

/** Colunas do campinho: o goleiro é uma coluna de 1 à esquerda. */
export function columnsOf(lines: readonly number[], goalkeeper: boolean): number[] {
  return goalkeeper ? [1, ...lines] : [...lines];
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/** (x%, y%) de cada vaga; índice 0 = vaga 1. Coluna a coluna da esquerda para a direita, de cima para baixo. */
export function formationSpots(lines: readonly number[], goalkeeper: boolean): [number, number][] {
  const cols = columnsOf(lines, goalkeeper);
  const k = cols.length;
  const out: [number, number][] = [];
  cols.forEach((n, i) => {
    const x = k === 1 ? 39 : 8 + (i * 62) / (k - 1);
    const step = n === 1 ? 0 : Math.min(56, 78 / (n - 1)); // 56, não 28: ver RESEARCH Pitfall 9
    for (let j = 0; j < n; j++) out.push([r1(x), r1(n === 1 ? 50 : 50 + (j - (n - 1) / 2) * step)]);
  });
  return out;
}

/** (x%, y%) das vagas no campinho de dois times: A de 8% a 42%, atacando para a direita; B espelhado. */
export function duoSpots(lines: readonly number[], goalkeeper: boolean, side: 'a' | 'b'): [number, number][] {
  return formationSpots(lines, goalkeeper).map(([x, y]) => {
    const a = r1(8 + ((x - 8) * 34) / 62);
    return [side === 'a' ? a : r1(100 - a), y];
  });
}

/** Campinho denso (UI-SPEC): 5+ colunas ou alguma coluna com 4+. */
export function isDense(lines: readonly number[], goalkeeper: boolean): boolean {
  const cols = columnsOf(lines, goalkeeper);
  return cols.length >= 5 || cols.some((n) => n >= 4);
}

/** Maior coluna do campinho (valor de --depth). */
export function depthOf(lines: readonly number[], goalkeeper: boolean): number {
  return Math.max(...columnsOf(lines, goalkeeper));
}

/** "goleiro + 1-2-1" ou "3-3". */
export function formationText(lines: readonly number[], goalkeeper: boolean): string {
  return goalkeeper ? `goleiro + ${lines.join('-')}` : lines.join('-');
}

/** Contagem ao vivo (UI-SPEC): "5 titulares (goleiro + 1-2-1)", "1 titular (1)" ou "-- titulares". */
export function countLabel(lines: readonly number[] | null, goalkeeper: boolean): string {
  if (!lines) return '-- titulares';
  const t = startersOf(lines, goalkeeper);
  return `${t} ${t === 1 ? 'titular' : 'titulares'} (${formationText(lines, goalkeeper)})`;
}

function spoken(lines: readonly number[], goalkeeper: boolean): string {
  return goalkeeper ? `goleiro e ${lines.join('-')}` : lines.join('-');
}

/** aria-label do campinho só leitura. */
export function pitchLabel(lines: readonly number[], goalkeeper: boolean): string {
  return `Campinho com os titulares, formação ${spoken(lines, goalkeeper)}`;
}

/** aria-label da prévia do admin. */
export function previewLabel(lines: readonly number[], goalkeeper: boolean): string {
  const t = startersOf(lines, goalkeeper);
  return `Prévia do campinho: ${t} ${t === 1 ? 'titular' : 'titulares'}, ${spoken(lines, goalkeeper)}`;
}

/** aria-label da prévia da formação do time, no campinho do dono ou no /admin. */
export function teamPreviewLabel(lines: readonly number[], goalkeeper: boolean, who: 'dono' | 'admin'): string {
  const t = startersOf(lines, goalkeeper);
  const what = who === 'dono' ? 'Prévia da formação' : 'Prévia do campinho do time';
  return `${what}: ${t} ${t === 1 ? 'titular' : 'titulares'}, ${spoken(lines, goalkeeper)}`;
}

type SportRow = { key: string; label: string; formation: string; has_goalkeeper: boolean; shape: string; starters: number };
type PositionRow = { key: string; label: string; sort: number; active: boolean };
type SlotRow = { slot: number; position: string | null };

/**
 * SportConfig serializável a partir das linhas do banco. Posições: só as ativas, na ordem recebida.
 * Sugestão por vaga só quando aponta para uma posição ativa (mesma regra de set_lineup_slot; RESEARCH Pitfall 6).
 * null quando a formação é inválida. Um desenho que o app não conhece vira a quadra (shapeOf), não derruba a página.
 */
export function sportConfig(row: SportRow, positions: readonly PositionRow[], slots: readonly SlotRow[]): SportConfig | null {
  const lines = parseFormation(row.formation);
  if (!lines) return null;
  const active = positions.filter((p) => p.active).map((p) => ({ key: p.key, label: p.label }));
  const activeKeys = new Set(active.map((p) => p.key));
  const bySlot = new Map(slots.map((s) => [s.slot, s.position]));
  const list = Array.from({ length: row.starters }, (_, i) => i + 1);
  const suggest: Record<number, string | null> = {};
  for (const n of list) {
    const pos = bySlot.get(n) ?? null;
    suggest[n] = pos !== null && activeKeys.has(pos) ? pos : null;
  }
  return {
    key: row.key,
    label: row.label,
    formation: lines.join('-'),
    lines,
    goalkeeper: row.has_goalkeeper,
    shape: shapeOf(row.shape),
    starters: row.starters,
    slots: list,
    suggest,
    positions: active,
  };
}

/**
 * Sigla da posição do goleiro, para o sorteio separar os goleiros; null = sem goleiro ou sem como saber. Vale a sugestão
 * da vaga 1; sem ela (esporte novo, "Sem sugestão", posição desativada), a primeira posição ativa chamada "Goleiro/a…".
 * Passe o esporte como ele é: com formação própria do time, teamConfig tira as sugestões.
 */
export function goalkeeperKey(sport: Pick<SportConfig, 'goalkeeper' | 'suggest' | 'positions'>): string | null {
  if (!sport.goalkeeper) return null;
  const plain = (label: string) => label.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  return sport.suggest[1] ?? sport.positions.find((p) => plain(p.label).startsWith('goleir'))?.key ?? null;
}

/**
 * SportConfig com a formação do time; null (ou inválida) = a do esporte. Com formação própria não há posição
 * sugerida por vaga: em 2-2, a vaga 3 não é mais um ALA (UI-SPEC). O goleiro sempre vem do esporte.
 */
export function teamConfig(sport: SportConfig, formation: string | null): SportConfig {
  const own = formation === null ? null : checkFormation(formation, sport.goalkeeper);
  if (!own) return sport;
  const { lines, starters } = own;
  const slots = Array.from({ length: starters }, (_, i) => i + 1);
  const suggest: Record<number, string | null> = Object.fromEntries(slots.map((n) => [n, null]));
  return { ...sport, formation: lines.join('-'), lines, starters, slots, suggest };
}
