"""Procedural models (people are in people.py): the small parts detail differences add or remove, puddles and picnic blankets.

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
    elif kind == "fish":
        # A small reef fish hanging in the water, side on, with a tail and a dark stripe.
        _sphere(bm, 1.0, 0, 0, 0.0, sx=0.13, sy=0.035, sz=0.06, mi=0, segs=20, rings=12)
        _box(bm, 0.02, 0.072, 0.12, 0.02, 0, 0, mi=1)
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=3, radius1=0.06, radius2=0.0, depth=0.08, matrix=Matrix.Translation((-0.15, 0, 0)) @ Matrix.Rotation(-math.pi / 2, 4, "Y") @ Matrix.Diagonal((1, 0.15, 1, 1)))
        _mi(res["verts"], 0)
        mats = [mat("fish", c0, roughness=0.3, coat=0.4), mat("stripe", c1, roughness=0.4)]
    elif kind == "starfish":
        # A small starfish lying on a surface.
        pts = []
        for s in range(40):
            a = math.tau * s / 40
            r = 0.03 + 0.08 * (0.5 + 0.5 * math.cos(5 * a)) ** 1.8
            pts.append((math.cos(a) * r, math.sin(a) * r))
        lo = [bm.verts.new((x, y, 0.0)) for x, y in pts]
        hi = [bm.verts.new((x * 0.7, y * 0.7, 0.025)) for x, y in pts]
        for i in range(40):
            bm.faces.new((lo[i], lo[(i + 1) % 40], hi[(i + 1) % 40], hi[i]))
        bm.faces.new(hi)
        mats = [mat("starfish-part", c0, roughness=0.7)]
    elif kind == "torch":
        # A diver's torch held in the hand, its lens forward.
        m = Matrix.Rotation(math.pi / 2, 4, "X")
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.028, radius2=0.028, depth=0.2, matrix=Matrix.Translation((0, -0.05, 0)) @ m)
        _mi(res["verts"], 0)
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.042, radius2=0.03, depth=0.07, matrix=Matrix.Translation((0, -0.18, 0)) @ m)
        _mi(res["verts"], 0)
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=0.036, radius2=0.036, depth=0.006, matrix=Matrix.Translation((0, -0.216, 0)) @ m)
        _mi(res["verts"], 1)
        mats = [mat("torch", c0, roughness=0.35, metallic=0.5), mat("lens", c1, roughness=0.05, emission=2.0)]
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


# -- props (City Street and Beach) -------------------------------------------------------------
# Built once per variant at real size, as templates: the scene scales, tints, finishes and
# patterns them like the downloaded models (their tintable material's name is in
# materials.TINT_ONLY).


def _template(name, bm, materials, smooth=True):
    obj = _finish(name, bm, materials, smooth)
    co = [v.co for v in obj.data.vertices]
    mn = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co)))
    mx = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    obj["dimensions"] = [mx.x - mn.x, mx.y - mn.y, mx.z - mn.z]
    return obj


def _fabric(name, color):
    m = simple(f"{name}-{color}", color, roughness=0.9, sheen=0.5)
    return m


def beach_parasol(variant):
    """A beach umbrella: a pole and a canopy of eight ribs, pushed into the sand."""
    bm = bmesh.new()
    _cyl(bm, 0.022, 0.022, 0, 2.25, mi=1, segs=10)
    segs = 8 if variant == 0 else 12
    _cyl(bm, 1.1, 0.05, 1.82, 2.28, mi=0, segs=segs)
    # A little valance round the rim.
    _cyl(bm, 1.1, 1.1, 1.72, 1.82, mi=0, segs=segs)
    _sphere(bm, 0.04, 0, 0, 2.3, mi=1)
    return _template("parasol", bm, [_fabric("canopy", "#e9e2d0"), mat("pole", "#d8d2c4", roughness=0.5)], smooth=False)


def deckchair(variant):
    """A folding wooden deckchair with a fabric sling, facing -y (the camera at rotation 0)."""
    bm = bmesh.new()
    wood = 1
    # Side rails from the front foot up to the top of the back.
    for x in (-0.29, 0.29):
        _rail(bm, (x, -0.5, 0.0), (x, 0.42, 1.0), 0.035, wood)
        _rail(bm, (x, 0.55, 0.0), (x, -0.25, 0.55), 0.03, wood)
    for y, z in ((-0.5, 0.02), (0.42, 1.0), (-0.25, 0.55)):
        _box(bm, 0.62, 0.035, 0.035, 0, y, z, mi=wood)
    # The sling sags between the front cross bar and the top.
    n = 12
    rows = []
    for i in range(n + 1):
        t = i / n
        y = -0.42 + t * (0.42 + 0.42)
        z = 0.42 + t * (0.98 - 0.42) - 0.16 * math.sin(math.pi * t)
        rows.append([bm.verts.new((x, y, z)) for x in (-0.26, 0.26)])
    for a, b in zip(rows, rows[1:]):
        f = bm.faces.new((a[0], a[1], b[1], b[0]))
        f.material_index = 0
    obj = _template("deckchair", bm, [_fabric("sling", "#2b4f8a"), mat("frame", "#b48a5e", roughness=0.7)], smooth=False)
    obj.modifiers.new("solid", "SOLIDIFY").thickness = 0.008
    return obj


def _rail(bm, a, b, r, mi):
    a, b = Vector(a), Vector(b)
    d = b - a
    m = Matrix.Translation((a + b) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    res = bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r, radius2=r, depth=d.length, matrix=m)
    _mi(res["verts"], mi)


def sandcastle(variant):
    """A sandcastle: a mound, a keep with battlements and corner towers."""
    rnd = random.Random(variant)
    bm = bmesh.new()
    _cyl(bm, 0.55, 0.45, 0, 0.12, segs=28)
    _cyl(bm, 0.2, 0.18, 0.12, 0.42, segs=20)
    for i in range(8):
        a = math.tau * i / 8
        _box(bm, 0.07, 0.07, 0.06, math.cos(a) * 0.16, math.sin(a) * 0.16, 0.45)
    towers = 4 if variant == 0 else 3
    for i in range(towers):
        a = math.tau * i / towers + math.pi / 4
        x, y = math.cos(a) * 0.34, math.sin(a) * 0.34
        h = 0.3 + rnd.uniform(-0.04, 0.04)
        _cyl(bm, 0.1, 0.085, 0.1, h, x, y, segs=16)
        _cyl(bm, 0.095, 0.0, h, h + 0.1, x, y, segs=16)
    sand = simple("sand-castle", "#cdb07c", roughness=1.0)
    nt = sand.node_tree
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 180
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.5
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    from materials import principled

    nt.links.new(bump.outputs["Normal"], principled(sand).inputs["Normal"])
    return _template("sandcastle", bm, [sand], smooth=False)


def surfboard(variant):
    """A surfboard stood up in the sand, leaning back a little."""
    bm = bmesh.new()
    length = 2.0 if variant == 0 else 1.7
    width = 0.27 if variant == 0 else 0.3
    m = Matrix.Rotation(math.radians(8), 4, "X") @ Matrix.Translation((0, 0, length / 2 - 0.15)) @ Matrix.Diagonal((width, 0.035, length / 2, 1))
    res = bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1.0, matrix=m)
    _mi(res["verts"], 0)
    # A stripe down the middle (the stringer).
    _box(bm, 0.03, 0.074, length * 0.92, 0, 0, length / 2 - 0.15, mi=1)
    bm.verts.ensure_lookup_table()
    rot = Matrix.Rotation(math.radians(8), 4, "X")
    for v in bm.verts:
        if v.link_faces and v.link_faces[0].material_index == 1:
            v.co = rot @ v.co
    # Push the bottom into the sand: cut everything below z = 0.
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True)
    return _template(
        "surfboard", bm, [simple("board-surf", "#e9e6df", roughness=0.15, coat=1.0), mat("stringer", "#3a2a1e", roughness=0.4)]
    )


def beachball(variant):
    """An inflatable beach ball: six panels, alternately coloured and white."""
    bm = bmesh.new()
    res = bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=18, radius=0.2, matrix=Matrix.Translation((0, 0, 0.2)))
    for f in {f for v in res["verts"] for f in v.link_faces}:
        c = f.calc_center_median()
        a = math.atan2(c.y, c.x) % math.tau
        f.material_index = 0 if int(a / (math.tau / 6)) % 2 == 0 else 1
    return _template("beachball", bm, [simple("ball-beach", "#c23b3b", roughness=0.25), mat("panel", "#f2f0ea", roughness=0.25)])


BUILDINGS = {
    # variant: (width, depth, floors)
    0: (10.0, 9.0, 3),
    1: (9.0, 9.0, 4),
    2: (12.0, 10.0, 6),
    3: (16.0, 9.0, 3),
}


def building(variant):
    """A city building for the backdrop: rendered walls, rows of windows, shopfronts, a cornice.
    Its front (-y) faces the scene."""
    w, d, floors = BUILDINGS[variant]
    ground, storey = 4.0, 3.2
    top = ground + storey * (floors - 1)
    bm = bmesh.new()
    _box(bm, w, d, top, 0, 0, top / 2, mi=0)
    # Cornice and roof.
    _box(bm, w + 0.4, d + 0.4, 0.35, 0, 0, top + 0.17, mi=2)
    _box(bm, w + 0.1, d + 0.1, 0.25, 0, 0, top + 0.47, mi=3)
    # A band over the shopfronts.
    _box(bm, w + 0.12, d + 0.12, 0.3, 0, 0, ground - 0.15, mi=2)
    for side in range(4):
        along = w if side % 2 == 0 else d
        depth = d if side % 2 == 0 else w
        n = max(2, int(along / 2.7))
        step = along / n
        rot = Matrix.Rotation(math.pi / 2 * side, 4, "Z")
        for i in range(n):
            u = -along / 2 + step * (i + 0.5)
            for f in range(1, floors):
                z = ground + storey * (f - 1) + 1.0
                _window(bm, rot, u, -depth / 2, z + 0.85, 1.15, 1.7)
                _face_box(bm, rot, u, -depth / 2 - 0.06, z - 0.04, 1.4, 0.1, 2, out=0.12)
        # Shop windows on the ground floor, under awnings.
        shops = max(1, int(along / 4.5))
        sstep = along / shops
        for i in range(shops):
            u = -along / 2 + sstep * (i + 0.5)
            _window(bm, rot, u, -depth / 2, 1.6, sstep * 0.7, 2.5, panes=3)
            m = rot @ Matrix.Translation((u, -depth / 2 - 0.55, 3.15)) @ Matrix.Rotation(math.radians(-18), 4, "X") @ Matrix.Diagonal((sstep * 0.76, 1.1, 0.05, 1))
            res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
            _mi(res["verts"], 4)
    wall = simple("wall-render", "#d9cdb8", roughness=0.9)
    nt = wall.node_tree
    tex = nt.nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 6
    tex.inputs["Detail"].default_value = 8
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    nt.links.new(tex.outputs["Fac"], bump.inputs["Height"])
    from materials import principled

    nt.links.new(bump.outputs["Normal"], principled(wall).inputs["Normal"])
    return _template(
        "building",
        bm,
        [
            wall,
            simple("window-glass", "#4a5862", roughness=0.04),
            mat("trim", "#ece8df", roughness=0.7),
            mat("roof", "#3d3b39", roughness=0.85),
            mat("awning", AWNINGS[variant], roughness=0.85, sheen=0.4),
        ],
        smooth=False,
    )


AWNINGS = {0: "#2f5a3a", 1: "#8f2f2a", 2: "#22324a", 3: "#b5862b"}


def _window(bm, rot, u, v, z, width, height, panes=2):
    """A framed window: a frame proud of the wall, the glass just behind its face, mullions."""
    _face_box(bm, rot, u, v, z, width + 0.16, height + 0.16, 2, out=0.06)
    _face_box(bm, rot, u, v - 0.01, z, width, height, 1, out=0.07)
    for k in range(1, panes):
        _face_box(bm, rot, u - width / 2 + width * k / panes, v - 0.02, z, 0.06, height, 2, out=0.08)
    _face_box(bm, rot, u, v - 0.02, z + height * 0.18, width, 0.05, 2, out=0.08)


def _face_box(bm, rot, u, v, z, width, height, mi, out=0.08):
    """A thin panel on a wall, standing `out` proud of it: `u` along the wall, `v` its plane
    (outward is -y before turning)."""
    m = rot @ Matrix.Translation((u, v - out / 2 + 0.01, z)) @ Matrix.Diagonal((width, out, height, 1))
    res = bmesh.ops.create_cube(bm, size=1.0, matrix=m)
    _mi(res["verts"], mi)


PROPS = {
    "proc:parasol": beach_parasol,
    "proc:deckchair": deckchair,
    "proc:sandcastle": sandcastle,
    "proc:surfboard": surfboard,
    "proc:beachball": beachball,
    "proc:building": building,
}
