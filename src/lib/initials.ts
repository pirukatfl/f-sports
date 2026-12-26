/** Até 2 iniciais (primeira e última palavra), em maiúsculas pt-BR. '?' se não há nome. */
export function initials(name: string): string {
  const words = name.normalize('NFC').replace(/\(.*?\)/g, ' ').trim().split(/\s+/).filter(Boolean); // sem a marca "(conv.)"
  if (words.length === 0) return '?';
  const first = Array.from(words[0])[0];
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : '';
  return (first + last).toLocaleUpperCase('pt-BR');
}
