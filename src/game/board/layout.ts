const ASPECT = 4 / 3;
const GAP = 12;

/** Picks panel size so both images are identical and as large as fits (B1–B3). */
export function fitPanels(
  width: number,
  height: number,
  landscape: boolean,
): { w: number; h: number } {
  const w = landscape
    ? Math.min((width - GAP) / 2, height * ASPECT)
    : Math.min(width, ((height - GAP) / 2) * ASPECT);
  const safe = Math.max(80, Math.floor(w));
  return { w: safe, h: Math.floor(safe / ASPECT) };
}
