import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Focus management for a modal: focuses `initial` (or the first focusable element) on open and gives focus
 * back on close, to whatever had it before or to `fallback()` when that element is gone. Returns the
 * dialog's onKeyDown: Tab and Shift+Tab wrap around inside it, Escape calls `onEscape`. It is a React
 * handler (not a DOM listener) so a child, like an open combobox, can stop Escape from reaching it.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  onEscape: () => void,
  options: { initial?: RefObject<HTMLElement | null>; fallback?: () => void } = {},
): (event: KeyboardEvent<HTMLElement>) => void {
  const fallback = useRef(options.fallback);
  fallback.current = options.fallback;

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const previous = document.activeElement as HTMLElement | null;
    (options.initial?.current ?? root.querySelector<HTMLElement>(FOCUSABLE) ?? root).focus();
    return () => {
      // Let React finish removing the dialog before moving focus.
      requestAnimationFrame(() => {
        if (previous?.isConnected && previous !== document.body) previous.focus();
        else fallback.current?.();
      });
    };
  }, []); // once per open: the trap mounts with its dialog

  return (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onEscape();
      return;
    }
    const root = ref.current;
    if (event.key !== 'Tab' || !root) return;
    const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (event.shiftKey && (document.activeElement === first || document.activeElement === root)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
}
