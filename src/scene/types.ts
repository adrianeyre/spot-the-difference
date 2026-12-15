import type { ReactNode } from 'react';
import type { BackdropTransform } from '../generator/view';

export interface DrawProps {
  /** Main colour: the largest area of the drawing must use it (colour differences change it). */
  c: string;
  /** Accent colour for secondary areas (trousers, trim, collar…). */
  a: string;
  /** Fine-detail toggle: 0/1 must visibly change one small feature (hat, bag, stripe, spot…). */
  d: 0 | 1;
  /** Variant index 0…variants-1 (pose, breed, skin tone and hair…). */
  v: number;
}

/**
 * Draws an object inside a 100×100 box centred on the origin (−50…50 on both axes).
 * Ground objects put their base (feet, wheels, trunk) on y = +50 and should fill the box height.
 */
export type DrawFn = (p: DrawProps) => ReactNode;

export interface ThemeArt {
  /**
   * Full 800×600 background for a backdrop variant. Never contains differences. In a shifted view
   * (Perspective mode, ADR-0014) `layers` moves the far layer (sky and everything at or beyond
   * the horizon) less than the ground layer, for parallax (PRD 0002 V8); without it the markup
   * is exactly the Classic backdrop.
   */
  backdrop: (variant: number, layers?: BackdropTransform | null) => ReactNode;
  draw: Record<string, DrawFn>;
}

/**
 * Shared paint defined once per page by <SceneDefs/> (src/scene/SceneDefs.tsx). Use these as
 * overlays on a base fill to get soft, realistic shading without per-colour gradients, e.g.
 *   <path d={body} fill={c} /><path d={body} fill={`url(#${DEFS.shade})`} />
 */
export const DEFS = {
  /** Top-lit vertical shading: light at top, transparent middle, dark at bottom. */
  shade: 'sd-shade',
  /** Side shading: light on the left, dark on the right (sun from the left). */
  side: 'sd-side',
  /** Rounded-form highlight for spheres and heads. */
  sphere: 'sd-sphere',
  /** Soft contact shadow: use on an ellipse under ground objects. */
  shadow: 'sd-shadow',
  /** Subtle glossy sheen for cars, glass, water. */
  sheen: 'sd-sheen',
  /** Fine noise texture overlay (fabric, fur, foliage). Use with low opacity. */
  grain: 'sd-grain',
} as const;

/** Soft outline used sparingly (realistic art mostly avoids heavy outlines). */
export const LINE = {
  stroke: 'rgba(30, 24, 20, 0.45)',
  strokeWidth: 1.2,
  strokeLinejoin: 'round',
  strokeLinecap: 'round',
} as const;

/** Realistic skin tones (variant-driven, never changed by colour differences). */
export const SKIN_TONES = [
  '#f3d6c1',
  '#e8b896',
  '#d29b74',
  '#b07650',
  '#8a5636',
  '#5e3a24',
] as const;
/** Realistic hair colours. */
export const HAIR_COLOURS = [
  '#2b1d16',
  '#4a3122',
  '#7a5434',
  '#b38a58',
  '#d9c08f',
  '#8f8f8f',
  '#e6e2da',
  '#6b2a16',
] as const;
