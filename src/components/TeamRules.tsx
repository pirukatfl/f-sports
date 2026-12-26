'use client';

import { useState, useTransition } from 'react';
import { useToast } from '@/components/Toaster';
import { LATE_HOURS, PRIORITY_HOURS, RULES, ruleExamples, rulesError, type Rules, type RulesResult } from '@/lib/rules';

/** Regras da pelada (fase 16), do dono e do admin: uma frase por regra, com o exemplo do próximo jogo. */
export function TeamRules({
  teamId,
  rules,
  startsAt,
  action,
}: {
  teamId: string;
  rules: Rules;
  /** Próximo jogo aberto; sem ele os exemplos saem sem data. */
  startsAt: string | null;
  action: (teamId: string, form: FormData) => Promise<RulesResult>;
}) {
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  // Só o que muda o texto do exemplo; o resto o formulário guarda sozinho.
  const [shown, setShown] = useState(rules);
  const text = ruleExamples(shown, startsAt);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending) return;
    const form = new FormData(e.currentTarget);
    startTransition(async () => {
      let r: RulesResult;
      try {
        r = await action(teamId, form);
      } catch {
        r = { ok: false, msg: rulesError(undefined) };
      }
      if (r.ok) toast.success(r.msg);
      else toast.error(r.msg);
    });
  }

  const check = (name: 'priority' | 'keeperFree' | 'reminders', label: string, help: string) => (
    <label className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 'var(--gs)', minHeight: 44 }}>
      <input
        type="checkbox"
        name={name}
        defaultChecked={rules[name]}
        style={{ width: 24, height: 24, flex: 'none' }}
        onChange={(e) => setShown({ ...shown, [name]: e.target.checked })}
      />
      <span className="stack-xs">
        <span style={{ fontWeight: 500 }}>{label}</span>
        <span className="small muted">{help}</span>
      </span>
    </label>
  );
  const hours = (name: 'priorityHours' | 'lateHours', label: string, options: number[]) => (
    <label className="stack-xs">
      <span className="label">{label}</span>
      <select
        className="input"
        name={name}
        defaultValue={rules[name]}
        style={{ minHeight: 44 }}
        onChange={(e) => setShown({ ...shown, [name]: Number(e.target.value) })}
      >
        {[...new Set([...options, rules[name]])].sort((a, b) => a - b).map((h) => (
          <option key={h} value={h}>{h === 0 ? 'Sem prazo' : `${h} h antes do jogo`}</option>
        ))}
      </select>
    </label>
  );

  return (
    <form className="stack" onSubmit={submit}>
      {check('priority', RULES.priority, text.priority)}
      {hours('priorityHours', 'Prioridade até', PRIORITY_HOURS)}
      {check('keeperFree', RULES.keeper, text.keeper)}
      <div className="stack-xs">
        {hours('lateHours', RULES.late, LATE_HOURS)}
        <span className="small muted">{text.late}</span>
      </div>
      {check('reminders', RULES.reminders, text.reminders)}
      {startsAt && <p className="small muted">{RULES.nextGame}</p>}
      <button type="submit" className="btn btn-sm" style={{ minHeight: 44, alignSelf: 'flex-start' }} aria-disabled={pending || undefined}>
        Salvar regras
      </button>
    </form>
  );
}
