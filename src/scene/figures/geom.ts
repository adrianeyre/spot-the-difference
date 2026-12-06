/** Small path-building helpers shared by the figure drawings. */

export type Pt = readonly [number, number];

/** Rounds to one decimal place to keep path strings short. */
export const f = (n: number) => Math.round(n * 10) / 10;

/**
 * A tapered limb along a polyline: `pts` are joint centres (hip→knee→ankle), `w` the width at
 * each joint. Joints are smoothed with quadratic curves and both ends are rounded.
 */
export function limb(pts: readonly Pt[], w: readonly number[]): string {
  const n = pts.length;
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const prev = pts[Math.max(0, i - 1)]!;
    const next = pts[Math.min(n - 1, i + 1)]!;
    let dx = next[0] - prev[0];
    let dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const h = (w[i] ?? w[w.length - 1]!) / 2;
    left.push([p[0] - dy * h, p[1] + dx * h]);
    right.push([p[0] + dy * h, p[1] - dx * h]);
  }
  // s[0] is the current point: curve through the interior joints, straight to the last.
  const side = (s: Pt[]) => {
    let d = '';
    for (let i = 1; i < s.length - 1; i++) {
      const p = s[i]!;
      const q = s[i + 1]!;
      d += `Q${f(p[0])} ${f(p[1])} ${f((p[0] + q[0]) / 2)} ${f((p[1] + q[1]) / 2)}`;
    }
    const last = s[s.length - 1]!;
    return `${d}L${f(last[0])} ${f(last[1])}`;
  };
  const r0 = (w[0] ?? 1) / 2;
  const rn = (w[n - 1] ?? 1) / 2;
  const rev = [...right].reverse();
  return (
    `M${f(left[0]![0])} ${f(left[0]![1])}` +
    side(left) +
    `A${f(rn)} ${f(rn)} 0 0 0 ${f(rev[0]![0])} ${f(rev[0]![1])}` +
    side(rev) +
    `A${f(r0)} ${f(r0)} 0 0 0 ${f(left[0]![0])} ${f(left[0]![1])}Z`
  );
}

/** Ellipse as a path (so several can share one <path>). */
export function ell(cx: number, cy: number, rx: number, ry: number): string {
  return `M${f(cx - rx)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;
}

/** Rotated ellipse as a path. */
export function rell(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const t = (deg * Math.PI) / 180;
  const ux = Math.cos(t) * rx;
  const uy = Math.sin(t) * rx;
  return `M${f(cx - ux)} ${f(cy - uy)}A${f(rx)} ${f(ry)} ${f(deg)} 1 0 ${f(cx + ux)} ${f(cy + uy)}A${f(rx)} ${f(ry)} ${f(deg)} 1 0 ${f(cx - ux)} ${f(cy - uy)}Z`;
}
