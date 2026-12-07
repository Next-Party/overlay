import { useId } from "react";

/** Um controle deslizante com o valor ao lado do rótulo. */
export function Range({
  label,
  value,
  min,
  max,
  step = 5,
  unit = "%",
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="faixa">
      <label htmlFor={id}>
        <span>{label}</span>
        <span>{`${value}${unit}`}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

/** Liga e desliga. */
export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return <button type="button" role="switch" className="chave" aria-checked={checked} aria-label={label} title={label} onClick={() => onChange(!checked)} />;
}

/** Uma escolha entre poucas, lado a lado. */
export function Segmented({ label, value, options, onChange }: { label: string; value: string; options: readonly { value: string; label: string }[]; onChange: (next: string) => void }) {
  return (
    <div className="segmentos" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
