import { useId } from "react";

/** Um controle deslizante com o valor ao lado do rótulo; anda de 5 em 5. */
export function Range({ label, value, min, max, disabled, onChange }: { label: string; value: number; min: number; max: number; disabled?: boolean; onChange: (value: number) => void }) {
  const id = useId();
  return (
    <div className="faixa">
      <label htmlFor={id}>
        <span>{label}</span>
        <span>{`${value}%`}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={5} value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

/** Liga e desliga. */
export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return <button type="button" role="switch" className="chave" aria-checked={checked} aria-label={label} title={label} onClick={() => onChange(!checked)} />;
}
