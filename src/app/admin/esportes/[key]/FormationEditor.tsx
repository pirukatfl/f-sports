'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { ConfirmInline } from '@/components/ConfirmInline';
import { Pitch } from '@/components/Pitch';
import { FORMATION_COPY, checkFormation, countLabel, formationIssue, previewLabel, startersOf } from '@/lib/formation';
import { GOALKEEPER_LOCKED, adminError, shiftSuggestions, shrinkQuestion, visibleSuggestions } from '@/lib/sports';
import type { PitchShape } from '@/lib/types';
import { saveFormation, type AdminResult } from '../../actions';

const HELP =
  'Só os jogadores de linha, de trás para a frente, separados por hífen. O goleiro conta à parte. Ex.: 1-2-1 (futsal), 4-4-2 (futebol), 3-3 (vôlei).';
const GENERIC = adminError(undefined);

/**
 * Seção 02 do editor (UI-SPEC): formação, "Tem goleiro", desenho, prévia ao vivo e sugestão por vaga.
 * Envio manual (onSubmit + transição), sem `<form action>`: o React resetaria os campos controlados após o envio.
 */
export function FormationEditor({
  sportKey,
  formation,
  goalkeeper,
  shape,
  starters,
  suggest,
  positions,
  teams,
  over,
}: {
  sportKey: string;
  formation: string;
  goalkeeper: boolean;
  shape: PitchShape;
  starters: number;
  suggest: Record<number, string | null>;
  positions: { key: string; label: string }[];
  teams: number;
  /** Diminuir para n titulares: quantos times têm alguém nas vagas acima de n (sport_teams_over). */
  over: Record<number, number>;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [text, setText] = useState(formation);
  const [gk, setGk] = useState(goalkeeper);
  const [pitchShape, setPitchShape] = useState<PitchShape>(shape);
  // Sugestões escolhidas, nunca cortadas (WR-02): as vagas visíveis são lidas daqui. `keeper` guarda a do goleiro
  // enquanto "Tem goleiro" está desligado, para voltar à vaga 1 se ele for ligado de novo.
  const [picked, setPicked] = useState<Record<number, string | null>>(suggest);
  const [keeper, setKeeper] = useState<string | null>(null);
  const [lastValid, setLastValid] = useState<number[]>(() => checkFormation(formation, goalkeeper)?.lines ?? [1]);
  const [showError, setShowError] = useState(false);
  const [result, setResult] = useState<AdminResult | null>(null);
  const [isPending, startTransition] = useTransition();

  const parsed = checkFormation(text, gk);
  const lines = parsed?.lines ?? lastValid;
  const total = startersOf(lines, gk);
  const issue = formationIssue(text, gk);
  const slots = visibleSuggestions(picked, total);
  const error = showError && issue ? (FORMATION_COPY.get(issue) ?? null) : null;
  // Só posições ativas aparecem; uma sugestão para posição desativada aparece como "Sem sugestão", mas não se perde:
  // ela vai num campo oculto até o admin escolher outra coisa na vaga (WR-06).
  const known = new Set(positions.map((p) => p.key));
  const shown: Record<number, string | null> = {};
  for (const [n, v] of Object.entries(slots)) shown[Number(n)] = v !== null && known.has(v) ? v : null;
  // Só pede confirmação quando algum time tem alguém nas vagas que somem; a pergunta conta só esses times (IN-01).
  const affected = parsed !== null && parsed.starters < starters ? (over[parsed.starters] ?? 0) : 0;
  const shrinking = affected > 0;
  // Com times no esporte, "Tem goleiro" fica travado (o servidor confere de novo).
  const gkLocked = teams > 0;

  // Depois de confirmar, a confirmação some da tela: o foco vai para "Salvar formação".
  const submitRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!shrinking && refocus.current) {
      refocus.current = false;
      submitRef.current?.focus();
    }
  }, [shrinking]);

  function edited() {
    setResult(null);
  }

  function changeText(v: string) {
    setText(v);
    edited();
    const next = checkFormation(v, gk);
    if (next) {
      setShowError(false);
      setLastValid(next.lines);
    }
  }

  function toggleGoalkeeper(next: boolean) {
    setGk(next);
    edited();
    const now = checkFormation(text, next);
    if (now) {
      setLastValid(now.lines);
      setShowError(false);
    }
    // As sugestões acompanham a vaga de linha; a do goleiro fica guardada e volta se ele for ligado de novo.
    const shifted = shiftSuggestions(picked, gk, next, keeper);
    setPicked(shifted.suggest);
    setKeeper(shifted.keeper);
  }

  async function send(fd: FormData): Promise<AdminResult> {
    try {
      return await saveFormation(sportKey, fd);
    } catch {
      return { ok: false, msg: GENERIC };
    }
  }

  return (
    <form
      ref={formRef}
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        if (!parsed) {
          setShowError(true);
          return;
        }
        // Com menos titulares e times, só a confirmação inline salva: Enter no campo abre a pergunta (que leva o
        // foco para "Manter…") em vez de pular a pergunta ou não fazer nada (IN-03). Já aberta, o foco volta a ela.
        if (shrinking) {
          const box = confirmRef.current;
          const trigger = box?.querySelector<HTMLButtonElement>('button.btn-block');
          if (trigger) trigger.click();
          else box?.querySelector<HTMLButtonElement>('button:not(.danger)')?.focus();
          return;
        }
        const fd = new FormData(e.currentTarget);
        startTransition(async () => {
          const r = await send(fd);
          startTransition(() => setResult(r));
        });
      }}
    >
      <div className="stack-xs">
        <label className="field">
          <span>Formação</span>
          <input
            className="input"
            name="formation"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="1-2-1"
            value={text}
            readOnly={isPending}
            aria-describedby={error ? 'formacao-ajuda formacao-erro' : 'formacao-ajuda'}
            aria-invalid={error ? true : undefined}
            onChange={(e) => changeText(e.target.value)}
            onBlur={() => {
              if (!checkFormation(text, gk)) setShowError(true);
            }}
          />
        </label>
        <p className="muted" id="formacao-ajuda">
          {HELP}
        </p>
      </div>

      {error && (
        <p className="alert" role="alert" id="formacao-erro">
          {error}
        </p>
      )}

      <div className="stack-xs">
        <label className="check">
          <input
            type="checkbox"
            name="goalkeeper"
            checked={gk}
            disabled={gkLocked}
            aria-describedby="goleiro-ajuda"
            onChange={(e) => toggleGoalkeeper(e.target.checked)}
          />
          <span>Tem goleiro</span>
        </label>
        {/* Checkbox desabilitado não entra no FormData: o valor atual vai num campo oculto. */}
        {gkLocked && gk && <input type="hidden" name="goalkeeper" value="on" />}
        <p className="muted" id="goleiro-ajuda">
          Com goleiro, a vaga 1 é dele e conta como mais um titular.{gkLocked && ` ${GOALKEEPER_LOCKED}`}
        </p>
      </div>

      <p className={parsed ? 'num' : 'num muted'} style={parsed ? { fontWeight: 500 } : undefined} aria-live="polite">
        {countLabel(parsed?.lines ?? null, gk)}
      </p>

      <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend className="label muted">Desenho</legend>
        <div className="row">
          <label className="check">
            <input
              type="radio"
              name="shape"
              value="quadra"
              checked={pitchShape === 'quadra'}
              onChange={() => {
                setPitchShape('quadra');
                edited();
              }}
            />
            <span>Quadra</span>
          </label>
          <label className="check">
            <input
              type="radio"
              name="shape"
              value="campo"
              checked={pitchShape === 'campo'}
              onChange={() => {
                setPitchShape('campo');
                edited();
              }}
            />
            <span>Campo</span>
          </label>
        </div>
      </fieldset>

      <div className="stack-xs">
        <span className="label muted">Prévia</span>
        {/* Formação inválida: fica o último desenho válido, apagado. */}
        <div style={parsed ? undefined : { opacity: 0.5 }}>
          <Pitch
            preview
            lines={lines}
            goalkeeper={gk}
            shape={pitchShape}
            suggest={shown}
            players={[]}
            label={previewLabel(lines, gk)}
          />
        </div>
      </div>

      <div className="stack-xs">
        <span className="label muted">Posição sugerida por vaga</span>
        <p className="muted">Quem entra numa vaga sem ter posição recebe a sugerida.</p>
      </div>
      {positions.length === 0 ? (
        <>
          <p className="muted">Cadastre posições na seção 03 para sugerir uma por vaga.</p>
          {/* Sem posições ativas não há selects: as sugestões gravadas (todas de posição desativada) seguem ocultas. */}
          {Object.entries(slots).map(([n, v]) =>
            v === null ? null : <input key={n} type="hidden" name={`suggest.${n}`} value={v} />,
          )}
        </>
      ) : (
        <div className="slots">
          {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
            const value = slots[n] ?? null;
            const hidden = value !== null && !known.has(value);
            return (
              <label key={n} className="field">
                <span>{`Vaga ${n}`}</span>
                {hidden && <input type="hidden" name={`suggest.${n}`} value={value} />}
                <select
                  className="input"
                  name={hidden ? undefined : `suggest.${n}`}
                  value={hidden ? '' : (value ?? '')}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPicked((cur) => ({ ...cur, [n]: v === '' ? null : v }));
                    edited();
                  }}
                >
                  <option value="">Sem sugestão</option>
                  {positions.map((p) => (
                    <option key={p.key} value={p.key}>{`${p.key} · ${p.label}`}</option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      )}

      {/* Região sempre montada: um role="status" que já nasce com texto costuma não ser lido (IN-04). */}
      <p className="sr-only" role="status" aria-live="polite">
        {isPending ? '' : (result?.msg ?? '')}
      </p>
      {!isPending && result && (
        <p className={result.ok ? 'alert ok' : 'alert'} aria-hidden="true">
          {result.msg}
        </p>
      )}

      {shrinking && parsed ? (
        <div ref={confirmRef} className="stack">
          <ConfirmInline
            trigger="Salvar formação"
            triggerClassName="btn btn-accent btn-block"
            question={shrinkQuestion(parsed.starters, starters, affected)}
            confirmLabel="Diminuir titulares"
            cancelLabel={`Manter ${starters} titulares`}
            pendingLabel="Salvando…"
            groupLabel="Confirmar diminuir titulares"
            onConfirm={async () => {
              const form = formRef.current;
              if (!form) return GENERIC;
              const fd = new FormData(form);
              fd.set('confirm', '1');
              // Antes do await (IN-04): as props revalidadas podem chegar antes da resposta e desmontar a confirmação.
              refocus.current = true;
              const r = await send(fd);
              if (!r.ok && !r.saved) {
                // Nada mudou: a confirmação fecha, mostra o erro e devolve o foco ao próprio gatilho.
                refocus.current = false;
                return r.msg;
              }
              // Formação salva (com ou sem as sugestões): a página revalidada traz os novos titulares e a
              // confirmação sai da tela; o resultado fica na região de status do editor.
              setResult(r);
              return null;
            }}
          />
        </div>
      ) : (
        <button
          ref={submitRef}
          type="submit"
          className="btn btn-accent btn-block"
          // Só aria-disabled: `disabled` tiraria o foco do botão durante o envio.
          aria-disabled={isPending}
          style={isPending ? { opacity: 0.5, cursor: 'progress' } : undefined}
        >
          {isPending ? 'Salvando…' : 'Salvar formação'}
        </button>
      )}
    </form>
  );
}
