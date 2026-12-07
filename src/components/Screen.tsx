import { useEffect, useRef, type ReactNode } from 'react';
import styles from './Screen.module.css';
import { LinkButton } from './Button';
import { Icon } from './Icon';
import { noteScreenShown } from './useArrivalFocus';

/**
 * Standard non-board screen: header with an optional back link, a page title that receives
 * focus on arrival (so keyboard and screen-reader users land at the top of the new screen).
 */
export function Screen({
  title,
  back,
  actions,
  children,
  wide = false,
  full = false,
  compact = false,
  hideTitle = false,
}: {
  title: string;
  back?: { href: string; label: string };
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  /** Use (nearly) the whole window width, for screens that lay out side by side. */
  full?: boolean;
  /** A smaller title with less space around it, so the screen fits one viewport. */
  compact?: boolean;
  hideTitle?: boolean;
}) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} · Spot the Difference`;
    h1.current?.focus({ preventScroll: false });
    noteScreenShown();
  }, [title]);
  return (
    <div className={styles.screen}>
      <header className={[styles.header, full ? styles.headerFull : ''].join(' ')}>
        {back ? (
          <LinkButton href={back.href} size="sm" variant="ghost" aria-label={back.label}>
            <Icon name="back" /> {back.label}
          </LinkButton>
        ) : (
          <span />
        )}
        <div className={styles.actions}>{actions}</div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className={[
          styles.main,
          wide ? styles.wide : '',
          full ? styles.full : '',
          compact ? styles.compact : '',
        ].join(' ')}
      >
        <h1 ref={h1} tabIndex={-1} className={hideTitle ? 'visually-hidden' : styles.title}>
          {title}
        </h1>
        {children}
      </main>
    </div>
  );
}
