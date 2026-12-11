// Regras puras do painel admin (fase 4). Sem imports: carregado direto pelo Node nos testes.

const SPORT_KEY = /^[a-z][a-z0-9_]{1,29}$/; // mesma regra do check de sports.key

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
