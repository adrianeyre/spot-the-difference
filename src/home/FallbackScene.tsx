import styles from './FallbackScene.module.css';

/** A few soft conifers, drawn as simple silhouettes. */
function Pines({ x, y, s, fill }: { x: number; y: number; s: number; fill: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill={fill}>
      <path d="M0 0 L 14 -46 L 28 0Z" />
      <path d="M22 4 L 38 -58 L 54 4Z" />
      <path d="M48 2 L 60 -36 L 72 2Z" />
    </g>
  );
}

/**
 * Instant SVG landscape shown before (and instead of) the 3D hero (H2): a calm, muted valley at
 * first light, in the same paper-and-pine palette as the rest of the UI.
 */
export function FallbackScene() {
  return (
    <div className={styles.scene} aria-hidden="true">
      <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" className={styles.svg}>
        <defs>
          <linearGradient id="home-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#dfe6e3" />
            <stop offset="0.5" stopColor="#efebe1" />
            <stop offset="1" stopColor="#f3ede1" />
          </linearGradient>
          <radialGradient id="home-sun" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#f7ecd2" />
            <stop offset="0.45" stopColor="#f2e3c0" stopOpacity="0.75" />
            <stop offset="1" stopColor="#f2e3c0" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="home-lake" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#c9d6d2" />
            <stop offset="1" stopColor="#dde3dc" />
          </linearGradient>
        </defs>
        <rect width="1200" height="800" fill="url(#home-sky)" />
        <circle cx="860" cy="300" r="220" fill="url(#home-sun)" />
        <g className={styles.clouds} fill="#f8f5ee" opacity="0.7">
          <ellipse cx="260" cy="190" rx="150" ry="14" />
          <ellipse cx="330" cy="176" rx="90" ry="10" />
          <ellipse cx="760" cy="140" rx="120" ry="10" />
        </g>
        {/* Distant ridges fade into the haze. */}
        <path
          d="M0 470 L 140 400 L 230 430 L 360 360 L 470 420 L 600 370 L 720 410 L 860 350 L 990 405 L 1100 380 L 1200 410 V 800 H 0Z"
          fill="#c3cdc8"
        />
        <path
          d="M0 500 Q 160 440 320 480 T 640 470 T 960 450 T 1200 470 V 800 H 0Z"
          fill="#a9b8af"
        />
        <path d="M380 560 Q 620 530 860 560 Q 640 590 380 560Z" fill="url(#home-lake)" />
        <path
          d="M0 560 Q 220 500 430 545 T 820 540 T 1200 520 V 800 H 0Z"
          fill="#8ea392"
          opacity="0.95"
        />
        <Pines x={150} y={548} s={1.1} fill="#5f7a69" />
        <Pines x={930} y={535} s={0.9} fill="#5f7a69" />
        <path d="M0 640 Q 300 590 600 630 T 1200 610 V 800 H 0Z" fill="#6f8a77" />
        <path
          d="M560 800 C 590 740, 540 700, 600 664 S 700 620, 680 600"
          fill="none"
          stroke="#e6dfcf"
          strokeWidth="14"
          strokeLinecap="round"
          opacity="0.85"
        />
        <Pines x={60} y={700} s={1.6} fill="#3f5c4c" />
        <Pines x={1010} y={690} s={1.4} fill="#3f5c4c" />
        <path d="M0 730 Q 360 690 720 725 T 1200 715 V 800 H 0Z" fill="#4e6b59" />
      </svg>
    </div>
  );
}
