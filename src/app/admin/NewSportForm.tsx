'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { FormationSelect } from '@/components/FormationSelect';
import { ShapeSelect } from '@/components/ShapeSelect';
import { DEFAULT_SHAPE, type PitchShape } from '@/lib/courts';
import { FORMATION_COPY, formationIssue } from '@/lib/formation';
import { adminError } from '@/lib/sports';
import { createSport, type AdminResult } from './actions';

const GENERIC = adminError(undefined);

/**
 * Card "Novo esporte" do trilho de /admin. Envio manual (onSubmit + transição), como o editor: um `<form action>`
 * limparia o nome, a formação e o "Tem goleiro" a cada erro do servidor (WR-05). A formação é conferida aqui antes
 * de enviar; o servidor confere tudo de novo. Sucesso: vai para o editor do esporte novo.
 */
export function NewSportForm() {
  const router = useRouter();
  const formationRef = useRef<HTMLSelectElement>(null);
  const typedRef = useRef<HTMLInputElement>(null);
  const [formation, setFormation] = useState('');
  const [gk, setGk] = useState(true);
  const [shape, setShape] = useState<PitchShape>(DEFAULT_SHAPE);
  const [result, setResult] = useState<AdminResult | null>(null);
  const [isPending, startTransition] = useTransition();

  // O erro na tela é o da formação enquanto ela tiver problema: nada é enviado antes de ela passar.
  const badFormation = result !== null && !result.ok && formationIssue(formation, gk) !== null;

  /** Com goleiro é um titular a mais: a formação já escolhida pode passar do limite na hora. */
  function toggleGoalkeeper(next: boolean) {
    setGk(next);
    const issue = formation === '' ? null : formationIssue(formation, next);
    setResult(issue ? { ok: false, msg: FORMATION_COPY.get(issue) ?? GENERIC } : null);
  }

  return (
    <form
      className="card strong"
      style={{ gap: 'var(--gm)' }}
      onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        const fd = new FormData(e.currentTarget);
        const issue = formationIssue(fd.get('formation'), fd.get('goalkeeper') === 'on');
        if (issue) {
          setResult({ ok: false, msg: FORMATION_COPY.get(issue) ?? GENERIC });
          (typedRef.current ?? formationRef.current)?.focus();
          return;
        }
        setResult(null);
        startTransition(async () => {
          let r: Awaited<ReturnType<typeof createSport>>;
          try {
            r = await createSport(fd);
          } catch {
            r = { ok: false, msg: GENERIC };
          }
          if (r.ok && r.key) {
            // Fica em "Criando…" até o editor abrir; ele mostra "Esporte criado…".
            router.push(`/admin/esportes/${r.key}?ok=criado`);
            return;
          }
          startTransition(() => setResult(r));
        });
      }}
    >
      <div className="stack-xs">
        <span className="label accent">Novo esporte</span>
        <h2 className="headline-md">Cadastrar esporte</h2>
      </div>
      <label className="field">
        <span>Nome</span>
        <input
          className="input"
          name="label"
          minLength={2}
          maxLength={40}
          required
          placeholder="Ex.: Futebol society"
          readOnly={isPending}
        />
      </label>
      <div className="stack-xs">
        <FormationSelect
          label="Formação"
          value={formation}
          onChange={(v) => {
            setFormation(v);
            setResult(null);
          }}
          goalkeeper={gk}
          selectRef={formationRef}
          inputRef={typedRef}
          pending={isPending}
          describedBy={badFormation ? 'novo-formacao-ajuda novo-erro' : 'novo-formacao-ajuda'}
          invalid={badFormation}
        />
        <p className="muted" id="novo-formacao-ajuda">
          Só os jogadores de linha, de trás para a frente, separados por hífen. Ex.: 1-2-1, 4-4-2.
        </p>
      </div>
      <label className="check">
        <input type="checkbox" name="goalkeeper" checked={gk} onChange={(e) => toggleGoalkeeper(e.target.checked)} />
        <span>Tem goleiro</span>
      </label>
      <ShapeSelect
        value={shape}
        onChange={(v) => {
          setShape(v);
          setResult(null);
        }}
      />
      {/* Região sempre montada anuncia o erro; o .alert visível repete o texto (padrão do EntryList). */}
      <p className="sr-only" id="novo-erro" role="status" aria-live="polite">
        {isPending ? '' : (result?.msg ?? '')}
      </p>
      {!isPending && result && !result.ok && (
        <p className="alert" aria-hidden="true">
          {result.msg}
        </p>
      )}
      <button
        type="submit"
        className="btn btn-accent btn-block"
        // Só aria-disabled: `disabled` tiraria o foco do botão durante o envio.
        aria-disabled={isPending}
        style={isPending ? { opacity: 0.5, cursor: 'progress' } : undefined}
      >
        {isPending ? 'Criando…' : 'Criar esporte'}
      </button>
    </form>
  );
}
