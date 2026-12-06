/** Small 1.5px line icons for UI chrome (no emoji). Decorative: always aria-hidden. */
export type IconName =
  | 'back'
  | 'arrow'
  | 'map'
  | 'progress'
  | 'avatar'
  | 'settings'
  | 'soundOn'
  | 'soundOff'
  | 'star'
  | 'check'
  | 'pause'
  | 'hint';

const PATHS: Record<IconName, string> = {
  back: 'M15 6l-6 6 6 6',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  map: 'M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20',
  progress:
    'M8 3h8v5a4 4 0 0 1-8 0V3zM12 12v4M8.5 20h7M10 16h4l.5 4h-5l.5-4zM8 5H5v1.5A2.5 2.5 0 0 0 8 9M16 5h3v1.5A2.5 2.5 0 0 1 16 9',
  avatar: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-1.8 3.1-1.9-.7a7 7 0 0 1-1.6.9L15.4 20h-3.6l-.3-2a7 7 0 0 1-1.6-.9l-1.9.7-1.8-3.1 1.6-1.2a7 7 0 0 1 0-1.9L6.2 10.4 8 7.3l1.9.7a7 7 0 0 1 1.6-.9l.3-2.1h3.6l.3 2.1a7 7 0 0 1 1.6.9l1.9-.7 1.8 3.1-1.6 1.2a7 7 0 0 1 0 1.9z',
  soundOn: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  soundOff: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4v-5zM16 9.5l5 5M21 9.5l-5 5',
  star: 'M12 2.6l2.41 6.68 7.1.23-5.61 4.36 1.98 6.82L12 16.7l-5.88 3.99 1.98-6.82-5.61-4.36 7.1-.23z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  pause: 'M9 5v14M15 5v14',
  // A light bulb.
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V17h5v-1.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
