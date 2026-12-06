import type { BadgeMaterial } from './badges';

/**
 * Badge material colours (BG2). `metal` drives the 3D PBR material; `light`/`dark` build the flat
 * 2D fallback's gradient (BG11) so both renderings read as the same metal.
 */
export const MATERIAL_COLOURS: Record<
  BadgeMaterial,
  { metal: string; light: string; dark: string; emblem: string; roughness: number }
> = {
  bronze: {
    metal: '#c27a45',
    light: '#e3a774',
    dark: '#7a4320',
    emblem: '#d98c55',
    roughness: 0.34,
  },
  silver: {
    metal: '#d4d8de',
    light: '#f4f6f8',
    dark: '#878d96',
    emblem: '#e8ebef',
    roughness: 0.26,
  },
  gold: { metal: '#e2b350', light: '#f8db8a', dark: '#9a6b14', emblem: '#f0c766', roughness: 0.28 },
  platinum: {
    metal: '#dfe6ec',
    light: '#ffffff',
    dark: '#8b98a6',
    emblem: '#c6d6e6',
    roughness: 0.16,
  },
};
