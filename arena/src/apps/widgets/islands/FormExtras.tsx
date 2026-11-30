import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Panel, Status } from './ui';

const MENU: { label: string; children?: string[] }[] = [
  { label: 'Analytics' },
  { label: 'Integrations', children: ['Slack', 'GitHub', 'Jira'] },
  { label: 'Billing' },
];

/** A menu that opens on hover (or click), with a nested submenu that also opens on hover. */
export function HoverMenu() {
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const button = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    setSub(null);
  }
  function choose(path: string[]) {
    close();
    setStatus(`Opened Products › ${path.join(' › ')}`);
    button.current?.focus();
  }
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' && open) {
      close();
      button.current?.focus();
    }
  }

  return (
    <Panel
      title="Navigation"
      description="Hover Products to open its menu; hover Integrations for the submenu."
    >
      <div
        className="relative self-start"
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={close}
        onKeyDown={onKeyDown}
      >
        <button
          ref={button}
          type="button"
          className="app-btn app-btn-secondary"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          Products ▾
        </button>
        {open && (
          <ul role="menu" aria-label="Products" className="app-card absolute top-full left-0 z-20 w-48 p-1">
            {MENU.map((item) => (
              <li
                key={item.label}
                role="none"
                className="relative"
                onMouseEnter={() => setSub(item.children ? item.label : null)}
              >
                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup={item.children ? 'menu' : undefined}
                  aria-expanded={item.children ? sub === item.label : undefined}
                  onClick={() =>
                    item.children
                      ? setSub((s) => (s === item.label ? null : item.label))
                      : choose([item.label])
                  }
                  className="flex w-full justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-app-raised"
                >
                  {item.label}
                  {item.children && <span aria-hidden="true">›</span>}
                </button>
                {item.children && sub === item.label && (
                  <ul
                    role="menu"
                    aria-label={item.label}
                    className="app-card z-30 ml-3 p-1 sm:absolute sm:top-0 sm:left-full sm:ml-0 sm:w-40"
                  >
                    {item.children.map((child) => (
                      <li key={child} role="none">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => choose([item.label, child])}
                          className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-app-raised"
                        >
                          {child}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Status>{status}</Status>
    </Panel>
  );
}

/** A tooltip shown while its trigger is hovered or focused, linked with aria-describedby. */
export function PhoneTooltip() {
  const [show, setShow] = useState(false);
  const tipId = useId();
  const inputId = useId();
  return (
    <Panel title="Contact details" description="Hover or focus the ⓘ button to see why we ask.">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label htmlFor={inputId} className="text-sm">
            Phone number
          </label>
          <span className="relative">
            <button
              type="button"
              aria-label="Why we ask for a phone number"
              aria-describedby={show ? tipId : undefined}
              onMouseEnter={() => setShow(true)}
              onMouseLeave={() => setShow(false)}
              onFocus={() => setShow(true)}
              onBlur={() => setShow(false)}
              onKeyDown={(e) => e.key === 'Escape' && setShow(false)}
              className="rounded-full px-1 text-app-accent"
            >
              ⓘ
            </button>
            {show && (
              <span
                id={tipId}
                role="tooltip"
                className="absolute bottom-full left-1/2 z-20 mb-1 w-56 -translate-x-1/2 rounded bg-app-text px-2 py-1 text-xs text-app-surface"
              >
                We only call if there's a problem with your delivery.
              </span>
            )}
          </span>
        </div>
        <input id={inputId} type="tel" className="app-input" autoComplete="tel" />
      </div>
    </Panel>
  );
}

const REFERRAL = 'https://arena.example.test/r/WIDGET-42';

/** Copies a value with the async Clipboard API and confirms with a status message. */
export function CopyLink() {
  const [status, setStatus] = useState('');
  const inputId = useId();
  async function copy() {
    try {
      await navigator.clipboard.writeText(REFERRAL);
      setStatus('Copied!');
    } catch {
      setStatus('Copy failed: the browser blocked clipboard access.');
    }
  }
  return (
    <Panel title="Invite friends" description="Share your referral link.">
      <label htmlFor={inputId} className="text-sm">
        Referral link
      </label>
      <div className="flex gap-2">
        <input id={inputId} readOnly value={REFERRAL} className="app-input font-mono text-xs" />
        <button type="button" className="app-btn shrink-0" onClick={() => void copy()}>
          Copy link
        </button>
      </div>
      <Status>{status}</Status>
    </Panel>
  );
}

const COMMANDS = ['Create invoice', 'Export orders', 'Invite teammate', 'Open settings', 'View audit log'];

/** A native <dialog> opened with showModal(): focus trap, Escape and the backdrop come for free. */
function ModalDialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="app-card m-auto w-[min(30rem,calc(100%-2rem))] p-5 text-app-text backdrop:bg-app-text/50"
    >
      <h2 id={titleId} className="mb-3 text-lg font-semibold">
        {title}
      </h2>
      {children}
    </dialog>
  );
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/** Global shortcuts: `?` opens the help dialog, Ctrl+K (⌘K on a Mac) the command palette. */
export function Shortcuts() {
  const [help, setHelp] = useState(false);
  const [palette, setPalette] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [status, setStatus] = useState('');
  const listId = useId();
  const matches = COMMANDS.filter((c) => c.toLowerCase().includes(query.trim().toLowerCase()));

  useEffect(() => {
    function onKey(e: globalThis.KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setHelp(false);
        setQuery('');
        setActive(0);
        setPalette(true);
      } else if (e.key === '?' && !isTyping(e.target) && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setHelp(true);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function run(command: string | undefined) {
    if (!command) return;
    setPalette(false);
    setStatus(`Ran command: ${command}`);
  }
  function onPaletteKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!matches.length) return;
      setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(matches[active]);
    }
  }

  return (
    <Panel
      title="Keyboard shortcuts"
      description={
        <>
          Press <Kbd>?</Kbd> anywhere outside a text field for help, or <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd> for the
          command palette.
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <button type="button" className="app-btn app-btn-secondary" onClick={() => setHelp(true)}>
          Show shortcuts
        </button>
        <button
          type="button"
          className="app-btn app-btn-secondary"
          onClick={() => {
            setQuery('');
            setActive(0);
            setPalette(true);
          }}
        >
          Open command palette
        </button>
      </div>
      <Status>{status}</Status>

      <ModalDialog open={help} onClose={() => setHelp(false)} title="Keyboard shortcuts">
        <dl className="mb-4 grid grid-cols-[6rem_1fr] gap-2 text-sm">
          <dt>
            <Kbd>?</Kbd>
          </dt>
          <dd>Show this help</dd>
          <dt>
            <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd>
          </dt>
          <dd>Open the command palette</dd>
          <dt>
            <Kbd>Esc</Kbd>
          </dt>
          <dd>Close a dialog</dd>
        </dl>
        <button type="button" className="app-btn" onClick={() => setHelp(false)}>
          Close
        </button>
      </ModalDialog>

      <ModalDialog open={palette} onClose={() => setPalette(false)} title="Command palette">
        {palette && (
          <>
            <input
              autoFocus
              role="combobox"
              aria-label="Search commands"
              aria-expanded="true"
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={matches.length ? `${listId}-${active}` : undefined}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onPaletteKey}
              placeholder="Type a command…"
              className="app-input mb-2"
            />
            <ul id={listId} role="listbox" aria-label="Commands" className="flex flex-col gap-0.5">
              {matches.map((c, i) => (
                <li
                  key={c}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onClick={() => run(c)}
                  onMouseEnter={() => setActive(i)}
                  className={[
                    'cursor-pointer rounded px-2 py-1.5 text-sm',
                    i === active ? 'bg-app-raised' : '',
                  ].join(' ')}
                >
                  {c}
                </li>
              ))}
              {matches.length === 0 && (
                <li className="px-2 py-1.5 text-sm text-app-muted">No matching commands</li>
              )}
            </ul>
          </>
        )}
      </ModalDialog>
    </Panel>
  );
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-app-line-strong bg-app-raised px-1.5 py-0.5 font-mono text-xs">
      {children}
    </kbd>
  );
}
