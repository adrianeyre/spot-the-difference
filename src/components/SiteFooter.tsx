import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { FOOTER_DIALOGS, type FooterDialog } from './footerItems';
import styles from './SiteFooter.module.css';

const loadDialogs = () => import('./FooterDialogs');
const FooterDialogs = lazy(loadDialogs);

/**
 * The footer on every screen, stuck to the bottom of the viewport: the design credit, the
 * version (which opens the changelog), and the policies. Every item opens a modal dialog
 * (ADR-0010).
 */
export function SiteFooter() {
  const [open, setOpen] = useState<FooterDialog | null>(null);
  // The dialogs load on first use, then stay mounted so closing hands focus back properly.
  const [used, setUsed] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  // Publishes the footer's height as `--site-footer-height`, so screens that fill the viewport
  // (the game, the map) leave room for it, and scrolling to focus stops above it (WCAG 2.4.11).
  // It wraps onto more lines on narrow screens, so it is measured rather than assumed.
  useEffect(() => {
    const footer = ref.current;
    const root = document.documentElement;
    if (!footer) return;
    const publish = () =>
      root.style.setProperty('--site-footer-height', `${footer.offsetHeight}px`);
    publish();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(publish);
    observer.observe(footer);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--site-footer-height');
    };
  }, []);

  const content = (key: FooterDialog) => {
    if (key === 'design')
      return (
        <>
          <span className={styles.github} aria-hidden="true" />
          {FOOTER_DIALOGS.design.label}
        </>
      );
    if (key === 'changelog') return `Version: ${__APP_VERSION__}`;
    return FOOTER_DIALOGS[key].label;
  };

  return (
    <footer ref={ref} className={styles.footer} data-testid="site-footer">
      {/* Fetch the dialogs as soon as the footer is approached, so a click opens one at once. */}
      <nav aria-label="About Spot the Difference" onPointerOver={loadDialogs} onFocus={loadDialogs}>
        <ul className={styles.list}>
          {(Object.keys(FOOTER_DIALOGS) as FooterDialog[]).map((key) => (
            <li key={key}>
              <button
                type="button"
                aria-haspopup="dialog"
                // The version also says what it opens; the name starts with the visible text
                // (WCAG 2.5.3).
                aria-label={
                  key === 'changelog' ? `Version: ${__APP_VERSION__}, changelog` : undefined
                }
                className={[
                  styles.link,
                  key === 'design' ? styles.strong : '',
                  key === 'changelog' ? styles.version : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={(e) => {
                  opener.current = e.currentTarget;
                  setUsed(true);
                  setOpen(key);
                }}
              >
                {content(key)}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {used && (
        <Suspense fallback={null}>
          <FooterDialogs open={open} onClose={() => setOpen(null)} opener={opener} />
        </Suspense>
      )}
    </footer>
  );
}
