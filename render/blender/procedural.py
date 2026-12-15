"""Procedural models: people (realistic proportions and clothing, stylised faces; PRD 0003 AD2),
the small parts detail differences add or remove, puddles and picnic blankets.

Everything is built from the scene description alone, deterministically: no randomness that
isn't seeded from the object's id.
"""

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from materials import hex_rgba, simple

_mats = {}


def mat(name, color, **kw):
    key = (name, color, tuple(sorted(kw.items())))
    if key not in _mats:
        _mats[key] = simple(f"{name}-{color}", color, **kw)
    return _mats[key]


def _cyl(bm, r1, r2, z0, z1, x=0.0, y=0.0, segs=20, sx=1.0, sy=1.0, tilt=None, mi=0):
    """A (tapered) cylinder from z0 to z1 centred on (x, y), optionally tilted about a pivot."""
    depth = z1 - z0
    m = Matrix.Translation((x, y, z0 + depth / 2)) @ Matrix.Diagonal((sx, sy, 1, 1))
    if tilt:
        axis, angle, pivot = tilt
        p = Vector(pivot)
        m = Matrix.Translation(p) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-p) @ m
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, segments=segs, radius1=r1, radius2=r2, depth=depth, matrix=m
    )
    _mi(res["verts"], mi)


def _sphere(bm, r, x, y, z, sx=1.0, sy=1.0, sz=1.0, mi=0, segs=16, rings=10, jitter=0.0, rnd=None):
    m = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1))
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r, matrix=m)
    if jitter and rnd:
        for v in res["verts"]:
            v.co += (v.co - Vector((x, y, z))).normalized() * rnd.uniform(-jitter, jitter)
    _mi(res["verts"], mi)


def _box(bm, sx, sy, sz, x, y, z, mi=0):
    m = Matrix.Translation((x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    _mi(res["verts"], mi)


def _mi(verts, index):
    for v in verts:
        for f in v.link_faces:
            f.material_index = index


def _finish(name, bm, materials, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in materials:
        mesh.materials.append(m)
    if smooth:
        for p in mesh.polygons:
            p.use_smooth = True
    return bpy.data.objects.new(name, mesh)


def person(name, p, top_material, seed):
    """A person standing or walking, facing -y, feet on z = 0. Returns (object, anchors)."""
    rnd = random.Random(seed)
    H = p["height"]
    child = H < 1.45
    b = p["build"]
    head_r = H / (12.5 if child else 15.0)
    hip = H * (0.47 if child else 0.5)
    shoulder = H * (0.8 if child else 0.82)
    torso_rx = H * 0.105 * (1 + 0.35 * b)
    torso_ry = torso_rx * 0.62
    leg_r = H * 0.034 * (1 + 0.3 * b)
    arm_r = H * 0.022 * (1 + 0.25 * b)
    walk = p["pose"] == "walk"
    swing = math.radians(rnd.uniform(14, 22)) if walk else 0.0
    # Material slots: 0 skin, 1 top, 2 bottom, 3 shoes, 4 hair, 5 eyes, 6 lips
    SKIN, TOP, BOTTOM, SHOES, HAIR, EYES, LIPS = range(7)
    bm = bmesh.new()

    # Legs (or a skirt over shorter legs), shoes.
    for side in (-1, 1):
        lx = side * torso_rx * 0.45
        tilt = (Vector((1, 0, 0)), side * swing, (lx, 0, hip)) if walk else None
        knee = hip * 0.52
        # A swinging leg is lengthened so its ankle still reaches the ground, and its shoe sits
        # where the rotated ankle lands.
        ankle = hip - (hip - 0.07) / math.cos(swing) if walk else 0.07
        _cyl(bm, leg_r * 0.62, leg_r * 0.8, ankle, knee, lx, 0, mi=BOTTOM, tilt=tilt)
        _cyl(bm, leg_r * 0.8, leg_r * 1.2, knee - 0.01, hip, lx, 0, mi=BOTTOM, tilt=tilt)
        foot = Vector((lx, 0, ankle))
        if tilt:
            axis, angle, pivot = tilt
            pv = Vector(pivot)
            foot = Matrix.Translation(pv) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-pv) @ foot
        _sphere(bm, 1, lx, foot.y - 0.045, 0.04, sx=0.042, sy=0.115, sz=0.042, mi=SHOES)
    if p["skirt"]:
        _cyl(bm, torso_rx * 1.45, torso_rx * 0.95, hip * 0.62, hip + 0.04, sy=0.75, mi=BOTTOM, segs=28)
    # Hips and torso: a soft, tapered body in the top colour.
    _cyl(bm, torso_rx * 0.95, torso_rx * 0.92, hip - 0.04, hip + 0.06, sx=1, sy=0.66, mi=BOTTOM, segs=28)
    _cyl(bm, torso_rx * 0.92, torso_rx * 1.02, hip + 0.04, shoulder - 0.03, sy=0.66, mi=TOP, segs=28)
    _sphere(bm, 1, 0, 0, shoulder - 0.03, sx=torso_rx * 1.05, sy=torso_ry * 1.05, sz=0.07, mi=TOP, segs=28)
    # Arms with sleeves and hands.
    for side in (-1, 1):
        ax = side * (torso_rx + arm_r * 0.9)
        tilt = (Vector((1, 0, 0)), -side * swing, (ax, 0, shoulder - 0.04)) if walk else (
            Vector((0, 1, 0)),
            side * math.radians(4),
            (ax, 0, shoulder - 0.04),
        )
        _cyl(bm, arm_r, arm_r * 1.15, shoulder - 0.3 * H, shoulder - 0.03, ax, 0, mi=TOP, tilt=tilt)
        _cyl(bm, arm_r * 0.8, arm_r * 0.9, shoulder - 0.44 * H, shoulder - 0.29 * H, ax, 0, mi=SKIN, tilt=tilt)
        hand = Vector((ax, 0, shoulder - 0.455 * H))
        if tilt:
            axis, angle, pivot = tilt
            hand = Matrix.Translation(pivot) @ Matrix.Rotation(angle, 4, axis) @ Matrix.Translation(-Vector(pivot)) @ hand
        _sphere(bm, arm_r * 0.95, hand.x, hand.y, hand.z, sx=0.75, sz=1.7, mi=SKIN)
    # Neck and head.
    neck_top = shoulder + head_r * 0.55
    _cyl(bm, head_r * 0.42, head_r * 0.48, shoulder - 0.04, neck_top, mi=SKIN)
    head_z = neck_top + head_r * 0.95
    _sphere(bm, head_r, 0, 0, head_z, sz=1.14, mi=SKIN, segs=24, rings=14)
    # Stylised face: simple dark eyes, a small nose, a hint of lips (AD2).
    for side in (-1, 1):
        _sphere(bm, head_r * 0.11, side * head_r * 0.36, -head_r * 0.9, head_z + head_r * 0.12, mi=EYES, segs=10, rings=6)
    _sphere(bm, head_r * 0.13, 0, -head_r * 1.0, head_z - head_r * 0.1, sy=0.8, mi=SKIN, segs=10, rings=6)
    _sphere(bm, head_r * 0.22, 0, -head_r * 0.9, head_z - head_r * 0.45, sz=0.35, sy=0.5, mi=LIPS, segs=10, rings=6)
    # Hair.
    style = p["hairStyle"]
    if style != "bald":
        jitter = head_r * 0.08 if style == "curly" else 0.0
        _sphere(bm, head_r * 1.07, 0, head_r * 0.08, head_z + head_r * 0.16, sz=1.05, mi=HAIR, segs=24, rings=14, jitter=jitter, rnd=rnd)
        if style == "long":
            _cyl(bm, head_r * 0.95, head_r * 0.85, shoulder - head_r * 0.6, head_z, 0, head_r * 0.35, sy=0.7, mi=HAIR, segs=20)
        if style == "bun":
            _sphere(bm, head_r * 0.42, 0, head_r * 0.85, head_z + head_r * 0.55, mi=HAIR)
    mats = [
        mat("skin", p["skin"], roughness=0.5, subsurface=0.15),
        top_material,
        mat("cloth", p["bottom"], roughness=0.9, sheen=0.4),
        mat("shoe", p["shoes"], roughness=0.45),
        mat("hair", p["hair"], roughness=0.45, sheen=0.3),
        mat("eye", "#1a1512", roughness=0.15),
        mat("lip", "#9a5a52", roughness=0.4),
    ]
    obj = _finish(name, bm, mats)
    anchors = {
        "hat": (0, head_r * 0.05, head_z + head_r * 0.9),
        "glasses": (0, -head_r * 0.98, head_z + head_r * 0.12),
        "bag": (torso_rx + arm_r * 2.2, 0, hip + 0.02),
        "scarf": (0, 0, shoulder + 0.01),
        "umbrella": (torso_rx + arm_r, -0.05, shoulder - 0.3 * H),
        "head_r": head_r,
        "neck_r": head_r * 0.48,
    }
    return obj, anchors


def part(name, kind, colors, size_hint=None):
    """A small part: built around its own origin, at real size (metres)."""
    bm = bmesh.new()
    c0, c1 = colors
    if kind == "hat":
        r = (size_hint or 0.11) * 1.15
        _cyl(bm, r * 1.6, r * 1.6, 0, 0.012, mi=0, segs=28)
        _cyl(bm, r * 0.95, r * 0.85, 0.01, r * 0.95, mi=0, segs=28)
        _cyl(bm, r * 0.98, r * 0.98, 0.012, 0.045, mi=1, segs=28)
        mats = [mat("hat", c0, roughness=0.8, sheen=0.3), mat("band", c1, roughness=0.6)]
    elif kind == "glasses":
        r = (size_hint or 0.11) * 0.28
        for side in (-1, 1):
            m = Matrix.Translation((side * r * 1.15, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, "X")
            res = bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=r, radius2=r, depth=0.008, matrix=m)
            _mi(res["verts"], 0)
        _box(bm, r * 0.5, 0.008, 0.008, 0, 0, r * 0.3, mi=1)
        mats = [mat("lens", "#101418", roughness=0.05, metallic=0.2), mat("frame", "#1a1a1a", roughness=0.3)]
    elif kind == "bag":
        _sphere(bm, 1, 0, 0, 0, sx=0.07, sy=0.17, sz=0.15, mi=0, segs=16, rings=10)
        _cyl(bm, 0.012, 0.012, 0.12, 0.42, 0, 0, mi=1, segs=8, tilt=(Vector((1, 0, 0)), 0.15, (0, 0, 0.12)))
        mats = [mat("bag", c0, roughness=0.5), mat("strap", "#2b2219", roughness=0.6)]
    elif kind == "scarf":
        r = size_hint or 0.06
        _cyl(bm, r * 1.9, r * 1.6, -0.02, 0.08, mi=0, segs=24)
        _box(bm, 0.08, 0.02, 0.28, r * 0.9, -r * 1.6, -0.14, mi=0)
        mats = [mat("scarf", c0, roughness=0.95, sheen=0.7)]
    elif kind == "umbrella":
        _cyl(bm, 0.01, 0.01, 0, 1.0, mi=1, segs=8)
        _cyl(bm, 0.55, 0.02, 0.85, 1.12, mi=0, segs=16)
        mats = [mat("canopy", c0, roughness=0.6, sheen=0.3), mat("pole", "#2a2a2a", roughness=0.3, metallic=0.8)]
    elif kind == "parasol":
        _cyl(bm, 0.022, 0.022, 0, 2.2, mi=1, segs=10)
        _cyl(bm, 1.05, 0.04, 1.75, 2.25, mi=0, segs=16)
        mats = [mat("parasol", c0, roughness=0.75, sheen=0.4), mat("pole", "#d8d2c4", roughness=0.5)]
    elif kind == "cup":
        _cyl(bm, 0.04, 0.034, 0, 0.11, mi=0, segs=18)
        mats = [mat("cup", c0, roughness=0.35)]
    elif kind == "book":
        _box(bm, 0.17, 0.24, 0.035, 0, 0, 0.018, mi=0)
        mats = [mat("book", c0, roughness=0.6)]
    elif kind == "bird":
        _sphere(bm, 0.06, 0, 0, 0.07, sy=1.5, mi=0)
        _sphere(bm, 0.04, 0, -0.08, 0.12, mi=0)
        _cyl(bm, 0.012, 0.0, 0, 0.03, 0, -0.13, mi=1, segs=8, tilt=(Vector((1, 0, 0)), math.pi / 2, (0, -0.13, 0.015)))
        _box(bm, 0.035, 0.08, 0.012, 0, 0.11, 0.08, mi=0)
        mats = [mat("feathers", c0, roughness=0.8, sheen=0.4), mat("beak", "#d6a23a", roughness=0.4)]
    elif kind == "ball":
        _sphere(bm, 0.11, 0, 0, 0.11, mi=0, segs=24, rings=14)
        mats = [mat("ball", c0, roughness=0.4)]
    else:
        raise ValueError(f"unknown part {kind}")
    return _finish(name, bm, mats)


def puddle(name, radius, seed):
    """An irregular puddle of still water, just above the ground."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    n = 40
    phases = [rnd.uniform(0, math.tau) for _ in range(3)]
    verts = []
    for i in range(n):
        a = math.tau * i / n
        r = radius * (0.82 + 0.1 * math.sin(2 * a + phases[0]) + 0.06 * math.sin(3 * a + phases[1]) + 0.04 * math.sin(5 * a + phases[2]))
        verts.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r * 0.8, 0.004)))
    bm.faces.new(verts)
    from materials import water

    return _finish(name, bm, [water(name)], smooth=False)


def blanket(name, radius, material):
    """A picnic blanket lying flat, with a little cloth thickness."""
    bm = bmesh.new()
    _box(bm, radius * 1.9, radius * 1.4, 0.012, 0, 0, 0.006, mi=0)
    return _finish(name, bm, [material], smooth=False)


def blanket_material(color):
    m = simple(f"blanket-{color}", color, roughness=0.95, sheen=0.6)
    # Give the cloth a faint weave so it never reads as plastic.
    nt = m.node_tree
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 400
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.15
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    from materials import principled

    nt.links.new(bump.outputs["Normal"], principled(m).inputs["Normal"])
    # Base colour as a socket so patterns and tints can be mixed over it.
    rgb = nt.nodes.new("ShaderNodeRGB")
    rgb.outputs[0].default_value = hex_rgba(color)
    nt.links.new(rgb.outputs[0], principled(m).inputs["Base Color"])
    return m
