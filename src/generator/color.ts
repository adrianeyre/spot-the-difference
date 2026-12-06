import { hexToRgb, relativeLuminance, rgbToHex } from '../design/contrast';

export { relativeLuminance };

export function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((c) => c / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToHex(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

export function luminanceDelta(a: string, b: string): number {
  return Math.abs(relativeLuminance(a) - relativeLuminance(b));
}

/**
 * Returns the same hue made lighter or darker so that relative luminance changes by at least
 * `minDelta` (colour-blind safe, PRD L7). Tries the preferred direction first, then the other.
 * Returns null if neither direction can reach the delta.
 */
export function shiftLuminance(
  hex: string,
  minDelta: number,
  preferLighter: boolean,
): string | null {
  const [h, s, l] = hexToHsl(hex);
  const base = relativeLuminance(hex);
  for (const lighter of preferLighter ? [true, false] : [false, true]) {
    const target = lighter ? base + minDelta : base - minDelta;
    if (target > 1 || target < 0) continue;
    let lo = lighter ? l : 0;
    let hi = lighter ? 1 : l;
    let found: string | null = null;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      const c = hslToHex(h, s, mid);
      const ok = lighter ? relativeLuminance(c) >= target : relativeLuminance(c) <= target;
      if (ok) {
        found = c;
        if (lighter) hi = mid;
        else lo = mid;
      } else if (lighter) lo = mid;
      else hi = mid;
    }
    if (found && luminanceDelta(found, hex) >= minDelta) return found;
  }
  return null;
}
