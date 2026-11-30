import { useEffect, useId, useState } from 'react';

interface Props {
  value: number;
  max: number;
  onChange: (value: number) => void;
  /** Accessible name of the input ("Quantity", "Quantity for Peak Beanie"). */
  label: string;
  /** Appended to the button names: "Increase quantity of Peak Beanie". */
  of?: string;
  disabled?: boolean;
  /** Show the label visibly (otherwise it is for screen readers only). */
  showLabel?: boolean;
}

/** − [n] + : a number input between two buttons. Typed values commit on blur or Enter. */
export function QuantityStepper({ value, max, onChange, label, of, disabled, showLabel }: Props) {
  const id = useId();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const suffix = of ? ` of ${of}` : '';

  function commit() {
    const n = Math.min(Math.max(1, Math.trunc(Number(text)) || 1), Math.max(1, max));
    setText(String(n));
    if (n !== value) onChange(n);
  }

  const btn =
    'flex h-9 w-9 items-center justify-center text-lg text-app-text disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className={showLabel ? 'text-sm font-semibold' : 'sr-only'}>
        {label}
      </label>
      <div className="inline-flex w-fit items-center rounded-lg border border-app-line-strong bg-app-surface">
        <button
          type="button"
          className={btn}
          aria-label={`Decrease quantity${suffix}`}
          disabled={disabled || value <= 1}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={max}
          disabled={disabled}
          className="h-9 w-12 border-x border-app-line bg-transparent text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            }
          }}
        />
        <button
          type="button"
          className={btn}
          aria-label={`Increase quantity${suffix}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  );
}
