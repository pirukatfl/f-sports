// Regras puras do painel admin (fase 4). Sem imports: carregado direto pelo Node nos testes.

/** Limite de posições ativas e de habilidades ativas por esporte (UI-SPEC). */
export const MAX_ACTIVE = 12;

const SPORT_KEY = /^[a-z][a-z0-9_]{1,29}$/; // mesma regra do check de sports.key
const SKILL_KEY = /^[a-z][a-z0-9_]{1,39}$/; // chaves semeadas ('passe') e novas ('futebol_passe')
const POSITION_KEY = /^[A-Z]{2,4}$/; // mesma regra do check de positions.key; também a de skills.short

export type EntryKind = 'posicao' | 'habilidade';

/** Texto em minúsculas, sem acento, com tudo que não é letra/dígito virando um só '_'. */
function slug(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
}

/**
 * Chave do esporte a partir do nome (imutável depois de criada): sem acento, minúsculas,
 * o resto vira '_', sem dígitos ou '_' no começo, até 30 caracteres. null se não sobrar uma chave válida.
 */
export function sportKey(label: string): string | null {
  const key = slug(label).replace(/^[0-9_]+/, '').slice(0, 30).replace(/_+$/, '');
  return SPORT_KEY.test(key) ? key : null;
}

/** Texto aparado com min..max caracteres (contados por code point) ou null. */
export function parseLabel(v: unknown, min: number, max: number): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  const n = Array.from(t).length;
  return n >= min && n <= max ? t : null;
}

/** "1 titular", "5 titulares". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "01 time", "03 times". */
export function teamsLabel(n: number): string {
  return `${String(n).padStart(2, '0')} ${n === 1 ? 'time' : 'times'}`;
}

/** Resumo da lista de esportes: "5 titulares · goleiro + 1-2-1 · 4 posições · 7 habilidades". */
export function sportSummary(starters: number, formation: string, positions: number, skills: number): string {
  return [
    plural(starters, 'titular', 'titulares'),
    formation,
    plural(positions, 'posição', 'posições'),
    plural(skills, 'habilidade', 'habilidades'),
  ].join(' · ');
}

// Map (e não objeto) para que chaves como '__proto__' nunca encontrem nada.
const OK_COPY = new Map<string, (label: string) => string>([
  ['criado', () => 'Esporte criado. Cadastre posições e habilidades e depois ative.'],
  ['salvo', () => 'Nome e status salvos.'],
  ['ativado', (label) => `${label} ativado. Quem cria time já pode escolher.`],
  ['desativado', (label) => `${label} desativado. Os times que já existem continuam funcionando.`],
]);

/**
 * Com times no esporte, "Tem goleiro" não muda: ligar ou desligar renumeraria as vagas de linha, mas os jogadores
 * ficam no número da vaga (WR-01). Ajuda do editor e erro do servidor usam o mesmo texto.
 */
export const GOALKEEPER_LOCKED = 'Com times usando este esporte, o goleiro não pode ser ligado ou desligado.';

const ERRO_COPY = new Map<string, string>([
  ['nome', 'O nome vai de 2 a 40 caracteres.'],
  ['letras', 'Use letras no nome do esporte.'],
  ['repetido', 'Já existe um esporte com esse nome.'],
  ['ativar', 'Para ativar, o esporte precisa de formação válida, 1 posição e 1 habilidade ativas.'],
  ['permissao', 'Só o admin pode mudar os esportes.'],
  ['generico', 'Não foi possível salvar. Verifique a conexão e tente de novo.'],
  ['sigla', 'A sigla tem de 2 a 4 letras, sem acento.'],
  ['nome-item', 'O nome vai de 2 a 30 caracteres.'],
  ['confirmar', 'Recarregue a página e confirme para diminuir os titulares.'],
  ['goleiro', GOALKEEPER_LOCKED],
  ['sugestoes', 'A formação foi salva, mas as sugestões por vaga não. Confira as vagas e salve de novo.'],
]);

/** Texto de ?ok= (código fixo) ou null; o valor cru da URL nunca é renderizado. */
export function adminOk(code: unknown, label: string): string | null {
  if (typeof code !== 'string') return null;
  const fn = OK_COPY.get(code);
  return fn ? fn(label) : null;
}

/** Texto de ?erro= (código fixo) ou null. */
export function adminErro(code: unknown): string | null {
  if (typeof code !== 'string') return null;
  return ERRO_COPY.get(code) ?? null;
}

/**
 * Chave de habilidade nova: `${esporte}_${slug}` (skills.key é única no app inteiro; RESEARCH Pitfall 3),
 * até 40 caracteres, sem '_' no fim. null quando o nome não tem letra nem dígito.
 */
export function skillKey(sport: string, label: string): string | null {
  const s = slug(label).replace(/^_+|_+$/g, '');
  if (!s) return null;
  const key = `${sport}_${s}`.slice(0, 40).replace(/_+$/, '');
  return SKILL_KEY.test(key) ? key : null;
}

/** Tentativas de chave de habilidade antes de desistir (WR-04). */
export const SKILL_KEY_TRIES = 20;

/**
 * Chave alternativa quando a de `skillKey` já existe em outro lugar do app (corte em 40 caracteres ou prefixo de
 * outro esporte; WR-04): tentativa 1 = a própria chave, 2 = `${chave}_2`, 3 = `${chave}_3`… sempre até 40
 * caracteres. A chave nunca aparece e nunca muda, então não precisa ser bonita.
 */
export function skillKeyVariant(base: string, attempt: number): string | null {
  if (attempt <= 1) return SKILL_KEY.test(base) ? base : null;
  const suffix = `_${attempt}`;
  const key = `${base.slice(0, 40 - suffix.length).replace(/_+$/, '')}${suffix}`;
  return SKILL_KEY.test(key) ? key : null;
}

// Map (e não objeto) para que um tipo vindo do formulário como '__proto__' nunca encontre nada.
const ENTRY_KEY = new Map<string, RegExp>([
  ['posicao', POSITION_KEY],
  ['habilidade', SKILL_KEY],
]);

/** Formato da chave de uma posição (sigla) ou habilidade; o banco decide se ela existe. */
export function isEntryKey(kind: unknown, v: unknown): boolean {
  if (typeof kind !== 'string' || typeof v !== 'string') return false;
  const re = ENTRY_KEY.get(kind);
  return re ? re.test(v) : false;
}

/** Sigla da posição: 2 a 4 letras A-Z, guardada em caixa alta ('ala' -> 'ALA'), ou null. */
export function parsePositionKey(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().toUpperCase();
  return POSITION_KEY.test(t) ? t : null;
}

/** Sigla curta da habilidade: null = sem sigla (campo vazio), undefined = inválida. */
export function parseShort(v: unknown): string | null | undefined {
  if (typeof v !== 'string') return null;
  const t = v.trim().toUpperCase();
  if (t === '') return null;
  return POSITION_KEY.test(t) ? t : undefined;
}

/** Texto fixo de um desenho de quadra que não está na lista (o formulário só oferece os da lista). */
export const SHAPE_INVALID = 'Escolha um dos desenhos de quadra da lista.';

/** O banco ainda não aceita o desenho: a migration das quadras não foi aplicada (check sports_shape_check, 23514). */
export const SHAPE_PENDING = 'O banco ainda não aceita este desenho de quadra. Aplique a migration das quadras no SQL Editor e tente de novo.';

/** Erro ao gravar um esporte: o desenho recusado pelo check do banco ganha texto próprio; o resto, o de `adminError`. */
export function sportWriteError(error: { code?: unknown; message?: unknown } | null | undefined): string {
  const code = error?.code;
  if (code === '23514' && typeof error?.message === 'string' && error.message.includes('sports_shape_check')) return SHAPE_PENDING;
  return adminError(code);
}

type Suggestions = Record<number, string | null>;

const slotKeys = (m: Suggestions) =>
  Object.keys(m)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1);

/**
 * Sugestões visíveis: exatamente as vagas 1..starters, lidas do mapa completo (que nunca é cortado: uma vaga que
 * some ao digitar uma formação menor e volta depois recupera a sugestão; WR-02).
 */
export function visibleSuggestions(picked: Suggestions, starters: number): Suggestions {
  const out: Suggestions = {};
  for (let n = 1; n <= starters; n++) out[n] = Object.hasOwn(picked, n) ? (picked[n] ?? null) : null;
  return out;
}

/**
 * Ligar ou desligar "Tem goleiro" (só em esporte sem times; WR-01) renumera as vagas: as sugestões acompanham a
 * vaga de linha, não o número (UI-SPEC seção 02, item 8). Nada é cortado. Ao desligar, a sugestão da vaga 1
 * (goleiro) fica guardada em `keeper` e volta para a vaga 1 quando o goleiro é ligado de novo (WR-02).
 */
export function shiftSuggestions(
  prev: Suggestions,
  prevGoalkeeper: boolean,
  nextGoalkeeper: boolean,
  keeper: string | null,
): { suggest: Suggestions; keeper: string | null } {
  if (prevGoalkeeper === nextGoalkeeper) return { suggest: { ...prev }, keeper };
  const out: Suggestions = {};
  if (prevGoalkeeper) {
    for (const n of slotKeys(prev)) if (n >= 2) out[n - 1] = prev[n] ?? null;
    return { suggest: out, keeper: Object.hasOwn(prev, 1) ? (prev[1] ?? null) : null };
  }
  out[1] = keeper;
  for (const n of slotKeys(prev)) out[n + 1] = prev[n] ?? null;
  return { suggest: out, keeper };
}

/**
 * Valor gravado para a sugestão de uma vaga: a sigla, se for uma das permitidas, ou null ("Sem sugestão").
 * Permitidas = posições ativas do esporte + as que já estão gravadas em alguma vaga (mesmo desativadas): salvar a
 * formação não apaga uma sugestão guardada, mas também não cria uma nova para posição desativada (WR-06).
 */
export function slotSuggestion(raw: unknown, allowed: ReadonlySet<string>): string | null {
  if (raw === null || raw === '') return null;
  const key = parsePositionKey(raw);
  return key !== null && allowed.has(key) ? key : null;
}

/**
 * Vagas agrupadas por sugestão (valores[0] = vaga 1), na ordem em que cada sugestão aparece primeiro:
 * um UPDATE por grupo em vez de um por vaga.
 */
export function slotGroups(values: readonly (string | null)[]): [string | null, number[]][] {
  const groups = new Map<string | null, number[]>();
  values.forEach((v, i) => {
    const slots = groups.get(v);
    if (slots) slots.push(i + 1);
    else groups.set(v, [i + 1]);
  });
  return [...groups];
}

type Ordered = { key: string; sort: number };

/**
 * Subir (-1) ou descer (+1) um item. Ordena por sort e depois chave (desempate estável), troca com o vizinho e
 * renumera 1..n. Devolve as duas linhas trocadas (sempre) e qualquer outra cujo sort mude, na nova ordem,
 * e o novo lugar (1-based) do item; null quando não há para onde mover.
 */
export function moveOrder(
  list: readonly Ordered[],
  key: string,
  dir: -1 | 1,
): { updates: Ordered[]; place: number } | null {
  const sorted = [...list].sort((a, b) => a.sort - b.sort || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const i = sorted.findIndex((r) => r.key === key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return null;
  const swapped = new Set([sorted[i].key, sorted[j].key]);
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  const updates = sorted
    .map((r, idx) => ({ key: r.key, sort: idx + 1, changed: r.sort !== idx + 1 || swapped.has(r.key) }))
    .filter((r) => r.changed)
    .map(({ key: k, sort }) => ({ key: k, sort }));
  return { updates, place: j + 1 };
}

const GENERIC = 'Não foi possível salvar. Verifique a conexão e tente de novo.';
const SQL_ERRORS = new Map<string, string>([
  ['42501', 'Só o admin pode mudar os esportes.'],
  ['23503', 'Essa posição não existe neste esporte.'],
]);

/** Texto fixo em pt-BR para um SQLSTATE das actions do admin; nunca devolve texto do banco. */
export function adminError(code: unknown): string {
  return (typeof code === 'string' ? SQL_ERRORS.get(code) : undefined) ?? GENERIC;
}

export type EntryEvent = 'adicionada' | 'salva' | 'reativada' | 'desativada';

const ENTRY_NOUN = new Map<string, string>([
  ['posicao', 'Posição'],
  ['habilidade', 'Habilidade'],
]);
const ENTRY_TAIL = new Map<string, string>([
  ['posicao:desativada', ' Quem já tem essa posição continua com ela.'],
  ['habilidade:reativada', ' As notas antigas voltam a contar.'],
  ['habilidade:desativada', ' Ela some das avaliações; as notas ficam guardadas.'],
]);

/** "Posição ALA adicionada.", "Habilidade Passe desativada. Ela some…" (copy da UI-SPEC). */
export function entryMsg(kind: EntryKind, event: EntryEvent, name: string): string {
  const noun = ENTRY_NOUN.get(kind) ?? '';
  return `${noun} ${name} ${event}.${ENTRY_TAIL.get(`${kind}:${event}`) ?? ''}`;
}

const lower = (kind: EntryKind) => (kind === 'posicao' ? 'posição' : 'habilidade');
const lowerPlural = (kind: EntryKind) => (kind === 'posicao' ? 'posições' : 'habilidades');

/** "Já existe a posição ALA neste esporte." */
export function duplicateMsg(kind: EntryKind, name: string): string {
  return `Já existe a ${lower(kind)} ${name} neste esporte.`;
}

/** "Limite de 12 posições ativas. Desative uma para criar outra." */
export function limitMsg(kind: EntryKind): string {
  return `Limite de ${MAX_ACTIVE} ${lowerPlural(kind)} ativas. Desative uma para criar outra.`;
}

/** Desativar a última posição/habilidade ativa de um esporte ativo. */
export function lastActiveMsg(kind: EntryKind): string {
  return `Um esporte ativo precisa de pelo menos 1 ${lower(kind)} ativa. Desative o esporte antes.`;
}

/** Máximo de linhas da lista "Times por esporte" no /admin (o max-rows padrão do PostgREST). */
export const TEAM_LIST_LIMIT = 1000;

/** Aviso quando a lista "Times por esporte" foi cortada (IN-08); null quando ela mostra todos os times. */
export function teamsCutMsg(shown: number, total: number): string | null {
  if (shown >= total) return null;
  return `Mostrando ${shown} de ${plural(total, 'time', 'times')}: a lista para em ${TEAM_LIST_LIMIT}. A contagem de cada esporte inclui todos.`;
}

/** "Ala foi para o 2º lugar." */
export function movedMsg(name: string, place: number): string {
  return `${name} foi para o ${place}º lugar.`;
}

/** "Formação salva: goleiro + 1-2-1, 5 titulares." */
export function formationSavedMsg(formation: string, starters: number): string {
  return `Formação salva: ${formation}, ${plural(starters, 'titular', 'titulares')}.`;
}

/**
 * Confirmação de "Diminuir titulares": quem está nas vagas que somem vai para o banco. `teams` = times com alguém
 * nessas vagas (sport_teams_over), não todos os times do esporte (IN-01).
 */
export function shrinkQuestion(next: number, prev: number, teams: number): string {
  const slots = next + 1 === prev ? `na vaga ${prev}` : `nas vagas ${next + 1} a ${prev}`;
  return `Diminuir para ${plural(next, 'titular', 'titulares')}? Em ${plural(teams, 'time', 'times')}, quem está ${slots} vai para o banco.`;
}

/**
 * Checklist para ativar um esporte. "Formação válida" é sempre OK: o check do banco garante a formação.
 * O banco não exige o checklist; a action confere de novo antes de ativar.
 */
export function activation(activePositions: number, activeSkills: number): { items: { label: string; ok: boolean }[]; ready: boolean } {
  const items = [
    { label: 'Formação válida', ok: true },
    { label: 'Pelo menos 1 posição ativa', ok: activePositions >= 1 },
    { label: 'Pelo menos 1 habilidade ativa', ok: activeSkills >= 1 },
  ];
  return { items, ready: items.every((i) => i.ok) };
}
