'use client';

import { useState } from 'react';
import { MAX, MIN, START, type RatingValues, type Skill } from '@/lib/ratings';

/**
 * Lista de notas por habilidade (range 40..99 + "Não sei"), controlada pelo pai.
 * O range não tem name: habilidade com nota vira o campo oculto `s.{key}`; "Não sei" só vira
 * `c.{key}` (apagar) se a habilidade tinha nota ao montar ou foi mexida aqui. Ausente = inalterada,
 * então um formulário montado de uma leitura antiga nunca apaga notas que não mostrou.
 */
export function SkillRatings({
  skills,
  value,
  onChange,
  hints,
  quick,
  disabled,
  idPrefix,
  legend,
}: {
  skills: Skill[];
  value: RatingValues;
  onChange: (key: string, v: number | null) => void;
  hints?: Record<string, string>;
  /** Modo rápido: mostra só as N primeiras e deixa o resto atrás de um botão (continua no formulário, só escondido). */
  quick?: number;
  disabled?: boolean;
  idPrefix: string;
  legend: string;
}) {
  // Posição de cada range: desmarcar "Não sei" volta ao último valor escolhido.
  const [pos, setPos] = useState<Record<string, number>>(() => {
    const out: Record<string, number> = {};
    for (const k of skills) out[k.key] = value[k.key] ?? START;
    return out;
  });
  // Habilidades em que "Não sei" é uma escolha explícita: tinham nota ao montar ou o usuário mexeu.
  const [explicit, setExplicit] = useState<Record<string, true>>(() => {
    const out: Record<string, true> = {};
    for (const k of skills) if (value[k.key] != null) out[k.key] = true;
    return out;
  });
  const [all, setAll] = useState(false);
  const hiddenFrom = quick !== undefined && !all && skills.length > quick + 1 ? quick : skills.length;
  const change = (key: string, v: number | null) => {
    setExplicit((cur) => (cur[key] ? cur : { ...cur, [key]: true }));
    onChange(key, v);
  };

  return (
    <fieldset className="skills" disabled={disabled}>
      <legend className="sr-only">{legend}</legend>
      {skills.map((k, i) => {
        const v = value[k.key] ?? null;
        const p = pos[k.key] ?? START;
        const id = `${idPrefix}-${k.key}`;
        const hint = hints && Object.hasOwn(hints, k.key) ? hints[k.key] : undefined;
        return (
          <div key={k.key} className={v === null ? 'skill unset' : 'skill'} hidden={i >= hiddenFrom}>
            <div className="row between" style={{ flexWrap: 'nowrap' }}>
              <label htmlFor={id} style={{ fontWeight: 500 }}>
                {/* Código curto só se o dado trouxer; fora do nome acessível do range. */}
                {k.short && (
                  <>
                    <span className="label muted" aria-hidden="true">{k.short}</span>{' '}
                  </>
                )}
                {k.label}
              </label>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <output className="skill-val headline-md num" aria-hidden="true">
                  {v === null ? '--' : v}
                </output>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={v === null}
                    onChange={(e) => change(k.key, e.target.checked ? null : p)}
                  />
                  Não sei
                  <span className="sr-only">{` (${k.label})`}</span>
                </label>
              </div>
            </div>
            <input
              id={id}
              className="range"
              type="range"
              min={MIN}
              max={MAX}
              step={1}
              value={p}
              aria-valuetext={v === null ? 'Sem nota' : String(v)}
              // Em "Não sei", tocar no thumb (mesmo valor = sem evento input) ou apertar Espaço/Enter
              // dá a nota da posição atual (IN-07).
              onPointerDown={() => {
                if (v === null && !disabled) change(k.key, p);
              }}
              onKeyDown={(e) => {
                if (v === null && !disabled && (e.key === ' ' || e.key === 'Enter')) {
                  e.preventDefault();
                  change(k.key, p);
                }
              }}
              onChange={(e) => {
                const n = Number(e.target.value);
                setPos((cur) => ({ ...cur, [k.key]: n }));
                change(k.key, n);
              }}
            />
            {hint && <p className="muted">{hint}</p>}
            {v !== null && <input type="hidden" name={`s.${k.key}`} value={v} />}
            {v === null && Object.hasOwn(explicit, k.key) && <input type="hidden" name={`c.${k.key}`} value="1" />}
          </div>
        );
      })}
      {hiddenFrom < skills.length && (
        <button type="button" className="btn btn-sm" style={{ minHeight: 44, alignSelf: 'flex-start' }} onClick={() => setAll(true)}>
          {`Mais ${skills.length - hiddenFrom} habilidades (opcional)`}
        </button>
      )}
    </fieldset>
  );
}
