import { DEFS } from './types';

/**
 * Shared gradients/filters for scene art, rendered once on any page that shows scenes. SVG
 * fragment references resolve across <svg> elements in the same document, so both images use
 * the same definitions.
 */
export function SceneDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={DEFS.shade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id={DEFS.side} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.55" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <radialGradient id={DEFS.sphere} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.35" stopColor="#fff" stopOpacity="0.05" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0.08" />
          <stop offset="1" stopColor="#000" stopOpacity="0.35" />
        </radialGradient>
        <radialGradient id={DEFS.shadow} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#1a140f" stopOpacity="0.42" />
          <stop offset="0.7" stopColor="#1a140f" stopOpacity="0.12" />
          <stop offset="1" stopColor="#1a140f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={DEFS.sheen} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.38" />
          <stop offset="0.58" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <pattern id={DEFS.grain} width="6" height="6" patternUnits="userSpaceOnUse">
          <rect width="6" height="6" fill="#000" fillOpacity="0" />
          <circle cx="1" cy="1" r="0.6" fill="#000" fillOpacity="0.18" />
          <circle cx="4" cy="3" r="0.5" fill="#fff" fillOpacity="0.15" />
          <circle cx="2.5" cy="5" r="0.45" fill="#000" fillOpacity="0.12" />
        </pattern>
      </defs>
    </svg>
  );
}
