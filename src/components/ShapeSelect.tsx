import { SHAPES, type PitchShape } from '@/lib/courts';

/** Desenho da quadra do esporte, numa lista com os nomes de `SHAPES`. O valor vai no FormData como `shape`. */
export function ShapeSelect({
  value,
  onChange,
  describedBy,
}: {
  value: PitchShape;
  onChange: (v: PitchShape) => void;
  describedBy?: string;
}) {
  return (
    <label className="field">
      <span>Desenho da quadra</span>
      <select
        className="input"
        name="shape"
        value={value}
        aria-describedby={describedBy}
        onChange={(e) => {
          const next = SHAPES.find((s) => s.key === e.target.value);
          if (next) onChange(next.key);
        }}
      >
        {SHAPES.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}
