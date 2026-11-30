/**
 * Server-rendered islands are visible before React has attached its event handlers. Typing or clicking in that
 * gap is silently lost. Wrapping an island in a disabled <fieldset> until it hydrates disables every control
 * inside it, so Playwright's actionability checks (enabled, editable) wait for hydration on their own.
 */
import { useEffect, useState, type ComponentType } from 'react';

export function withHydration<P extends object>(Island: ComponentType<P>): ComponentType<P> {
  function Hydrated(props: P) {
    const [ready, setReady] = useState(false);
    useEffect(() => setReady(true), []);
    return (
      <fieldset disabled={!ready} className="contents">
        <Island {...props} />
      </fieldset>
    );
  }
  Hydrated.displayName = `Hydrated(${Island.displayName ?? Island.name})`;
  return Hydrated;
}
