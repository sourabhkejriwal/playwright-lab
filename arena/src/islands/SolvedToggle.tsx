import { useState } from 'react';
import { api } from './api';

interface Props {
  slug: string;
  initiallySolved: boolean;
  xp: number;
}

/** Self-reported progress: the learner marks a challenge solved once their own test passes. */
export default function SolvedToggle({ slug, initiallySolved, xp }: Props) {
  const [solved, setSolved] = useState(initiallySolved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      await api('/api/progress', { body: { slug, solved: !solved } });
      setSolved(!solved);
    } catch {
      setError('Could not save your progress.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={solved ? 'term-btn term-btn-quiet' : 'term-btn'}
        aria-pressed={solved}
        onClick={toggle}
        disabled={busy}
      >
        {solved ? '✓ Solved' : 'Mark as solved'}
      </button>
      <span className="text-xs text-dim" role="status">
        {solved ? `+${xp} xp earned` : 'mark it once your own test passes'}
      </span>
      {error && (
        <span role="alert" className="text-xs text-fail">
          {error}
        </span>
      )}
    </div>
  );
}
