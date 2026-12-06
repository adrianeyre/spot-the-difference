import { useId } from 'react';
import type { BadgeMaterial } from './badges';
import { EMBLEMS, partTransform } from './emblems';
import { MATERIAL_COLOURS } from './materials';

/**
 * Flat 2D medallion: the same emblem and material colours as the 3D render, drawn in SVG. Used
 * without WebGL (BG11). Decorative: the surrounding control carries the accessible name.
 */
export function FlatBadge({
  emblem,
  material,
  className,
}: {
  emblem: string;
  material: BadgeMaterial;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  const c = MATERIAL_COLOURS[material];
  const parts = EMBLEMS[emblem] ?? [];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" data-flat-badge>
      <defs>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="0.55" stopColor={c.metal} />
          <stop offset="1" stopColor={c.dark} />
        </linearGradient>
        <radialGradient id={`${id}-face`} cx="0.38" cy="0.32" r="0.8">
          <stop offset="0" stopColor={c.light} />
          <stop offset="0.6" stopColor={c.metal} />
          <stop offset="1" stopColor={c.dark} />
        </radialGradient>
        <linearGradient id={`${id}-emb`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.light} />
          <stop offset="1" stopColor={c.emblem} />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48" fill={`url(#${id}-rim)`} />
      <circle cx="50" cy="50" r="41" fill={`url(#${id}-face)`} />
      <circle cx="50" cy="50" r="38.5" fill="none" stroke={c.dark} strokeOpacity="0.35" />
      <g transform="translate(50 50) scale(0.74) translate(-50 -50)">
        <g transform="translate(0.8 1.4)" fill={c.dark} fillOpacity="0.45">
          {parts.map((p, i) => (
            <path key={i} d={p.d} transform={partTransform(p)} />
          ))}
        </g>
        <g fill={`url(#${id}-emb)`} stroke={c.dark} strokeOpacity="0.5" strokeWidth="0.8">
          {parts.map((p, i) => (
            <path key={i} d={p.d} transform={partTransform(p)} />
          ))}
        </g>
      </g>
    </svg>
  );
}
