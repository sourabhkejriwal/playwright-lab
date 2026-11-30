import { useId, useState, type KeyboardEvent } from 'react';

interface Props {
  label: string;
  value: string[];
  onChange: (labels: string[]) => void;
  max?: number;
  suggestions?: readonly string[];
  error?: string;
}

/** Labels as chips: Enter adds what was typed, Backspace in an empty input removes the last chip. */
export function TagInput({ label, value, onChange, max = 6, suggestions = [], error }: Props) {
  const id = useId();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const shown = problem ?? error ?? null;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      // Enter adds a label instead of submitting the form.
      event.preventDefault();
      const tag = text.trim().toLowerCase().replace(/\s+/g, ' ');
      if (!tag) return;
      if (value.includes(tag)) return setProblem(`“${tag}” is already added.`);
      if (tag.length > 20) return setProblem('Labels must be at most 20 characters.');
      if (value.length >= max) return setProblem(`A task can have at most ${max} labels.`);
      onChange([...value, tag]);
      setText('');
      setProblem(null);
    } else if (event.key === 'Backspace' && text === '' && value.length > 0) {
      onChange(value.slice(0, -1));
      setProblem(null);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div
        className="app-input flex flex-wrap items-center gap-1.5 py-1.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-app-accent"
        aria-invalid={shown ? true : undefined}
      >
        {value.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Selected labels">
            {value.map((tag) => (
              <li
                key={tag}
                className="inline-flex items-center gap-1 rounded-full bg-app-raised py-0.5 pr-1 pl-2.5 text-xs font-medium"
              >
                {tag}
                <button
                  type="button"
                  className="grid size-5 place-items-center rounded-full text-app-muted hover:bg-app-line hover:text-app-text"
                  aria-label={`Remove label ${tag}`}
                  onClick={() => onChange(value.filter((t) => t !== tag))}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 12 12"
                    className="size-2.5 stroke-current"
                    strokeWidth="1.75"
                  >
                    <path d="M2 2l8 8M10 2l-8 8" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          id={id}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setProblem(null);
          }}
          onKeyDown={onKeyDown}
          className="min-w-24 flex-1 bg-transparent py-0.5 outline-none"
          aria-describedby={`${id}-hint${shown ? ` ${id}-error` : ''}`}
          aria-invalid={shown ? true : undefined}
          autoComplete="off"
        />
      </div>
      <p id={`${id}-hint`} className="text-xs text-app-muted">
        Press Enter to add, Backspace to remove the last one.
        {suggestions.length > 0 && ` In use: ${suggestions.join(', ')}.`}
      </p>
      {shown && (
        <p id={`${id}-error`} role="alert" className="text-xs text-app-danger">
          {shown}
        </p>
      )}
    </div>
  );
}
