import styles from './Stars.module.css';

/** 0–3 star rating (fine brass SVG stars) with an accessible text equivalent. */
export function Stars({ count, size = 'md' }: { count: number; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      className={[styles.stars, styles[size]].join(' ')}
      role="img"
      aria-label={`${count} of 3 stars`}
    >
      {[1, 2, 3].map((i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={i <= count ? styles.on : styles.off}
        >
          <path d="M12 2.6l2.41 6.68 7.1.23-5.61 4.36 1.98 6.82L12 16.7l-5.88 3.99 1.98-6.82-5.61-4.36 7.1-.23z" />
        </svg>
      ))}
    </span>
  );
}
