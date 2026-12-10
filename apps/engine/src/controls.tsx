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
  maxLabel,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  /** O que aparece no lugar do número quando está no máximo (ex.: "Todos"). */
  maxLabel?: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="faixa">
      <label htmlFor={id}>
        <span>{label}</span>
        <span>{maxLabel && value >= max ? maxLabel : `${value}${unit}`}</span>
      </label>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} />
    </div>
  );
}

/** Liga e desliga. */
export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return <button type="button" role="switch" className="chave" aria-checked={checked} aria-label={label} title={label} onClick={() => onChange(!checked)} />;
}

interface Choice {
  value: string;
  label: string;
  hint?: string;
}

/** Uma escolha entre poucas, lado a lado. A dica de cada uma aparece no balão. */
export function Segmented({ label, value, options, onChange }: { label: string; value: string; options: readonly Choice[]; onChange: (next: string) => void }) {
  return (
    <div className="segmentos" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" title={option.hint} aria-checked={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Várias escolhas em fichas (as colunas de uma tabela). Com `max`, a que passa do limite não entra; com `ordered`, cada
 * ficha marcada mostra a posição dela (a ordem em que foi marcada) e o cabeçalho mostra quantas de quantas.
 */
export function MultiChips({
  label,
  value,
  options,
  max,
  ordered,
  onChange,
}: {
  label: string;
  value: readonly string[];
  options: readonly Choice[];
  max?: number;
  ordered?: boolean;
  onChange: (next: string[]) => void;
}) {
  const full = max !== undefined && value.length >= max;
  return (
    <div className="multi" role="group" aria-label={label}>
      {options.map((option) => {
        const at = value.indexOf(option.value);
        const on = at >= 0;
        return (
          <button
            key={option.value}
            type="button"
            className="ficha-opcao"
            aria-pressed={on}
            disabled={!on && full}
            title={option.hint ?? (!on && full ? `No máximo ${max}` : undefined)}
            onClick={() => onChange(on ? value.filter((item) => item !== option.value) : [...value, option.value])}
          >
            {ordered && on ? <span className="ordem">{at + 1}</span> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Uma cor: a amostra abre o seletor do sistema. */
export function ColorPick({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  return (
    <label className="cor" title={value}>
      <span className="amostra" style={{ background: value }} />
      <input type="color" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
