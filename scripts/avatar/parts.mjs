/**
 * Code-modelled avatar parts (ADR-0008 "gaps"), in the base character's model space (metres,
 * y up, facing +z). Each builder returns { [bone]: Mesh }; the build script converts each mesh
 * into its bone's local space so the runtime can socket it onto the animated skeleton.
 *
 * Reference measurements of the Kenney Mini Characters base (bind pose):
 *   head cube  x ±0.227, y 0.343 → 0.661, z −0.162 → 0.158 (face plane z ≈ 0.16)
 *   torso      x ±0.13,  y 0.176 → 0.343, z −0.14 → 0.08 (chest front ≈ 0.09)
 *   arms       shoulders x ±0.05 → ±0.24, hands x ±0.19 → ±0.38, y 0.23 → 0.34
 *   legs       x ±0.01 → ±0.155, y 0 → 0.2
 *
 * Slot names: tinted slots (hair, skin, iris, primary, secondary, accent) take the player's
 * colours; fixed slots (metal, gold, leather, …) or literal '#rrggbb' keep their own colour.
 */
import {
  box,
  cylinder,
  mesh,
  mirrorX,
  prism,
  rotate,
  scale,
  sphere,
  torus,
  translate,
} from './geometry.mjs';

const HEAD = { top: 0.661, front: 0.158, back: -0.162, half: 0.227, cy: 0.502 };
const FACE_Z = 0.161;

// --- Hair ------------------------------------------------------------------------------------

/** A cap of hair over the crown, the basis of most styles. */
function cap({
  h = 0.07,
  over = 0.014,
  back = 0.2,
  fringe = 0.07,
  slot = 'hair',
  bevel = 0.03,
} = {}) {
  const w = HEAD.half * 2 + over * 2;
  const d = HEAD.front - HEAD.back + over * 2;
  return mesh(
    box([0, HEAD.top + h / 2 - 0.02, (HEAD.front + HEAD.back) / 2], [w, h + 0.02, d], slot, {
      bevel,
    }),
    // Back of the head.
    box([0, HEAD.top - back / 2, HEAD.back - over / 2 + 0.004], [w, back, over * 2 + 0.01], slot, {
      bevel: 0.02,
    }),
    // Sides above the ears.
    ...[-1, 1].map((s) =>
      box(
        [s * (HEAD.half + over / 2), HEAD.top - 0.06, -0.02],
        [over + 0.01, 0.12, d - 0.06],
        slot,
        { bevel: 0.01 },
      ),
    ),
    // Fringe along the forehead.
    fringe > 0
      ? box(
          [0, HEAD.top - fringe / 2 + 0.005, HEAD.front + over / 2],
          [w - 0.04, fringe, over + 0.012],
          slot,
          { bevel: 0.012 },
        )
      : mesh(),
  );
}

function strands(n, f) {
  return mesh(...Array.from({ length: n }, (_, i) => f(i, n)));
}

const HAIR = {
  buzz: () => ({ head: cap({ h: 0.02, over: 0.006, back: 0.16, fringe: 0.02, bevel: 0.012 }) }),
  crew: () => ({ head: mesh(cap({ h: 0.045, over: 0.01, back: 0.18, fringe: 0.035 })) }),
  sidepart: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.06 }),
      rotate(
        box([0.06, HEAD.top + 0.055, 0.1], [0.3, 0.06, 0.12], 'hair', { bevel: 0.025 }),
        [0, 0, -0.18],
        [0.06, HEAD.top, 0.1],
      ),
    ),
  }),
  quiff: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.03 }),
      rotate(
        box([0, HEAD.top + 0.07, 0.1], [0.34, 0.1, 0.14], 'hair', { bevel: 0.035, taper: 0.9 }),
        [-0.35, 0, 0],
        [0, HEAD.top, 0.1],
      ),
    ),
  }),
  swept: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.0, back: 0.24 }),
      rotate(
        box([0, HEAD.top + 0.035, 0.05], [0.44, 0.06, 0.28], 'hair', { bevel: 0.025 }),
        [0.12, 0, 0],
        [0, HEAD.top, 0],
      ),
    ),
  }),
  curtains: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0 }),
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.11, HEAD.top - 0.05, HEAD.front + 0.012], [0.2, 0.13, 0.03], 'hair', {
            bevel: 0.012,
          }),
          [0, 0, s * 0.35],
          [s * 0.01, HEAD.top + 0.02, 0],
        ),
      ),
    ),
  }),
  messy: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.07 }),
      strands(7, (i) =>
        rotate(
          box(
            [-0.18 + i * 0.06, HEAD.top + 0.065, -0.04 + (i % 3) * 0.06],
            [0.08, 0.07, 0.09],
            'hair',
            { bevel: 0.02 },
          ),
          [((i % 2) - 0.5) * 0.6, 0, ((i % 3) - 1) * 0.4],
          [-0.18 + i * 0.06, HEAD.top + 0.04, 0],
        ),
      ),
    ),
  }),
  spiky: () => ({
    head: mesh(
      cap({ h: 0.04, fringe: 0.04 }),
      strands(9, (i) => {
        const x = -0.17 + (i % 5) * 0.085;
        const z = i < 5 ? 0.06 : -0.06;
        return rotate(
          cylinder([x + (i < 5 ? 0 : 0.04), HEAD.top + 0.03, z], 0.05, 0, 0.13, 'hair', {
            segments: 4,
          }),
          [z * 3, 0, -x * 1.5],
          [x, HEAD.top + 0.03, z],
        );
      }),
    ),
  }),
  fauxhawk: () => ({
    head: mesh(
      cap({ h: 0.025, over: 0.008, fringe: 0.02, bevel: 0.012 }),
      strands(4, (i) =>
        box(
          [0, HEAD.top + 0.06 + (i === 0 ? 0.015 : 0), 0.12 - i * 0.08],
          [0.12, 0.1, 0.09],
          'hair',
          { bevel: 0.03, taper: 0.6 },
        ),
      ),
    ),
  }),
  mohawk: () => ({
    head: mesh(
      strands(5, (i) =>
        box(
          [0, HEAD.top + 0.07, 0.14 - i * 0.075],
          [0.07, 0.16 - Math.abs(i - 1.5) * 0.02, 0.07],
          'hair',
          { bevel: 0.015, taper: 0.5 },
        ),
      ),
    ),
  }),
  afro: () => ({
    head: mesh(
      sphere([0, HEAD.top - 0.02, -0.03], 0.3, 'hair', {
        w: 10,
        h: 7,
        sx: 1.0,
        sy: 0.75,
        sz: 0.95,
        cut: 0.62,
      }),
      box([0, HEAD.top - 0.13, HEAD.back - 0.02], [0.5, 0.26, 0.06], 'hair', { bevel: 0.03 }),
    ),
  }),
  curls: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.04 }),
      strands(12, (i) =>
        sphere([-0.19 + (i % 6) * 0.076, HEAD.top + 0.045, i < 6 ? 0.07 : -0.07], 0.05, 'hair', {
          w: 6,
          h: 4,
        }),
      ),
      strands(4, (i) =>
        sphere([-0.15 + i * 0.1, HEAD.top - 0.02, HEAD.back - 0.02], 0.055, 'hair', { w: 6, h: 4 }),
      ),
    ),
  }),
  bob: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.08, back: 0.3 }),
      ...[-1, 1].map((s) =>
        box([s * (HEAD.half + 0.02), HEAD.top - 0.15, -0.01], [0.05, 0.3, 0.3], 'hair', {
          bevel: 0.02,
        }),
      ),
    ),
  }),
  long: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.07, back: 0.32 }),
      box([0, 0.33, HEAD.back - 0.02], [0.47, 0.35, 0.06], 'hair', { bevel: 0.02 }),
      ...[-1, 1].map((s) =>
        box([s * (HEAD.half + 0.02), HEAD.top - 0.21, -0.04], [0.05, 0.42, 0.24], 'hair', {
          bevel: 0.02,
        }),
      ),
    ),
  }),
  wavy: () => ({
    head: mesh(
      cap({ h: 0.07, fringe: 0.05, back: 0.32 }),
      strands(5, (i) =>
        box(
          [-0.2 + i * 0.1, 0.32 - (i % 2) * 0.02, HEAD.back - 0.02 + (i % 2) * 0.01],
          [0.11, 0.38, 0.07],
          'hair',
          { bevel: 0.03 },
        ),
      ),
      ...[-1, 1].map((s) =>
        mesh(
          box([s * (HEAD.half + 0.025), HEAD.top - 0.12, -0.03], [0.06, 0.24, 0.26], 'hair', {
            bevel: 0.025,
          }),
          box([s * (HEAD.half + 0.035), HEAD.top - 0.3, -0.04], [0.07, 0.2, 0.22], 'hair', {
            bevel: 0.03,
          }),
        ),
      ),
    ),
  }),
  ponytail: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.05 }),
      sphere([0, HEAD.top - 0.08, HEAD.back - 0.04], 0.045, 'hair', { w: 6, h: 4 }),
      rotate(
        box([0, HEAD.top - 0.22, HEAD.back - 0.07], [0.1, 0.26, 0.08], 'hair', {
          bevel: 0.03,
          taper: 1.3,
        }),
        [0.25, 0, 0],
        [0, HEAD.top - 0.1, HEAD.back - 0.05],
      ),
    ),
  }),
  highpony: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.04 }),
      sphere([0, HEAD.top + 0.04, HEAD.back + 0.02], 0.05, 'hair', { w: 6, h: 4 }),
      rotate(
        box([0, HEAD.top - 0.08, HEAD.back - 0.09], [0.11, 0.28, 0.09], 'hair', { bevel: 0.03 }),
        [0.55, 0, 0],
        [0, HEAD.top + 0.04, HEAD.back],
      ),
    ),
  }),
  twintails: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.06 }),
      ...[-1, 1].map((s) =>
        mesh(
          sphere([s * (HEAD.half + 0.02), HEAD.top - 0.05, -0.05], 0.045, 'hair', { w: 6, h: 4 }),
          rotate(
            box([s * (HEAD.half + 0.06), HEAD.top - 0.2, -0.06], [0.09, 0.26, 0.09], 'hair', {
              bevel: 0.03,
            }),
            [0, 0, s * 0.3],
            [s * (HEAD.half + 0.02), HEAD.top - 0.05, -0.05],
          ),
        ),
      ),
    ),
  }),
  topbun: () => ({
    head: mesh(
      cap({ h: 0.04, fringe: 0.02 }),
      sphere([0, HEAD.top + 0.07, -0.03], 0.08, 'hair', { w: 8, h: 6 }),
    ),
  }),
  buns: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.05 }),
      ...[-1, 1].map((s) =>
        sphere([s * 0.15, HEAD.top + 0.05, -0.04], 0.075, 'hair', { w: 8, h: 6 }),
      ),
    ),
  }),
  braid: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.05 }),
      strands(6, (i) =>
        sphere(
          [0, HEAD.top - 0.1 - i * 0.065, HEAD.back - 0.05 - i * 0.008],
          0.045 - i * 0.002,
          'hair',
          { w: 6, h: 4, sy: 0.9 },
        ),
      ),
    ),
  }),
  pixie: () => ({
    head: mesh(
      cap({ h: 0.045, fringe: 0.0, back: 0.17 }),
      rotate(
        box([-0.06, HEAD.top - 0.03, HEAD.front + 0.012], [0.3, 0.09, 0.03], 'hair', {
          bevel: 0.012,
        }),
        [0, 0, 0.2],
        [-0.06, HEAD.top, 0],
      ),
    ),
  }),
  undercut: () => ({
    head: mesh(
      cap({ h: 0.015, over: 0.005, fringe: 0, back: 0.14, bevel: 0.01 }),
      rotate(
        box([0.02, HEAD.top + 0.05, 0.0], [0.34, 0.08, 0.36], 'hair', { bevel: 0.03 }),
        [0, 0, -0.12],
        [0, HEAD.top, 0],
      ),
    ),
  }),
  shoulder: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.05, back: 0.3 }),
      box([0, 0.39, HEAD.back - 0.02], [0.47, 0.16, 0.06], 'hair', { bevel: 0.02 }),
      ...[-1, 1].map((s) =>
        box([s * (HEAD.half + 0.02), HEAD.top - 0.17, -0.04], [0.05, 0.34, 0.24], 'hair', {
          bevel: 0.02,
        }),
      ),
    ),
  }),
  fringe: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.1, back: 0.3 }),
      ...[-1, 1].map((s) =>
        box([s * (HEAD.half + 0.02), HEAD.top - 0.13, -0.01], [0.05, 0.26, 0.3], 'hair', {
          bevel: 0.02,
        }),
      ),
    ),
  }),
  mullet: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.04 }),
      box([0, HEAD.top - 0.34, HEAD.back - 0.03], [0.36, 0.24, 0.06], 'hair', {
        bevel: 0.025,
        taper: 1.2,
      }),
    ),
  }),
  locs: () => ({
    head: mesh(
      cap({ h: 0.06, fringe: 0.03 }),
      strands(14, (i) => {
        const a = Math.PI * (0.1 + (i / 13) * 0.8);
        const x = Math.cos(a) * (HEAD.half + 0.02);
        const z = -Math.sin(a) * 0.17 - 0.02;
        return cylinder([x, HEAD.top - 0.32 + (i % 3) * 0.03, z], 0.022, 0.026, 0.3, 'hair', {
          segments: 5,
        });
      }),
    ),
  }),
  sidebraid: () => ({
    head: mesh(
      cap({ h: 0.05, fringe: 0.05 }),
      rotate(
        torus([0, HEAD.top - 0.005, -0.005], 0.235, 0.032, 'hair', { segments: 18, sides: 5 }),
        [0.08, 0, 0],
        [0, HEAD.top, 0],
      ),
    ),
  }),
  flowing: () => ({
    head: mesh(
      cap({ h: 0.08, fringe: 0.05, back: 0.34 }),
      strands(6, (i) =>
        rotate(
          box([-0.22 + i * 0.088, 0.25, HEAD.back - 0.05], [0.1, 0.5, 0.08], 'hair', {
            bevel: 0.035,
            taper: 0.8,
          }),
          [0.12, 0, 0],
          [0, HEAD.top, HEAD.back],
        ),
      ),
      ...[-1, 1].map((s) =>
        box([s * (HEAD.half + 0.03), HEAD.top - 0.26, -0.03], [0.07, 0.52, 0.26], 'hair', {
          bevel: 0.03,
        }),
      ),
    ),
  }),
};

// --- Faces (12 expressions): eyes (tinted iris + catchlight), brows (hair colour), mouth ----

function eye(x, { h = 0.07, w = 0.042, closed = false, wide = false, y = 0.456 } = {}) {
  if (closed)
    return box([x, y - 0.012, FACE_Z], [w + 0.01, 0.014, 0.006], '#2b2523', { bevel: 0.003 });
  const hh = wide ? h * 1.15 : h;
  return mesh(
    box([x, y, FACE_Z], [w, hh, 0.006], 'iris', { bevel: 0.008 }),
    box([x - w * 0.2, y + hh * 0.22, FACE_Z + 0.004], [w * 0.32, w * 0.32, 0.004], 'white', {
      bevel: 0.002,
    }),
  );
}

function brow(x, { y = 0.515, tilt = 0, w = 0.07, lift = 0 } = {}) {
  return rotate(
    box([x, y + lift, FACE_Z], [w, 0.016, 0.008], 'hair', { bevel: 0.004 }),
    [0, 0, tilt],
    [x, y + lift, FACE_Z],
  );
}

function smileArc(w = 0.09, depth = 0.025, y = 0.39, slot = 'mouth', t = 0.014) {
  return mesh(
    box([0, y - depth * 0.4, FACE_Z], [w * 0.5, t, 0.006], slot, { bevel: 0.004 }),
    ...[-1, 1].map((s) =>
      rotate(
        box([s * w * 0.33, y, FACE_Z], [w * 0.36, t, 0.006], slot, { bevel: 0.004 }),
        [0, 0, s * 0.5],
        [s * w * 0.33, y, FACE_Z],
      ),
    ),
  );
}

function mouthOpen(w, h, y = 0.385) {
  return mesh(
    box([0, y, FACE_Z], [w, h, 0.006], 'mouth', { bevel: 0.01 }),
    box([0, y + h * 0.28, FACE_Z + 0.003], [w * 0.7, h * 0.22, 0.004], 'white', { bevel: 0.003 }),
  );
}

const EX = 0.075;
const FACES = {
  smile: () => mesh(eye(-EX), eye(EX), brow(-EX), brow(EX), smileArc()),
  grin: () =>
    mesh(
      eye(-EX, { h: 0.06 }),
      eye(EX, { h: 0.06 }),
      brow(-EX, { lift: 0.01 }),
      brow(EX, { lift: 0.01 }),
      mouthOpen(0.11, 0.045),
    ),
  calm: () =>
    mesh(
      eye(-EX, { h: 0.05 }),
      eye(EX, { h: 0.05 }),
      brow(-EX),
      brow(EX),
      box([0, 0.392, FACE_Z], [0.06, 0.012, 0.006], 'mouth', { bevel: 0.004 }),
    ),
  content: () =>
    mesh(
      eye(-EX, { closed: true }),
      eye(EX, { closed: true }),
      brow(-EX, { lift: 0.008 }),
      brow(EX, { lift: 0.008 }),
      smileArc(0.08, 0.02),
    ),
  curious: () =>
    mesh(
      eye(-EX),
      eye(EX, { wide: true }),
      brow(-EX, { tilt: -0.15 }),
      brow(EX, { tilt: 0.25, lift: 0.02 }),
      box([0.01, 0.39, FACE_Z], [0.045, 0.012, 0.006], 'mouth', { bevel: 0.004 }),
    ),
  determined: () =>
    mesh(
      eye(-EX, { h: 0.055 }),
      eye(EX, { h: 0.055 }),
      brow(-EX, { tilt: -0.35, y: 0.505 }),
      brow(EX, { tilt: 0.35, y: 0.505 }),
      box([0, 0.39, FACE_Z], [0.075, 0.014, 0.006], 'mouth', { bevel: 0.004 }),
    ),
  wink: () =>
    mesh(
      eye(-EX),
      eye(EX, { closed: true }),
      brow(-EX),
      brow(EX, { lift: -0.006 }),
      smileArc(0.1, 0.03),
    ),
  surprised: () =>
    mesh(
      eye(-EX, { wide: true }),
      eye(EX, { wide: true }),
      brow(-EX, { lift: 0.025 }),
      brow(EX, { lift: 0.025 }),
      box([0, 0.384, FACE_Z], [0.04, 0.045, 0.006], 'mouth', { bevel: 0.012 }),
    ),
  thoughtful: () =>
    mesh(
      eye(-EX, { h: 0.06, y: 0.462 }),
      eye(EX, { h: 0.06, y: 0.462 }),
      brow(-EX, { tilt: 0.12 }),
      brow(EX, { tilt: -0.05, lift: 0.015 }),
      rotate(
        box([0.015, 0.392, FACE_Z], [0.06, 0.012, 0.006], 'mouth', { bevel: 0.004 }),
        [0, 0, 0.15],
      ),
    ),
  smirk: () =>
    mesh(
      eye(-EX, { h: 0.055 }),
      eye(EX, { h: 0.055 }),
      brow(-EX),
      brow(EX, { tilt: 0.2, lift: 0.012 }),
      rotate(
        box([0.02, 0.392, FACE_Z], [0.08, 0.014, 0.006], 'mouth', { bevel: 0.004 }),
        [0, 0, 0.28],
        [0.02, 0.392, FACE_Z],
      ),
    ),
  cheeky: () =>
    mesh(
      eye(-EX, { closed: true }),
      eye(EX),
      brow(-EX),
      brow(EX, { lift: 0.012 }),
      mouthOpen(0.07, 0.035),
      box([0.012, 0.37, FACE_Z + 0.004], [0.03, 0.02, 0.006], '#c2595a', { bevel: 0.006 }),
    ),
  serene: () =>
    mesh(
      eye(-EX, { closed: true }),
      eye(EX, { closed: true }),
      brow(-EX, { lift: 0.01 }),
      brow(EX, { lift: 0.01 }),
      smileArc(0.07, 0.018),
      ...[-1, 1].map((s) =>
        box([s * 0.135, 0.41, FACE_Z], [0.05, 0.025, 0.004], '#e08f86', { bevel: 0.008 }),
      ),
    ),
};

// --- Facial hair -----------------------------------------------------------------------------

const MOUTH_Y = 0.392;
const BEARDS = {
  stubble: () =>
    mesh(
      box([0, 0.38, HEAD.front - 0.002], [0.36, 0.08, 0.008], 'stubble', { bevel: 0.01 }),
      ...[-1, 1].map((s) =>
        box([s * 0.2, 0.43, 0.08], [0.04, 0.16, 0.16], 'stubble', { bevel: 0.01 }),
      ),
    ),
  moustache: () =>
    mesh(
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.04, MOUTH_Y + 0.03, FACE_Z + 0.006], [0.08, 0.028, 0.02], 'hair', {
            bevel: 0.008,
          }),
          [0, 0, s * -0.2],
          [0, MOUTH_Y + 0.03, FACE_Z],
        ),
      ),
    ),
  handlebar: () =>
    mesh(
      ...[-1, 1].map((s) =>
        mesh(
          rotate(
            box([s * 0.045, MOUTH_Y + 0.028, FACE_Z + 0.006], [0.09, 0.026, 0.02], 'hair', {
              bevel: 0.008,
            }),
            [0, 0, s * -0.12],
            [0, MOUTH_Y + 0.03, FACE_Z],
          ),
          rotate(
            box([s * 0.1, MOUTH_Y + 0.05, FACE_Z + 0.006], [0.02, 0.05, 0.018], 'hair', {
              bevel: 0.006,
            }),
            [0, 0, s * -0.4],
            [s * 0.1, MOUTH_Y + 0.03, FACE_Z],
          ),
        ),
      ),
    ),
  goatee: () =>
    mesh(
      box([0, 0.35, FACE_Z], [0.09, 0.07, 0.04], 'hair', { bevel: 0.015, taper: 1.3 }),
      BEARDS.moustache(),
    ),
  chinstrap: () =>
    mesh(
      box([0, 0.355, HEAD.front - 0.01], [0.42, 0.04, 0.05], 'hair', { bevel: 0.012 }),
      ...[-1, 1].map((s) =>
        box([s * 0.215, 0.43, 0.06], [0.04, 0.17, 0.2], 'hair', { bevel: 0.01 }),
      ),
    ),
  short: () =>
    mesh(
      box([0, 0.37, HEAD.front - 0.005], [0.44, 0.1, 0.06], 'hair', { bevel: 0.02 }),
      ...[-1, 1].map((s) =>
        box([s * 0.215, 0.44, 0.05], [0.045, 0.18, 0.22], 'hair', { bevel: 0.012 }),
      ),
      BEARDS.moustache(),
    ),
  full: () =>
    mesh(
      box([0, 0.34, HEAD.front - 0.01], [0.46, 0.16, 0.09], 'hair', { bevel: 0.03, taper: 0.9 }),
      ...[-1, 1].map((s) =>
        box([s * 0.22, 0.44, 0.04], [0.05, 0.2, 0.24], 'hair', { bevel: 0.015 }),
      ),
      BEARDS.moustache(),
    ),
  long: () =>
    mesh(
      box([0, 0.3, HEAD.front], [0.42, 0.26, 0.09], 'hair', { bevel: 0.035, taper: 0.75 }),
      ...[-1, 1].map((s) =>
        box([s * 0.22, 0.43, 0.04], [0.05, 0.2, 0.24], 'hair', { bevel: 0.015 }),
      ),
      BEARDS.moustache(),
    ),
  sideburns: () =>
    mesh(
      ...[-1, 1].map((s) =>
        box([s * 0.228, 0.5, 0.06], [0.03, 0.14, 0.1], 'hair', { bevel: 0.01 }),
      ),
    ),
  soulpatch: () => box([0, 0.362, FACE_Z], [0.035, 0.03, 0.012], 'hair', { bevel: 0.006 }),
  musketeer: () =>
    mesh(
      BEARDS.handlebar(),
      box([0, 0.34, FACE_Z + 0.01], [0.04, 0.08, 0.03], 'hair', { bevel: 0.012, taper: 0.5 }),
    ),
  braided: () =>
    mesh(
      BEARDS.short(),
      ...[0, 1, 2].map((i) =>
        sphere([0, 0.3 - i * 0.05, HEAD.front + 0.03], 0.03, 'hair', { w: 6, h: 4 }),
      ),
      sphere([0, 0.17, HEAD.front + 0.03], 0.02, 'gold', { w: 6, h: 4 }),
    ),
  wizard: () =>
    mesh(
      box([0, 0.24, HEAD.front + 0.01], [0.4, 0.4, 0.09], 'hair', { bevel: 0.04, taper: 0.4 }),
      ...[-1, 1].map((s) =>
        box([s * 0.22, 0.43, 0.04], [0.05, 0.22, 0.24], 'hair', { bevel: 0.015 }),
      ),
      BEARDS.handlebar(),
    ),
  mutton: () =>
    mesh(
      ...[-1, 1].map((s) => box([s * 0.19, 0.4, 0.1], [0.11, 0.14, 0.12], 'hair', { bevel: 0.02 })),
    ),
};

// --- Headwear --------------------------------------------------------------------------------

const T = HEAD.top;
function brim(r, y, slot, { segments = 14, t = 0.02, zOff = 0, xScale = 1, zScale = 1 } = {}) {
  return cylinder([0, y, zOff], r, r, t, slot, { segments, xScale, zScale });
}
const HATS = {
  cap: () => ({
    head: mesh(
      box([0, T + 0.035, 0], [0.5, 0.11, 0.36], 'accent', { bevel: 0.05, taper: 0.85 }),
      box([0, T - 0.0, HEAD.front + 0.1], [0.42, 0.018, 0.22], 'accent', { bevel: 0.008 }),
      cylinder([0, T + 0.09, 0], 0.02, 0.02, 0.02, 'accent'),
    ),
  }),
  beanie: () => ({
    head: mesh(
      box([0, T + 0.04, -0.002], [0.5, 0.14, 0.36], 'accent', { bevel: 0.06, taper: 0.8 }),
      box([0, T - 0.03, -0.002], [0.5, 0.06, 0.36], 'accent', { bevel: 0.02 }),
      sphere([0, T + 0.14, 0], 0.045, 'white', { w: 7, h: 5 }),
    ),
  }),
  bucket: () => ({
    head: mesh(
      cylinder([0, T - 0.04, 0], 0.27, 0.22, 0.14, 'accent', {
        segments: 12,
        xScale: 1.05,
        zScale: 0.85,
      }),
      cylinder([0, T - 0.05, 0], 0.36, 0.3, 0.035, 'accent', {
        segments: 14,
        xScale: 1.05,
        zScale: 0.9,
      }),
    ),
  }),
  flatcap: () => ({
    head: mesh(
      box([0, T + 0.025, -0.0], [0.5, 0.075, 0.37], 'secondary', { bevel: 0.035, taper: 0.95 }),
      rotate(
        box([0, T + 0.02, HEAD.front + 0.06], [0.46, 0.035, 0.16], 'secondary', { bevel: 0.015 }),
        [0.15, 0, 0],
        [0, T, HEAD.front],
      ),
    ),
  }),
  beret: () => ({
    head: mesh(
      rotate(
        cylinder([0, T, 0], 0.28, 0.26, 0.06, 'accent', { segments: 14, zScale: 0.85 }),
        [0, 0, 0.18],
        [0, T, 0],
      ),
      cylinder([0.05, T + 0.07, 0], 0.012, 0.01, 0.03, 'accent'),
    ),
  }),
  fedora: () => ({
    head: mesh(
      cylinder([0, T - 0.03, 0], 0.37, 0.37, 0.025, 'secondary', { segments: 16, zScale: 0.85 }),
      cylinder([0, T - 0.02, 0], 0.25, 0.21, 0.17, 'secondary', { segments: 12, zScale: 0.85 }),
      cylinder([0, T + 0.0, 0], 0.252, 0.245, 0.04, 'dark', { segments: 12, zScale: 0.85 }),
      box([0, T + 0.16, 0], [0.12, 0.03, 0.26], 'secondary', { bevel: 0.01 }),
    ),
  }),
  bowler: () => ({
    head: mesh(
      brim(0.33, T - 0.03, 'dark', { zScale: 0.88 }),
      sphere([0, T - 0.02, 0], 0.25, 'dark', { w: 12, h: 6, cut: 0.5, sy: 0.85, sz: 0.88 }),
      cylinder([0, T - 0.01, 0], 0.253, 0.25, 0.035, 'accent', { segments: 12, zScale: 0.88 }),
    ),
  }),
  straw: () => ({
    head: mesh(
      brim(0.46, T - 0.05, '#d8bc7a', { segments: 18 }),
      cylinder([0, T - 0.04, 0], 0.25, 0.22, 0.13, '#d8bc7a', { segments: 12 }),
      cylinder([0, T - 0.0, 0], 0.253, 0.245, 0.035, 'accent', { segments: 12 }),
    ),
  }),
  headband: () => ({
    head: box([0, T - 0.07, -0.002], [0.475, 0.05, 0.345], 'accent', { bevel: 0.015 }),
  }),
  bandana: () => ({
    head: mesh(
      box([0, T + 0.0, -0.002], [0.48, 0.09, 0.35], 'accent', { bevel: 0.035, taper: 0.9 }),
      box([0, T - 0.06, -0.002], [0.48, 0.04, 0.35], 'accent', { bevel: 0.01 }),
      rotate(
        box([0.05, T - 0.1, HEAD.back - 0.03], [0.04, 0.14, 0.02], 'accent'),
        [0, 0, 0.4],
        [0.05, T - 0.05, 0],
      ),
      rotate(
        box([-0.05, T - 0.1, HEAD.back - 0.03], [0.04, 0.14, 0.02], 'accent'),
        [0, 0, -0.4],
        [-0.05, T - 0.05, 0],
      ),
    ),
  }),
  wizard: () => ({
    head: mesh(
      brim(0.42, T - 0.04, 'primary', { segments: 16 }),
      rotate(
        cylinder([0, T - 0.03, 0], 0.25, 0.0, 0.42, 'primary', { segments: 12 }),
        [-0.18, 0, 0],
        [0, T, 0],
      ),
      cylinder([0, T - 0.02, 0], 0.252, 0.235, 0.05, 'accent', { segments: 12 }),
      translate(prism([0, 0, 0], starPoints(0.05), 0.012, 'gold'), [0.12, T + 0.12, 0.17]),
    ),
  }),
  tricorn: () => ({
    head: mesh(
      cylinder([0, T - 0.03, 0], 0.22, 0.2, 0.12, 'dark', { segments: 12 }),
      ...[0, 1, 2].map((i) =>
        rotate(
          box([0, T + 0.03, 0.27], [0.46, 0.13, 0.035], 'dark', { bevel: 0.015, taper: 1.15 }),
          [0, (i * Math.PI * 2) / 3, 0],
          [0, T, 0],
        ),
      ),
      ...[0, 1, 2].map((i) =>
        rotate(
          box([0, T + 0.1, 0.27], [0.4, 0.015, 0.04], 'gold'),
          [0, (i * Math.PI * 2) / 3, 0],
          [0, T, 0],
        ),
      ),
    ),
  }),
  pith: () => ({
    head: mesh(
      sphere([0, T - 0.06, 0], 0.27, '#d9c9a0', { w: 12, h: 6, cut: 0.5, sy: 0.75 }),
      brim(0.36, T - 0.07, '#d9c9a0', { segments: 16, zScale: 1.05 }),
      cylinder([0, T - 0.04, 0], 0.272, 0.27, 0.04, 'leather', { segments: 12 }),
      sphere([0, T + 0.14, 0], 0.025, '#d9c9a0', { w: 6, h: 4 }),
    ),
  }),
  hood: () => ({
    head: mesh(
      box([0, T + 0.0, -0.03], [0.54, 0.12, 0.42], 'primary', { bevel: 0.05, taper: 0.85 }),
      ...[-1, 1].map((s) =>
        box([s * 0.255, 0.48, -0.03], [0.04, 0.34, 0.4], 'primary', { bevel: 0.015 }),
      ),
      box([0, 0.48, HEAD.back - 0.04], [0.54, 0.34, 0.04], 'primary', { bevel: 0.015 }),
      rotate(
        box([0, T - 0.12, HEAD.back - 0.1], [0.2, 0.2, 0.1], 'primary', {
          bevel: 0.03,
          taper: 0.3,
        }),
        [-0.6, 0, 0],
        [0, T - 0.1, HEAD.back],
      ),
      box([0, T - 0.03, HEAD.front + 0.018], [0.5, 0.05, 0.03], 'secondary', { bevel: 0.012 }),
    ),
  }),
  tophat: () => ({
    head: mesh(
      brim(0.33, T - 0.03, 'dark', { zScale: 0.88 }),
      cylinder([0, T - 0.02, 0], 0.21, 0.22, 0.3, 'dark', { segments: 14, zScale: 0.88 }),
      cylinder([0, T + 0.0, 0], 0.214, 0.215, 0.05, 'accent', { segments: 14, zScale: 0.88 }),
    ),
  }),
  horned: () => ({
    head: mesh(
      sphere([0, T - 0.07, 0], 0.27, 'metal', { w: 12, h: 6, cut: 0.5, sy: 0.75, sz: 0.85 }),
      cylinder([0, T - 0.09, 0], 0.27, 0.27, 0.05, 'leather', { segments: 12, zScale: 0.85 }),
      box([0, T - 0.02, HEAD.front + 0.02], [0.05, 0.16, 0.04], 'metal', { bevel: 0.01 }),
      ...[-1, 1].map((s) =>
        mesh(
          rotate(
            cylinder([s * 0.26, T - 0.01, 0], 0.05, 0.0, 0.2, '#efe6cf', { segments: 7 }),
            [0, 0, s * -0.85],
            [s * 0.26, T - 0.01, 0],
          ),
        ),
      ),
    ),
  }),
  knight: () => ({
    head: mesh(
      box([0, 0.5, -0.002], [0.52, 0.38, 0.38], 'metal', { bevel: 0.05 }),
      box([0, 0.47, HEAD.front + 0.025], [0.36, 0.035, 0.02], 'dark', { bevel: 0.006 }),
      box([0, 0.5, HEAD.front + 0.026], [0.03, 0.18, 0.02], 'metal', { bevel: 0.006 }),
      box([0, T + 0.07, -0.02], [0.05, 0.08, 0.3], 'accent', { bevel: 0.02 }),
      rotate(
        box([0, T + 0.04, -0.2], [0.05, 0.2, 0.06], 'accent', { bevel: 0.02 }),
        [0.6, 0, 0],
        [0, T + 0.06, -0.15],
      ),
    ),
  }),
  spacehelmet: () => ({
    head: mesh(
      sphere([0, 0.5, 0], 0.37, 'glass', { w: 14, h: 10, sz: 0.9 }),
      torus([0, 0.31, 0], 0.3, 0.04, 'white', { segments: 16, sides: 6 }),
      box([0.25, 0.62, 0], [0.04, 0.12, 0.04], 'accent', { bevel: 0.01 }),
    ),
  }),
  laurel: () => ({
    head: mesh(
      ...Array.from({ length: 14 }, (_, i) => {
        const a = Math.PI * (0.15 + (i / 13) * 1.7) - Math.PI / 2;
        const x = Math.sin(a) * 0.25;
        const z = -Math.cos(a) * 0.19;
        return rotate(
          sphere([x, T - 0.03, z], 0.035, '#6f8f4a', { w: 5, h: 3, sx: 1.6, sy: 0.6 }),
          [0, -a, 0.3],
          [x, T - 0.03, z],
        );
      }),
    ),
  }),
  tiara: () => ({
    head: mesh(
      box([0, T - 0.0, 0.06], [0.42, 0.025, 0.25], 'silver', { bevel: 0.01 }),
      ...[-2, -1, 0, 1, 2].map((i) =>
        translate(
          prism(
            [0, 0, 0],
            [
              [-0.025, 0],
              [0.025, 0],
              [0, i === 0 ? 0.09 : 0.055],
            ],
            0.015,
            'silver',
          ),
          [i * 0.07, T + 0.01, HEAD.front - 0.02 - Math.abs(i) * 0.02],
        ),
      ),
      sphere([0, T + 0.05, HEAD.front - 0.01], 0.02, 'gem', { w: 6, h: 4 }),
    ),
  }),
  feathered: () => ({
    head: mesh(
      box([0, T + 0.02, -0.01], [0.5, 0.1, 0.38], 'accent', { bevel: 0.04, taper: 0.8 }),
      rotate(
        box([0.2, T + 0.12, -0.05], [0.04, 0.28, 0.07], '#c94d3d', { bevel: 0.02, taper: 0.4 }),
        [-0.5, 0, -0.5],
        [0.2, T, -0.05],
      ),
      box([0, T - 0.02, 0], [0.51, 0.03, 0.385], 'gold', { bevel: 0.01 }),
    ),
  }),
  goldcrown: () => ({ head: crown('gold', 'gem') }),
  halo: () => ({ head: torus([0, T + 0.13, 0], 0.17, 0.02, 'halo', { segments: 22, sides: 6 }) }),
  platinumcrown: () => ({ head: crown('platinum', '#8fc6e8', true) }),
};

function crown(slot, gem, tall = false) {
  const h = tall ? 0.14 : 0.11;
  return mesh(
    cylinder([0, T - 0.02, 0], 0.25, 0.27, 0.07, slot, { segments: 14, zScale: 0.8 }),
    ...Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * Math.PI * 2;
      const x = Math.sin(a) * 0.255;
      const z = Math.cos(a) * 0.205;
      return rotate(
        translate(
          prism(
            [0, 0, 0],
            [
              [-0.045, 0],
              [0.045, 0],
              [0, h],
            ],
            0.02,
            slot,
          ),
          [x, T + 0.04, z],
        ),
        [0, a, 0],
        [x, T, z],
      );
    }),
    ...Array.from({ length: 4 }, (_, i) => {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      return sphere([Math.sin(a) * 0.272, T + 0.015, Math.cos(a) * 0.222], 0.022, gem, {
        w: 6,
        h: 4,
      });
    }),
  );
}

function starPoints(r) {
  return Array.from({ length: 10 }, (_, i) => {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  });
}

// --- Accessories -----------------------------------------------------------------------------

const HAND_R = [-0.31, 0.285, 0.03];
const ACCESSORIES = {
  glasses: () => ({
    head: mesh(
      ...[-1, 1]
        .map((s) => torus([s * EX, 0.0, 0], 0.048, 0.008, 'dark', { segments: 14, sides: 4 }))
        .map((m) => translate(rotate(m, [Math.PI / 2, 0, 0]), [0, 0.456, FACE_Z + 0.012])),
      box([0, 0.466, FACE_Z + 0.012], [0.06, 0.01, 0.01], 'dark'),
      ...[-1, 1].map((s) => box([s * 0.18, 0.465, 0.07], [0.01, 0.01, 0.18], 'dark')),
    ),
  }),
  squareglasses: () => ({
    head: mesh(
      ...[-1, 1].map((s) => frame(s * EX, 0.456, 0.1, 0.075, 'dark')),
      box([0, 0.47, FACE_Z + 0.012], [0.05, 0.012, 0.01], 'dark'),
      ...[-1, 1].map((s) => box([s * 0.2, 0.47, 0.07], [0.01, 0.012, 0.18], 'dark')),
    ),
  }),
  sunglasses: () => ({
    head: mesh(
      ...[-1, 1].map((s) =>
        box([s * EX, 0.46, FACE_Z + 0.012], [0.11, 0.07, 0.012], '#1d2530', { bevel: 0.012 }),
      ),
      box([0, 0.48, FACE_Z + 0.012], [0.07, 0.014, 0.01], 'dark'),
      ...[-1, 1].map((s) => box([s * 0.2, 0.47, 0.07], [0.012, 0.012, 0.18], 'dark')),
    ),
  }),
  monocle: () => ({
    head: mesh(
      translate(
        rotate(torus([0, 0, 0], 0.05, 0.008, 'gold', { segments: 14, sides: 4 }), [
          Math.PI / 2,
          0,
          0,
        ]),
        [EX, 0.456, FACE_Z + 0.012],
      ),
      box([EX + 0.04, 0.38, FACE_Z + 0.01], [0.006, 0.12, 0.006], 'gold'),
    ),
  }),
  eyepatch: () => ({
    head: mesh(
      box([-EX, 0.456, FACE_Z + 0.008], [0.09, 0.08, 0.012], 'dark', { bevel: 0.02 }),
      // Strap: up across the forehead, over the crown and down the back.
      rotate(
        box([0.04, 0.54, FACE_Z + 0.004], [0.26, 0.014, 0.006], 'dark'),
        [0, 0, 0.62],
        [-EX, 0.456, FACE_Z],
      ),
      box([0.12, HEAD.top + 0.003, -0.002], [0.014, 0.008, 0.33], 'dark'),
      ...[-1, 1].map((s) => box([s * 0.229, 0.53, -0.002], [0.006, 0.014, 0.33], 'dark')),
    ),
  }),
  scarf: () => ({
    torso: mesh(
      box([0, 0.33, -0.03], [0.32, 0.06, 0.25], 'accent', { bevel: 0.025 }),
      box([0.07, 0.25, 0.1], [0.07, 0.16, 0.035], 'accent', { bevel: 0.012 }),
    ),
  }),
  bowtie: () => ({
    torso: mesh(
      ...[-1, 1].map((s) =>
        translate(
          prism(
            [0, 0, 0],
            [
              [0, 0],
              [s * 0.05, -0.025],
              [s * 0.05, 0.025],
            ],
            0.02,
            'accent',
          ),
          [0, 0.325, 0.09],
        ),
      ),
      box([0, 0.325, 0.1], [0.022, 0.025, 0.02], 'accent', { bevel: 0.005 }),
    ),
  }),
  necklace: () => ({
    torso: mesh(
      rotate(
        torus([0, 0.33, -0.02], 0.11, 0.006, 'gold', { segments: 16, sides: 4 }),
        [0.45, 0, 0],
        [0, 0.33, -0.02],
      ),
      translate(prism([0, 0, 0], starPoints(0.03), 0.01, 'gold'), [0, 0.265, 0.095]),
    ),
  }),
  backpack: () => ({
    torso: mesh(
      box([0, 0.27, -0.2], [0.24, 0.2, 0.1], 'leather', { bevel: 0.025 }),
      box([0, 0.35, -0.2], [0.25, 0.05, 0.11], '#5a3e27', { bevel: 0.02 }),
      box([0, 0.22, -0.255], [0.14, 0.07, 0.03], '#5a3e27', { bevel: 0.01 }),
      ...[-1, 1].map((s) => box([s * 0.08, 0.27, 0.088], [0.03, 0.15, 0.01], 'leather')),
    ),
  }),
  satchel: () => ({
    torso: mesh(
      rotate(box([0, 0.27, 0.088], [0.03, 0.34, 0.01], 'leather'), [0, 0, 0.75], [0, 0.27, 0.09]),
      box([0.15, 0.17, 0.03], [0.07, 0.12, 0.16], 'leather', { bevel: 0.015 }),
      box([0.18, 0.2, 0.03], [0.02, 0.06, 0.17], '#5a3e27'),
    ),
  }),
  cape: () => ({
    torso: mesh(
      box([0, 0.2, -0.165], [0.34, 0.32, 0.025], 'accent', { bevel: 0.01, taper: 0.75 }),
      box([0, 0.335, -0.04], [0.3, 0.03, 0.26], 'accent', { bevel: 0.01 }),
    ),
  }),
  book: () => ({
    'arm-right': mesh(
      box([HAND_R[0], HAND_R[1] - 0.06, HAND_R[2] + 0.02], [0.05, 0.16, 0.12], '#7a2f2a', {
        bevel: 0.01,
      }),
      box(
        [HAND_R[0] - 0.006, HAND_R[1] - 0.06, HAND_R[2] + 0.02],
        [0.044, 0.15, 0.112],
        '#efe6cf',
        { bevel: 0.004 },
      ),
    ),
  }),
  lantern: () => ({
    'arm-right': mesh(
      box([HAND_R[0], HAND_R[1] - 0.06, HAND_R[2]], [0.012, 0.08, 0.012], 'dark'),
      box([HAND_R[0], HAND_R[1] - 0.15, HAND_R[2]], [0.08, 0.1, 0.08], '#ffd27a', { bevel: 0.01 }),
      box([HAND_R[0], HAND_R[1] - 0.095, HAND_R[2]], [0.095, 0.02, 0.095], 'dark', {
        bevel: 0.006,
      }),
      box([HAND_R[0], HAND_R[1] - 0.205, HAND_R[2]], [0.095, 0.02, 0.095], 'dark', {
        bevel: 0.006,
      }),
    ),
  }),
  map: () => ({
    'arm-right': mesh(
      rotate(
        cylinder([HAND_R[0], HAND_R[1] - 0.12, HAND_R[2] + 0.02], 0.025, 0.025, 0.22, '#e8d9b0', {
          segments: 8,
        }),
        [0.2, 0, 0],
        [HAND_R[0], HAND_R[1], HAND_R[2]],
      ),
      torus([HAND_R[0], HAND_R[1] - 0.02, HAND_R[2] + 0.022], 0.027, 0.005, '#9a2f2a', {
        segments: 10,
        sides: 4,
      }),
    ),
  }),
  staff: () => ({
    'arm-right': mesh(
      cylinder([HAND_R[0], -0.0, HAND_R[2] + 0.02], 0.016, 0.018, 0.62, 'wood', { segments: 7 }),
      sphere([HAND_R[0], 0.63, HAND_R[2] + 0.02], 0.035, 'wood', { w: 6, h: 4 }),
    ),
  }),
  sword: () => ({
    'arm-right': mesh(
      box([HAND_R[0], HAND_R[1] + 0.2, HAND_R[2] + 0.02], [0.018, 0.32, 0.045], 'metal', {
        bevel: 0.006,
        taper: 0.5,
      }),
      box([HAND_R[0], HAND_R[1] + 0.03, HAND_R[2] + 0.02], [0.03, 0.025, 0.14], 'gold', {
        bevel: 0.008,
      }),
      box([HAND_R[0], HAND_R[1] - 0.02, HAND_R[2] + 0.02], [0.025, 0.08, 0.025], 'leather', {
        bevel: 0.006,
      }),
    ),
  }),
  // Strapped to the forearm, facing forwards and slightly out.
  shield: () => ({
    'arm-left': rotate(
      mesh(
        translate(
          rotate(cylinder([0, 0, 0], 0.15, 0.15, 0.03, 'wood', { segments: 14 }), [
            Math.PI / 2,
            0,
            0,
          ]),
          [0.3, 0.27, 0.13],
        ),
        translate(
          rotate(torus([0, 0, 0], 0.148, 0.013, 'metal', { segments: 14, sides: 4 }), [
            Math.PI / 2,
            0,
            0,
          ]),
          [0.3, 0.27, 0.16],
        ),
        sphere([0.3, 0.27, 0.165], 0.035, 'metal', { w: 6, h: 4 }),
      ),
      [0, 0.45, 0],
      [0.3, 0.27, 0.0],
    ),
  }),
  bow: () => ({
    'arm-left': mesh(
      ...Array.from({ length: 6 }, (_, i) => {
        const a = -0.9 + (i / 5) * 1.8;
        return translate(
          rotate(box([0, 0, 0], [0.025, 0.07, 0.025], 'wood', { bevel: 0.006 }), [0, 0, 0]),
          [
            0.34 + Math.cos(a) * 0.05 - 0.05,
            0.29 + Math.sin(a) * 0.2,
            0.03 + Math.cos(a) * 0.06 - 0.06,
          ],
        );
      }),
      box([0.3, 0.29, -0.03], [0.004, 0.38, 0.004], '#e8e2d0'),
    ),
  }),
  wand: () => ({
    'arm-right': mesh(
      cylinder([HAND_R[0], HAND_R[1] - 0.03, HAND_R[2] + 0.02], 0.009, 0.007, 0.2, 'dark', {
        segments: 6,
      }),
      translate(prism([0, 0, 0], starPoints(0.035), 0.01, 'gold'), [
        HAND_R[0],
        HAND_R[1] + 0.2,
        HAND_R[2] + 0.02,
      ]),
    ),
  }),
  telescope: () => ({
    'arm-right': mesh(
      rotate(
        mesh(
          cylinder([HAND_R[0], HAND_R[1] - 0.05, HAND_R[2]], 0.025, 0.025, 0.1, 'gold', {
            segments: 8,
          }),
          cylinder([HAND_R[0], HAND_R[1] + 0.05, HAND_R[2]], 0.02, 0.02, 0.1, 'leather', {
            segments: 8,
          }),
          cylinder([HAND_R[0], HAND_R[1] + 0.15, HAND_R[2]], 0.015, 0.015, 0.06, 'gold', {
            segments: 8,
          }),
        ),
        [0.5, 0, 0],
        [HAND_R[0], HAND_R[1], HAND_R[2]],
      ),
    ),
  }),
  wings: () => ({
    torso: mirrorX(
      mesh(
        ...[0, 1, 2].map((i) =>
          rotate(
            box([0.16 + i * 0.05, 0.3 - i * 0.04, -0.2], [0.2 - i * 0.03, 0.06, 0.02], 'white', {
              bevel: 0.015,
            }),
            [0, -0.4, 0.5 - i * 0.2],
            [0.06, 0.3, -0.18],
          ),
        ),
      ),
    ),
  }),
  medal: () => ({
    torso: mesh(
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.04, 0.3, 0.092], [0.03, 0.09, 0.006], '#2d4f8a'),
          [0, 0, s * 0.4],
          [s * 0.02, 0.34, 0.09],
        ),
      ),
      translate(
        rotate(cylinder([0, 0, 0], 0.04, 0.04, 0.012, 'gold', { segments: 12 }), [
          Math.PI / 2,
          0,
          0,
        ]),
        [0, 0.24, 0.095],
      ),
    ),
  }),
  goldcape: () => ({
    torso: mesh(
      box([0, 0.19, -0.165], [0.36, 0.34, 0.025], 'gold', { bevel: 0.01, taper: 0.75 }),
      box([0, 0.335, -0.04], [0.32, 0.035, 0.27], '#7a1f2a', { bevel: 0.012 }),
    ),
  }),
  orb: () => ({
    'arm-right': mesh(
      sphere([HAND_R[0], HAND_R[1] + 0.05, HAND_R[2] + 0.05], 0.06, 'orb', { w: 10, h: 8 }),
      cylinder([HAND_R[0], HAND_R[1] - 0.005, HAND_R[2] + 0.05], 0.03, 0.04, 0.02, 'gold', {
        segments: 8,
      }),
    ),
  }),

  // A brass-rimmed magnifying glass held up in the right hand.
  magnifier: () => {
    const [x, y, z] = HAND_R;
    const lens = [x, y + 0.165, z + 0.02];
    return {
      'arm-right': mesh(
        cylinder([x, y - 0.03, z + 0.02], 0.013, 0.011, 0.11, '#5b3a24', { segments: 12 }),
        cylinder([x, y + 0.075, z + 0.02], 0.015, 0.015, 0.018, 'gold', { segments: 12 }),
        cylinder([x, y + 0.093, z + 0.02], 0.009, 0.009, 0.02, 'gold', { segments: 10 }),
        rotate(
          torus(lens, 0.055, 0.009, 'gold', { segments: 28, sides: 8 }),
          [Math.PI / 2, 0, 0],
          lens,
        ),
        rotate(
          cylinder([lens[0], lens[1] - 0.003, lens[2]], 0.05, 0.05, 0.006, 'glass', {
            segments: 28,
          }),
          [Math.PI / 2, 0, 0],
          lens,
        ),
      ),
    };
  },
  // Over-ear headphones: a padded band over the crown and cups in the outfit's accent colour.
  headphones: () => {
    const cy = 0.47;
    // The band arches clear of most hair styles (which rise above the head block).
    const BAND_TOP = HEAD.top + 0.06;
    const R = HEAD.half + 0.04;
    const band = [];
    const N = 32;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI;
      const px = Math.cos(a) * R;
      const py = cy + 0.03 + Math.sin(a) * (BAND_TOP - cy);
      band.push(
        rotate(
          box([px, py, -0.01], [0.042, 0.03, 0.056], 'dark', { bevel: 0.01 }),
          [0, 0, a - Math.PI / 2],
          [px, py, -0.01],
        ),
      );
    }
    return {
      head: mesh(
        ...band,
        ...[-1, 1].flatMap((s) => [
          rotate(
            cylinder([s * (HEAD.half + 0.006), cy - 0.025, -0.01], 0.068, 0.068, 0.03, 'dark', {
              segments: 24,
            }),
            [0, 0, s * (Math.PI / 2)],
            [s * (HEAD.half + 0.006), cy, -0.01],
          ),
          rotate(
            cylinder([s * (HEAD.half + 0.036), cy - 0.022, -0.01], 0.072, 0.064, 0.044, 'accent', {
              segments: 24,
            }),
            [0, 0, s * (Math.PI / 2)],
            [s * (HEAD.half + 0.036), cy, -0.01],
          ),
          rotate(
            cylinder([s * (HEAD.half + 0.058), cy - 0.004, -0.01], 0.04, 0.04, 0.008, 'metal', {
              segments: 20,
            }),
            [0, 0, s * (Math.PI / 2)],
            [s * (HEAD.half + 0.058), cy, -0.01],
          ),
          box([s * (HEAD.half + 0.03), cy + 0.075, -0.01], [0.014, 0.07, 0.022], 'metal', {
            bevel: 0.005,
          }),
        ]),
      ),
    };
  },
  // A vintage camera on a neck strap: leather-wrapped body, metal top plate, lens with glass.
  camera: () => {
    const c = [0, 0.235, 0.125];
    return {
      torso: mesh(
        rotate(
          torus([0, 0.335, -0.02], 0.112, 0.006, 'leather', { segments: 20, sides: 5 }),
          [0.55, 0, 0],
          [0, 0.335, -0.02],
        ),
        ...[-1, 1].map((s) => box([s * 0.07, 0.27, 0.1], [0.008, 0.07, 0.008], 'leather')),
        box(c, [0.15, 0.08, 0.05], 'dark', { bevel: 0.008 }),
        box([c[0], c[1] - 0.008, c[2]], [0.152, 0.05, 0.052], '#5e4632', { bevel: 0.004 }),
        box([c[0], c[1] + 0.035, c[2]], [0.15, 0.016, 0.05], 'metal', { bevel: 0.005 }),
        box([c[0] - 0.035, c[1] + 0.05, c[2]], [0.04, 0.02, 0.03], 'metal', { bevel: 0.005 }),
        cylinder([c[0] + 0.05, c[1] + 0.043, c[2]], 0.012, 0.012, 0.012, 'dark', { segments: 12 }),
        cylinder([c[0] + 0.022, c[1] + 0.043, c[2] - 0.004], 0.006, 0.006, 0.008, '#c2443a', {
          segments: 8,
        }),
        rotate(
          cylinder([0, c[1] - 0.01, c[2] + 0.02], 0.032, 0.03, 0.04, 'dark', { segments: 24 }),
          [Math.PI / 2, 0, 0],
          [0, c[1], c[2] + 0.02],
        ),
        rotate(
          cylinder([0, c[1] - 0.003, c[2] + 0.05], 0.035, 0.035, 0.006, 'metal', { segments: 24 }),
          [Math.PI / 2, 0, 0],
          [0, c[1], c[2] + 0.05],
        ),
        rotate(
          cylinder([0, c[1] - 0.002, c[2] + 0.052], 0.024, 0.024, 0.004, 'glass', { segments: 24 }),
          [Math.PI / 2, 0, 0],
          [0, c[1], c[2] + 0.052],
        ),
        box([c[0] + 0.05, c[1] + 0.012, c[2] + 0.026], [0.03, 0.02, 0.004], '#cfe6f2', {
          bevel: 0.002,
        }),
      ),
    };
  },
  // An open umbrella over the shoulder: eight-panel canopy in the accent colour, with ribs,
  // a metal ferrule and a crook handle in the hand.
  umbrella: () => {
    const [x, y, z] = HAND_R;
    const top = [x, y + 0.86, z];
    const canopy = [];
    const N = 8;
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * Math.PI * 2;
      const a1 = ((i + 1) / N) * Math.PI * 2;
      const r = 0.32;
      const rim = (a) => [top[0] + Math.cos(a) * r, top[1] - 0.12, top[2] + Math.sin(a) * r];
      const mid = (a0 + a1) / 2;
      const scallop = [
        top[0] + Math.cos(mid) * r * 0.93,
        top[1] - 0.1,
        top[2] + Math.sin(mid) * r * 0.93,
      ];
      const slot = i % 2 ? 'accent' : 'white';
      canopy.push(
        {
          tris: [
            { p: [top, rim(a0), scallop], slot },
            { p: [top, scallop, rim(a1)], slot },
          ],
        },
        {
          tris: [
            { p: [top, scallop, rim(a0)], slot },
            { p: [top, rim(a1), scallop], slot },
          ],
        },
      );
      const tip = rim(a0);
      canopy.push(sphere(tip, 0.008, 'metal', { w: 6, h: 4 }));
    }
    return {
      'arm-right': rotate(
        mesh(
          ...canopy,
          cylinder([x, y - 0.02, z], 0.007, 0.007, 0.88, 'metal', { segments: 8 }),
          cylinder([top[0], top[1], top[2]], 0.01, 0.003, 0.05, 'metal', { segments: 8 }),
          rotate(
            torus([x - 0.025, y - 0.02, z], 0.025, 0.009, 'wood', { segments: 16, sides: 6 }),
            [Math.PI / 2, 0, 0],
            [x - 0.025, y - 0.02, z],
          ),
          cylinder([x, y - 0.02, z], 0.012, 0.012, 0.07, 'wood', { segments: 10 }),
        ),
        [0, 0, -0.92],
        [x, y, z],
      ),
    };
  },
  // An acoustic guitar slung across the back on a leather strap.
  guitar: () => {
    const flat = (m, c) => rotate(m, [Math.PI / 2, 0, 0], c);
    const lower = [0.06, 0.18, -0.2];
    const upper = [-0.03, 0.3, -0.2];
    const g = mesh(
      flat(
        cylinder([lower[0], lower[1] - 0.025, lower[2]], 0.12, 0.12, 0.05, '#c07b3d', {
          segments: 28,
        }),
        lower,
      ),
      flat(
        cylinder([upper[0], upper[1] - 0.025, upper[2]], 0.09, 0.09, 0.05, '#c07b3d', {
          segments: 24,
        }),
        upper,
      ),
      flat(
        cylinder([lower[0], lower[1] - 0.027, lower[2]], 0.122, 0.122, 0.006, '#6b3e1f', {
          segments: 28,
        }),
        lower,
      ),
      flat(
        cylinder([upper[0], upper[1] - 0.027, upper[2]], 0.092, 0.092, 0.006, '#6b3e1f', {
          segments: 24,
        }),
        upper,
      ),
      flat(
        cylinder([0.015, 0.24 + 0.028, -0.2], 0.032, 0.032, 0.002, '#2a1d17', { segments: 20 }),
        [0.015, 0.24, -0.2],
      ),
      box([0.07, 0.15, -0.226], [0.08, 0.018, 0.008], '#4a2c17', { bevel: 0.003 }),
      rotate(
        mesh(
          box([0, 0.48, -0.2], [0.04, 0.32, 0.026], '#5b3a24', { bevel: 0.006 }),
          box([0, 0.48, -0.214], [0.034, 0.32, 0.004], '#2a1d17', { bevel: 0.001 }),
          box([0, 0.66, -0.2], [0.055, 0.075, 0.022], '#3d2616', { bevel: 0.008 }),
          ...[-1, 1].flatMap((s) =>
            [0.64, 0.665, 0.69].map((yy) =>
              cylinder([s * 0.034, yy, -0.2], 0.006, 0.006, 0.006, 'metal', { segments: 6 }),
            ),
          ),
        ),
        [0, 0, 0],
        [0, 0.3, -0.2],
      ),
    );
    return {
      torso: mesh(
        rotate(g, [0, 0, 0.55], [0, 0.26, -0.2]),
        rotate(
          box([0, 0.27, 0.092], [0.024, 0.36, 0.01], 'leather'),
          [0, 0, -0.7],
          [0, 0.27, 0.092],
        ),
      ),
    };
  },
};

function frame(x, y, w, h, slot) {
  const t = 0.012;
  return mesh(
    box([x, y + h / 2, FACE_Z + 0.012], [w, t, t], slot),
    box([x, y - h / 2, FACE_Z + 0.012], [w, t, t], slot),
    box([x - w / 2, y, FACE_Z + 0.012], [t, h, t], slot),
    box([x + w / 2, y, FACE_Z + 0.012], [t, h, t], slot),
  );
}

// --- Theme garments (added to each theme's base outfit) -------------------------------------

const GARMENTS = {
  wizard: () => ({
    root: mesh(
      cylinder([0, 0.035, -0.02], 0.2, 0.15, 0.17, 'primary', { segments: 10, zScale: 0.85 }),
    ),
    torso: mesh(
      box([0, 0.19, -0.03], [0.3, 0.035, 0.24], 'accent', { bevel: 0.01 }),
      translate(prism([0, 0, 0], starPoints(0.025), 0.01, 'accent'), [-0.06, 0.28, 0.092]),
    ),
  }),
  knight: () => ({
    torso: mesh(
      box([0, 0.27, 0.088], [0.17, 0.14, 0.012], 'accent', { bevel: 0.006 }),
      translate(
        prism(
          [0, 0, 0],
          [
            [0, 0.04],
            [0.035, 0.0],
            [0, -0.045],
            [-0.035, 0],
          ],
          0.01,
          'gold',
        ),
        [0, 0.27, 0.098],
      ),
      box([0, 0.19, -0.03], [0.32, 0.035, 0.24], 'leather', { bevel: 0.01 }),
    ),
    'arm-left': box([0.12, 0.35, -0.02], [0.14, 0.05, 0.19], 'metal', { bevel: 0.02 }),
    'arm-right': box([-0.12, 0.35, -0.02], [0.14, 0.05, 0.19], 'metal', { bevel: 0.02 }),
  }),
  pirate: () => ({
    torso: mesh(
      box([0, 0.2, -0.03], [0.31, 0.05, 0.25], 'accent', { bevel: 0.012 }),
      rotate(box([0.1, 0.14, 0.07], [0.05, 0.1, 0.015], 'accent'), [0, 0, 0.2], [0.1, 0.19, 0.07]),
      box([0, 0.2, 0.1], [0.05, 0.04, 0.012], 'gold', { bevel: 0.006 }),
    ),
    root: box([0, 0.12, -0.13], [0.26, 0.16, 0.025], 'secondary', { bevel: 0.008, taper: 0.9 }),
  }),
  explorer: () => ({
    torso: mesh(
      box([0, 0.2, -0.03], [0.31, 0.04, 0.25], 'leather', { bevel: 0.01 }),
      box([0.1, 0.18, 0.09], [0.06, 0.06, 0.04], 'leather', { bevel: 0.01 }),
      rotate(
        box([0, 0.33, 0.07], [0.14, 0.05, 0.03], 'accent', { bevel: 0.01, taper: 0.5 }),
        [0, 0, Math.PI],
        [0, 0.33, 0.07],
      ),
    ),
  }),
  ninja: () => ({
    torso: mesh(
      box([0, 0.2, -0.03], [0.31, 0.045, 0.25], 'accent', { bevel: 0.01 }),
      box([-0.08, 0.16, 0.095], [0.04, 0.08, 0.015], 'accent', { bevel: 0.005 }),
      // Crossed gi lapels.
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.03, 0.29, 0.087], [0.03, 0.14, 0.008], 'secondary', { bevel: 0.003 }),
          [0, 0, s * 0.55],
          [s * 0.03, 0.29, 0.09],
        ),
      ),
      box([0, 0.33, -0.03], [0.27, 0.04, 0.23], 'secondary', { bevel: 0.015 }),
    ),
    'arm-left': box([0.2, 0.29, -0.02], [0.05, 0.11, 0.15], 'secondary', { bevel: 0.01 }),
    'arm-right': box([-0.2, 0.29, -0.02], [0.05, 0.11, 0.15], 'secondary', { bevel: 0.01 }),
  }),
  astronaut: () => ({
    torso: mesh(
      box([0, 0.27, -0.19], [0.24, 0.22, 0.1], 'secondary', { bevel: 0.03 }),
      box([0, 0.27, 0.09], [0.13, 0.08, 0.015], 'accent', { bevel: 0.008 }),
      ...[-1, 0, 1].map((i) =>
        box([i * 0.035, 0.27, 0.1], [0.02, 0.02, 0.01], ['#d34a3a', '#e8c547', '#3f8ed0'][i + 1]),
      ),
    ),
  }),
  viking: () => ({
    torso: mesh(
      box([0, 0.33, -0.03], [0.34, 0.06, 0.27], '#8a6d4c', { bevel: 0.03 }),
      box([0, 0.2, -0.03], [0.31, 0.04, 0.25], 'leather', { bevel: 0.01 }),
      box([0, 0.2, 0.1], [0.06, 0.05, 0.012], 'metal', { bevel: 0.008 }),
    ),
  }),
  royal: () => ({
    torso: mesh(
      box([0, 0.2, -0.17], [0.34, 0.34, 0.025], 'accent', { bevel: 0.01, taper: 0.8 }),
      box([0, 0.33, -0.03], [0.33, 0.05, 0.26], 'white', { bevel: 0.02 }),
      ...[-0.1, 0, 0.1].map((x) => box([x, 0.33, 0.1], [0.012, 0.022, 0.006], 'dark')),
    ),
  }),
  ranger: () => ({
    torso: mesh(
      box([0, 0.2, -0.17], [0.3, 0.3, 0.02], 'secondary', { bevel: 0.008, taper: 0.85 }),
      box([0, 0.33, -0.12], [0.3, 0.06, 0.1], 'secondary', { bevel: 0.025 }),
      rotate(box([0, 0.27, 0.088], [0.03, 0.3, 0.01], 'leather'), [0, 0, -0.7], [0, 0.27, 0.09]),
      rotate(
        cylinder([-0.07, 0.2, -0.17], 0.035, 0.035, 0.2, 'leather', { segments: 7 }),
        [0, 0, 0.6],
        [-0.07, 0.25, -0.17],
      ),
    ),
  }),
  scientist: () => ({
    root: box([0, 0.12, -0.02], [0.33, 0.17, 0.24], 'primary', { bevel: 0.015, taper: 0.93 }),
    torso: mesh(
      box([0.07, 0.29, 0.092], [0.045, 0.05, 0.01], 'primary', { bevel: 0.004 }),
      box([0.06, 0.32, 0.096], [0.008, 0.05, 0.008], '#3a64b0'),
      box([0.08, 0.32, 0.096], [0.008, 0.045, 0.008], '#c2443a'),
    ),
  }),
  // Lacquered do (chest plate) with laced rows, obi, layered sode on the shoulders, kusazuri
  // skirt plates and a katana at the left hip.
  samurai: () => ({
    torso: mesh(
      box([0, 0.275, -0.03], [0.335, 0.14, 0.27], 'primary', { bevel: 0.022, taper: 1.04 }),
      ...[0.235, 0.27, 0.305].map((y) =>
        box([0, y, 0.105], [0.3, 0.008, 0.008], 'accent', { bevel: 0.003 }),
      ),
      ...[-0.09, -0.03, 0.03, 0.09].map((x) =>
        box([x, 0.27, 0.107], [0.008, 0.09, 0.006], 'accent', { bevel: 0.002 }),
      ),
      box([0, 0.198, -0.03], [0.325, 0.04, 0.265], 'secondary', { bevel: 0.01 }),
      box([0.06, 0.198, 0.104], [0.05, 0.034, 0.016], 'gold', { bevel: 0.006 }),
    ),
    root: mesh(
      ...[
        [0, 0.075, 0.07, 0.15, 0.028],
        [0, 0.075, -0.13, 0.15, 0.028],
      ].map(([x, y, z, w, d]) =>
        box([x, y, z], [w, 0.12, d], 'primary', { bevel: 0.008, taper: 0.9 }),
      ),
      ...[-1, 1].map((s) =>
        box([s * 0.14, 0.075, -0.03], [0.028, 0.12, 0.2], 'primary', { bevel: 0.008, taper: 0.9 }),
      ),
      ...[0.04, 0.085].map((y) =>
        box([0, y, 0.085], [0.15, 0.006, 0.006], 'accent', { bevel: 0.002 }),
      ),
      // Katana: scabbard, gold guard and wrapped grip, angled back from the left hip.
      rotate(
        mesh(
          box([0.17, 0.13, -0.06], [0.022, 0.022, 0.3], 'dark', { bevel: 0.006 }),
          box([0.17, 0.13, 0.095], [0.05, 0.05, 0.01], 'gold', { bevel: 0.004 }),
          box([0.17, 0.13, 0.15], [0.02, 0.02, 0.1], 'secondary', { bevel: 0.005 }),
          ...[0.12, 0.15, 0.18].map((z) =>
            box([0.17, 0.13, z], [0.024, 0.024, 0.006], 'accent', { bevel: 0.002 }),
          ),
        ),
        [0.25, 0, 0],
        [0.17, 0.13, 0],
      ),
    ),
    'arm-left': rotate(
      mesh(
        box([0.2, 0.31, -0.02], [0.05, 0.13, 0.17], 'primary', { bevel: 0.01, taper: 0.85 }),
        ...[0.27, 0.3].map((y) =>
          box([0.226, y, -0.02], [0.006, 0.006, 0.16], 'accent', { bevel: 0.002 }),
        ),
      ),
      [0, 0, -0.22],
      [0.17, 0.35, -0.02],
    ),
    'arm-right': rotate(
      mesh(
        box([-0.2, 0.31, -0.02], [0.05, 0.13, 0.17], 'primary', { bevel: 0.01, taper: 0.85 }),
        ...[0.27, 0.3].map((y) =>
          box([-0.226, y, -0.02], [0.006, 0.006, 0.16], 'accent', { bevel: 0.002 }),
        ),
      ),
      [0, 0, 0.22],
      [-0.17, 0.35, -0.02],
    ),
  }),
  // Belted, double-breasted trench coat with a raised collar, wide lapels and a tie.
  detective: () => ({
    root: mesh(
      box([0, 0.105, -0.02], [0.345, 0.19, 0.265], 'primary', { bevel: 0.016, taper: 0.92 }),
      box([0, 0.1, 0.112], [0.006, 0.17, 0.006], 'dark', { bevel: 0.002 }),
    ),
    torso: mesh(
      box([0, 0.2, -0.03], [0.33, 0.035, 0.265], 'primary', { bevel: 0.01 }),
      box([0, 0.2, 0.104], [0.05, 0.04, 0.012], 'metal', { bevel: 0.005 }),
      box([0, 0.2, 0.111], [0.03, 0.022, 0.006], 'primary', { bevel: 0.003 }),
      // Lapels and raised collar.
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.045, 0.3, 0.094], [0.04, 0.12, 0.012], 'primary', {
            bevel: 0.004,
            taper: 1.5,
          }),
          [0, 0, s * 0.42],
          [s * 0.045, 0.3, 0.094],
        ),
      ),
      box([0, 0.355, -0.04], [0.29, 0.05, 0.25], 'primary', { bevel: 0.016, taper: 1.06 }),
      // Shirt front and tie.
      box([0, 0.3, 0.09], [0.05, 0.1, 0.006], 'white', { bevel: 0.002, taper: 1.6 }),
      box([0, 0.285, 0.094], [0.024, 0.09, 0.008], 'accent', { bevel: 0.003, taper: 0.7 }),
      ...[-1, 1].flatMap((s) =>
        [0.235, 0.27].map((y) =>
          box([s * 0.055, y, 0.1], [0.016, 0.016, 0.008], 'dark', { bevel: 0.004 }),
        ),
      ),
      // Storm flap across the back.
      box([0, 0.31, -0.165], [0.3, 0.07, 0.014], 'primary', { bevel: 0.006 }),
    ),
    'arm-left': box([0.13, 0.355, -0.02], [0.1, 0.025, 0.12], 'primary', { bevel: 0.008 }),
    'arm-right': box([-0.13, 0.355, -0.02], [0.1, 0.025, 0.12], 'primary', { bevel: 0.008 }),
  }),
};

// --- Companion pets (fixed colours; ~0.25 tall, standing at the origin, facing +z) ----------

function quad4(slot, { x = 0.035, z = 0.06, h = 0.06, r = 0.022 } = {}) {
  return mesh(
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sz) => box([sx * x, h / 2, sz * z], [r * 2, h, r * 2], slot, { bevel: 0.008 })),
    ),
  );
}
function earsTri(x, y, z, h, slot, spread = 0.2) {
  return mesh(
    ...[-1, 1].map((s) =>
      rotate(
        translate(
          prism(
            [0, 0, 0],
            [
              [-0.025, 0],
              [0.025, 0],
              [0, h],
            ],
            0.02,
            slot,
          ),
          [s * x, y, z],
        ),
        [0, 0, -s * spread],
        [s * x, y, z],
      ),
    ),
  );
}
function petEyes(y, z, x = 0.035, slot = '#1b1714') {
  return mesh(
    ...[-1, 1].map((s) => box([s * x, y, z], [0.02, 0.028, 0.008], slot, { bevel: 0.004 })),
  );
}

/** Glossy eyes: dark spheres with a small white catch-light, for close-up companions. */
function shinyEyes(y, z, x, r, iris = '#1b1714') {
  return mesh(
    ...[-1, 1].flatMap((s) => [
      sphere([s * x, y, z], r, iris, { w: 12, h: 10, sz: 0.6 }),
      sphere([s * x + r * 0.32, y + r * 0.38, z + r * 0.5], r * 0.34, '#ffffff', { w: 8, h: 6 }),
    ]),
  );
}

const PETS = {
  cat: (c = '#d08a4a', d = '#a3622e') =>
    mesh(
      quad4(c),
      box([0, 0.1, 0], [0.11, 0.08, 0.17], c, { bevel: 0.025 }),
      box([0, 0.17, 0.1], [0.13, 0.11, 0.1], c, { bevel: 0.03 }),
      earsTri(0.04, 0.22, 0.1, 0.05, d),
      petEyes(0.18, 0.151),
      box([0, 0.155, 0.152], [0.02, 0.012, 0.006], '#c46a6a'),
      rotate(
        box([0, 0.2, -0.13], [0.025, 0.16, 0.025], d, { bevel: 0.008 }),
        [-0.4, 0, 0],
        [0, 0.12, -0.08],
      ),
    ),
  dog: () =>
    mesh(
      quad4('#c79a62'),
      box([0, 0.11, 0], [0.12, 0.09, 0.19], '#c79a62', { bevel: 0.025 }),
      box([0, 0.19, 0.11], [0.13, 0.12, 0.11], '#c79a62', { bevel: 0.03 }),
      box([0, 0.16, 0.18], [0.07, 0.05, 0.06], '#ead2ad', { bevel: 0.015 }),
      box([0, 0.18, 0.212], [0.03, 0.02, 0.01], '#1b1714', { bevel: 0.005 }),
      ...[-1, 1].map((s) =>
        box([s * 0.075, 0.18, 0.1], [0.025, 0.09, 0.05], '#7a5434', { bevel: 0.01 }),
      ),
      petEyes(0.21, 0.166),
      rotate(
        box([0, 0.17, -0.12], [0.025, 0.1, 0.025], '#c79a62', { bevel: 0.008 }),
        [-0.6, 0, 0],
        [0, 0.13, -0.09],
      ),
    ),
  rabbit: () =>
    mesh(
      box([0, 0.07, 0], [0.12, 0.11, 0.15], '#e9e4dc', { bevel: 0.035 }),
      box([0, 0.16, 0.06], [0.11, 0.1, 0.1], '#e9e4dc', { bevel: 0.03 }),
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.03, 0.27, 0.05], [0.03, 0.14, 0.02], '#e9e4dc', { bevel: 0.01 }),
          [0, 0, -s * 0.12],
          [s * 0.03, 0.2, 0.05],
        ),
      ),
      ...[-1, 1].map((s) => box([s * 0.03, 0.27, 0.062], [0.015, 0.1, 0.004], '#e7b2b0')),
      sphere([0, 0.08, -0.08], 0.03, '#ffffff', { w: 6, h: 4 }),
      petEyes(0.17, 0.111, 0.032),
      box([0, 0.145, 0.112], [0.015, 0.01, 0.006], '#c46a6a'),
    ),
  fox: () =>
    mesh(
      quad4('#2c2420'),
      box([0, 0.1, 0], [0.11, 0.08, 0.17], '#d4692c', { bevel: 0.025 }),
      box([0, 0.17, 0.1], [0.13, 0.1, 0.1], '#d4692c', { bevel: 0.03 }),
      box([0, 0.15, 0.16], [0.07, 0.05, 0.06], '#f3ead8', { bevel: 0.015 }),
      box([0, 0.165, 0.19], [0.02, 0.015, 0.01], '#1b1714'),
      earsTri(0.04, 0.21, 0.1, 0.06, '#d4692c'),
      petEyes(0.185, 0.151),
      rotate(
        mesh(
          box([0, 0.15, -0.15], [0.06, 0.06, 0.14], '#d4692c', { bevel: 0.025 }),
          box([0, 0.15, -0.23], [0.045, 0.045, 0.04], '#f3ead8', { bevel: 0.015 }),
        ),
        [-0.4, 0, 0],
        [0, 0.12, -0.08],
      ),
    ),
  owl: () =>
    mesh(
      box([0, 0.12, 0], [0.15, 0.2, 0.13], '#8a6a4a', { bevel: 0.045 }),
      box([0, 0.1, 0.06], [0.1, 0.12, 0.02], '#d9c4a0', { bevel: 0.02 }),
      ...[-1, 1].map((s) =>
        mesh(
          box([s * 0.035, 0.18, 0.066], [0.05, 0.05, 0.01], '#f2e6c8', { bevel: 0.012 }),
          box([s * 0.035, 0.18, 0.072], [0.022, 0.022, 0.006], '#1b1714', { bevel: 0.004 }),
        ),
      ),
      translate(
        prism(
          [0, 0, 0],
          [
            [-0.012, 0],
            [0.012, 0],
            [0, -0.025],
          ],
          0.015,
          '#d9a441',
        ),
        [0, 0.16, 0.072],
      ),
      earsTri(0.05, 0.22, 0.0, 0.035, '#6b4f36', 0.3),
      ...[-1, 1].map((s) =>
        box([s * 0.08, 0.12, 0], [0.02, 0.12, 0.1], '#6b4f36', { bevel: 0.01 }),
      ),
      ...[-1, 1].map((s) => box([s * 0.03, 0.01, 0.02], [0.03, 0.02, 0.04], '#d9a441')),
    ),
  hedgehog: () =>
    mesh(
      sphere([0, 0.07, -0.01], 0.1, '#6a5440', { w: 8, h: 6, sy: 0.7, sz: 1.1 }),
      ...Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return rotate(
          cylinder(
            [Math.cos(a) * 0.06, 0.09, -0.02 + Math.sin(a) * 0.06],
            0.02,
            0,
            0.06,
            '#4b3b2c',
            { segments: 4 },
          ),
          [Math.sin(a) * 0.8 - 0.3, 0, -Math.cos(a) * 0.8],
          [Math.cos(a) * 0.06, 0.09, -0.02 + Math.sin(a) * 0.06],
        );
      }),
      box([0, 0.06, 0.1], [0.08, 0.06, 0.07], '#e3cda6', { bevel: 0.02, taper: 0.6 }),
      box([0, 0.06, 0.14], [0.02, 0.02, 0.01], '#1b1714'),
      petEyes(0.085, 0.12, 0.022),
    ),
  frog: () =>
    mesh(
      box([0, 0.06, 0], [0.16, 0.09, 0.14], '#5f9a4a', { bevel: 0.035 }),
      ...[-1, 1].map((s) =>
        mesh(
          sphere([s * 0.045, 0.11, 0.04], 0.03, '#5f9a4a', { w: 6, h: 4 }),
          box([s * 0.045, 0.115, 0.068], [0.022, 0.022, 0.006], '#1b1714', { bevel: 0.004 }),
        ),
      ),
      box([0, 0.045, 0.071], [0.09, 0.01, 0.006], '#3b6a2e'),
      ...[-1, 1].map((s) =>
        box([s * 0.085, 0.02, -0.02], [0.05, 0.035, 0.09], '#4f8a3a', { bevel: 0.012 }),
      ),
      box([0, 0.04, 0.0], [0.1, 0.05, 0.1], '#c9d98a', { bevel: 0.02 }),
    ),
  chick: () =>
    mesh(
      sphere([0, 0.08, 0], 0.08, '#f2d055', { w: 8, h: 6 }),
      translate(
        prism(
          [0, 0, 0],
          [
            [-0.015, 0],
            [0.015, 0],
            [0, -0.02],
          ],
          0.02,
          '#e08a2e',
        ),
        [0, 0.09, 0.08],
      ),
      petEyes(0.11, 0.073, 0.03),
      ...[-1, 1].map((s) =>
        box([s * 0.08, 0.08, -0.01], [0.015, 0.05, 0.06], '#e8c040', { bevel: 0.01 }),
      ),
      ...[-1, 1].map((s) => box([s * 0.03, 0.005, 0.02], [0.03, 0.01, 0.04], '#e08a2e')),
    ),
  penguin: () =>
    mesh(
      box([0, 0.11, 0], [0.13, 0.2, 0.11], '#26292f', { bevel: 0.045, taper: 0.85 }),
      box([0, 0.1, 0.05], [0.09, 0.15, 0.02], '#f4f1ea', { bevel: 0.025 }),
      petEyes(0.18, 0.056, 0.025, '#0e0f12'),
      ...[-1, 1].map((s) => box([s * 0.025, 0.182, 0.057], [0.012, 0.012, 0.004], '#ffffff')),
      translate(
        prism(
          [0, 0, 0],
          [
            [-0.015, 0],
            [0.015, 0],
            [0, -0.02],
          ],
          0.02,
          '#e08a2e',
        ),
        [0, 0.165, 0.06],
      ),
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.075, 0.11, 0], [0.015, 0.11, 0.06], '#26292f', { bevel: 0.008 }),
          [0, 0, s * 0.2],
          [s * 0.07, 0.16, 0],
        ),
      ),
      ...[-1, 1].map((s) => box([s * 0.03, 0.005, 0.03], [0.04, 0.01, 0.05], '#e08a2e')),
    ),
  turtle: () =>
    mesh(
      sphere([0, 0.04, 0], 0.11, '#6a7a3a', { w: 8, h: 5, sy: 0.6, cut: 0.5 }),
      cylinder([0, 0.02, 0], 0.115, 0.115, 0.025, '#8a7a4a', { segments: 8 }),
      box([0, 0.06, 0.13], [0.06, 0.05, 0.06], '#a3a46a', { bevel: 0.02 }),
      petEyes(0.075, 0.161, 0.02),
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) =>
          box([sx * 0.075, 0.015, sz * 0.07], [0.035, 0.03, 0.035], '#a3a46a', { bevel: 0.01 }),
        ),
      ),
    ),
  raccoon: () =>
    mesh(
      quad4('#3a3633'),
      box([0, 0.1, 0], [0.12, 0.08, 0.17], '#8d8a86', { bevel: 0.025 }),
      box([0, 0.17, 0.1], [0.13, 0.1, 0.1], '#8d8a86', { bevel: 0.03 }),
      box([0, 0.18, 0.151], [0.12, 0.035, 0.006], '#2a2725', { bevel: 0.008 }),
      petEyes(0.18, 0.156),
      box([0, 0.145, 0.16], [0.05, 0.04, 0.03], '#e9e4dc', { bevel: 0.01 }),
      box([0, 0.15, 0.175], [0.015, 0.012, 0.006], '#1b1714'),
      earsTri(0.045, 0.21, 0.1, 0.035, '#5a5550'),
      rotate(
        mesh(
          ...[0, 1, 2, 3].map((i) =>
            box([0, 0.15, -0.11 - i * 0.04], [0.05, 0.05, 0.04], i % 2 ? '#2a2725' : '#8d8a86', {
              bevel: 0.012,
            }),
          ),
        ),
        [-0.35, 0, 0],
        [0, 0.12, -0.08],
      ),
    ),
  panda: () =>
    mesh(
      quad4('#2a2522'),
      box([0, 0.1, 0], [0.12, 0.08, 0.17], '#b5482a', { bevel: 0.025 }),
      box([0, 0.17, 0.1], [0.14, 0.1, 0.1], '#b5482a', { bevel: 0.03 }),
      box([0, 0.15, 0.15], [0.07, 0.04, 0.02], '#f1e6d6', { bevel: 0.01 }),
      ...[-1, 1].map((s) =>
        box([s * 0.045, 0.19, 0.151], [0.035, 0.025, 0.006], '#f1e6d6', { bevel: 0.006 }),
      ),
      petEyes(0.18, 0.156),
      earsTri(0.05, 0.21, 0.1, 0.04, '#f1e6d6'),
      rotate(
        mesh(
          ...[0, 1, 2, 3].map((i) =>
            box([0, 0.15, -0.11 - i * 0.04], [0.055, 0.055, 0.04], i % 2 ? '#7a2e1b' : '#b5482a', {
              bevel: 0.012,
            }),
          ),
        ),
        [-0.35, 0, 0],
        [0, 0.12, -0.08],
      ),
    ),
  dragon: () =>
    mesh(
      quad4('#3f7d5c', { h: 0.05 }),
      box([0, 0.1, 0], [0.12, 0.1, 0.18], '#3f7d5c', { bevel: 0.03 }),
      box([0, 0.1, 0.03], [0.08, 0.08, 0.13], '#c9d98a', { bevel: 0.02 }),
      box([0, 0.2, 0.11], [0.12, 0.1, 0.12], '#3f7d5c', { bevel: 0.03 }),
      box([0, 0.18, 0.18], [0.08, 0.05, 0.05], '#3f7d5c', { bevel: 0.015 }),
      petEyes(0.22, 0.171),
      ...[-1, 1].map((s) =>
        rotate(
          cylinder([s * 0.035, 0.25, 0.09], 0.015, 0, 0.06, '#e8e0c8', { segments: 5 }),
          [-0.5, 0, s * -0.3],
          [s * 0.035, 0.25, 0.09],
        ),
      ),
      ...[-1, 1].map((s) =>
        rotate(
          translate(
            prism(
              [0, 0, 0],
              [
                [0, 0],
                [0.12, 0.04],
                [0.1, -0.03],
                [0.05, -0.04],
              ],
              0.01,
              '#d38b3a',
            ),
            [s * 0.06, 0.15, -0.02],
          ),
          [0, s > 0 ? 0.3 : Math.PI - 0.3, 0.5],
          [s * 0.06, 0.15, -0.02],
        ),
      ),
      rotate(
        cylinder([0, 0.12, -0.08], 0.03, 0.005, 0.16, '#3f7d5c', { segments: 6 }),
        [-1.2, 0, 0],
        [0, 0.12, -0.08],
      ),
    ),
  unicorn: () =>
    mesh(
      quad4('#f2eee8', { x: 0.04, z: 0.07, h: 0.09 }),
      box([0, 0.14, 0], [0.12, 0.09, 0.2], '#f2eee8', { bevel: 0.03 }),
      rotate(
        box([0, 0.22, 0.1], [0.08, 0.14, 0.07], '#f2eee8', { bevel: 0.02 }),
        [0.4, 0, 0],
        [0, 0.17, 0.09],
      ),
      box([0, 0.27, 0.15], [0.09, 0.07, 0.12], '#f2eee8', { bevel: 0.025 }),
      petEyes(0.285, 0.211, 0.03),
      cylinder([0, 0.3, 0.17], 0.014, 0, 0.09, '#e8c547', { segments: 6 }),
      ...[0, 1, 2].map((i) =>
        box(
          [0, 0.3 - i * 0.05, 0.05 - i * 0.03],
          [0.03, 0.06, 0.05],
          ['#d98ab8', '#8ab8d9', '#b8d98a'][i],
          { bevel: 0.012 },
        ),
      ),
      rotate(
        box([0, 0.15, -0.12], [0.04, 0.12, 0.04], '#d98ab8', { bevel: 0.012 }),
        [-0.5, 0, 0],
        [0, 0.17, -0.1],
      ),
    ),
  parrot: () =>
    mesh(
      // Perched upright: green body, red breast, blue wings and a long tail.
      box([0, 0.13, 0], [0.1, 0.15, 0.1], '#3f9a4f', { bevel: 0.035, taper: 0.85 }),
      box([0, 0.12, 0.04], [0.07, 0.1, 0.03], '#d8453a', { bevel: 0.015 }),
      box([0, 0.225, 0.01], [0.09, 0.08, 0.09], '#4bb35c', { bevel: 0.03 }),
      ...[-1, 1].map((s) =>
        box([s * 0.034, 0.235, 0.05], [0.026, 0.026, 0.012], '#f4f1ea', { bevel: 0.006 }),
      ),
      ...[-1, 1].map((s) =>
        box([s * 0.034, 0.235, 0.057], [0.012, 0.014, 0.004], '#1b1714', { bevel: 0.003 }),
      ),
      rotate(
        box([0, 0.205, 0.07], [0.03, 0.04, 0.04], '#e8c547', { bevel: 0.01, taper: 0.4 }),
        [0.6, 0, 0],
        [0, 0.21, 0.06],
      ),
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.055, 0.13, -0.01], [0.02, 0.12, 0.08], '#3a6fc4', {
            bevel: 0.008,
            taper: 0.7,
          }),
          [0, 0, s * 0.12],
          [s * 0.05, 0.18, 0],
        ),
      ),
      rotate(
        mesh(
          box([0, 0.06, -0.08], [0.05, 0.14, 0.018], '#3a6fc4', { bevel: 0.006, taper: 0.6 }),
          box([0, 0.03, -0.083], [0.03, 0.06, 0.014], '#d8453a', { bevel: 0.004 }),
        ),
        [0.45, 0, 0],
        [0, 0.1, -0.05],
      ),
      ...[-1, 1].map((s) =>
        box([s * 0.025, 0.04, 0.01], [0.02, 0.03, 0.03], '#9a8a7a', { bevel: 0.006 }),
      ),
      box([0, 0.025, 0.01], [0.16, 0.022, 0.022], '#8a5a35', { bevel: 0.008 }),
      ...[-1, 1].map((s) =>
        box([s * 0.07, 0.012, 0.01], [0.02, 0.024, 0.04], '#6b4428', { bevel: 0.006 }),
      ),
    ),
  hamster: () =>
    scale(
      mesh(
        box([0, 0.065, 0], [0.13, 0.11, 0.15], '#d9a35e', { bevel: 0.045 }),
        box([0, 0.05, 0.035], [0.09, 0.07, 0.09], '#f3e6cf', { bevel: 0.03 }),
        box([0, 0.1, 0.07], [0.11, 0.09, 0.07], '#d9a35e', { bevel: 0.035 }),
        ...[-1, 1].map((s) =>
          box([s * 0.04, 0.085, 0.1], [0.04, 0.035, 0.03], '#f3e6cf', { bevel: 0.012 }),
        ),
        ...[-1, 1].map((s) =>
          mesh(
            sphere([s * 0.04, 0.155, 0.06], 0.022, '#d9a35e', { w: 6, h: 4, sz: 0.5 }),
            sphere([s * 0.04, 0.155, 0.065], 0.013, '#e7b2b0', { w: 6, h: 4, sz: 0.4 }),
          ),
        ),
        petEyes(0.115, 0.106, 0.03),
        box([0, 0.098, 0.108], [0.016, 0.01, 0.006], '#c46a6a', { bevel: 0.003 }),
        ...[-1, 1].map((s) =>
          box([s * 0.03, 0.06, 0.105], [0.018, 0.018, 0.016], '#f0c8b8', { bevel: 0.005 }),
        ),
      ),
      1.25,
    ),
  lamb: () =>
    mesh(
      quad4('#3a3230', { x: 0.035, z: 0.055, h: 0.07, r: 0.016 }),
      // Woolly fleece: a cluster of soft lumps over the body.
      ...[
        [0, 0.12, 0, 0.07],
        [0.045, 0.125, 0.04, 0.05],
        [-0.045, 0.125, 0.04, 0.05],
        [0.045, 0.125, -0.045, 0.05],
        [-0.045, 0.125, -0.045, 0.05],
        [0, 0.16, 0, 0.05],
        [0, 0.13, -0.08, 0.045],
      ].map(([x, y, z, r]) => sphere([x, y, z], r, '#f1ece2', { w: 8, h: 6 })),
      box([0, 0.15, 0.1], [0.07, 0.08, 0.08], '#3a3230', { bevel: 0.025 }),
      sphere([0, 0.2, 0.085], 0.04, '#f1ece2', { w: 8, h: 5 }),
      ...[-1, 1].map((s) =>
        rotate(
          box([s * 0.055, 0.16, 0.09], [0.05, 0.018, 0.03], '#3a3230', { bevel: 0.008 }),
          [0, 0, s * -0.4],
          [s * 0.04, 0.16, 0.09],
        ),
      ),
      ...[-1, 1].map((s) =>
        box([s * 0.022, 0.16, 0.141], [0.016, 0.016, 0.006], '#f4f1ea', { bevel: 0.004 }),
      ),
      ...[-1, 1].map((s) =>
        box([s * 0.022, 0.16, 0.144], [0.008, 0.01, 0.004], '#0e0f12', { bevel: 0.002 }),
      ),
    ),
  piglet: () =>
    mesh(
      quad4('#e3a3a0', { x: 0.04, z: 0.06, h: 0.05, r: 0.018 }),
      box([0, 0.1, 0], [0.13, 0.11, 0.19], '#eab4b0', { bevel: 0.045 }),
      box([0, 0.14, 0.1], [0.12, 0.11, 0.09], '#eab4b0', { bevel: 0.04 }),
      box([0, 0.125, 0.15], [0.06, 0.045, 0.025], '#df9a98', { bevel: 0.012 }),
      ...[-1, 1].map((s) =>
        box([s * 0.013, 0.125, 0.163], [0.01, 0.014, 0.004], '#8f4c4c', { bevel: 0.002 }),
      ),
      petEyes(0.165, 0.146, 0.033),
      ...[-1, 1].map((s) =>
        rotate(
          translate(
            prism(
              [0, 0, 0],
              [
                [-0.022, 0],
                [0.022, 0],
                [0, 0.04],
              ],
              0.012,
              '#df9a98',
            ),
            [s * 0.04, 0.19, 0.09],
          ),
          [0.5, 0, -s * 0.3],
          [s * 0.04, 0.19, 0.09],
        ),
      ),
      rotate(
        torus([0, 0.13, -0.105], 0.014, 0.005, '#df9a98', { segments: 8, sides: 4 }),
        [0, Math.PI / 2, 0],
        [0, 0.13, -0.105],
      ),
    ),
  bear: () =>
    mesh(
      quad4('#6b4a32', { x: 0.045, z: 0.06, h: 0.06, r: 0.024 }),
      box([0, 0.11, 0], [0.15, 0.11, 0.19], '#7a5538', { bevel: 0.045 }),
      box([0, 0.19, 0.1], [0.14, 0.12, 0.11], '#7a5538', { bevel: 0.045 }),
      box([0, 0.165, 0.16], [0.07, 0.05, 0.04], '#c9a27a', { bevel: 0.018 }),
      box([0, 0.18, 0.181], [0.026, 0.018, 0.008], '#1b1714', { bevel: 0.005 }),
      ...[-1, 1].map((s) =>
        mesh(
          sphere([s * 0.055, 0.255, 0.09], 0.025, '#7a5538', { w: 6, h: 4, sz: 0.6 }),
          sphere([s * 0.055, 0.255, 0.098], 0.013, '#c9a27a', { w: 6, h: 4, sz: 0.4 }),
        ),
      ),
      petEyes(0.21, 0.156, 0.035),
      box([0, 0.12, -0.1], [0.04, 0.04, 0.02], '#7a5538', { bevel: 0.012 }),
    ),
  // Sitting upright and hugging a eucalyptus sprig: fluffy ears, a big leathery nose.
  koala: () =>
    mesh(
      sphere([0, 0.085, -0.005], 0.082, '#8e9196', { w: 16, h: 12, sy: 1.05, sz: 0.9 }),
      sphere([0, 0.08, 0.04], 0.06, '#ece6db', { w: 14, h: 10, sy: 1.1, sz: 0.55 }),
      ...[-1, 1].map((s) =>
        sphere([s * 0.045, 0.022, 0.055], 0.03, '#7d8085', { w: 12, h: 8, sy: 0.65, sz: 1.1 }),
      ),
      ...[-1, 1].map((s) =>
        rotate(
          sphere([s * 0.058, 0.115, 0.05], 0.026, '#868a8f', { w: 12, h: 8, sy: 1.6 }),
          [-0.9, 0, s * 0.35],
          [s * 0.058, 0.13, 0.03],
        ),
      ),
      // Eucalyptus sprig held against the chest.
      rotate(
        mesh(
          cylinder([0, 0.06, 0.085], 0.004, 0.004, 0.11, '#6b5a3c', { segments: 6 }),
          ...[0.08, 0.11, 0.14].flatMap((y, i) =>
            [-1, 1].map((s) =>
              rotate(
                sphere([s * 0.018, y, 0.085], 0.016, i % 2 ? '#7fa38a' : '#6c9378', {
                  w: 8,
                  h: 6,
                  sx: 1.4,
                  sy: 0.55,
                  sz: 0.3,
                }),
                [0, 0, s * 0.5],
                [0, y, 0.085],
              ),
            ),
          ),
        ),
        [0.15, 0, 0.25],
        [0, 0.1, 0.085],
      ),
      sphere([0, 0.19, 0.02], 0.074, '#999ca1', { w: 18, h: 12, sx: 1.12, sy: 0.95 }),
      ...[-1, 1].map((s) =>
        mesh(
          sphere([s * 0.083, 0.235, 0.0], 0.042, '#999ca1', { w: 14, h: 10, sz: 0.5 }),
          sphere([s * 0.083, 0.233, 0.013], 0.028, '#f3eee6', { w: 12, h: 8, sz: 0.35 }),
        ),
      ),
      sphere([0, 0.18, 0.088], 0.022, '#2b2a2d', { w: 12, h: 10, sx: 0.85, sy: 1.3, sz: 0.75 }),
      shinyEyes(0.205, 0.083, 0.036, 0.0095),
    ),
  // A mallard drake: green head with a white collar, chestnut breast, blue wing flash.
  duck: () =>
    mesh(
      sphere([0, 0.08, -0.015], 0.08, '#bfc2c6', { w: 18, h: 12, sx: 0.85, sy: 0.75, sz: 1.25 }),
      sphere([0, 0.09, 0.045], 0.058, '#7a4630', { w: 14, h: 10, sz: 0.8 }),
      ...[-1, 1].map((s) =>
        mesh(
          sphere([s * 0.052, 0.098, -0.025], 0.05, '#8d9196', {
            w: 14,
            h: 8,
            sx: 0.35,
            sy: 0.6,
            sz: 1.45,
          }),
          box([s * 0.068, 0.09, -0.045], [0.006, 0.016, 0.045], '#3b5fb5', { bevel: 0.003 }),
          box([s * 0.069, 0.08, -0.045], [0.005, 0.005, 0.045], '#f4f1ea', { bevel: 0.002 }),
        ),
      ),
      rotate(
        box([0, 0.1, -0.115], [0.055, 0.022, 0.05], '#2c2c2f', { bevel: 0.01, taper: 0.7 }),
        [0.45, 0, 0],
        [0, 0.1, -0.1],
      ),
      rotate(
        torus([0, 0.135, -0.108], 0.011, 0.0035, '#2c2c2f', { segments: 12, sides: 5 }),
        [0, 0, Math.PI / 2],
        [0, 0.135, -0.108],
      ),
      cylinder([0, 0.12, 0.04], 0.03, 0.028, 0.05, '#2f6b45', { segments: 14 }),
      torus([0, 0.135, 0.04], 0.03, 0.0055, '#f4f1ea', { segments: 18, sides: 6 }),
      sphere([0, 0.185, 0.045], 0.044, '#2f7048', { w: 16, h: 12, sy: 1.05, sz: 1.1 }),
      box([0, 0.172, 0.098], [0.036, 0.014, 0.05], '#e2b13c', { bevel: 0.006, taper: 0.85 }),
      box([0, 0.172, 0.122], [0.014, 0.012, 0.008], '#3a2f22', { bevel: 0.003 }),
      ...[-1, 1].map((s) =>
        cylinder([s * 0.03, 0.004, 0.02], 0.0065, 0.0065, 0.03, '#e08a2e', { segments: 8 }),
      ),
      ...[-1, 1].map((s) =>
        box([s * 0.03, 0.004, 0.04], [0.032, 0.007, 0.04], '#e08a2e', { bevel: 0.003, taper: 1.4 }),
      ),
      shinyEyes(0.198, 0.08, 0.03, 0.008),
    ),
  // Sitting up with an acorn in its paws and a big, curling, bushy tail.
  squirrel: () =>
    mesh(
      ...[
        [0.05, -0.07, 0.036],
        [0.1, -0.1, 0.046],
        [0.155, -0.108, 0.052],
        [0.21, -0.09, 0.048],
        [0.245, -0.055, 0.04],
        [0.255, -0.02, 0.03],
      ].map(([y, z, r], i) =>
        sphere([0, y, z], r, i % 2 ? '#a95a27' : '#b8682f', { w: 14, h: 10, sx: 0.85 }),
      ),
      sphere([0, 0.258, -0.004], 0.02, '#e9d6b4', { w: 10, h: 8, sx: 0.85 }),
      sphere([0, 0.08, 0], 0.058, '#b8682f', { w: 16, h: 12, sy: 1.3, sz: 0.9 }),
      sphere([0, 0.078, 0.03], 0.044, '#f1e3c8', { w: 14, h: 10, sy: 1.25, sz: 0.55 }),
      ...[-1, 1].map((s) =>
        mesh(
          sphere([s * 0.045, 0.035, 0.005], 0.034, '#ad6029', { w: 12, h: 10, sx: 0.7, sz: 1.2 }),
          box([s * 0.045, 0.008, 0.04], [0.026, 0.014, 0.04], '#9c5524', { bevel: 0.006 }),
        ),
      ),
      // Acorn held in both forepaws.
      sphere([0, 0.112, 0.07], 0.017, '#a3713c', { w: 12, h: 10, sy: 1.25 }),
      cylinder([0, 0.124, 0.07], 0.019, 0.012, 0.012, '#5a3d22', { segments: 12 }),
      cylinder([0, 0.136, 0.07], 0.0025, 0.0025, 0.01, '#5a3d22', { segments: 5 }),
      ...[-1, 1].map((s) =>
        sphere([s * 0.021, 0.115, 0.066], 0.012, '#c27536', { w: 10, h: 8, sy: 1.2 }),
      ),
      sphere([0, 0.17, 0.02], 0.048, '#c0702f', { w: 16, h: 12, sz: 1.1 }),
      sphere([0, 0.158, 0.064], 0.023, '#f1e3c8', { w: 12, h: 10, sy: 0.85 }),
      sphere([0, 0.166, 0.085], 0.0075, '#2a1d17', { w: 8, h: 6 }),
      ...[-1, 1].map((s) =>
        mesh(
          cylinder([s * 0.027, 0.2, 0.008], 0.015, 0.002, 0.045, '#c0702f', { segments: 10 }),
          cylinder([s * 0.027, 0.235, 0.008], 0.006, 0, 0.018, '#7a3e1b', { segments: 6 }),
        ),
      ),
      shinyEyes(0.18, 0.058, 0.026, 0.0105),
    ),
  // A tiger cub: striped back, legs and tail, white muzzle and cheeks, round ears.
  tiger: () =>
    mesh(
      quad4('#d9792b', { x: 0.042, z: 0.068, h: 0.07, r: 0.022 }),
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) =>
          box([sx * 0.042, 0.008, sz * 0.068 + 0.006], [0.048, 0.016, 0.054], '#f3ead8', {
            bevel: 0.007,
          }),
        ),
      ),
      ...[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) =>
          box([sx * 0.042, 0.045, sz * 0.068 + 0.022], [0.04, 0.006, 0.006], '#2a2220', {
            bevel: 0.002,
          }),
        ),
      ),
      box([0, 0.105, 0], [0.12, 0.085, 0.2], '#d9792b', { bevel: 0.038 }),
      box([0, 0.08, 0.005], [0.085, 0.04, 0.15], '#f3ead8', { bevel: 0.016 }),
      ...[-0.065, -0.025, 0.015, 0.055].map((z) =>
        box([0, 0.1475, z], [0.07, 0.005, 0.014], '#2a2220', { bevel: 0.002 }),
      ),
      ...[-1, 1].flatMap((s) =>
        [-0.06, -0.02, 0.02].map((z) =>
          rotate(
            box([s * 0.0605, 0.118, z], [0.005, 0.034, 0.012], '#2a2220', { bevel: 0.002 }),
            [0.25, 0, 0],
            [s * 0.0605, 0.118, z],
          ),
        ),
      ),
      sphere([0, 0.185, 0.115], 0.066, '#d9792b', { w: 18, h: 12, sx: 1.05, sy: 0.9, sz: 0.85 }),
      ...[-1, 1].map((s) =>
        sphere([s * 0.04, 0.165, 0.15], 0.03, '#f3ead8', {
          w: 12,
          h: 8,
          sx: 1.1,
          sy: 0.8,
          sz: 0.6,
        }),
      ),
      sphere([0, 0.162, 0.162], 0.024, '#f3ead8', { w: 12, h: 8, sx: 1.2, sy: 0.85, sz: 0.7 }),
      translate(
        prism(
          [0, 0, 0],
          [
            [-0.012, 0.006],
            [0.012, 0.006],
            [0, -0.008],
          ],
          0.012,
          '#c9706b',
        ),
        [0, 0.176, 0.175],
      ),
      ...[-1, 0, 1].map((i) =>
        box([i * 0.016, 0.238, 0.13 - Math.abs(i) * 0.008], [0.006, 0.006, 0.03], '#2a2220', {
          bevel: 0.002,
        }),
      ),
      ...[-1, 1].map((s) =>
        box([s * 0.066, 0.19, 0.11], [0.005, 0.006, 0.028], '#2a2220', { bevel: 0.002 }),
      ),
      ...[-1, 1].map((s) =>
        mesh(
          sphere([s * 0.045, 0.238, 0.1], 0.022, '#d9792b', { w: 12, h: 8, sz: 0.5 }),
          sphere([s * 0.045, 0.236, 0.108], 0.013, '#f3ead8', { w: 10, h: 6, sz: 0.35 }),
        ),
      ),
      shinyEyes(0.2, 0.168, 0.028, 0.0095, '#3c4a1f'),
      rotate(
        mesh(
          ...[0, 1, 2, 3, 4].map((i) =>
            box(
              [0, 0.12, -0.11 - i * 0.026],
              [0.024, 0.024, 0.026],
              i % 2 ? '#2a2220' : '#d9792b',
              {
                bevel: 0.008,
              },
            ),
          ),
          sphere([0, 0.12, -0.245], 0.014, '#2a2220', { w: 10, h: 8 }),
        ),
        [-0.55, 0, 0],
        [0, 0.12, -0.1],
      ),
    ),
};

export function hairParts() {
  return Object.fromEntries(Object.entries(HAIR).map(([k, f]) => [`hair-${k}`, f()]));
}
export function faceParts() {
  return Object.fromEntries(Object.entries(FACES).map(([k, f]) => [`face-${k}`, { head: f() }]));
}
export function beardParts() {
  return Object.fromEntries(Object.entries(BEARDS).map(([k, f]) => [`beard-${k}`, { head: f() }]));
}
export function hatParts() {
  return Object.fromEntries(Object.entries(HATS).map(([k, f]) => [`hat-${k}`, f()]));
}
export function accessoryParts() {
  return Object.fromEntries(Object.entries(ACCESSORIES).map(([k, f]) => [`acc-${k}`, f()]));
}
export function garmentParts() {
  return GARMENTS;
}
export function petParts() {
  return Object.fromEntries(Object.entries(PETS).map(([k, f]) => [`pet-${k}`, { pet: f() }]));
}
