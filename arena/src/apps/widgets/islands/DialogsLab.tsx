import { useEffect, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react';
import { Alert, Panel, Status, ready } from './ui';

function DialogsLab() {
  return (
    <>
      <NativeDialogs />
      <InviteModal />
      <ProfileForm />
    </>
  );
}

/** alert(), confirm() and prompt(): the browser's own dialogs, which block the page until answered. */
function NativeDialogs() {
  const [project, setProject] = useState('Apollo');
  const [draft, setDraft] = useState<string | null>('Q3 roadmap');
  const [status, setStatus] = useState('');

  function notice() {
    window.alert('Scheduled maintenance: Saturday 02:00–04:00 UTC.');
    setStatus('Maintenance notice acknowledged.');
  }

  function deleteDraft() {
    if (!draft) return;
    if (window.confirm(`Delete the draft "${draft}"? This cannot be undone.`)) {
      setStatus(`Draft "${draft}" deleted.`);
      setDraft(null);
    } else {
      setStatus(`Kept the draft "${draft}".`);
    }
  }

  function rename() {
    const name = window.prompt('New project name', project);
    if (name === null) return setStatus('Rename cancelled.');
    if (!name.trim()) return setStatus("The project name can't be empty.");
    setProject(name.trim());
    setStatus(`Project renamed to "${name.trim()}".`);
  }

  return (
    <Panel
      title="Project settings"
      description="Each button opens a native browser dialog: alert, confirm or prompt."
    >
      <dl className="grid grid-cols-[7rem_1fr] gap-1 text-sm">
        <dt className="text-app-muted">Project</dt>
        <dd>{project}</dd>
        <dt className="text-app-muted">Draft</dt>
        <dd>{draft ?? 'none'}</dd>
      </dl>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="app-btn app-btn-secondary" onClick={notice}>
          Show maintenance notice
        </button>
        <button type="button" className="app-btn app-btn-danger" onClick={deleteDraft} disabled={!draft}>
          Delete draft
        </button>
        <button type="button" className="app-btn" onClick={rename}>
          Rename project
        </button>
      </div>
      <Status>{status}</Status>
    </Panel>
  );
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** A custom modal: role="dialog" + aria-modal, focus moved in, Tab kept inside, Escape closes, focus restored. */
function InviteModal() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) dialog.current?.querySelector<HTMLInputElement>('input')?.focus();
  }, [open]);

  function close(message: string) {
    setOpen(false);
    setError('');
    setStatus(message);
    opener.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close('Invitation cancelled.');
      return;
    }
    if (event.key !== 'Tab' || !dialog.current) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const role = String(form.get('role') ?? 'Viewer');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setError('Enter a valid email address.');
    close(`Invitation sent to ${email} as ${role}.`);
  }

  return (
    <Panel
      title="Team members"
      description="A custom modal (not a native dialog): focus moves into it, Tab stays inside, Escape closes it."
    >
      <div>
        <button ref={opener} type="button" className="app-btn" onClick={() => setOpen(true)}>
          Invite teammate
        </button>
      </div>
      <Status>{status}</Status>
      {open && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-app-text/50 p-4">
          <div
            ref={dialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-title"
            onKeyDown={onKeyDown}
            className="app-card w-full max-w-md p-5"
          >
            <h3 id="invite-title" className="mb-3 text-lg font-semibold">
              Invite a teammate
            </h3>
            <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
              {error && <Alert>{error}</Alert>}
              <label className="flex flex-col gap-1 text-sm">
                Email address
                <input
                  name="email"
                  type="email"
                  className="app-input"
                  aria-invalid={error ? true : undefined}
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Role
                <select name="role" className="app-input" defaultValue="Viewer">
                  <option>Viewer</option>
                  <option>Editor</option>
                  <option>Admin</option>
                </select>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="app-btn app-btn-secondary"
                  onClick={() => close('Invitation cancelled.')}
                >
                  Cancel
                </button>
                <button type="submit" className="app-btn">
                  Send invite
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Panel>
  );
}

const SAVED = { name: 'Sam Rivera', bio: 'Release manager. Coffee first, then CI.' };

/** A form that warns before you leave with unsaved changes, through the browser's beforeunload dialog. */
function ProfileForm() {
  const [saved, setSaved] = useState(SAVED);
  const [name, setName] = useState(SAVED.name);
  const [bio, setBio] = useState(SAVED.bio);
  const [status, setStatus] = useState('');
  const dirty = name !== saved.name || bio !== saved.bio;

  useEffect(() => {
    if (!dirty) return;
    // preventDefault() is the standard way to ask the browser to confirm before leaving.
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [dirty]);

  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved({ name, bio });
    setStatus(`Profile saved for ${name}.`);
  }

  return (
    <Panel
      title="Edit profile"
      description="Change a field, then try to leave the page: the browser asks first (a beforeunload dialog)."
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-3" aria-label="Edit profile">
        <label className="flex flex-col gap-1 text-sm">
          Display name
          <input className="app-input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Bio
          <textarea className="app-input" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} />
        </label>
        <p className={dirty ? 'text-sm font-semibold text-app-warning' : 'text-sm text-app-muted'}>
          {dirty ? 'Unsaved changes' : 'All changes saved'}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className="app-btn" disabled={!dirty}>
            Save profile
          </button>
          <a href="/apps/widgets">Leave to the Widget Lab index</a>
        </div>
      </form>
      <Status>{status}</Status>
    </Panel>
  );
}

export default ready(DialogsLab);
