"""Procedural people (PRD 0003 AD2): realistic proportions, clothing and materials, with stylised
faces so they never look uncanny.

Bodies come from Blender Studio's Human Base Meshes (CC0), prepared by prepare_people.py with a
simple skeleton and automatic weights. Each person is built from their parameters and a seed:

- a body (male or female base mesh), posed: arms relaxed at the sides, or mid-stride when
  walking; a child's head is larger for their height;
- scaled to their height and build;
- dressed by region, from each vertex's strongest bone: a top with long or short sleeves, trousers
  or a skirt, shoes; clothing sits a few millimetres proud of the skin and has woven cloth
  materials (materials.cloth);
- hair (a sculpted cap, long hair or a bun) and plain dark eyes: the face has no skin detail, so
  it reads as stylised;
- a diver (Underwater) wears a full wetsuit of neoprene instead, a hood, a mask, fins and an air
  tank on their back.

The same parameters and seed always build the same person, so a person is identical in the
Original and Altered scenes unless a difference changes them.
"""

import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

from materials import cloth, neoprene, simple

_mats = {}
_bodies = {}


def _mat(name, color, **kw):
    key = (name, color, tuple(sorted(kw.items())))
    if key not in _mats:
        _mats[key] = simple(f"{name}-{color}", color, **kw)
    return _mats[key]


def _cloth(name, color, kind):
    key = ("cloth", name, color, kind)
    if key not in _mats:
        _mats[key] = cloth(f"{name}-{color}", color, kind) if kind != "neoprene" else neoprene(f"{name}-{color}", color)
    return _mats[key]


def _load(path):
    """The prepared bodies: [(mesh, rig, eyes, groups per vertex)] for male (0) and female (1)."""
    if path in _bodies:
        return _bodies[path]
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        wanted = sorted(n for n in src.objects if n.split(".")[0] in ("asset", "rig"))
        dst.objects = list(wanted)
    # Appended names may gain a suffix (another file's "asset.0"): go by the requested names.
    loaded = dict(zip(wanted, dst.objects))
    out = []
    for i in (0, 1):
        body = loaded[f"asset.{i}"]
        rig = loaded[f"rig.{i}"]
        names = [g.name for g in body.vertex_groups]
        n = len(body.data.vertices)
        weights = np.zeros((n, len(names)))
        for v in body.data.vertices:
            for g in v.groups:
                weights[v.index, g.group] = g.weight
        dominant = [names[k] for k in weights.argmax(axis=1)]
        out.append({"body": body, "rig": rig, "dominant": dominant, "joints": {k: Vector(v) for k, v in body["joints"].items()}})
    _bodies[path] = out
    return out


def _aim(pb, direction):
    """Points a pose bone (whose parent is already posed) along an armature-space direction."""
    rest = pb.bone.matrix_local
    parent = pb.parent.matrix if pb.parent else Matrix.Identity(4)
    parent_rest = pb.parent.bone.matrix_local if pb.parent else Matrix.Identity(4)
    # Where the bone's head is now that its parent has moved.
    head = (parent @ parent_rest.inverted() @ rest).translation
    cur = (rest.to_3x3() @ Vector((0, 1, 0))).normalized()
    rot = cur.rotation_difference(direction.normalized())
    m = rot.to_matrix().to_4x4() @ rest.to_3x3().to_4x4()
    m.translation = head
    pb.matrix = m
    bpy.context.view_layer.update()


def _pose(rig, j, walk, swing, rnd, skirt=False):
    """Arms down (a little out and forward), legs straight or mid-stride."""
    pose = rig.pose.bones
    for name in ("pelvis", "spine", "chest", "neck", "head"):
        pose[name].rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()
    for side, sx in (("L", 1), ("R", -1)):
        arm_swing = -sx * swing * 1.1 if walk else 0.0
        out = math.radians(rnd.uniform(5, 9) + (10 if skirt else 0))
        up = Vector((sx * math.sin(out), 0, -math.cos(out)))
        up = Matrix.Rotation(arm_swing, 3, "X") @ up
        _aim(pose[f"upper_arm.{side}"], up)
        bend = math.radians(rnd.uniform(8, 18) + (20 if walk and arm_swing < 0 else 0))
        fore = Matrix.Rotation(arm_swing - bend, 3, "X") @ Vector((sx * math.sin(out * 0.6), 0, -math.cos(out * 0.6)))
        _aim(pose[f"forearm.{side}"], fore)
        _aim(pose[f"hand.{side}"], fore)
        leg_swing = sx * swing if walk else 0.0
        spread = math.radians(1.5)
        thigh = Matrix.Rotation(leg_swing, 3, "X") @ Vector((sx * math.sin(spread), 0, -1))
        _aim(pose[f"thigh.{side}"], thigh)
        knee = math.radians(14 if walk and leg_swing > 0 else 3)
        shin = Matrix.Rotation(leg_swing - knee, 3, "X") @ Vector((0, 0, -1))
        _aim(pose[f"shin.{side}"], shin)
        _aim(pose[f"foot.{side}"], Vector((0, -1, -0.25)))


def hair_material(color):
    """Hair: matte, with fine strands running front to back."""
    key = ("hair", color)
    if key in _mats:
        return _mats[key]
    m = simple(f"hair-{color}", color, roughness=0.62, sheen=0.6)
    nt = m.node_tree
    from materials import principled

    coord = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "X"
    wave.inputs["Scale"].default_value = 60
    wave.inputs["Distortion"].default_value = 6
    nt.links.new(coord.outputs["Object"], wave.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], principled(m).inputs["Normal"])
    _mats[key] = m
    return m


def _ellipsoid(bm, centre, radii, mi, segs=24, rings=16, jitter=0.0, rnd=None, cut=None, flat=None):
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=1.0)
    for v in tmp.verts:
        c = v.co.copy()
        v.co = Vector((c.x * radii[0], c.y * radii[1], c.z * radii[2]))
        if jitter and rnd:
            v.co *= 1 + rnd.uniform(-jitter, jitter)
        v.co += Vector(centre)
        if flat is not None:
            v.co.z = max(v.co.z, flat)
    if cut:
        bmesh.ops.delete(tmp, geom=[v for v in tmp.verts if cut(v.co)], context="VERTS")
    _append(bm, tmp, mi)


def _append(bm, other, mi):
    me = bpy.data.meshes.new("tmp")
    other.to_mesh(me)
    other.free()
    # Keep the new vertices themselves: after a deletion BMesh reuses freed slots, so their
    # positions in bm.verts aren't simply the end of the list.
    made = [bm.verts.new(v.co) for v in me.vertices]
    for p in me.polygons:
        try:
            f = bm.faces.new([made[i] for i in p.vertices])
        except ValueError:
            continue
        f.material_index = mi
        f.smooth = True
    bpy.data.meshes.remove(me)


SKIN, TOP, BOTTOM, SHOES, HAIR, EYES, TANK, GLASS, RUBBER = range(9)


def person(name, p, top_material, seed, bodies_path):
    """A person standing or walking, facing -y, feet on z = 0. Returns (object, anchors)."""
    rnd = random.Random(seed)
    H = p["height"]
    child = H < 1.45
    b = p["build"]
    style = p["hairStyle"]
    female = p["skirt"] or style in ("long", "bun") or (style != "bald" and rnd.random() < 0.3)
    t = _load(bodies_path)[1 if female else 0]
    j = t["joints"]
    walk = p["pose"] == "walk"
    swing = math.radians(rnd.uniform(15, 22)) if walk else 0.0
    long_sleeves = rnd.random() < 0.6
    wet = p.get("wetsuit")
    if wet:
        # A full wetsuit and a hood: no skirt, sleeves to the wrist, hair under the hood.
        long_sleeves = True
        style = "short"

    # Pose a copy of the skeleton and evaluate the body through it.
    rig = t["rig"].copy()
    rig.data = t["rig"].data.copy()
    body = t["body"].copy()
    scene = bpy.context.scene
    scene.collection.objects.link(rig)
    scene.collection.objects.link(body)
    mod = body.modifiers.new("pose", "ARMATURE")
    mod.object = rig
    bpy.context.view_layer.update()
    _pose(rig, j, walk, swing, rnd, p["skirt"])
    dg = bpy.context.evaluated_depsgraph_get()
    posed = bpy.data.meshes.new_from_object(body.evaluated_get(dg))
    hand_r = (rig.matrix_world @ rig.pose.bones["hand.R"].tail).copy()
    ankles = [(rig.matrix_world @ rig.pose.bones[f"shin.{s}"].tail).copy() for s in ("L", "R")]
    scene.collection.objects.unlink(body)
    scene.collection.objects.unlink(rig)
    bpy.data.objects.remove(body)
    bpy.data.objects.remove(rig)

    # Regions, from each vertex's strongest bone (and its rest height).
    dom = t["dominant"]
    rest = t["body"].data.vertices
    h0 = t["body"]["dimensions"][2]
    waist = 0.6 * h0

    cuff = (1.01 if wet else 0.85) if long_sleeves else 0.12

    def region(i):
        g = dom[i]
        co = rest[i].co
        z = co.z
        if z < 0.075 and (g.startswith(("foot", "shin", "thigh"))):
            return SHOES
        if g in ("pelvis", "spine", "chest") or (g.startswith("thigh") and z > waist - 0.12):
            # The top's hem: a level line round the waist.
            return BOTTOM if z < waist else TOP
        if g.startswith(("thigh", "shin", "foot")):
            return SKIN if p["skirt"] else BOTTOM
        if g.startswith("upper_arm"):
            return BOTTOM if z < waist else TOP
        if g.startswith("forearm"):
            # How far along the forearm, elbow to wrist: the sleeve ends at the cuff.
            sx = 1 if co.x > 0 else -1
            e = Vector((sx * j["elbow"].x, j["elbow"].y, j["elbow"].z))
            w = Vector((sx * j["wrist"].x, j["wrist"].y, j["wrist"].z))
            f = (co - e).dot(w - e) / (w - e).length_squared
            return TOP if f < cuff else SKIN
        return SKIN

    regions = [region(i) for i in range(len(rest))]

    bm = bmesh.new()
    bm.from_mesh(posed)
    bpy.data.meshes.remove(posed)
    bm.verts.ensure_lookup_table()
    # Cloth hides anatomy: smooth clothed parts (and shoes, heavily) and let them stand proud
    # of the skin, so they read as fabric and leather, not paint.
    for reg, passes, proud in ((TOP, 14, 0.012), (BOTTOM, 12, 0.009), (SHOES, 30, 0.014)):
        verts = [v for v in bm.verts if regions[v.index] == reg]
        inner = [v for v in verts if all(regions[n.index] == reg for e in v.link_edges for n in e.verts)]
        for _ in range(passes):
            bmesh.ops.smooth_vert(bm, verts=inner, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.normal_update()
        for v in verts:
            v.co += v.normal * proud
    for f in bm.faces:
        rs = [regions[v.index] for v in f.verts]
        f.material_index = max(set(rs), key=rs.count)
        f.smooth = True
    # How far back the torso reaches (a diver's tank sits behind it), while indices still match.
    back = bm_torso_back(bm, regions, waist) if wet else 0.0
    # Shoes: the feet are replaced by a rounded shoe with a flat sole, round each foot.
    doomed = [v for v in bm.verts if regions[v.index] == SHOES]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    # A shoe under each ankle, its toe forward (-y), its heel just behind the ankle.
    foot = 0.135 * h0 / 1.69
    for a in ankles:
        z = max(0.032, a.z - 0.06)
        _ellipsoid(bm, (a.x, a.y - foot * 0.32, z), (0.045, foot * 0.62, 0.05), SHOES, segs=24, rings=12, flat=0.004 + (z - 0.032))
        if wet:
            _fin(bm, a.x, a.y - foot * 0.6, foot)

    # Head: the skull's extent, for hair and parts.
    head_pts = np.array([rest[i].co[:] for i in range(len(rest)) if dom[i] == "head"])
    lo, hi = head_pts.min(axis=0), head_pts.max(axis=0)
    hc = Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2 + 0.01, (lo[2] + hi[2]) / 2 + 0.01))
    hr = Vector(((hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2))
    # Stylised eyes: small, dark and simple, on the front of the face.
    for sx in (1, -1):
        _ellipsoid(bm, (hc.x + sx * hr.x * 0.4, hc.y - hr.y * 0.86, hc.z + hr.z * 0.02), (hr.x * 0.12, hr.y * 0.06, hr.z * 0.07), EYES, segs=12, rings=8)
    if p["skirt"]:
        hem = j["knee"].z + 0.07
        top_z = waist + 0.02
        sk = bmesh.new()
        waist_pts = np.array([v.co[:] for v in bm.verts if abs(v.co.z - top_z) < 0.03 and regions[v.index] != SKIN and abs(v.co.x) < 0.25])
        hipw = float(np.abs(waist_pts[:, 0]).max()) + 0.015
        bmesh.ops.create_cone(
            sk, cap_ends=False, segments=48, radius1=hipw * 1.1, radius2=hipw * 0.98,
            depth=top_z - hem, matrix=Matrix.Translation((0, 0.0, (top_z + hem) / 2)) @ Matrix.Diagonal((1, 0.72, 1, 1)),
        )
        bmesh.ops.subdivide_edges(sk, edges=[e for e in sk.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-4], cuts=6)
        # Soft folds that deepen towards the hem.
        folds = rnd.randint(7, 11)
        phase = rnd.uniform(0, math.tau)
        for v in sk.verts:
            down = (top_z - v.co.z) / (top_z - hem)
            a = math.atan2(v.co.y, v.co.x)
            v.co.x += math.cos(a) * 0.012 * down * math.sin(folds * a + phase)
            v.co.y += math.sin(a) * 0.012 * down * math.sin(folds * a + phase)
        _append(bm, sk, BOTTOM)
    if wet:
        _dive_gear(bm, back, hc, hr, waist, j)
    if wet:
        # The hood: neoprene over the head, ears and neck, open round the face.
        def open_face(co):
            return co.y < hc.y - hr.y * 0.2 and abs(co.x - hc.x) < hr.x * 0.82 and hc.z - hr.z * 0.85 < co.z < hc.z + hr.z * 0.3

        _ellipsoid(bm, (hc.x, hc.y + hr.y * 0.04, hc.z), (hr.x * 1.07, hr.y * 1.07, hr.z * 1.06), HAIR, segs=32, rings=20, cut=open_face)
        _ellipsoid(bm, (hc.x, hc.y + hr.y * 0.1, hc.z - hr.z * 1.0), (hr.x * 0.72, hr.y * 0.78, hr.z * 0.45), HAIR, segs=24, rings=12)
    elif style != "bald":
        jitter = 0.05 if style == "curly" else 0.006
        grow = 1.1 if style == "curly" else 1.035
        hairline = hc.z + hr.z * (0.42 + 0.1 * rnd.random())
        nape = hc.z - hr.z * (0.6 if style in ("long", "bun") else 0.42)

        def face(co):
            # The forehead and face (in front of the ears), and below the nape.
            front = co.y < hc.y - hr.y * 0.05
            temple = co.y < hc.y + hr.y * 0.2 and co.z < hc.z - hr.z * 0.05
            return (front and co.z < hairline) or temple or co.z < nape

        _ellipsoid(bm, (hc.x, hc.y + hr.y * 0.06, hc.z + hr.z * 0.06), (hr.x * grow, hr.y * grow, hr.z * grow * 0.98), HAIR, segs=32, rings=20, jitter=jitter, rnd=rnd, cut=face)
        if style == "long":
            for k in range(6):
                f = k / 5
                _ellipsoid(bm, (hc.x, hc.y + hr.y * 0.55, hc.z - hr.z * (0.2 + 1.3 * f)), (hr.x * (1.0 - 0.15 * f), hr.y * (0.5 - 0.2 * f), hr.z * 0.45), HAIR, segs=16, rings=10)
        if style == "bun":
            _ellipsoid(bm, (hc.x, hc.y + hr.y * 0.95, hc.z + hr.z * 0.45), (hr.x * 0.4, hr.y * 0.38, hr.z * 0.35), HAIR, segs=16, rings=10, jitter=0.03, rnd=rnd)

    # Child: a larger head for their height. Then scale to height and build.
    neck_z = j["neck"].z
    if child:
        k = 1.22
        for v in bm.verts:
            if v.co.z > neck_z:
                v.co = Vector((v.co.x * k, v.co.y * k, neck_z + (v.co.z - neck_z) * k))
    ground = min(v.co.z for v in bm.verts)
    top = max(v.co.z for v in bm.verts)
    s = H / (top - ground)
    wide = (0.9 + 0.25 * b) * (0.92 if child else 1.0)
    m = Matrix.Diagonal((s * wide, s * (0.94 + 0.16 * b), s, 1)) @ Matrix.Translation((0, 0, -ground))
    bm.transform(m)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    top_kind = "knit" if rnd.random() < 0.3 else "cotton"
    legs = "denim" if rnd.random() < 0.5 else "twill"
    mats = [
        _mat("skin", p["skin"], roughness=0.5, subsurface=0.2),
        top_material,
        _cloth("bottom", p["bottom"], "neoprene" if wet else legs),
        _mat("fin" if wet else "shoe", p["shoes"], roughness=0.4 if wet else 0.55, coat=0.1),
        _cloth("hood", p["bottom"], "neoprene") if wet else hair_material(p["hair"]),
        _mat("eye", "#1a1512", roughness=0.08),
        _mat("tank", wet["tank"] if wet else "#b9bcc0", roughness=0.3, metallic=0.4, coat=0.5),
        _mat("glass-mask", "#24343a", roughness=0.03, metallic=0.3),
        _mat("rubber", "#141516", roughness=0.6),
    ]
    for mt in mats:
        mesh.materials.append(mt)
    obj = bpy.data.objects.new(name, mesh)
    sub = obj.modifiers.new("smooth", "SUBSURF")
    sub.levels = 0
    sub.render_levels = 1

    def at(v):
        w = m @ Vector(v).to_4d()
        return (w.x, w.y, w.z)

    head_r = hr.x * s * (1.22 if child else 1.0)
    anchors = {
        "hat": at((hc.x, hc.y, hc.z + hr.z * 0.85 if not child else neck_z + (hc.z + hr.z * 0.85 - neck_z) * 1.22)),
        "glasses": at((0, hc.y - hr.y * 0.95, hc.z + hr.z * 0.12 if not child else neck_z + (hc.z + hr.z * 0.12 - neck_z) * 1.22)),
        "bag": at((j["hip"].x + 0.17, 0.0, waist - 0.05)),
        "scarf": at((0, 0.0, j["neck"].z - 0.02)),
        "umbrella": at((hand_r.x, hand_r.y, hand_r.z + 0.05)),
        "torch": at((hand_r.x, hand_r.y - 0.03, hand_r.z - 0.02)),
        "head_r": head_r,
        "neck_r": head_r * 0.5,
    }
    return obj, anchors


def bm_torso_back(bm, regions, waist):
    """How far back (+y) the torso reaches between the waist and the shoulders."""
    ys = [v.co.y for v in bm.verts if regions[v.index] == TOP and v.co.z > waist and abs(v.co.x) < 0.15]
    return max(ys) if ys else 0.12


def _fin(bm, x, toe_y, foot):
    """A diving fin: a flat blade running forward from the foot pocket, tapering to a wide tip."""
    rows = []
    n = 6
    for k in range(n + 1):
        t = k / n
        y = toe_y + foot * 0.25 - t * 0.5
        w = 0.05 + 0.06 * t
        z = 0.012 + 0.012 * t
        rows.append([bm.verts.new((x + sx * w, y, z)) for sx in (-1, 1)] + [bm.verts.new((x + sx * w, y, z + 0.012)) for sx in (1, -1)])
    for r0, r1 in zip(rows, rows[1:]):
        for i in range(4):
            f = bm.faces.new((r0[i], r0[(i + 1) % 4], r1[(i + 1) % 4], r1[i]))
            f.material_index = SHOES
    for r, order in ((rows[0], (0, 3, 2, 1)), (rows[-1], (0, 1, 2, 3))):
        f = bm.faces.new([r[i] for i in order])
        f.material_index = SHOES


def _dive_gear(bm, back, hc, hr, waist, j):
    """An air tank on the back with its valve, and a mask over the eyes."""
    top = j["neck"].z - 0.04
    bottom = waist - 0.08
    ty = back + 0.095
    _ellipsoid(bm, (0, ty, (top + bottom) / 2), (0.09, 0.09, (top - bottom) / 2 + 0.03), TANK, segs=28, rings=14)
    tank = bmesh.new()
    bmesh.ops.create_cone(tank, cap_ends=True, segments=28, radius1=0.09, radius2=0.09, depth=(top - bottom) * 0.8, matrix=Matrix.Translation((0, ty, (top + bottom) / 2)))
    _append(bm, tank, TANK)
    _ellipsoid(bm, (0, ty, top + 0.045), (0.022, 0.022, 0.035), RUBBER, segs=12, rings=8)
    # A harness plate between the tank and the back.
    _ellipsoid(bm, (0, back + 0.01, (top + bottom) / 2), (0.14, 0.02, (top - bottom) / 2), RUBBER, segs=16, rings=8)
    # The mask: a rubber skirt and a glass front over the eyes.
    my = hc.y - hr.y * 0.92
    mz = hc.z + hr.z * 0.06
    _ellipsoid(bm, (hc.x, my + 0.005, mz), (hr.x * 0.78, hr.y * 0.16, hr.z * 0.34), RUBBER, segs=24, rings=12)
    _ellipsoid(bm, (hc.x, my - 0.012, mz), (hr.x * 0.66, hr.y * 0.08, hr.z * 0.27), GLASS, segs=24, rings=12)
    # The regulator's mouthpiece.
    _ellipsoid(bm, (hc.x, hc.y - hr.y * 1.0, hc.z - hr.z * 0.45), (0.03, 0.03, 0.025), RUBBER, segs=12, rings=8)
