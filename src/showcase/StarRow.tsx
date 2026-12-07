import './star-row.css';

const STAR =
  'M12 2.6l2.41 6.68 7.1.23-5.61 4.36 1.98 6.82L12 16.7l-5.88 3.99 1.98-6.82-5.61-4.36 7.1-.23z';

/** The game's brass stars (Stars.tsx) for a stage: each fills in turn, left to right. */
export function StarRow({ count, size = 30 }: { count: number; size?: number }) {
  return (
    <span className="sd-stars" aria-hidden="true">
      {[1, 2, 3].map((i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          width={size}
          height={size}
          className="sd-stars__star"
          data-on={i <= count}
          style={{ transitionDelay: i <= count ? `${300 + (i - 1) * 160}ms` : '0ms' }}
        >
          <path d={STAR} />
        </svg>
      ))}
    </span>
  );
}
