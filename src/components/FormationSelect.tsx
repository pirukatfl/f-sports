'use client';

import { useState, type Ref } from 'react';
import { formationGroups } from '@/lib/formation';

const OTHER = 'outra';

/**
 * Formação escolhida numa lista, agrupada por total de titulares. "Outra (digitar)" abre o campo de texto para o que
 * não está na lista. O valor vai no FormData como `formation`; quem usa valida o texto, como antes.
 */
export function FormationSelect({
  label,
  value,
  onChange,
  goalkeeper,
  initial,
  standard,
  selectRef,
  inputRef,
  pending = false,
  describedBy,
  invalid = false,
  onBlur,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  goalkeeper: boolean;
  /** Formação gravada hoje: sempre aparece na lista, mesmo fora das comuns. */
  initial?: string;
  /** Formação do esporte, marcada como padrão na lista. */
  standard?: string;
  selectRef?: Ref<HTMLSelectElement>;
  /** Campo de "Outra (digitar)"; null enquanto ele está fechado. */
  inputRef?: Ref<HTMLInputElement>;
  pending?: boolean;
  describedBy?: string;
  invalid?: boolean;
  onBlur?: () => void;
}) {
  // Último texto vindo do campo. Se quem usa trocar o valor por fora ("Usar padrão do esporte"), volta para a lista.
  const [typed, setTyped] = useState<string | null>(null);
  const other = typed !== null && typed === value;
  const groups = formationGroups(goalkeeper, [initial, standard, other ? undefined : value]);
  // Ligar o goleiro pode deixar a formação escolhida acima de 15 titulares, e ela sai dos grupos. Sem uma opção com o
  // valor atual, o navegador mostraria a primeira da lista, e não o que vai ser enviado.
  const unlisted = value !== '' && !other && !groups.some((g) => g.formations.includes(value));

  return (
    <>
      <input type="hidden" name="formation" value={value} />
      <label className="field">
        <span>{label}</span>
        <select
          ref={selectRef}
          className="input"
          value={other ? OTHER : value}
          aria-describedby={describedBy}
          aria-invalid={(!other && invalid) || undefined}
          aria-disabled={pending || undefined}
          onChange={(e) => {
            if (pending) return;
            const v = e.target.value;
            setTyped(v === OTHER ? value : null);
            onChange(v === OTHER ? value : v);
          }}
        >
          {value === '' && !other && <option value="">Escolha a formação</option>}
          {unlisted && <option value={value}>{`${value} · não cabe`}</option>}
          {groups.map((g) => (
            <optgroup key={g.starters} label={`${g.starters} ${g.starters === 1 ? 'titular' : 'titulares'}`}>
              {g.formations.map((f) => (
                <option key={f} value={f}>{f === standard ? `${f} · padrão do esporte` : f}</option>
              ))}
            </optgroup>
          ))}
          <option value={OTHER}>Outra (digitar)</option>
        </select>
      </label>
      {other && (
        <label className="field">
          <span>Digite a formação</span>
          <input
            ref={inputRef}
            className="input"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            placeholder="Ex.: 1-2-1"
            value={value}
            readOnly={pending}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(e) => {
              setTyped(e.target.value);
              onChange(e.target.value);
            }}
            onBlur={onBlur}
          />
        </label>
      )}
    </>
  );
}
