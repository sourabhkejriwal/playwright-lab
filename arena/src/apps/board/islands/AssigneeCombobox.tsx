import { useId, useState, type KeyboardEvent } from 'react';
import { MEMBERS } from '../data';

interface Props {
  label: string;
  value: string | null;
  onChange: (memberId: string | null) => void;
  error?: string;
}

/**
 * An ARIA 1.2 combobox with a filtered listbox: type to filter, ArrowUp/ArrowDown to move, Enter to pick,
 * Escape to close the list. Leaving it empty means unassigned.
 */
export function AssigneeCombobox({ label, value, onChange, error }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const selectedName = MEMBERS.find((m) => m.id === value)?.name ?? '';
  const [text, setText] = useState(selectedName);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const query = text.trim().toLowerCase();
  const options = MEMBERS.filter(
    (m) => !query || m.name.toLowerCase().includes(query) || query === selectedName.toLowerCase(),
  );
  const activeOption = open ? options[Math.min(active, options.length - 1)] : undefined;

  function pick(memberId: string | null) {
    onChange(memberId);
    setText(MEMBERS.find((m) => m.id === memberId)?.name ?? '');
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(0);
        return;
      }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive(
        (i) => (Math.min(i, options.length - 1) + step + options.length) % Math.max(1, options.length),
      );
    } else if (event.key === 'Enter') {
      // Enter picks the highlighted person rather than submitting the form.
      if (open && activeOption) {
        event.preventDefault();
        pick(activeOption.id);
      }
    } else if (event.key === 'Escape' && open) {
      // Close the list only; the dialog around it stays open.
      event.stopPropagation();
      setOpen(false);
    }
  }

  function onBlur() {
    setOpen(false);
    if (!query) return pick(null);
    const exact = MEMBERS.find((m) => m.name.toLowerCase() === query);
    if (exact) pick(exact.id);
    else setText(selectedName);
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={activeOption ? `${id}-${activeOption.id}` : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-hint`}
        aria-invalid={error ? true : undefined}
        className="app-input"
        value={text}
        placeholder="Unassigned"
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label={`${label} options`}
        hidden={!open}
        className="absolute top-full right-0 left-0 z-10 mt-1 max-h-56 overflow-auto rounded-lg border border-app-line bg-app-surface py-1"
      >
        {options.length === 0 ? (
          <li className="px-3 py-2 text-sm text-app-muted">No one matches “{text.trim()}”.</li>
        ) : (
          options.map((m) => (
            <li
              key={m.id}
              id={`${id}-${m.id}`}
              role="option"
              aria-selected={m.id === value}
              // mousedown would blur the input first; keep focus so the click can pick.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(m.id)}
              className={`cursor-pointer px-3 py-2 text-sm ${m.id === activeOption?.id ? 'bg-app-raised' : ''} ${
                m.id === value ? 'font-semibold' : ''
              }`}
            >
              {m.name}
            </li>
          ))
        )}
      </ul>
      {error ? (
        <p id={`${id}-error`} className="text-xs text-app-danger">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-xs text-app-muted">
          Leave empty for unassigned.
        </p>
      )}
    </div>
  );
}
