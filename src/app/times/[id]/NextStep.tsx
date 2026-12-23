import Link from 'next/link';
import { ShareButton } from '@/components/ShareButton';

const STEPS = ['Abrir jogo', 'Confirmar presença', 'Sortear times', 'Compartilhar times'];
export type Step = 1 | 2 | 3 | 4;

/** Dia do jogo para o dono: um passo de cada vez, com um botão só. */
export function NextStep({ step, base, answered, callText, drawText }: {
  step: Step;
  base: string;
  /** O dono já respondeu a própria presença. */
  answered: boolean;
  /** Chamada para a galera confirmar. */
  callText: string;
  /** Times sorteados, prontos para o WhatsApp. */
  drawText: string;
}) {
  const link = (anchor: string, label: string) => (
    <Link className="btn btn-accent btn-block" href={`${base}?ver=elenco#${anchor}`}>{label}</Link>
  );
  return (
    <section className="section tinted" style={{ gap: 'var(--gs)' }} aria-label="Próximo passo">
      <span className="label accent num">Próximo passo · {step} de {STEPS.length}</span>
      <h2 className="headline-md">{STEPS[step - 1]}</h2>
      {step === 1 && link('jogo', 'Abrir jogo')}
      {step === 2 && (answered ? <ShareButton text={callText} label="Chamar a galera" /> : link('jogo', 'Confirmar presença'))}
      {step === 3 && link('sorteio', 'Sortear times')}
      {step === 4 && <ShareButton text={drawText} label="Compartilhar times" />}
    </section>
  );
}
