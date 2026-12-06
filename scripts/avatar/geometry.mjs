/**
 * A tiny modelling kit for avatar parts, in the chamfered low-poly style of Kenney's Mini
 * Characters so code-modelled parts sit naturally next to the CC0 base (ADR-0008).
 *
 * Every builder returns a Mesh: { tris: Array<{ p: [v3, v3, v3], slot }> } with flat shading.
 * Slots name the material a triangle uses (hair, skin, primary, …); the runtime tints them.
 */

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scl = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

export function mesh(...parts) {
  return { tris: parts.flatMap((p) => p.tris) };
}

function quad(a, b, c, d, slot) {
  return [
    { p: [a, b, c], slot },
    { p: [a, c, d], slot },
  ];
}

/**
 * Chamfered box centred at c with full size s, edge chamfer `bevel` (absolute units).
 * Built as the convex hull of 24 points (each corner pushed in along two axes), so it
 * reads as the soft-edged blocks used throughout the Kenney characters.
 */
export function box(c, s, slot, { bevel = 0.012, taper = 1, taperZ = taper } = {}) {
  const hx = s[0] / 2;
  const hy = s[1] / 2;
  const hz = s[2] / 2;
  const b = Math.min(bevel, hx * 0.9, hy * 0.9, hz * 0.9);
  // Taper narrows the top face (x by `taper`, z by `taperZ`).
  const P = (sx, sy, sz, dx, dy, dz) => {
    const top = sy > 0;
    const kx = top ? taper : 1;
    const kz = top ? taperZ : 1;
    return [c[0] + sx * (hx * kx - dx), c[1] + sy * (hy - dy), c[2] + sz * (hz * kz - dz)];
  };
  const tris = [];
  const S = [-1, 1];
  // Faces (inset by bevel on both in-plane axes).
  for (const sx of S) {
    const v = (sy, sz) => P(sx, sy, sz, 0, b, b);
    tris.push(...orient(quad(v(-1, -1), v(1, -1), v(1, 1), v(-1, 1), slot), [sx, 0, 0]));
  }
  for (const sy of S) {
    const v = (sx, sz) => P(sx, sy, sz, b, 0, b);
    tris.push(...orient(quad(v(-1, -1), v(-1, 1), v(1, 1), v(1, -1), slot), [0, sy, 0]));
  }
  for (const sz of S) {
    const v = (sx, sy) => P(sx, sy, sz, b, b, 0);
    tris.push(...orient(quad(v(-1, -1), v(1, -1), v(1, 1), v(-1, 1), slot), [0, 0, sz]));
  }
  // Edge bevels and corners.
  for (const sx of S)
    for (const sy of S) {
      const a = (sz) => P(sx, sy, sz, 0, b, b);
      const d = (sz) => P(sx, sy, sz, b, 0, b);
      tris.push(...orient(quad(a(-1), a(1), d(1), d(-1), slot), [sx, sy, 0]));
    }
  for (const sx of S)
    for (const sz of S) {
      const a = (sy) => P(sx, sy, sz, 0, b, b);
      const d = (sy) => P(sx, sy, sz, b, b, 0);
      tris.push(...orient(quad(a(-1), a(1), d(1), d(-1), slot), [sx, 0, sz]));
    }
  for (const sy of S)
    for (const sz of S) {
      const a = (sx) => P(sx, sy, sz, b, 0, b);
      const d = (sx) => P(sx, sy, sz, b, b, 0);
      tris.push(...orient(quad(a(-1), a(1), d(1), d(-1), slot), [0, sy, sz]));
    }
  for (const sx of S)
    for (const sy of S)
      for (const sz of S) {
        const t = {
          p: [P(sx, sy, sz, 0, b, b), P(sx, sy, sz, b, 0, b), P(sx, sy, sz, b, b, 0)],
          slot,
        };
        tris.push(...orient([t], [sx, sy, sz]));
      }
  return { tris: tris.filter((t) => len(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))) > 1e-10) };
}

function flip(t) {
  return { p: [t.p[0], t.p[2], t.p[1]], slot: t.slot };
}

/** Flips triangles whose normal points against `dir`. */
function orient(tris, dir) {
  return tris.map((t) => {
    const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]));
    return n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0 ? flip(t) : t;
  });
}

/** Faceted cylinder/cone along +Y from base centre c. rTop 0 makes a cone. */
export function cylinder(
  c,
  rBottom,
  rTop,
  h,
  slot,
  { segments = 10, caps = true, zScale = 1, xScale = 1, startAngle = 0 } = {},
) {
  const tris = [];
  const ring = (r, y) =>
    Array.from({ length: segments }, (_, i) => {
      const a = startAngle + (i / segments) * Math.PI * 2;
      return [c[0] + Math.cos(a) * r * xScale, c[1] + y, c[2] + Math.sin(a) * r * zScale];
    });
  const lo = ring(rBottom, 0);
  const hi = ring(rTop, h);
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments;
    if (rTop > 1e-6) tris.push(...quad(lo[i], hi[i], hi[j], lo[j], slot));
    else tris.push({ p: [lo[i], hi[i], lo[j]], slot });
  }
  if (caps) {
    const cb = [c[0], c[1], c[2]];
    const ct = [c[0], c[1] + h, c[2]];
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      tris.push({ p: [cb, lo[i], lo[j]], slot });
      if (rTop > 1e-6) tris.push({ p: [ct, hi[j], hi[i]], slot });
    }
  }
  return { tris: orientOutward(tris, [c[0], c[1] + h / 2, c[2]]) };
}

/** Low-poly ellipsoid. */
export function sphere(c, r, slot, { w = 8, h = 6, sx = 1, sy = 1, sz = 1, cut = 1 } = {}) {
  const tris = [];
  const pt = (i, j) => {
    const th = (j / h) * Math.PI * cut;
    const ph = (i / w) * Math.PI * 2;
    return [
      c[0] + Math.sin(th) * Math.cos(ph) * r * sx,
      c[1] + Math.cos(th) * r * sy,
      c[2] + Math.sin(th) * Math.sin(ph) * r * sz,
    ];
  };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = pt(i, j);
      const b = pt(i + 1, j);
      const d = pt(i, j + 1);
      const e = pt(i + 1, j + 1);
      if (j > 0) tris.push({ p: [a, b, e], slot });
      tris.push({ p: [a, e, d], slot });
    }
  return { tris: orientOutward(tris.filter(nonDegenerate), c) };
}

/** Torus ring around +Y axis. */
export function torus(c, R, r, slot, { segments = 16, sides = 6, yScale = 1 } = {}) {
  const tris = [];
  const pt = (i, j) => {
    const u = (i / segments) * Math.PI * 2;
    const v = (j / sides) * Math.PI * 2;
    const rr = R + Math.cos(v) * r;
    return [c[0] + Math.cos(u) * rr, c[1] + Math.sin(v) * r * yScale, c[2] + Math.sin(u) * rr];
  };
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < sides; j++) {
      const a = pt(i, j);
      const b = pt(i + 1, j);
      const d = pt(i, j + 1);
      const e = pt(i + 1, j + 1);
      const centre = (() => {
        const u = ((i + 0.5) / segments) * Math.PI * 2;
        return [c[0] + Math.cos(u) * R, c[1], c[2] + Math.sin(u) * R];
      })();
      tris.push(
        ...orientOutward(
          [
            { p: [a, b, e], slot },
            { p: [a, e, d], slot },
          ],
          centre,
        ),
      );
    }
  return { tris };
}

/** Extruded polygon (points in XY, CCW), depth along Z centred on c. */
export function prism(c, points, depth, slot) {
  const tris = [];
  const z0 = c[2] - depth / 2;
  const z1 = c[2] + depth / 2;
  const P = (p, z) => [c[0] + p[0], c[1] + p[1], z];
  // Fan triangulation (points must be convex or star-shaped from the first point).
  for (let i = 1; i < points.length - 1; i++) {
    tris.push({ p: [P(points[0], z1), P(points[i], z1), P(points[i + 1], z1)], slot });
    tris.push({ p: [P(points[0], z0), P(points[i + 1], z0), P(points[i], z0)], slot });
  }
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    tris.push(
      ...quad(P(points[i], z0), P(points[j], z0), P(points[j], z1), P(points[i], z1), slot),
    );
  }
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  return { tris: orientOutward(tris, [c[0] + cx, c[1] + cy, c[2]]) };
}

function nonDegenerate(t) {
  return len(cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]))) > 1e-12;
}

function orientOutward(tris, centre) {
  return tris.map((t) => {
    const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]));
    const m = scl(add(add(t.p[0], t.p[1]), t.p[2]), 1 / 3);
    const d = sub(m, centre);
    return n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0 ? flip(t) : t;
  });
}

// --- Transforms ------------------------------------------------------------------------------

function mapPoints(m, f) {
  return { tris: m.tris.map((t) => ({ ...t, p: t.p.map(f) })) };
}

export function translate(m, d) {
  return mapPoints(m, (p) => add(p, d));
}

export function scale(m, s, about = [0, 0, 0]) {
  const k = Array.isArray(s) ? s : [s, s, s];
  const out = mapPoints(m, (p) =>
    add(about, [(p[0] - about[0]) * k[0], (p[1] - about[1]) * k[1], (p[2] - about[2]) * k[2]]),
  );
  // Negative scale on an odd number of axes flips winding.
  return k[0] * k[1] * k[2] < 0 ? { tris: out.tris.map(flip) } : out;
}

/** Rotation by Euler angles (radians, XYZ order) about a pivot. */
export function rotate(m, [rx = 0, ry = 0, rz = 0], about = [0, 0, 0]) {
  const cx = Math.cos(rx),
    sx = Math.sin(rx);
  const cy = Math.cos(ry),
    sy = Math.sin(ry);
  const cz = Math.cos(rz),
    sz = Math.sin(rz);
  return mapPoints(m, (p) => {
    let [x, y, z] = sub(p, about);
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    [x, y] = [x * cz - y * sz, x * sz + y * cz];
    return add([x, y, z], about);
  });
}

/** The mesh plus its mirror across x = 0. */
export function mirrorX(m) {
  return mesh(m, scale(m, [-1, 1, 1]));
}

export function recolour(m, slot) {
  return { tris: m.tris.map((t) => ({ ...t, slot })) };
}

export function faceNormal(t) {
  const n = cross(sub(t.p[1], t.p[0]), sub(t.p[2], t.p[0]));
  const l = len(n) || 1;
  return scl(n, 1 / l);
}
