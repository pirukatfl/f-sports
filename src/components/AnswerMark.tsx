import type { Answer } from '@/lib/game';

/** Marca da resposta ao lado do nome: ✓ verde vai, ✗ vermelho não vai, ? ainda não respondeu. */
export function AnswerMark({ answer, corner }: { answer?: Answer; corner?: boolean }) {
  const [kind, sign, text] =
    answer === undefined ? ['pending', '?', 'Sem resposta'] : answer === 'out' ? ['declined', '✗', 'Não vai'] : ['going', '✓', 'Confirmado'];
  return (
    <span className={`answer ${kind}${corner ? ' corner' : ''}`} role="img" aria-label={text} title={text}>
      {sign}
    </span>
  );
}
