/**
 * Render quality tiers for the 3D map and Home hero (JM12): picked from device hints, then
 * lowered automatically if frames are slow. Pure logic, no three.js.
 */
export type Quality = 'high' | 'medium' | 'low';
export const QUALITY_ORDER: readonly Quality[] = ['high', 'medium', 'low'];

export interface QualitySettings {
  /** Device pixel ratio range passed to the renderer (capped for performance, JM5). */
  dpr: [number, number];
  shadows: boolean;
  shadowMapSize: number;
  /** Distance beyond which scenery switches to its low-detail model. */
  lodDistance: number;
  /** Terrain grid spacing in world units. */
  terrainStep: number;
  antialias: boolean;
}

export const QUALITY_SETTINGS: Record<Quality, QualitySettings> = {
  high: {
    dpr: [1, 2],
    shadows: true,
    shadowMapSize: 2048,
    lodDistance: 110,
    terrainStep: 1.5,
    antialias: true,
  },
  medium: {
    dpr: [1, 1.5],
    shadows: true,
    shadowMapSize: 1024,
    lodDistance: 75,
    terrainStep: 2,
    antialias: true,
  },
  low: {
    dpr: [1, 1],
    shadows: false,
    shadowMapSize: 512,
    lodDistance: 45,
    terrainStep: 3,
    antialias: false,
  },
};

export interface DeviceHints {
  cores?: number;
  memoryGb?: number;
  mobile?: boolean;
  renderer?: string;
}

/** Initial guess from device hints. Software renderers and weak devices start low. */
export function initialQuality(h: DeviceHints): Quality {
  const r = (h.renderer ?? '').toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(r)) return 'low';
  if ((h.memoryGb !== undefined && h.memoryGb <= 2) || (h.cores !== undefined && h.cores <= 2))
    return 'low';
  if (
    h.mobile ||
    (h.memoryGb !== undefined && h.memoryGb <= 4) ||
    (h.cores !== undefined && h.cores <= 4)
  ) {
    return 'medium';
  }
  return 'high';
}

/** Target frame budgets (JM12): 60 fps on desktop, 30 fps on phones. */
export function targetFrameMs(mobile: boolean): number {
  return mobile ? 1000 / 30 : 1000 / 60;
}

/**
 * Watches frame times while the map is animating and recommends stepping quality down when the
 * median of a full window is over budget. Gaps (idle time under render-on-demand) are ignored.
 */
export class FrameMonitor {
  private samples: number[] = [];
  private last: number | null = null;

  constructor(
    private readonly budgetMs: number,
    private readonly window = 40,
    private readonly tolerance = 1.25,
  ) {}

  /** Record a rendered frame at time `now` (ms). Returns true if quality should drop. */
  frame(now: number): boolean {
    const prev = this.last;
    this.last = now;
    if (prev === null) return false;
    const dt = now - prev;
    if (dt > 250) return false; // idle gap, not a slow frame
    this.samples.push(dt);
    if (this.samples.length < this.window) return false;
    const sorted = [...this.samples].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    this.samples = [];
    return median > this.budgetMs * this.tolerance;
  }

  reset(): void {
    this.samples = [];
    this.last = null;
  }
}

export function lowerQuality(q: Quality): Quality {
  return QUALITY_ORDER[Math.min(QUALITY_ORDER.length - 1, QUALITY_ORDER.indexOf(q) + 1)]!;
}

/** Reads device hints in the browser. */
export function readDeviceHints(
  gl?: WebGLRenderingContext | WebGL2RenderingContext | null,
): DeviceHints {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  let renderer: string | undefined;
  try {
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    renderer = ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : undefined;
  } catch {
    renderer = undefined;
  }
  return {
    cores: nav?.hardwareConcurrency,
    memoryGb: (nav as Navigator & { deviceMemory?: number })?.deviceMemory,
    mobile: nav
      ? /Android|iPhone|iPad|Mobile/i.test(nav.userAgent) || (nav.maxTouchPoints ?? 0) > 1
      : false,
    renderer,
  };
}

/** Session-wide chosen quality, so a downgrade sticks across map visits. */
let sessionQuality: Quality | null = null;
export function getSessionQuality(fallback: () => Quality): Quality {
  if (!sessionQuality) sessionQuality = fallback();
  return sessionQuality;
}
export function setSessionQuality(q: Quality): void {
  sessionQuality = q;
}
