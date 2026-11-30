import { useEffect, useId, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { Alert, Panel, Status } from './ui';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = [
  ['Mo', 'Monday'],
  ['Tu', 'Tuesday'],
  ['We', 'Wednesday'],
  ['Th', 'Thursday'],
  ['Fr', 'Friday'],
  ['Sa', 'Saturday'],
  ['Su', 'Sunday'],
];
const pad = (n: number) => String(n).padStart(2, '0');
/** Local calendar date as YYYY-MM-DD. */
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

/** Weeks of the month as rows of dates (null for padding), weeks starting on Monday. */
function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const lead = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** A read-only input plus a calendar popup: month navigation, and no dates before today. */
function DatePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ year: 2000, month: 0 });
  const inputId = useId();
  const headingId = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const today = open ? startOfToday() : null;

  function show() {
    const base = value ? new Date(`${value}T00:00:00`) : startOfToday();
    setView({ year: base.getFullYear(), month: base.getMonth() });
    setOpen(true);
  }
  function close() {
    setOpen(false);
    opener.current?.focus();
  }
  function shift(delta: number) {
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }
  const atCurrentMonth =
    today !== null && view.year === today.getFullYear() && view.month === today.getMonth();

  return (
    <div className="relative flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm">
        Delivery date
      </label>
      <div className="flex gap-2">
        <input id={inputId} readOnly value={value} placeholder="YYYY-MM-DD" className="app-input" />
        <button
          ref={opener}
          type="button"
          className="app-btn app-btn-secondary shrink-0"
          aria-expanded={open}
          onClick={() => (open ? close() : show())}
        >
          Choose date
        </button>
      </div>
      {open && today && (
        <div
          role="dialog"
          aria-label="Choose delivery date"
          className="app-card absolute top-full left-0 z-20 mt-1 w-[19rem] max-w-full p-3"
          onKeyDown={(e) => e.key === 'Escape' && close()}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              className="app-btn app-btn-secondary px-2 py-1"
              aria-label="Previous month"
              disabled={atCurrentMonth}
              onClick={() => shift(-1)}
            >
              ‹
            </button>
            <h3 id={headingId} aria-live="polite" className="font-semibold">
              {MONTHS[view.month]} {view.year}
            </h3>
            <button
              type="button"
              className="app-btn app-btn-secondary px-2 py-1"
              aria-label="Next month"
              onClick={() => shift(1)}
            >
              ›
            </button>
          </div>
          <table role="grid" aria-labelledby={headingId} className="w-full text-center text-sm">
            <thead>
              <tr>
                {WEEKDAYS.map(([short, long]) => (
                  <th key={short} scope="col" abbr={long} className="py-1 font-medium text-app-muted">
                    {short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(view.year, view.month).map((week, w) => (
                <tr key={w}>
                  {week.map((day, i) => (
                    <td key={i} className="p-0.5">
                      {day && (
                        <button
                          type="button"
                          aria-label={`${day.getDate()} ${MONTHS[day.getMonth()]} ${day.getFullYear()}`}
                          aria-current={iso(day) === iso(today) ? 'date' : undefined}
                          aria-pressed={iso(day) === value}
                          disabled={day < today}
                          onClick={() => {
                            onChange(iso(day));
                            close();
                          }}
                          className={[
                            'size-8 rounded disabled:cursor-not-allowed disabled:text-app-line-strong',
                            iso(day) === value
                              ? 'bg-app-accent text-app-on-accent'
                              : 'enabled:hover:bg-app-raised',
                            iso(day) === iso(today) ? 'font-bold underline' : '',
                          ].join(' ')}
                        >
                          {day.getDate()}
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const SPEEDS = ['Standard (3–5 days)', 'Express (1–2 days)', 'Overnight'];

/** A select-only combobox with an ARIA listbox: click or use the arrow keys, Enter and Escape. */
function SpeedSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const labelId = useId();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [open]);

  function openList() {
    setActive(Math.max(0, SPEEDS.indexOf(value)));
    setOpen(true);
  }
  function pick(i: number) {
    onChange(SPEEDS[i]!);
    setOpen(false);
  }
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) return openList();
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : SPEEDS.length - 1)) % SPEEDS.length);
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div ref={box} className="relative flex flex-col gap-1">
      <span id={labelId} className="text-sm">
        Shipping speed
      </span>
      <button
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-haspopup="listbox"
        aria-controls={listId}
        aria-expanded={open}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className="app-input flex items-center justify-between text-left"
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
      >
        {value}
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 shrink-0" fill="currentColor">
          <path d="M5.5 7.5 10 12l4.5-4.5z" />
        </svg>
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          className="app-card absolute top-full right-0 left-0 z-20 mt-1 p-1"
        >
          {SPEEDS.map((s, i) => (
            <li
              key={s}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={s === value}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(i)}
              onMouseEnter={() => setActive(i)}
              className={[
                'cursor-pointer rounded px-2 py-1.5 text-sm',
                i === active ? 'bg-app-raised' : '',
                s === value ? 'font-semibold' : '',
              ].join(' ')}
            >
              {s}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Delivery preferences: date picker, range slider, switch and custom select, saved together. */
export function PreferencesForm() {
  const [date, setDate] = useState('');
  const [budget, setBudget] = useState(250);
  const [notify, setNotify] = useState(false);
  const [speed, setSpeed] = useState(SPEEDS[0]!);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const sliderId = useId();
  const switchLabel = useId();

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date) {
      setStatus('');
      return setError('Choose a delivery date.');
    }
    setError('');
    setStatus(
      `Saved: delivery on ${date}, budget €${budget} per month, email notifications ${notify ? 'on' : 'off'}, shipping ${speed}.`,
    );
  }

  return (
    <Panel title="Delivery preferences" description="Custom controls: none of these is a plain text input.">
      <form
        onSubmit={onSubmit}
        noValidate
        className="grid gap-4 sm:grid-cols-2"
        aria-label="Delivery preferences"
      >
        <DatePicker value={date} onChange={setDate} />
        <SpeedSelect value={speed} onChange={setSpeed} />
        <div className="flex flex-col gap-1">
          <label htmlFor={sliderId} className="text-sm">
            Monthly budget
          </label>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={1000}
            step={10}
            value={budget}
            aria-valuetext={`€${budget}`}
            onChange={(e) => setBudget(Number(e.target.value))}
            className="accent-app-accent"
          />
          <p className="text-sm font-semibold">€{budget} per month</p>
        </div>
        <div className="flex items-center gap-3 self-end">
          <button
            type="button"
            role="switch"
            aria-checked={notify}
            aria-labelledby={switchLabel}
            onClick={() => setNotify((n) => !n)}
            className={[
              'relative h-6 w-11 shrink-0 rounded-full border border-app-line-strong',
              notify ? 'bg-app-accent' : 'bg-app-raised',
            ].join(' ')}
          >
            <span
              aria-hidden="true"
              className={[
                'absolute top-0.5 size-4.5 rounded-full bg-app-surface motion-safe:transition-[left]',
                notify ? 'left-5.5' : 'left-0.5',
              ].join(' ')}
            />
          </button>
          <span id={switchLabel} className="text-sm">
            Email notifications
          </span>
          <span className="text-xs text-app-muted">{notify ? 'On' : 'Off'}</span>
        </div>
        <div className="sm:col-span-2">
          <button type="submit" className="app-btn">
            Save preferences
          </button>
        </div>
      </form>
      {error && <Alert>{error}</Alert>}
      <Status>{status}</Status>
    </Panel>
  );
}
