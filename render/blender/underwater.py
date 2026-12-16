"""The Underwater theme (PRD 0003 AD4, issue #34): reef life, wreck props and the water itself.

Models are built once per variant at real size, as templates (like procedural.PROPS): the scene
scales, tints, finishes and patterns them like the downloaded models; the material a colour
applies to is named in materials.TINT_ONLY.

The water (build_water) is made of:

- a volume of sea water from the seabed up to the surface: blue-green absorption and forward
  scattering, which hazes the distance (depth haze) and shows the light shafts;
- caustics: a sheet just under the surface that only shadow rays see, patterned like light
  focused by surface waves, so the sun throws moving-water light on the seabed and everything on
  it (and through the volume, as shafts);
- suspended particles (marine snow) through the water in front of both cameras;
- light from above: a sun through the surface and a sky that is bright overhead and deep blue
  below the horizon.

Everything is seeded from the scene, so it is the same in both images and both views.
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

import materials as M
from procedural import _box, _cyl, _finish, _mi, _sphere, mat

# -- helpers --------------------------------------------------------------------------------------


def _grounded(name, bm, materials, smooth=True):
    """A template whose height counts from the seabed (z = 0), so a fish keeps its swim height."""
    obj = _finish(name, bm, materials, smooth)
    co = [v.co for v in obj.data.vertices]
    mn = Vector((min(c.x for c in co), min(c.y for c in co), 0.0))
    mx = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    obj["dimensions"] = [mx.x - mn.x, mx.y - mn.y, mx.z - mn.z]
    return obj


def _tube(bm, points, radii, mi, segs=8, cap=True):
    """A smooth tube through `points` (Vectors) with a radius at each point."""
    rings = []
    for i, p in enumerate(points):
        a = points[max(i - 1, 0)]
        b = points[min(i + 1, len(points) - 1)]
        d = (b - a).normalized()
        q = d.to_track_quat("Z", "Y")
        ring = []
        for k in range(segs):
            t = math.tau * k / segs
            off = q @ Vector((math.cos(t) * radii[i], math.sin(t) * radii[i], 0))
            ring.append(bm.verts.new(p + off))
        rings.append(ring)
    for r0, r1 in zip(rings, rings[1:]):
        for k in range(segs):
            f = bm.faces.new((r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]))
            f.material_index = mi
    if cap:
        tip = bm.verts.new(points[-1] + (points[-1] - points[-2]).normalized() * radii[-1] * 0.8)
        for k in range(segs):
            f = bm.faces.new((rings[-1][k], rings[-1][(k + 1) % segs], tip))
            f.material_index = mi


def _ribbon(bm, points, widths, normal_hint, mi):
    """A flat ribbon (a kelp blade, a sea grass leaf) through `points`."""
    left, right = [], []
    for i, p in enumerate(points):
        a = points[max(i - 1, 0)]
        b = points[min(i + 1, len(points) - 1)]
        d = (b - a).normalized()
        side = d.cross(normal_hint)
        if side.length < 1e-4:
            side = d.cross(Vector((1, 0, 0)))
        side.normalize()
        left.append(bm.verts.new(p - side * widths[i] / 2))
        right.append(bm.verts.new(p + side * widths[i] / 2))
    for i in range(len(points) - 1):
        f = bm.faces.new((left[i], right[i], right[i + 1], left[i + 1]))
        f.material_index = mi


def _bump(m, scale, strength, kind="noise", distortion=0.0, coord="Object"):
    """Adds a bump (noise, voronoi pits or wave grooves) to a material's normal."""
    nt = m.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    if kind == "voronoi":
        tex = nt.nodes.new("ShaderNodeTexVoronoi")
        tex.inputs["Scale"].default_value = scale
        out = tex.outputs["Distance"]
    elif kind == "wave":
        tex = nt.nodes.new("ShaderNodeTexWave")
        tex.inputs["Scale"].default_value = scale
        tex.inputs["Distortion"].default_value = distortion
        tex.inputs["Detail"].default_value = 4
        out = tex.outputs["Fac"]
    else:
        tex = nt.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = scale
        tex.inputs["Detail"].default_value = 6
        out = tex.outputs["Fac"]
    nt.links.new(tc.outputs[coord], tex.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    nt.links.new(out, bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], M.principled(m).inputs["Normal"])
    return out


def _textured(name, color, roughness, bump_scale, bump_strength, kind="noise", distortion=0.0, shade=0.35, subsurface=0.0):
    """
    A living surface (coral, sponge, kelp): its base colour is a texture of light and shade (so
    a tint keeps the detail, materials.restyle), with a matching bump.
    """
    m = M.simple(name, color, roughness=roughness, subsurface=subsurface)
    nt = m.node_tree
    height = _bump(m, bump_scale, bump_strength, kind, distortion)
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = tuple(c * (1 - shade) for c in M.hex_rgba(color)[:3]) + (1,)
    ramp.color_ramp.elements[1].color = M.hex_rgba(color)
    nt.links.new(height, ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], M.principled(m).inputs["Base Color"])
    return m


# -- reef life --------------------------------------------------------------------------------


def brain_coral(variant):
    """A brain coral: a lumpy dome with meandering grooves (variant 1 is lower and wider)."""
    rnd = random.Random(100 + variant)
    bm = bmesh.new()
    sz = 0.7 if variant == 0 else 0.5
    res = bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=40, radius=1.0)
    phases = [rnd.uniform(0, math.tau) for _ in range(4)]
    for v in res["verts"]:
        c = v.co.copy()
        a = math.atan2(c.y, c.x)
        lump = 1 + 0.06 * math.sin(3 * a + phases[0]) + 0.04 * math.sin(5 * a + phases[1]) + 0.05 * c.z * math.sin(2 * a + phases[2])
        v.co = Vector((c.x * 0.62 * lump, c.y * 0.6 * lump, max(c.z, -0.15) * sz * lump + 0.15 * sz))
    _mi(res["verts"], 0)
    m = _textured("coral-brain", "#e2725b", 0.75, 5.5, 0.9, kind="wave", distortion=14, shade=0.45, subsurface=0.08)
    return _grounded("brain-coral", bm, [m])


def branch_coral(variant):
    """A branching (staghorn) coral: tapering branches that fork towards rounded tips."""
    rnd = random.Random(200 + variant)
    bm = bmesh.new()

    def grow(base, direction, length, radius, depth):
        pts, radii = [base], [radius]
        d = direction.normalized()
        steps = 5
        for i in range(1, steps + 1):
            d = (d + Vector((rnd.uniform(-0.15, 0.15), rnd.uniform(-0.15, 0.15), 0.12))).normalized()
            pts.append(pts[-1] + d * length / steps)
            radii.append(radius * (1 - 0.35 * i / steps))
        _tube(bm, pts, radii, 0, segs=8)
        if depth > 0:
            for _ in range(rnd.randint(2, 3)):
                k = rnd.randint(2, steps)
                nd = (d + Vector((rnd.uniform(-0.7, 0.7), rnd.uniform(-0.7, 0.7), rnd.uniform(0.1, 0.6)))).normalized()
                grow(pts[k], nd, length * rnd.uniform(0.55, 0.75), radii[k] * 0.8, depth - 1)

    trunks = 5 + variant * 2
    for i in range(trunks):
        a = math.tau * i / trunks + rnd.uniform(-0.3, 0.3)
        out = rnd.uniform(0.35, 0.8)
        grow(Vector((math.cos(a) * 0.08, math.sin(a) * 0.08, 0)), Vector((math.cos(a) * out, math.sin(a) * out, 1)), rnd.uniform(0.45, 0.6), 0.05, 2)
    m = _textured("coral-branch", "#d94f70", 0.7, 90, 0.6, kind="voronoi", shade=0.3, subsurface=0.1)
    return _grounded("branch-coral", bm, [m])


def sea_fan(variant):
    """
    A sea fan (gorgonian): a fine lattice spread flat across x on a short stalk, with thicker
    main branches running up through it.
    """
    rnd = random.Random(300 + variant)
    bm = bmesh.new()
    width, height = (1.3, 1.25) if variant == 0 else (1.1, 1.35)
    base_z = 0.14
    # A jittered grid over the fan's outline (a broad, lobed half-ellipse), turned into struts.
    grid = bmesh.new()
    cols, rows = 26, 22
    verts = {}
    for r in range(rows + 1):
        for c in range(cols + 1):
            u = c / cols * 2 - 1
            v = r / rows
            edge = math.sqrt(max(0.0, 1 - u * u)) * (0.9 + 0.1 * math.sin(5 * u + variant))
            if v > edge or (v < 0.12 and abs(u) > 0.25 + v * 2):
                continue
            x = u * width / 2 + rnd.uniform(-0.012, 0.012)
            z = base_z + v * height + rnd.uniform(-0.012, 0.012)
            y = 0.04 * math.sin(3 * u + v * 2) + rnd.uniform(-0.006, 0.006)
            verts[(r, c)] = grid.verts.new((x, y, z))
    for (r, c), a in verts.items():
        for dr, dc in ((0, 1), (1, 0), (1, 1) if (r + c) % 2 else (1, -1)):
            b = verts.get((r + dr, c + dc))
            if b is not None:
                grid.edges.new((a, b))
    me = bpy.data.meshes.new("fan-grid")
    grid.to_mesh(me)
    grid.free()
    lattice = bmesh.new()
    lattice.from_mesh(me)
    bpy.data.meshes.remove(me)
    for e in lattice.edges:
        a, b = (v.co for v in e.verts)
        _tube(bm, [a, b], [0.0045, 0.0045], 0, segs=4, cap=False)
    lattice.free()
    # The stalk and main branches fanning up through the lattice.
    _tube(bm, [Vector((0, 0, 0)), Vector((0, 0, base_z + 0.05))], [0.035, 0.03], 0, segs=10, cap=False)
    for k in range(7):
        a = (k / 6 - 0.5) * 2.4
        pts = [Vector((0, 0, base_z))]
        for t in (0.3, 0.6, 0.85):
            u = math.sin(a) * t
            v = math.cos(a) * t
            pts.append(Vector((u * width / 2, 0.04 * math.sin(3 * u + v * 2), base_z + v * height * 0.95)))
        _tube(bm, pts, [0.02, 0.015, 0.011, 0.008], 0, segs=6)
    m = _textured("coral-fan", "#8e5bbf", 0.8, 160, 0.4, kind="voronoi", shade=0.25, subsurface=0.15)
    return _grounded("sea-fan", bm, [m])


def tube_sponge(variant):
    """A cluster of tube sponges: open, slightly flared tubes of different heights."""
    rnd = random.Random(400 + variant)
    bm = bmesh.new()
    n = 4 if variant == 0 else 6
    for i in range(n):
        a = math.tau * i / n + rnd.uniform(-0.4, 0.4)
        r = 0.0 if i == 0 else rnd.uniform(0.12, 0.26)
        x, y = math.cos(a) * r, math.sin(a) * r
        h = rnd.uniform(0.6, 1.1) * (1.0 if i == 0 else 0.85)
        rad = rnd.uniform(0.07, 0.1)
        lean = Vector((x, y, 0)) * 0.25
        segs = 20
        rings = []
        for k in range(9):
            t = k / 8
            c = Vector((x, y, h * t)) + lean * t * t
            rr = rad * (0.85 + 0.35 * t * t)
            rings.append([bm.verts.new(c + Vector((math.cos(math.tau * s / segs) * rr, math.sin(math.tau * s / segs) * rr, 0))) for s in range(segs)])
        # The inside wall, just within the rim, down to a dark throat.
        inner = []
        for k, depth in enumerate((0.0, 0.12, 0.3)):
            c = Vector((x, y, h - depth)) + lean
            rr = rad * (1.15 - 0.3 * k) * 0.82
            inner.append([bm.verts.new(c + Vector((math.cos(math.tau * s / segs) * rr, math.sin(math.tau * s / segs) * rr, 0))) for s in range(segs)])
        for r0, r1, mi in [(a_, b_, 0) for a_, b_ in zip(rings, rings[1:])] + [(rings[-1], inner[0], 0), (inner[0], inner[1], 1), (inner[1], inner[2], 1)]:
            for s in range(segs):
                f = bm.faces.new((r0[s], r0[(s + 1) % segs], r1[(s + 1) % segs], r1[s]))
                f.material_index = mi
        f = bm.faces.new(inner[-1])
        f.material_index = 1
    m = _textured("sponge-tube", "#e3c13a", 0.9, 60, 0.8, kind="voronoi", shade=0.4)
    return _grounded("tube-sponge", bm, [m, mat("throat", "#2a1c14", roughness=0.9)])


def anemone(variant):
    """A sea anemone: a short column and a crown of curling tentacles."""
    rnd = random.Random(500 + variant)
    bm = bmesh.new()
    _cyl(bm, 0.16, 0.13, 0, 0.16, segs=24, mi=1)
    _cyl(bm, 0.13, 0.17, 0.16, 0.2, segs=24, mi=1)
    for ring, (count, rr, tilt) in enumerate(((22, 0.15, 0.9), (16, 0.1, 0.55), (9, 0.05, 0.25))):
        for i in range(count):
            a = math.tau * (i + 0.5 * ring) / count + rnd.uniform(-0.1, 0.1)
            base = Vector((math.cos(a) * rr, math.sin(a) * rr, 0.2))
            out = Vector((math.cos(a), math.sin(a), 0))
            length = rnd.uniform(0.18, 0.26)
            pts = [base]
            d = (out * tilt + Vector((0, 0, 1))).normalized()
            for k in range(1, 6):
                d = (d + out * 0.12 + Vector((0, 0, -0.05 * k * tilt))).normalized()
                pts.append(pts[-1] + d * length / 5)
            _tube(bm, pts, [0.016 * (1 - 0.6 * k / 5) for k in range(6)], 0, segs=6)
    m = _textured("tentacle", "#d94f70", 0.45, 40, 0.15, shade=0.25, subsurface=0.3)
    return _grounded("anemone", bm, [m, mat("column", "#8a6a52", roughness=0.7)])


def giant_clam(variant):
    """A giant clam, lips open, its fluted shell round a coloured mantle."""
    bm = bmesh.new()
    segs, rings = 64, 14
    ridges = 5
    for side in (-1, 1):
        rows = []
        for r in range(rings + 1):
            t = r / rings
            row = []
            for s in range(segs + 1):
                u = s / segs
                a = math.pi * u
                # A half-bowl from the hinge (bottom) to the wavy lip (top).
                x = math.cos(a) * 0.55 * math.sin(math.pi * 0.5 * (0.15 + 0.85 * t))
                wave = 0.06 * t * math.sin(ridges * a * 2) ** 2
                y = side * (0.08 + 0.26 * math.sin(math.pi * t * 0.85) + wave)
                z = 0.42 * t * (0.75 + 0.25 * math.sin(a))
                row.append(bm.verts.new((x, y, z)))
            rows.append(row)
        for r in range(rings):
            for s in range(segs):
                f = bm.faces.new((rows[r][s], rows[r][s + 1], rows[r + 1][s + 1], rows[r + 1][s]))
                f.material_index = 1
    # The mantle: it fills the gape and spills over the wavy lips, as a giant clam's does.
    _sphere(bm, 1.0, 0, 0, 0.36, sx=0.54, sy=0.3, sz=0.1, mi=0, segs=40, rings=14)
    mantle = _textured("mantle-clam", "#2f6fb3", 0.35, 25, 0.3, kind="voronoi", shade=0.55, subsurface=0.2)
    shell = _textured("shell-clam", "#d8cdb8", 0.8, 8, 0.4, shade=0.25)
    obj = _grounded("giant-clam", bm, [mantle, shell], smooth=True)
    obj.modifiers.new("solid", "SOLIDIFY").thickness = 0.02
    return obj


def starfish(variant):
    """A starfish: five tapering arms, domed and knobbly, lying on the sand."""
    bm = bmesh.new()
    arms, segs = 5, 60
    pts = []
    for s in range(segs):
        a = math.tau * s / segs
        r = 0.09 + 0.21 * (0.5 + 0.5 * math.cos(arms * a)) ** 1.8
        pts.append((math.cos(a) * r, math.sin(a) * r))
    rows = []
    for k, (scale, z) in enumerate(((1.0, 0.0), (0.98, 0.025), (0.75, 0.05), (0.35, 0.065))):
        rows.append([bm.verts.new((x * scale, y * scale, z)) for x, y in pts])
    for r0, r1 in zip(rows, rows[1:]):
        for s in range(segs):
            bm.faces.new((r0[s], r0[(s + 1) % segs], r1[(s + 1) % segs], r1[s]))
    bm.faces.new(rows[-1])
    bm.faces.new(list(reversed(rows[0])))
    m = _textured("starfish", "#e07a1f", 0.7, 70, 0.9, kind="voronoi", shade=0.35)
    return _grounded("starfish", bm, [m])


def fish(variant):
    """
    A reef fish swimming about a metre up, side on to the camera (nose +x): a deep-bodied
    grouper (0) or a parrotfish (1), with fins, a forked tail and an eye.
    """
    bm = bmesh.new()
    length = 0.95 if variant == 0 else 0.8
    depth = 0.36 if variant == 0 else 0.3
    width = 0.16 if variant == 0 else 0.12
    zc = 1.02
    n, segs = 18, 20
    rows = []
    for i in range(n + 1):
        t = i / n
        prof = math.sin(math.pi * (0.04 + 0.96 * t) ** 0.85) ** (0.75 if variant == 0 else 0.9)
        prof = max(prof, 0.12 if t < 0.15 else 0.0)
        x = length * (0.5 - t)
        ring = []
        for s in range(segs):
            a = math.tau * s / segs
            ring.append(bm.verts.new((x, math.cos(a) * width * prof / 2, zc + math.sin(a) * depth * prof / 2 - 0.02 * t)))
        rows.append(ring)
    for r0, r1 in zip(rows, rows[1:]):
        for s in range(segs):
            f = bm.faces.new((r0[s], r0[(s + 1) % segs], r1[(s + 1) % segs], r1[s]))
            f.material_index = 0
    bm.faces.new(rows[0])
    bm.faces.new(list(reversed(rows[-1])))

    def fin(points, mi=1):
        vs = [bm.verts.new(p) for p in points]
        f = bm.faces.new(vs)
        f.material_index = mi

    tx = -length * 0.5
    # Tail (forked), dorsal, anal and pectoral fins.
    fin([(tx + 0.02, 0, zc), (tx - 0.2, 0, zc + 0.17), (tx - 0.12, 0, zc), (tx - 0.2, 0, zc - 0.15)])
    fin([(length * 0.2, 0, zc + depth * 0.45), (-length * 0.05, 0, zc + depth * 0.5 + 0.12), (-length * 0.35, 0, zc + depth * 0.25 + 0.06), (-length * 0.35, 0, zc + depth * 0.2)])
    fin([(-length * 0.05, 0, zc - depth * 0.45), (-length * 0.3, 0, zc - depth * 0.45 - 0.08), (-length * 0.35, 0, zc - depth * 0.2)])
    for sy in (-1, 1):
        fin([(length * 0.22, sy * width * 0.45, zc - 0.03), (length * 0.06, sy * (width * 0.45 + 0.08), zc - 0.08), (length * 0.08, sy * width * 0.45, zc - 0.1)])
        _sphere(bm, 0.025, length * 0.36, sy * width * 0.26, zc + depth * 0.12, mi=2, segs=12, rings=8)
    body = _textured("body-fish", "#e3c13a", 0.35, 120, 0.25, kind="voronoi", shade=0.3)
    # Countershading: a paler belly, so the fish reads as round.
    nt = body.node_tree
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    belly = nt.nodes.new("ShaderNodeMapRange")
    belly.inputs["From Min"].default_value = zc - depth * 0.45
    belly.inputs["From Max"].default_value = zc + depth * 0.1
    belly.inputs["To Min"].default_value = 1.0
    belly.inputs["To Max"].default_value = 0.0
    nt.links.new(sep.outputs["Z"], belly.inputs["Value"])
    bsdf = M.principled(body)
    src = [l.from_socket for l in nt.links if l.to_socket == bsdf.inputs["Base Color"]][0]
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "SCREEN"
    nt.links.new(belly.outputs["Result"], mix.inputs[0])
    nt.links.new(src, mix.inputs[6])
    mix.inputs[7].default_value = (0.55, 0.55, 0.5, 1)
    nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    bsdf.inputs["Coat Weight"].default_value = 0.4
    fins = mat("fin", "#c9b48a", roughness=0.5)
    obj = _grounded("fish", bm, [body, fins, mat("eye-fish", "#0d0d0f", roughness=0.05)])
    obj.modifiers.new("solid", "SOLIDIFY").thickness = 0.006
    return obj


def sea_urchin(variant):
    """A sea urchin: a dark test bristling with spines."""
    rnd = random.Random(600)
    bm = bmesh.new()
    _sphere(bm, 0.06, 0, 0, 0.05, sz=0.8, mi=0, segs=16, rings=10)
    for i in range(90):
        z = rnd.uniform(-0.2, 1.0)
        a = rnd.uniform(0, math.tau)
        d = Vector((math.cos(a) * math.sqrt(1 - z * z), math.sin(a) * math.sqrt(1 - z * z), z))
        base = Vector((0, 0, 0.05)) + d * 0.05
        _tube(bm, [base, base + d * 0.07], [0.004, 0.001], 0, segs=4, cap=False)
    return _grounded("sea-urchin", bm, [mat("urchin", "#2a1730", roughness=0.4)])


def kelp(variant):
    """
    A kelp plant: several tall stipes swaying in the current, each with long, broad, ruffled
    blades rising from it, and a gas bladder at each blade's base.
    """
    rnd = random.Random(700 + variant)
    bm = bmesh.new()
    stalks = 3 + variant
    current = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0)).normalized()
    for i in range(stalks):
        a = rnd.uniform(0, math.tau)
        base = Vector((math.cos(a) * 0.3, math.sin(a) * 0.3, 0))
        h = rnd.uniform(3.6, 5.4)
        sway = current * rnd.uniform(0.4, 0.9)
        n = 14
        pts = [base + sway * (k / n) ** 2 + Vector((0, 0, h * k / n)) for k in range(n + 1)]
        _tube(bm, pts, [0.014] * (n + 1), 1, segs=5, cap=False)
        for k in range(2, n + 1):
            side = 1 if k % 2 else -1
            ang = a + side * rnd.uniform(0.9, 1.6)
            out = Vector((math.cos(ang), math.sin(ang), 0))
            rise = rnd.uniform(1.4, 2.4)
            blen = rnd.uniform(0.7, 1.3) * (0.6 if k == n else 1.0)
            segs = 8
            bp = []
            for j in range(segs + 1):
                t = j / segs
                d = (out + Vector((0, 0, rise * (0.4 + t))) + current * t * 0.6).normalized()
                bp.append((bp[-1] if bp else pts[k]) + d * blen / segs)
            widths = [0.03 + 0.13 * math.sin(math.pi * min(1.0, 0.15 + j / segs)) ** 0.7 for j in range(segs + 1)]
            _ribbon(bm, bp, widths, out.cross(Vector((0, 0, 1))).normalized().cross(out), 0)
            _sphere(bm, 0.025, pts[k].x, pts[k].y, pts[k].z, sz=1.3, mi=1, segs=8, rings=6)
    blade = _textured("kelp-blade", "#7a6a2e", 0.5, 4, 0.35, kind="wave", distortion=3, shade=0.35)
    bsdf = M.principled(blade)
    bsdf.inputs["Transmission Weight"].default_value = 0.2
    return _grounded("kelp", bm, [blade, mat("kelp-stipe", "#5a4a22", roughness=0.6)], smooth=True)


def sea_grass(variant):
    """A tuft of sea grass blades."""
    rnd = random.Random(800 + variant)
    bm = bmesh.new()
    for i in range(18 + 8 * variant):
        a = rnd.uniform(0, math.tau)
        r = rnd.uniform(0, 0.15)
        base = Vector((math.cos(a) * r, math.sin(a) * r, 0))
        lean = Vector((math.cos(a), math.sin(a), 0)) * rnd.uniform(0.05, 0.2)
        h = rnd.uniform(0.2, 0.35)
        pts = [base + lean * (k / 5) ** 2 + Vector((0, 0, h * k / 5)) for k in range(6)]
        _ribbon(bm, pts, [0.012 * (1 - 0.7 * k / 5) for k in range(6)], Vector((math.sin(a), -math.cos(a), 0)), 0)
    return _grounded("sea-grass", bm, [_textured("blade-grass", "#5a6a2a", 0.6, 30, 0.2, shade=0.25)])


# -- wreck and divers' things ---------------------------------------------------------------------


def anchor(variant):
    """An old admiralty anchor, its crown dug into the sand, the shank leaning a little."""
    bm = bmesh.new()
    lean = Matrix.Rotation(math.radians(14), 4, "X")
    # Shank, crown, arms and flukes, stock and ring.
    _tube(bm, [Vector((0, 0, 0.08)), Vector((0, 0, 1.35))], [0.045, 0.04], 0, segs=12, cap=False)
    arm = [Vector((math.sin(t) * 0.55, 0, 0.62 - math.cos(t) * 0.55)) for t in [math.radians(d) for d in range(-75, 80, 15)]]
    _tube(bm, arm, [0.045] * len(arm), 0, segs=10)
    for sx in (-1, 1):
        tip = arm[-1 if sx > 0 else 0]
        fl = [Vector((tip.x - sx * 0.02, -0.03, tip.z - 0.22)), Vector((tip.x + sx * 0.12, -0.03, tip.z - 0.05)), Vector((tip.x + sx * 0.02, -0.03, tip.z + 0.12)), Vector((tip.x - sx * 0.1, -0.03, tip.z - 0.05))]
        vs = [bm.verts.new(p) for p in fl]
        bm.faces.new(vs)
        vs2 = [bm.verts.new(p + Vector((0, 0.06, 0))) for p in fl]
        bm.faces.new(list(reversed(vs2)))
        for k in range(4):
            bm.faces.new((vs[k], vs[(k + 1) % 4], vs2[(k + 1) % 4], vs2[k]))
    _tube(bm, [Vector((0, -0.5, 1.18)), Vector((0, 0.5, 1.18))], [0.04, 0.04], 0, segs=10)
    for end in (-0.5, 0.5):
        _sphere(bm, 0.05, 0, end, 1.18, mi=0, segs=12, rings=8)
    ring = [Vector((math.sin(t) * 0.1, 0, 1.44 + math.cos(t) * 0.1)) for t in [math.tau * k / 16 for k in range(17)]]
    _tube(bm, ring, [0.018] * 17, 0, segs=8, cap=False)
    bm.transform(lean)
    # The crown sinks into the sand.
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.02), plane_no=(0, 0, 1), clear_inner=True)
    for v in bm.verts:
        v.co.z -= 0.02
    iron = _textured("iron-anchor", "#3a2e26", 0.75, 9, 0.6, shade=0.5)
    return _grounded("anchor", bm, [iron])


def diving_helmet(variant):
    """An old brass diving helmet resting on its breastplate, with three round viewports."""
    bm = bmesh.new()
    # Breastplate (corselet), the helmet bonnet, the neck ring.
    _sphere(bm, 1.0, 0, 0, 0.08, sx=0.3, sy=0.24, sz=0.1, mi=0, segs=40, rings=16)
    _cyl(bm, 0.17, 0.17, 0.08, 0.14, segs=40, mi=0)
    _sphere(bm, 0.19, 0, 0, 0.32, sz=1.05, mi=0, segs=48, rings=24)
    ports = [(0, -1, 0.32, 0.075), (-1, 0, 0.33, 0.06), (1, 0, 0.33, 0.06)]
    for px, py, pz, r in ports:
        d = Vector((px, py, 0)).normalized()
        c = Vector((0, 0, pz)) + d * 0.185
        q = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=r + 0.022, radius2=r + 0.022, depth=0.04, matrix=Matrix.Translation(c) @ q)
        _mi(res["verts"], 0)
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=r, radius2=r, depth=0.045, matrix=Matrix.Translation(c + d * 0.002) @ q)
        _mi(res["verts"], 1)
    # Bolts round the breastplate rim and an air valve on top.
    for i in range(12):
        a = math.tau * i / 12
        _sphere(bm, 0.014, math.cos(a) * 0.26, math.sin(a) * 0.2, 0.1, mi=0, segs=8, rings=6)
    _cyl(bm, 0.025, 0.02, 0.5, 0.56, segs=16, mi=0)
    brass = M.simple("brass-helmet", "#8a6a34", roughness=0.35, metallic=1.0)
    _bump(brass, 12, 0.25)
    return _grounded("diving-helmet", bm, [brass, mat("glass-port", "#0e1a1f", roughness=0.04)])


def beacon(variant):
    """A seabed marker beacon: a broad concrete sinker, a post and a lamp in a glass dome."""
    bm = bmesh.new()
    _box(bm, 1.0, 1.0, 0.2, 0, 0, 0.1, mi=2)
    _box(bm, 0.5, 0.5, 0.12, 0, 0, 0.26, mi=2)
    _cyl(bm, 0.045, 0.04, 0.3, 1.55, segs=16, mi=0)
    _cyl(bm, 0.14, 0.14, 1.52, 1.6, segs=32, mi=0)
    _sphere(bm, 0.115, 0, 0, 1.66, sz=1.25, mi=1, segs=32, rings=16)
    for i in range(4):
        a = math.tau * i / 4 + math.pi / 4
        _tube(bm, [Vector((math.cos(a) * 0.13, math.sin(a) * 0.13, 1.59)), Vector((math.cos(a) * 0.14, math.sin(a) * 0.14, 1.72)), Vector((0, 0, 1.79))], [0.01] * 3, 0, segs=6, cap=False)
    _cyl(bm, 0.035, 0.025, 1.78, 1.8, segs=12, mi=0)
    housing = M.simple("housing-beacon", "#e3b23a", roughness=0.45, metallic=0.3)
    _bump(housing, 20, 0.15)
    concrete = _textured("base-beacon", "#8b8a84", 0.95, 30, 0.5, shade=0.3)
    return _grounded("beacon", bm, [housing, mat("glass-beacon", "#f4f1e6", roughness=0.08), concrete])


PROPS = {
    "proc:brain-coral": brain_coral,
    "proc:branch-coral": branch_coral,
    "proc:sea-fan": sea_fan,
    "proc:tube-sponge": tube_sponge,
    "proc:anemone": anemone,
    "proc:giant-clam": giant_clam,
    "proc:starfish": starfish,
    "proc:fish": fish,
    "proc:sea-urchin": sea_urchin,
    "proc:kelp": kelp,
    "proc:sea-grass": sea_grass,
    "proc:anchor": anchor,
    "proc:diving-helmet": diving_helmet,
    "proc:beacon": beacon,
}

# -- the water ----------------------------------------------------------------------------------

WATER = {
    # Scattering and absorbing sea water; haze is the scene's extinction per metre.
    "scatter": "#5fb8c4",
    "absorb": "#3d9fb0",
    "anisotropy": 0.55,
    # The light from above (day, evening).
    "sun": {False: 9.0, True: 1.8},
    "sky": {False: 1.0, True: 0.3},
}


def _visible_only_to_shadows(obj):
    obj.visible_camera = False
    obj.visible_diffuse = False
    obj.visible_glossy = False
    obj.visible_transmission = False
    obj.visible_volume_scatter = False
    obj.visible_shadow = True


def _water_sky(dusk):
    """The light from all round: bright overhead (the surface), deep blue below the horizon."""
    world = bpy.data.worlds.new("water")
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Generated"], sep.inputs[0])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    els = ramp.color_ramp.elements
    els[0].position = 0.35
    els[0].color = M.hex_rgba("#03141c")
    els[1].position = 1.0
    els[1].color = M.hex_rgba("#9fe3ea")
    mid = els.new(0.52)
    mid.color = M.hex_rgba("#0f4f63")
    mid2 = els.new(0.75)
    mid2.color = M.hex_rgba("#2f93a8")
    to01 = nt.nodes.new("ShaderNodeMapRange")
    to01.inputs["From Min"].default_value = -1
    to01.inputs["From Max"].default_value = 1
    nt.links.new(sep.outputs["Z"], to01.inputs["Value"])
    nt.links.new(to01.outputs["Result"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = WATER["sky"][dusk]
    return world


def _caustics_material():
    """Light focused by the surface waves: a bright web over dimmer cells (shadow rays only)."""
    m = bpy.data.materials.new("caustics")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(M.principled(m))
    out = nt.nodes["Material Output"]
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    # Wave-warped cells: the web of light that surface ripples focus, irregular and thin.
    warp = nt.nodes.new("ShaderNodeTexNoise")
    warp.inputs["Scale"].default_value = 0.6
    warp.inputs["Detail"].default_value = 3
    nt.links.new(geo.outputs["Position"], warp.inputs["Vector"])
    mixv = nt.nodes.new("ShaderNodeMix")
    mixv.data_type = "VECTOR"
    mixv.inputs[0].default_value = 0.6
    nt.links.new(geo.outputs["Position"], mixv.inputs[4])
    nt.links.new(warp.outputs["Color"], mixv.inputs[5])
    webs = []
    for scale, width, gain in ((1.3, 0.04, 1.0), (2.6, 0.03, 0.55)):
        vor = nt.nodes.new("ShaderNodeTexVoronoi")
        vor.feature = "DISTANCE_TO_EDGE"
        vor.inputs["Scale"].default_value = scale
        nt.links.new(mixv.outputs[1], vor.inputs["Vector"])
        line = nt.nodes.new("ShaderNodeMapRange")
        line.interpolation_type = "SMOOTHSTEP"
        line.inputs["From Min"].default_value = 0.0
        line.inputs["From Max"].default_value = width
        line.inputs["To Min"].default_value = gain
        line.inputs["To Max"].default_value = 0.0
        nt.links.new(vor.outputs["Distance"], line.inputs["Value"])
        webs.append(line.outputs["Result"])
    both = nt.nodes.new("ShaderNodeMath")
    both.operation = "MAXIMUM"
    nt.links.new(webs[0], both.inputs[0])
    nt.links.new(webs[1], both.inputs[1])
    # Soft patches where the surface focuses more or less light overall.
    patches = nt.nodes.new("ShaderNodeTexNoise")
    patches.inputs["Scale"].default_value = 0.15
    nt.links.new(geo.outputs["Position"], patches.inputs["Vector"])
    vary = nt.nodes.new("ShaderNodeMath")
    vary.operation = "MULTIPLY"
    nt.links.new(both.outputs[0], vary.inputs[0])
    nt.links.new(patches.outputs["Fac"], vary.inputs[1])
    boost = nt.nodes.new("ShaderNodeMath")
    boost.operation = "MULTIPLY"
    boost.inputs[1].default_value = 1.8
    nt.links.new(vary.outputs[0], boost.inputs[0])
    level = nt.nodes.new("ShaderNodeMapRange")
    level.inputs["To Min"].default_value = 0.4
    level.inputs["To Max"].default_value = 1.0
    nt.links.new(boost.outputs[0], level.inputs["Value"])
    transparent = nt.nodes.new("ShaderNodeBsdfTransparent")
    nt.links.new(level.outputs["Result"], transparent.inputs["Color"])
    nt.links.new(transparent.outputs[0], out.inputs["Surface"])
    return m


def _water_volume(haze):
    m = bpy.data.materials.new("sea-water")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(M.principled(m))
    out = nt.nodes["Material Output"]
    scatter = nt.nodes.new("ShaderNodeVolumeScatter")
    scatter.inputs["Color"].default_value = M.hex_rgba(WATER["scatter"])
    scatter.inputs["Density"].default_value = haze * 0.55
    scatter.inputs["Anisotropy"].default_value = WATER["anisotropy"]
    absorb = nt.nodes.new("ShaderNodeVolumeAbsorption")
    absorb.inputs["Color"].default_value = M.hex_rgba(WATER["absorb"])
    absorb.inputs["Density"].default_value = haze * 0.45
    add = nt.nodes.new("ShaderNodeAddShader")
    nt.links.new(scatter.outputs[0], add.inputs[0])
    nt.links.new(absorb.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], out.inputs["Volume"])
    return m


def _particles(desc, surface):
    """Marine snow: tiny pale specks through the water in front of both cameras."""
    rnd = random.Random(f"particles/{desc['id']}")
    bm = bmesh.new()
    count = 0
    for spec in desc["views"].values():
        pos = Vector(spec["position"])
        fwd = (Vector(spec["target"]) - pos).normalized()
        right = fwd.cross(Vector((0, 0, 1)))
        if right.length < 1e-3:
            right = Vector((1, 0, 0))
        right.normalize()
        up = right.cross(fwd)
        half = math.tan(math.radians(spec["fov"]) / 2)
        for _ in range(3500):
            # Uniform through the frustum's volume, from 1.2 m to 30 m away.
            d = 1.2 + 28.8 * rnd.random() ** (1 / 3)
            p = pos + fwd * d + right * rnd.uniform(-1, 1) * half * d + up * rnd.uniform(-0.75, 0.75) * half * d
            if not (0.05 < p.z < surface - 0.1):
                continue
            r = rnd.uniform(0.0015, 0.005)
            res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=Matrix.Translation(p))
            _mi(res["verts"], 0)
            count += 1
    if not count:
        bm.free()
        return None
    snow = M.simple("marine-snow", "#e9efe6", roughness=0.8, emission=0.35)
    obj = _finish("marine-snow", bm, [snow], smooth=False)
    obj.visible_shadow = False
    obj.pass_index = 0
    return obj


def build_water(desc):
    """The water round an underwater scene (see the module's docstring)."""
    env = desc["environment"]
    water = env["water"]
    dusk = env["dusk"]
    scene = bpy.context.scene
    scene.world = _water_sky(dusk)
    surface = water["surface"]
    cy = desc["views"]["original"]["target"][1]
    # The water, from just under the seabed to the surface.
    bpy.ops.mesh.primitive_cube_add(size=2, location=(0, cy, (surface - 0.5) / 2))
    vol = bpy.context.active_object
    vol.name = "sea-water"
    vol.scale = (400, 400, (surface + 0.5) / 2)
    vol.data.materials.append(_water_volume(water["haze"]))
    vol.pass_index = 0
    # The sun through the surface, from the sky rotation's side, high.
    sun = bpy.data.lights.new("sun-water", "SUN")
    sun.energy = WATER["sun"][dusk]
    # Narrow, so the caustics 10 m up stay crisp on the seabed.
    sun.angle = math.radians(0.6)
    sun.color = (0.9, 1.0, 1.0)
    sun_obj = bpy.data.objects.new("sun-water", sun)
    sun_obj.rotation_euler = (math.radians(22), 0, math.radians(env["skyRotation"]))
    scene.collection.objects.link(sun_obj)
    # Caustics just under the surface.
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, cy, surface - 0.05))
    sheet = bpy.context.active_object
    sheet.name = "caustics"
    sheet.data.materials.append(_caustics_material())
    _visible_only_to_shadows(sheet)
    sheet.pass_index = 0
    snow = _particles(desc, surface)
    if snow is not None:
        scene.collection.objects.link(snow)
    # Volumes: enough steps for the light shafts, few bounces (the water is thin).
    scene.cycles.volume_bounces = 1
    scene.cycles.volume_step_rate = 1.0
