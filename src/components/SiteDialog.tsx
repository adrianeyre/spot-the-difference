import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { Button } from './Button';
import styles from './SiteDialog.module.css';

/**
 * A modal dialog on the platform's own `<dialog>`, for long reading content (the footer's
 * policies and the changelog): a title with a close button, a body that scrolls on its own and
 * can be scrolled from the keyboard, and a Close button that stays in place under it.
 *
 * `showModal()` puts it in the top layer, above the sticky footer, and makes everything behind
 * it inert. It moves focus to the close button, closes on Escape and on the backdrop, and hands
 * focus back to whatever opened it (WCAG 2.1.2, 2.4.3).
 */
export function SiteDialog({
  open,
  onClose,
  title,
  closeLabel,
  children,
  returnFocusTo,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** What the close button says to a screen reader, such as "Close cookie policy". */
  closeLabel: string;
  children: ReactNode;
  /** What gets focus back on close; by default, whatever had focus when it opened. */
  returnFocusTo?: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const returnTo = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnTo.current =
        returnFocusTo?.current ??
        (document.activeElement instanceof HTMLElement ? document.activeElement : null);
      // Where showModal is missing (jsdom), the dialog still opens, just not modally.
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    if (!open && returnTo.current) {
      returnTo.current.focus();
      returnTo.current = null;
    }
  }, [open, returnFocusTo]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={styles.dialog}
      // Escape: the platform's `cancel`, or the key itself where there is no platform dialog.
      onCancel={(event) => {
        event.preventDefault();
        closeRef.current();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeRef.current();
        }
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) closeRef.current();
      }}
    >
      {open && (
        <>
          <div className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            <button
              type="button"
              className={styles.close}
              aria-label={closeLabel}
              data-autofocus
              onClick={onClose}
            >
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                <path
                  d="M6 6l12 12M18 6L6 18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
          {/* Focusable, so the keyboard can scroll it (WCAG 2.1.1). */}
          <div
            role="region"
            aria-labelledby={titleId}
            tabIndex={0}
            data-testid="dialog-body"
            className={styles.body}
          >
            {children}
          </div>
          <div className={styles.footer}>
            <Button variant="primary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        </>
      )}
    </dialog>
  );
}
