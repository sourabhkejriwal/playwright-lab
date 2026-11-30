/**
 * Product search with suggestions: the ARIA 1.2 combobox pattern (an input with role="combobox" that controls a
 * listbox). Typing fetches suggestions after a 250 ms pause; ↓/↑ move through them, Enter opens the highlighted
 * product (or searches for the text when nothing is highlighted), Escape closes the list.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { api } from '~/islands/api';
import { categoryLabel } from '../types';
import { productPath } from '../format';

interface Suggestion {
  id: string;
  name: string;
  category: string;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  onSearch: (q: string) => void;
}

const DEBOUNCE_MS = 250;

function highlight(name: string, q: string) {
  const i = name.toLowerCase().indexOf(q.trim().toLowerCase());
  if (!q.trim() || i < 0) return name;
  const end = i + q.trim().length;
  return (
    <>
      {name.slice(0, i)}
      <mark className="bg-transparent font-bold text-app-text">{name.slice(i, end)}</mark>
      {name.slice(end)}
    </>
  );
}

export function SearchBox({ value, onChange, onSearch }: Props) {
  const id = useId();
  const listId = `${id}-listbox`;
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const latest = useRef(0);
  const typed = useRef(false);

  useEffect(() => {
    if (!typed.current) return;
    const q = value.trim();
    if (q.length < 2) {
      setItems([]);
      setOpen(false);
      return;
    }
    const request = ++latest.current;
    const timer = setTimeout(async () => {
      try {
        const data = await api<{ suggestions: Suggestion[] }>(
          `/api/shop/suggestions?q=${encodeURIComponent(q)}`,
        );
        if (request !== latest.current) return; // a newer keystroke won
        setItems(data.suggestions);
        setActive(-1);
        setOpen(data.suggestions.length > 0);
      } catch {
        if (request === latest.current) setOpen(false);
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [value]);

  function choose(s: Suggestion) {
    setOpen(false);
    window.location.assign(productPath(s.id));
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(e.key === 'ArrowDown' ? 0 : items.length - 1);
        return;
      }
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((a) => (a + step + items.length) % items.length);
    } else if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault();
      choose(items[active]!);
    } else if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (value) {
        onChange('');
      }
    }
  }

  function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    latest.current++;
    setOpen(false);
    onSearch(value);
  }

  const expanded = open && items.length > 0;
  return (
    <form role="search" aria-label="Product search" onSubmit={onSubmit} className="relative flex gap-2">
      <label htmlFor={`${id}-input`} className="sr-only">
        Search products
      </label>
      <div className="relative flex-1">
        <input
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && active >= 0 ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search jackets, boots, tents…"
          className="app-input"
          value={value}
          onChange={(e) => {
            typed.current = true;
            onChange(e.target.value);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
        />
        <ul
          id={listId}
          role="listbox"
          aria-label="Suggestions"
          hidden={!expanded}
          className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border border-app-line-strong bg-app-surface py-1"
        >
          {items.map((s, i) => (
            <li
              key={s.id}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: it fires before the input's blur closes the list
              onMouseDown={(e) => {
                e.preventDefault();
                choose(s);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-sm ${
                i === active ? 'bg-app-raised' : ''
              }`}
            >
              <span>{highlight(s.name, value)}</span>
              <span aria-hidden="true" className="text-xs text-app-muted">
                {categoryLabel(s.category)}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <button type="submit" className="app-btn">
        Search
      </button>
      <p aria-live="polite" className="sr-only">
        {expanded ? `${items.length} suggestions available` : ''}
      </p>
    </form>
  );
}
