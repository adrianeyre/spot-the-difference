"""Procedural Farm models (PRD 0003 §4.1, issue #33): livestock, bales, a tractor, farmyard kit
and the barns, farmhouse and silo round the yard.

No CC0 library has realistic farm animals or machinery (ADR-0016), so they are modelled here at
real size. Animals are built from overlapping primitives (body, chest, rump, legs, neck, head)
fused into one smooth organic surface by a voxel remesh, then given a coat by region (hooves,
muzzle, face) plus eyes, ears and horns. Everything is deterministic: any randomness is seeded
from the variant.

Like the other procedural props (procedural.py), each is a template the scene scales, tints,
finishes and patterns like a downloaded model; the tintable material's name is in
materials.TINT_ONLY. Animals and machines face +x (side on to a camera at rotation 0), the
buildings' fronts face -y.
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from materials import hex_rgba, principled, simple
from procedural import _box, _cyl, _face_box, _mi, _rail, _sphere, _template, _window, mat


# -- building blocks ------------------------------------------------------------------------------


def _ellipsoid(bm, centre, radii, pitch=0.0, mi=0, segs=20, rings=12):
    """An ellipsoid at `centre` with semi-axes `radii`, its x axis pitched down by `pitch` degrees."""
    m = (
        Matrix.Translation(centre)
        @ Matrix.Rotation(math.radians(pitch), 4, "Y")
        @ Matrix.Diagonal((*radii, 1))
    )
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0, matrix=m)
    _mi(res["verts"], mi)


def _limb(bm, a, b, r1, r2, mi=0, segs=14):
    """A tapered round limb from `a` (radius r1) to `b` (radius r2), with rounded ends."""
    a, b = Vector(a), Vector(b)
    d = b - a
    m = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=d.length, matrix=m)
    _mi(res["verts"], mi)
    _sphere(bm, r1, *a, mi=mi, segs=segs, rings=8)
    _sphere(bm, r2, *b, mi=mi, segs=segs, rings=8)


def _fuse(name, bm, voxel, smooth=6):
    """One smooth closed surface from overlapping primitives: a voxel remesh, lightly smoothed."""
    src = bpy.data.meshes.new(f"{name}-parts")
    bm.to_mesh(src)
    bm.free()
    obj = bpy.data.objects.new(f"{name}-parts", src)
    bpy.context.scene.collection.objects.link(obj)
    rem = obj.modifiers.new("remesh", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = voxel
    rem.adaptivity = 0.0
    if smooth:
        sm = obj.modifiers.new("smooth", "SMOOTH")
        sm.factor = 0.6
        sm.iterations = smooth
    fused = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(src)
    out = bmesh.new()
    out.from_mesh(fused)
    bpy.data.meshes.remove(fused)
    return out


def _paint_regions(bm, rules):
    """Sets each face's material from the first rule (index, test(centre)) its centre passes."""
    for f in bm.faces:
        c = f.calc_center_median()
        f.material_index = 0
        for index, test in rules:
            if test(c):
                f.material_index = index
                break


def _near(centre, r):
    centre = Vector(centre)
    return lambda c: (c - centre).length < r


def _bumped(m, scale, strength, distance=0.02, detail=6.0, stretch=(1, 1, 1)):
    """Adds a fine noise bump (fur, wool, straw) in object space; the base colour stays a plain
    value, so colour differences can retint it."""
    nt = m.node_tree
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = stretch
    nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = scale
    tex.inputs["Detail"].default_value = detail
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], principled(m).inputs["Normal"])
    return m


def _banded(m, direction, scale, strength, distance=0.01, distortion=0.0):
    """A bump of parallel bands: boards, corrugated sheet, tyre tread."""
    nt = m.node_tree
    coord = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = direction
    wave.inputs["Scale"].default_value = scale
    wave.inputs["Distortion"].default_value = distortion
    nt.links.new(coord.outputs["Object"], wave.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], principled(m).inputs["Normal"])
    return m


def _coat(name, color, scale=260.0, strength=0.3, roughness=0.6, sheen=0.2):
    """A short-haired coat (cattle, pigs): a soft sheen and a fine hair bump."""
    return _bumped(simple(f"coat-{name}", color, roughness=roughness, sheen=sheen), scale, strength, 0.004)


def _eyes(bm, head, half_width, z, mi, r=0.028):
    x, y = head
    for side in (-1, 1):
        _sphere(bm, r, x, side * half_width, z, mi=mi, segs=12, rings=8)


# -- livestock ------------------------------------------------------------------------------------


def cow(variant):
    """A dairy cow, side on (head to +x): variant 0 stands with its head up, 1 grazes."""
    grazing = variant == 1
    bm = bmesh.new()
    # Body: a deep barrel with a straight back, chest, rump and belly, and the hip and pin bones
    # that square off a cow's back end.
    _ellipsoid(bm, (0, 0, 1.03), (0.85, 0.32, 0.36))
    _ellipsoid(bm, (0, 0, 1.24), (0.86, 0.25, 0.16))
    _ellipsoid(bm, (-0.05, 0, 0.87), (0.55, 0.33, 0.26))
    _ellipsoid(bm, (0.55, 0, 1.04), (0.33, 0.3, 0.37))
    _ellipsoid(bm, (-0.62, 0, 1.12), (0.32, 0.29, 0.29))
    for side in (-1, 1):
        _sphere(bm, 0.07, -0.6, side * 0.2, 1.27)
        _sphere(bm, 0.055, -0.88, side * 0.1, 1.25)
    for side in (-1, 1):
        y = side * 0.19
        # Hind leg: a broad thigh to the stifle, the gaskin back to the hock, the cannon down.
        _ellipsoid(bm, (-0.6, y, 0.86), (0.24, 0.12, 0.3), pitch=-10)
        _limb(bm, (-0.52, y, 0.74), (-0.74, y * 0.95, 0.46), 0.12, 0.06)
        _limb(bm, (-0.74, y * 0.95, 0.46), (-0.69, y * 0.92, 0.1), 0.052, 0.045)
        # Foreleg: the forearm to the knee, then the cannon.
        _limb(bm, (0.55, y, 0.82), (0.58, y * 0.95, 0.42), 0.11, 0.062)
        _limb(bm, (0.58, y * 0.95, 0.42), (0.59, y * 0.92, 0.1), 0.05, 0.045)
    # Neck and head (the head pitched nose-down).
    if grazing:
        neck_end, head, pitch = (1.05, 0, 0.62), (1.13, 0, 0.36), 72
    else:
        neck_end, head, pitch = (1.02, 0, 1.12), (1.15, 0, 1.06), 52
    _limb(bm, (0.68, 0, 1.1), neck_end, 0.27, 0.17)
    # The dewlap hangs under the neck.
    _ellipsoid(bm, (0.84, 0, 0.9) if not grazing else (0.86, 0, 0.7), (0.16, 0.07, 0.12), pitch=-30)
    _ellipsoid(bm, head, (0.29, 0.13, 0.14), pitch=pitch)
    d = Vector((math.cos(math.radians(pitch)), 0, -math.sin(math.radians(pitch))))
    muzzle = Vector(head) + d * 0.24
    _ellipsoid(bm, muzzle, (0.1, 0.12, 0.11), pitch=pitch)
    udder = (-0.4, 0, 0.7)
    _sphere(bm, 0.14, *udder, sz=0.9)
    bm = _fuse("cow", bm, 0.022)
    _paint_regions(
        bm,
        [
            (1, lambda c: c.z < 0.085),
            (2, _near(muzzle + d * 0.04, 0.12)),
            (3, lambda c: (c - Vector(udder)).length < 0.17 and c.z < 0.76),
        ],
    )
    # Ears, horns, eyes and the tail, added whole (too fine to survive the remesh).
    poll = Vector(head) - d * 0.22 + Vector((0, 0, 0.08))
    for side in (-1, 1):
        _ellipsoid(bm, poll + Vector((0.04, side * 0.2, -0.07)), (0.05, 0.1, 0.022), mi=0, segs=12, rings=8)
        _limb(bm, poll + Vector((0, side * 0.09, 0.02)), poll + Vector((0.02, side * 0.17, 0.1)), 0.022, 0.008, mi=4, segs=8)
    eye = Vector(head) - d * 0.05 + Vector((0, 0, 0.05))
    _eyes(bm, (eye.x, 0), 0.125, eye.z, 5, r=0.024)
    for x in (-0.69, 0.59):
        for side in (-1, 1):
            _cyl(bm, 0.055, 0.046, 0.0, 0.09, x=x + 0.01, y=side * 0.175, segs=12, mi=1)
    _limb(bm, (-0.93, 0, 1.3), (-0.97, 0, 0.66), 0.03, 0.018, mi=0, segs=8)
    _ellipsoid(bm, (-0.97, 0, 0.58), (0.045, 0.045, 0.09), mi=1, segs=10, rings=8)
    return _template(
        "cow",
        bm,
        [
            _coat("cow", "#1d1b1a"),
            mat("hoof", "#2a2420", roughness=0.5),
            mat("muzzle", "#8f7468", roughness=0.45),
            mat("udder", "#d7a196", roughness=0.5, subsurface=0.2),
            mat("horn", "#d9ccb0", roughness=0.4),
            mat("eye", "#0d0b0a", roughness=0.08),
        ],
    )


def sheep(variant):
    """A sheep in full fleece: variant 0 is black-faced (Suffolk-like), 1 white-faced; both graze
    with heads a little down."""
    rnd = random.Random(f"sheep{variant}")
    bm = bmesh.new()
    _ellipsoid(bm, (0, 0, 0.6), (0.5, 0.3, 0.26))
    # The fleece: lumpy wool all over the back and sides.
    for _ in range(260):
        a = rnd.uniform(0, math.tau)
        b = rnd.uniform(-0.25, 1.0) * math.pi / 2
        x = 0.46 * rnd.uniform(-1, 1)
        y = math.cos(a) * 0.28 * math.cos(b * 0.5)
        z = 0.6 + abs(math.sin(a)) * 0.24 * math.cos(b * 0.3)
        _sphere(bm, rnd.uniform(0.045, 0.07), x, y, z, segs=10, rings=6)
    for x in (0.32, -0.34):
        for side in (-1, 1):
            _limb(bm, (x, side * 0.14, 0.42), (x, side * 0.14, 0.03), 0.048, 0.036)
    head = (0.66, 0, 0.64) if variant == 0 else (0.66, 0, 0.68)
    _limb(bm, (0.4, 0, 0.64), head, 0.15, 0.1)
    _ellipsoid(bm, head, (0.2, 0.09, 0.1), pitch=45)
    bm = _fuse("sheep", bm, 0.014, smooth=8)
    face = Vector(head) + Vector((0.03, 0, -0.02))
    _paint_regions(bm, [(1, lambda c: c.z < 0.4), (1, lambda c: (c - face).length < 0.16 and c.x > 0.56)])
    for side in (-1, 1):
        _ellipsoid(bm, Vector(head) + Vector((-0.06, side * 0.1, 0.05)), (0.035, 0.07, 0.02), mi=1, segs=10, rings=6)
    _eyes(bm, (head[0] + 0.02, 0), 0.07, head[2] + 0.02, 2, r=0.016)
    face_colour = "#2a2522" if variant == 0 else "#d8cfc0"
    wool = _bumped(simple("coat-wool", "#e9e2cf", roughness=0.95, sheen=0.4), 55, 0.6, 0.02)
    return _template("sheep", bm, [wool, mat("face", face_colour, roughness=0.7, sheen=0.3), mat("eye", "#0d0b0a", roughness=0.08)])


def pig(variant):
    """A pig, side on: a long deep body on short legs, a snout and forward-flopping ears."""
    bm = bmesh.new()
    # One long, deep body (overlapping parts leave rings on so smooth a skin).
    _ellipsoid(bm, (-0.02, 0, 0.5), (0.66, 0.28, 0.29), segs=32, rings=20)
    for x in (0.36, -0.4):
        for side in (-1, 1):
            _limb(bm, (x, side * 0.15, 0.36), (x, side * 0.15, 0.04), 0.065, 0.045)
    head = (0.7, 0, 0.5)
    _ellipsoid(bm, head, (0.2, 0.16, 0.16), pitch=15)
    snout = (0.88, 0, 0.44)
    _limb(bm, (0.8, 0, 0.46), snout, 0.08, 0.07)
    bm = _fuse("pig", bm, 0.014, smooth=12)
    _paint_regions(bm, [(1, lambda c: c.z < 0.05), (2, lambda c: c.x > snout[0] - 0.01)])
    for side in (-1, 1):
        # Ears flop forward over the eyes.
        _ellipsoid(bm, (0.72, side * 0.1, 0.65), (0.1, 0.06, 0.018), pitch=35, mi=0, segs=10, rings=6)
    _eyes(bm, (0.8, 0), 0.1, 0.54, 3, r=0.016)
    _limb(bm, (-0.62, 0, 0.6), (-0.68, 0, 0.55), 0.015, 0.01, mi=0, segs=6)
    return _template(
        "pig",
        bm,
        [
            _coat("pig", "#e2b0a0", scale=180, strength=0.15, roughness=0.6, sheen=0.4),
            mat("trotter", "#5a4a40", roughness=0.5),
            mat("snout", "#c98a80", roughness=0.45),
            mat("eye", "#0d0b0a", roughness=0.08),
        ],
    )


def chicken(variant):
    """A hen: a plump body, a raised tail, a red comb and wattles on yellow legs."""
    bm = bmesh.new()
    _ellipsoid(bm, (0, 0, 0.25), (0.15, 0.1, 0.11), pitch=-15)
    _sphere(bm, 0.095, 0.07, 0, 0.25)
    _limb(bm, (0.08, 0, 0.3), (0.13, 0, 0.38), 0.06, 0.045)
    _ellipsoid(bm, (-0.15, 0, 0.34), (0.07, 0.035, 0.1), pitch=-30)
    bm = _fuse("chicken", bm, 0.006, smooth=3)
    _ellipsoid(bm, (0.13, 0, 0.44), (0.04, 0.01, 0.03), mi=1, segs=10, rings=6)
    _ellipsoid(bm, (0.17, 0, 0.34), (0.015, 0.008, 0.025), mi=1, segs=8, rings=6)
    _limb(bm, (0.175, 0, 0.385), (0.21, 0, 0.375), 0.012, 0.002, mi=2, segs=8)
    for side in (-1, 1):
        _limb(bm, (0.0, side * 0.04, 0.16), (0.01, side * 0.045, 0.0), 0.009, 0.007, mi=2, segs=6)
        _box(bm, 0.07, 0.03, 0.008, 0.03, side * 0.045, 0.004, mi=2)
    _eyes(bm, (0.15, 0), 0.035, 0.39, 3, r=0.008)
    feathers = _bumped(simple("coat-feathers", "#8a4a24", roughness=0.8, sheen=0.5), 90, 0.3, 0.004)
    return _template(
        "chicken",
        bm,
        [feathers, mat("comb", "#b8221b", roughness=0.5), mat("beak-legs", "#d6a23a", roughness=0.5), mat("eye", "#0d0b0a", roughness=0.08)],
    )


# -- bales ----------------------------------------------------------------------------------------


def _straw(name="straw"):
    m = simple(f"{name}-hay", "#cdb06a", roughness=0.92, sheen=0.25)
    return _bumped(m, 90, 1.0, 0.02, detail=12, stretch=(1, 1, 8))


def bale(variant):
    """Bales: 0 a round straw bale, 1 a stack of small square bales, 2 a wrapped silage bale."""
    bm = bmesh.new()
    if variant == 1:
        # Small bales, 0.9 × 0.46 × 0.36 m, tied with twine, stacked three, two and one.
        rows = [(-0.46, 0), (0, 0), (0.46, 0)], [(-0.23, 1), (0.23, 1)], [(0, 2)]
        for row in rows:
            for y, level in row:
                z = 0.18 + level * 0.36
                _box(bm, 0.9, 0.45, 0.35, 0, y, z, mi=0)
                for x in (-0.22, 0.22):
                    _box(bm, 0.012, 0.455, 0.355, x, y, z, mi=1)
        mats = [_straw(), mat("twine", "#c56a2a", roughness=0.8)]
        return _template("bale-stack", bm, mats, smooth=False)
    m = Matrix.Translation((0, 0, 0.75)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=0.75, radius2=0.75, depth=1.2, matrix=m)
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) < 0.5]
    bmesh.ops.bevel(bm, geom=sharp, offset=0.1, segments=4, affect="EDGES", profile=0.5)
    if variant == 2:
        wrap = _bumped(simple("bale-wrap", "#1e1f22", roughness=0.28, coat=0.5), 6, 0.15, 0.03)
        return _template("silage-bale", bm, [wrap])
    return _template("round-bale", bm, [_straw()])


# -- machinery and yard kit -------------------------------------------------------------------------


def _wheel(bm, x, y, r, w, hub, tyre_mi, rim_mi, side):
    """A wheel on an axle along y: a tyre with rounded shoulders, and a rim on its outer face."""
    m = Matrix.Translation((x, y, r)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=36, radius1=r, radius2=r, depth=w, matrix=m)
    mine = set(res["verts"])
    _mi(res["verts"], tyre_mi)
    sharp = [
        e
        for e in bm.edges
        if e.verts[0] in mine and e.verts[1] in mine and len(e.link_faces) == 2 and e.link_faces[0].normal.dot(e.link_faces[1].normal) < 0.5
    ]
    out = bmesh.ops.bevel(bm, geom=sharp, offset=r * 0.12, segments=3, affect="EDGES")
    for f in out["faces"]:
        f.material_index = tyre_mi
    m = Matrix.Translation((x, y + side * (w / 2 - 0.02), r)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=hub, radius2=hub, depth=0.06, matrix=m)
    _mi(res["verts"], rim_mi)


def _arc(bm, cx, cz, r, y0, y1, a0, a1, thick, mi, steps=12):
    """A curved plate (a mudguard) round the y axis through (cx, cz), from angle a0 to a1."""
    rings = []
    for k in range(steps + 1):
        a = a0 + (a1 - a0) * k / steps
        ring = []
        for rr in (r, r + thick):
            for y in (y0, y1):
                ring.append(bm.verts.new((cx + math.cos(a) * rr, y, cz + math.sin(a) * rr)))
        rings.append(ring)
    faces = []
    for p, q in zip(rings, rings[1:]):
        for i, j in ((0, 1), (1, 3), (3, 2), (2, 0)):
            faces.append(bm.faces.new((p[i], p[j], q[j], q[i])))
    faces.append(bm.faces.new((rings[0][0], rings[0][2], rings[0][3], rings[0][1])))
    faces.append(bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][3], rings[-1][2])))
    for f in faces:
        f.material_index = mi


def tractor(variant):
    """A farm tractor, side on (bonnet to +x): big rear wheels, a cab with glass, an exhaust."""
    bm = bmesh.new()
    paint, tyre, rim, glass, dark = 0, 1, 2, 3, 4
    for side in (-1, 1):
        _wheel(bm, -0.75, side * 0.82, 0.82, 0.48, 0.5, tyre, rim, side)
        _wheel(bm, 1.3, side * 0.78, 0.48, 0.32, 0.28, tyre, rim, side)
    # Chassis, engine and bonnet, with a grille at the front.
    _box(bm, 2.7, 0.8, 0.45, 0.35, 0, 0.78, mi=dark)
    _box(bm, 1.55, 0.92, 0.72, 1.05, 0, 1.25, mi=paint)
    _box(bm, 0.06, 0.8, 0.6, 1.84, 0, 1.22, mi=dark)
    _box(bm, 0.3, 0.6, 0.2, 1.95, 0, 0.72, mi=dark)
    # Mudguards over the rear wheels.
    for side in (-1, 1):
        y0, y1 = sorted((side * 0.56, side * 1.08))
        _arc(bm, -0.75, 0.82, 0.9, y0, y1, math.radians(15), math.radians(165), 0.03, paint)
    # The cab: corner posts, a roof, glass all round, a seat and a wheel.
    x0, x1, y0, z0, z1 = -1.15, 0.25, 0.55, 1.2, 2.55
    _box(bm, 1.5, 1.2, 0.3, (x0 + x1) / 2, 0, 1.08, mi=paint)
    for x in (x0, x1):
        for side in (-1, 1):
            _box(bm, 0.07, 0.07, z1 - z0, x, side * y0, (z0 + z1) / 2, mi=dark)
    _box(bm, 1.62, 1.3, 0.12, (x0 + x1) / 2, 0, z1 + 0.06, mi=paint)
    for side in (-1, 1):
        _box(bm, x1 - x0, 0.015, z1 - z0 - 0.1, (x0 + x1) / 2, side * y0, (z0 + z1) / 2 + 0.05, mi=glass)
    for x in (x0, x1):
        _box(bm, 0.015, 2 * y0, z1 - z0 - 0.1, x, 0, (z0 + z1) / 2 + 0.05, mi=glass)
    _box(bm, 0.45, 0.5, 0.1, -0.65, 0, 1.6, mi=dark)
    _box(bm, 0.1, 0.5, 0.55, -0.85, 0, 1.85, mi=dark)
    _cyl(bm, 0.18, 0.18, 1.9, 1.93, x=0.0, y=0, segs=16, mi=dark, tilt=(Vector((0, 1, 0)), math.radians(-35), (0.0, 0, 1.9)))
    _cyl(bm, 0.05, 0.05, 1.6, 2.7, x=1.45, y=0.3, segs=12, mi=dark)
    # Headlights in the grille.
    for side in (-1, 1):
        _box(bm, 0.04, 0.14, 0.08, 1.86, side * 0.3, 1.4, mi=glass)
    body = simple("paint-tractor", "#b8221b", roughness=0.3, coat=0.3)
    tread = _banded(simple("tyre", "#1b1b1c", roughness=0.85), "Z", 10, 0.6, 0.02)
    obj = _template(
        "tractor",
        bm,
        [body, tread, mat("rim", "#c9b25a", roughness=0.4, metallic=0.3), simple("cab-glass", "#26323a", roughness=0.03), mat("chassis", "#2b2b2c", roughness=0.5, metallic=0.4)],
        smooth=False,
    )
    # Pressed steel panels: every hard edge rounded a little.
    bevel = obj.modifiers.new("bevel", "BEVEL")
    bevel.width = 0.025
    bevel.segments = 2
    bevel.limit_method = "ANGLE"
    bevel.harden_normals = False
    return obj


def wheelbarrow(variant):
    """A wheelbarrow, side on (wheel to +x): a pressed tray on a tube frame, a wheel, legs."""
    bm = bmesh.new()
    top = [(-0.45, -0.32), (0.42, -0.32), (0.42, 0.32), (-0.45, 0.32)]
    bot = [(-0.3, -0.2), (0.22, -0.2), (0.22, 0.2), (-0.3, 0.2)]
    vt = [bm.verts.new((x, y, 0.66)) for x, y in top]
    vb = [bm.verts.new((x, y, 0.36)) for x, y in bot]
    faces = [bm.faces.new(vb[::-1])]
    for i in range(4):
        j = (i + 1) % 4
        faces.append(bm.faces.new((vb[i], vb[j], vt[j], vt[i])))
    for f in faces:
        f.material_index = 0
    # A rolled rim, so the tray has a visible edge.
    for i in range(4):
        _rail(bm, vt[i].co, vt[(i + 1) % 4].co, 0.018, 0)
    # Wheel, axle forks, handles and legs.
    m = Matrix.Translation((0.62, 0, 0.2)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=28, radius1=0.2, radius2=0.2, depth=0.09, matrix=m)
    _mi(res["verts"], 2)
    for side in (-1, 1):
        _rail(bm, (0.62, side * 0.06, 0.2), (0.3, side * 0.24, 0.42), 0.016, 1)
        _rail(bm, (0.3, side * 0.24, 0.42), (-0.95, side * 0.3, 0.58), 0.02, 1)
        _rail(bm, (-0.3, side * 0.24, 0.38), (-0.32, side * 0.26, 0.0), 0.016, 1)
        _rail(bm, (-0.78, side * 0.29, 0.565), (-0.97, side * 0.3, 0.585), 0.026, 3)
    obj = _template(
        "wheelbarrow",
        bm,
        [
            simple("tray-barrow", "#2f6a3a", roughness=0.35, metallic=0.3),
            mat("frame", "#2b2b2c", roughness=0.4, metallic=0.6),
            mat("tyre", "#1b1b1c", roughness=0.8),
            mat("grip", "#1e1f22", roughness=0.7),
        ],
        smooth=False,
    )
    obj.modifiers.new("solid", "SOLIDIFY").thickness = 0.01
    return obj


def trough(variant):
    """A water trough: a long open tank with a rolled rim, nearly full of water."""
    bm = bmesh.new()
    L, W, H = 2.0, 0.62, 0.55
    # Outer and inner shells joined at the rim (a thick-walled open box).
    def ring(hw, hd, z):
        return [bm.verts.new(p) for p in ((-hw, -hd, z), (hw, -hd, z), (hw, hd, z), (-hw, hd, z))]

    o_bot, o_top = ring(L / 2, W / 2, 0.0), ring(L / 2, W / 2, H)
    i_bot, i_top = ring(L / 2 - 0.04, W / 2 - 0.04, 0.06), ring(L / 2 - 0.04, W / 2 - 0.04, H)
    bm.faces.new(o_bot[::-1])
    bm.faces.new(i_bot)
    for a, b in ((o_bot, o_top), (i_top, i_bot), (o_top, i_top)):
        for k in range(4):
            j = (k + 1) % 4
            bm.faces.new((a[k], a[j], b[j], b[k]))
    for f in bm.faces:
        f.material_index = 0
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    for k in range(4):
        _rail(bm, o_top[k].co, o_top[(k + 1) % 4].co, 0.03, 0)
    _box(bm, L - 0.09, W - 0.09, 0.005, 0, 0, H - 0.08, mi=1)
    from materials import water

    tank = _banded(simple("trough-tank", "#8a9096", roughness=0.4, metallic=0.6), "Z", 9, 0.15, 0.01)
    return _template("trough", bm, [tank, water("trough-water")], smooth=False)


def churn(variant):
    """A milk churn: a turned steel body, a shoulder, a neck and a lid, with two handles."""
    bm = bmesh.new()
    profile = [(0.0, 0.0), (0.16, 0.0), (0.17, 0.02), (0.17, 0.44), (0.15, 0.5), (0.1, 0.57), (0.085, 0.6), (0.085, 0.65), (0.11, 0.66), (0.11, 0.7), (0.0, 0.72)]
    verts = [bm.verts.new((r, 0, z)) for r, z in profile]
    edges = [bm.edges.new((a, b)) for a, b in zip(verts, verts[1:])]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=32, use_merge=True)
    for f in bm.faces:
        f.material_index = 0
    for side in (-1, 1):
        _rail(bm, (side * 0.13, 0, 0.5), (side * 0.2, 0, 0.53), 0.012, 0)
        _rail(bm, (side * 0.2, 0, 0.53), (side * 0.13, 0, 0.58), 0.012, 0)
    for z in (0.12, 0.3):
        _cyl(bm, 0.176, 0.176, z, z + 0.02, segs=32, mi=0)
    return _template("churn", bm, [simple("churn-steel", "#b9bcc0", roughness=0.3, metallic=1.0)])


def fence(variant):
    """A section of post-and-rail fence, 2.5 m long: three posts and three rails."""
    rnd = random.Random(f"fence{variant}")
    bm = bmesh.new()
    for x in (-1.2, 0.0, 1.2):
        h = 1.22 + rnd.uniform(-0.03, 0.03)
        _box(bm, 0.12, 0.12, h, x, 0, h / 2, mi=0)
        _box(bm, 0.13, 0.13, 0.03, x, 0, h, mi=0)
    for z in (0.4, 0.72, 1.04):
        _box(bm, 2.6, 0.05, 0.14, 0, -0.085, z + rnd.uniform(-0.02, 0.02), mi=0)
    wood = _banded(simple("fence-wood", "#8a6a4a", roughness=0.8), "X", 3, 0.4, 0.004, distortion=6)
    return _template("fence", bm, [wood], smooth=False)


def pumpkin(variant):
    """A pumpkin: a squat ribbed gourd with a stalk."""
    bm = bmesh.new()
    res = bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=20, radius=1.0)
    for v in res["verts"]:
        a = math.atan2(v.co.y, v.co.x)
        rib = 1 - 0.08 * (0.5 - 0.5 * math.cos(10 * a))
        squash = 1 - 0.25 * (v.co.z ** 8)
        v.co.x *= 0.21 * rib
        v.co.y *= 0.21 * rib
        v.co.z = v.co.z * 0.14 * squash + 0.14
    _mi(res["verts"], 0)
    _cyl(bm, 0.022, 0.016, 0.25, 0.33, segs=10, mi=1, tilt=(Vector((1, 0, 0)), 0.3, (0, 0, 0.25)))
    skin = simple("pumpkin-skin", "#d9731f", roughness=0.45)
    return _template("pumpkin", bm, [skin, mat("stalk", "#6b5a38", roughness=0.8)])


# -- buildings ------------------------------------------------------------------------------------

BARNS = {
    # variant: (width, depth, eaves, ridge)
    0: (11.0, 9.0, 4.4, 7.6),
    1: (14.0, 10.0, 5.0, 8.6),
    2: (10.0, 7.0, 5.6, 8.6),
}


def _gable(bm, w, d, eaves, ridge, wall_mi, roof_mi, overhang=0.45, thick=0.15):
    """Walls with gable ends to the front (-y) and back, and a pitched roof (ridge along y)."""
    _box(bm, w, d, eaves, 0, 0, eaves / 2, mi=wall_mi)
    for y in (-d / 2, d / 2):
        tri = [bm.verts.new((-w / 2, y, eaves)), bm.verts.new((w / 2, y, eaves)), bm.verts.new((0, y, ridge))]
        f = bm.faces.new(tri if y > 0 else tri[::-1])
        f.material_index = wall_mi
    slope = math.atan2(ridge - eaves, w / 2)
    length = math.hypot(w / 2 + overhang, (ridge - eaves) * (1 + overhang / (w / 2)))
    for side in (-1, 1):
        cx = side * (w / 2 + overhang) / 2
        cz = ridge - (ridge - eaves) * ((w / 2 + overhang) / 2) / (w / 2) + thick / 2
        m = Matrix.Translation((cx, 0, cz)) @ Matrix.Rotation(side * slope, 4, "Y") @ Matrix.Diagonal((length, d + 2 * overhang, thick, 1))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
        _mi(res["verts"], roof_mi)


def _x_door(bm, x, width, height, z0, front, door_mi, trim_mi):
    """A big timber door with a trim frame and an X brace."""
    t = 0.12
    _face_box(bm, Matrix(), x, front, z0 + height / 2, width, height, door_mi, out=0.08)
    for u, h, wdt, zc in ((x - width / 2, height, t, z0 + height / 2), (x + width / 2, height, t, z0 + height / 2)):
        _face_box(bm, Matrix(), u, front - 0.01, zc, wdt, h, trim_mi, out=0.1)
    for zc in (z0 + t / 2, z0 + height - t / 2, z0 + height / 2):
        _face_box(bm, Matrix(), x, front - 0.01, zc, width, t, trim_mi, out=0.1)
    diag = math.hypot(width, height)
    for sign in (-1, 1):
        m = Matrix.Translation((x, front - 0.06, z0 + height / 2)) @ Matrix.Rotation(sign * math.atan2(height, width), 4, "Y") @ Matrix.Diagonal((diag - t, 0.1, t, 1))
        res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
        _mi(res["verts"], trim_mi)


def barn(variant):
    """Farm buildings for the backdrop: 0 a red timber barn, 1 a big dark timber barn, 2 a
    rendered farmhouse with windows and a chimney. Fronts (-y) face the yard."""
    w, d, eaves, ridge = BARNS[variant]
    bm = bmesh.new()
    wall, roof, trim, door, glass = 0, 1, 2, 3, 4
    _gable(bm, w, d, eaves, ridge, wall, roof)
    front = -d / 2
    if variant in (0, 1):
        _x_door(bm, 0, w * 0.36, eaves * 0.78, 0, front, door, trim)
        # A hayloft door in the gable.
        _x_door(bm, 0, 1.6, 1.5, eaves + 0.2, front, door, trim)
        for side in (-1, 1):
            _window(bm, Matrix(), side * w * 0.34, front, 2.4, 0.9, 0.9, panes=2)
        # Corner boards.
        for side in (-1, 1):
            _face_box(bm, Matrix(), side * (w / 2 - 0.08), front, eaves / 2, 0.16, eaves, trim, out=0.06)
    else:
        for side in (-1, 1):
            for z in (1.6, 4.2):
                _window(bm, Matrix(), side * w * 0.28, front, z, 1.1, 1.4, panes=2)
        _window(bm, Matrix(), 0, front, 4.2, 1.1, 1.4, panes=2)
        _face_box(bm, Matrix(), 0, front, 1.1, 1.1, 2.2, door, out=0.08)
        _face_box(bm, Matrix(), 0, front, 2.32, 1.5, 0.12, trim, out=0.12)
        # A chimney through the ridge.
        _box(bm, 0.7, 0.7, 2.2, w * 0.3, 0.8, ridge, mi=trim)
    boards = _banded(simple("wall-barn", "#8f2f22", roughness=0.85), "X", 2.2, 0.35, 0.01)
    if variant == 2:
        boards = _bumped(simple("wall-house", "#e6dfcf", roughness=0.9), 5, 0.08, 0.01)
    roof_mat = _banded(simple("roof-sheet", "#5e6163", roughness=0.5, metallic=0.5), "X", 8, 0.5, 0.03)
    if variant == 2:
        roof_mat = _banded(simple("roof-slate", "#3d3b39", roughness=0.8), "Z", 6, 0.4, 0.02)
    return _template(
        "barn",
        bm,
        [
            boards,
            roof_mat,
            mat("trim", "#ece8df", roughness=0.7),
            mat("door", "#4a2a20" if variant < 2 else "#2f4a3a", roughness=0.7),
            simple("window-glass", "#4a5862", roughness=0.04),
        ],
        smooth=False,
    )


def silo(variant):
    """A grain silo: a tall corrugated steel drum with a conical cap and a ladder."""
    bm = bmesh.new()
    r, h = 2.3, 10.5
    _cyl(bm, r, r, 0, h, segs=40, mi=0)
    _cyl(bm, r + 0.08, 0.35, h, h + 1.6, segs=40, mi=0)
    for z in range(1, int(h), 2):
        _cyl(bm, r + 0.03, r + 0.03, z, z + 0.08, segs=40, mi=1)
    for x in (-0.22, 0.22):
        _box(bm, 0.05, 0.05, h, x, -r - 0.15, h / 2, mi=1)
    for z in range(0, int(h * 3)):
        _box(bm, 0.44, 0.04, 0.04, 0, -r - 0.15, 0.3 + z / 3, mi=1)
    steel = _banded(simple("silo-steel", "#b9bcc0", roughness=0.35, metallic=0.8), "Z", 30, 0.5, 0.03)
    return _template("silo", bm, [steel, mat("silo-trim", "#6b6e70", roughness=0.5, metallic=0.6)])


PROPS = {
    "proc:cow": cow,
    "proc:sheep": sheep,
    "proc:pig": pig,
    "proc:chicken": chicken,
    "proc:bale": bale,
    "proc:tractor": tractor,
    "proc:wheelbarrow": wheelbarrow,
    "proc:trough": trough,
    "proc:churn": churn,
    "proc:fence": fence,
    "proc:pumpkin": pumpkin,
    "proc:barn": barn,
    "proc:silo": silo,
}
