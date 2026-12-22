// Textos prontos para o WhatsApp e o envio pelo aparelho. Sem imports de runtime: os testes carregam direto no Node.

/** O link vai dentro do texto: alguns apps ignoram o campo `url` do compartilhamento quando há texto. */
export function inviteText(sport: string, team: string, url: string): string {
  return `Bora pro ${sport.toLocaleLowerCase('pt-BR')} com a galera? Entra no time ${team}: ${url}`;
}

/** Resultado do sorteio, um nome por linha. `when` = data do jogo já escrita, ou null sem jogo. */
export function drawShareText(
  team: string,
  when: string | null,
  sides: {
    a: readonly { name: string }[];
    b: readonly { name: string }[];
    out: readonly { name: string }[];
    /** Banco de cada time, quando o sorteio o separou; `free` = reservas de ninguém. */
    benchA?: readonly { name: string }[];
    benchB?: readonly { name: string }[];
    free?: readonly { name: string }[];
  },
): string {
  const block = (title: string, people: readonly { name: string }[]) =>
    people.length ? [`*${title}*`, ...people.map((p) => p.name)].join('\n') : null;
  return [
    when ? `Times do ${team} · ${when}` : `Times do ${team}`,
    block(sides.b.length ? 'Time A' : 'Titulares', sides.a),
    block('Time B', sides.b),
    ...(sides.benchA || sides.benchB
      ? [block('Reservas do Time A', sides.benchA ?? []), block('Reservas do Time B', sides.benchB ?? []), block('Reservas', sides.free ?? [])]
      : [block('Reservas', sides.out)]),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export type Shared = 'shared' | 'copied' | 'cancelled' | 'retry' | 'failed';

/**
 * Abre o "Compartilhar" do aparelho; sem ele, copia. 'retry' = o navegador recusou porque o toque já passou
 * (houve espera antes): um novo toque resolve. Só no navegador.
 */
export async function shareOrCopy(text: string): Promise<Shared> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch (e) {
      const name = (e as Error).name;
      if (name === 'AbortError') return 'cancelled';
      if (name === 'NotAllowedError') return 'retry';
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/**
 * Manda um arquivo pelo "Compartilhar" do aparelho (Instagram, WhatsApp…). 'unsupported' = o navegador não
 * compartilha arquivos: quem chama oferece baixar. Só no navegador.
 */
export async function shareFile(file: File): Promise<Exclude<Shared, 'copied'> | 'unsupported'> {
  if (typeof navigator.share !== 'function' || !navigator.canShare?.({ files: [file] })) return 'unsupported';
  try {
    await navigator.share({ files: [file] });
    return 'shared';
  } catch (e) {
    const name = (e as Error).name;
    if (name === 'AbortError') return 'cancelled';
    return name === 'NotAllowedError' ? 'retry' : 'failed';
  }
}
