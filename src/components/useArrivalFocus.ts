import { useEffect, type RefObject } from 'react';

let firstScreen = true;

/** Records that a screen has been shown, for screens that place focus themselves (Screen). */
export function noteScreenShown(): void {
  firstScreen = false;
}

/**
 * Moves focus to a screen's main content when it is navigated to, so keyboard and screen reader
 * users start at the top of the new screen (WCAG 2.4.3). Not on the very first screen the app
 * shows (the browser starts there anyway), and never away from something that already has focus,
 * such as a dialog the screen opened.
 */
export function useArrivalFocus(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (firstScreen) {
      firstScreen = false;
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body && document.contains(active)) return;
    ref.current?.focus({ preventScroll: true });
  }, [ref]);
}
