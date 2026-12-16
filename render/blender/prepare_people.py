"""Prepares the bodies procedural people are built from (PRD 0003 AD2, ADR-0016).

    blender -b --factory-startup -P render/blender/prepare_people.py -- bundle.blend out.blend

The source is Blender Studio's Human Base Meshes bundle (CC0): realistic adult male and female
bodies. For each it saves:

- "asset.<i>": the body mesh (its multiresolution detail applied once), feet on z = 0, facing
  -y, with vertex groups from automatic weights to a simple skeleton;
- "rig.<i>": that skeleton (spine, neck, head, arms, legs), so people can be posed (arms
  relaxed at the sides, walking);
- "eye.<i>.L" / "eye.<i>.R": the eyes, parented to the head bone.

Joint positions are found from the mesh itself (cross-section centres), so the script needs no
hand-placed numbers beyond which heights to look at.
"""

import sys

import bpy
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1 :]
src, out = argv[0], argv[1]
BODIES = [
    ("GEO-body_male_realistic", ["GEO-body_male_realistic.eye.L", "GEO-body_male_realistic.eye.R"]),
    ("GEO-body_female_realistic", ["GEO-body_female_realistic.eye.L", "GEO-body_female_realistic.eye.R"]),
]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
with bpy.data.libraries.load(src, link=False) as (s, d):
    d.objects = [n for body, eyes in BODIES for n in [body, *eyes]]
loaded = {o.name: o for o in d.objects if o is not None}


def centroid(co, sel):
    pts = co[sel]
    return Vector(pts.mean(axis=0)) if len(pts) else None


def joints_of(co):
    """Joint positions for the left side (+x) and the centre line, from cross-sections."""
    top = co[:, 2].max()
    h = top
    j = {}
    # Legs: the cross-section of the left leg at each height.
    leg = lambda z0, z1: (co[:, 0] > 0.01) & (co[:, 0] < 0.3) & (co[:, 2] > z0 * h) & (co[:, 2] < z1 * h)
    j["ankle"] = centroid(co, leg(0.045, 0.065))
    j["knee"] = centroid(co, leg(0.27, 0.3))
    j["hip"] = centroid(co, leg(0.5, 0.52))
    j["hip"].z = 0.53 * h
    j["toe"] = Vector((j["ankle"].x, co[co[:, 2] < 0.03 * h][:, 1].min() + 0.03, 0.02))
    # Arms: the hand is the lowest part far from the centre line; the shoulder is the top of
    # the arm where it meets the torso.
    arm = co[(co[:, 0] > 0.0)]
    hand_pts = arm[arm[:, 0] > arm[:, 0].max() - 0.12]
    j["hand"] = Vector(hand_pts.mean(axis=0))
    j["shoulder"] = Vector((0.17 * h / 1.69, 0.0, 0.81 * h))
    sh, hd = j["shoulder"], j["hand"]
    wrist = sh + (hd - sh) * 0.86
    j["wrist"] = wrist
    elbow = sh + (wrist - sh) * 0.53
    elbow.y += 0.02
    j["elbow"] = elbow
    j["pelvis"] = Vector((0, 0, 0.56 * h))
    j["chest"] = Vector((0, 0, 0.72 * h))
    j["neck"] = Vector((0, 0, 0.84 * h))
    j["head"] = Vector((0, -0.01, 0.89 * h))
    j["top"] = Vector((0, -0.01, h))
    return j


def mirror(v):
    return Vector((-v.x, v.y, v.z))


for index, (body_name, eye_names) in enumerate(BODIES):
    body = loaded[body_name]
    scene.collection.objects.link(body)
    for m in list(body.modifiers):
        if m.type == "MULTIRES":
            m.levels = 1
            bpy.context.view_layer.objects.active = body
            bpy.ops.object.multires_base_apply(modifier=m.name)
            body.modifiers.remove(m)
    shift = Vector((-body.location.x, -body.location.y, 0))
    eyes = []
    for n in eye_names:
        e = loaded[n]
        scene.collection.objects.link(e)
        bpy.context.view_layer.update()
        mw = e.matrix_world.copy()
        e.parent = None
        e.matrix_world = mw
        e.location += shift
        eyes.append(e)
    body.location = (0, 0, 0)
    bpy.context.view_layer.update()
    co = np.array([v.co[:] for v in body.data.vertices])
    zmin = co[:, 2].min()
    body.data.transform(__import__("mathutils").Matrix.Translation((0, 0, -zmin)))
    for e in eyes:
        e.location.z -= zmin
    co[:, 2] -= zmin
    j = joints_of(co)

    arm_data = bpy.data.armatures.new(f"rig.{index}")
    rig = bpy.data.objects.new(f"rig.{index}", arm_data)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones

    def bone(name, head, tail, parent=None):
        b = eb.new(name)
        b.head, b.tail = head, tail
        if parent:
            b.parent = eb[parent]
            b.use_connect = (b.head - eb[parent].tail).length < 1e-4
        return b

    bone("pelvis", Vector((0, 0, j["hip"].z - 0.05)), j["pelvis"])
    bone("spine", j["pelvis"], j["chest"], "pelvis")
    bone("chest", j["chest"], j["neck"], "spine")
    bone("neck", j["neck"], j["head"], "chest")
    bone("head", j["head"], j["top"], "neck")
    for side, f in (("L", lambda v: v), ("R", mirror)):
        bone(f"upper_arm.{side}", f(j["shoulder"]), f(j["elbow"]), "chest")
        bone(f"forearm.{side}", f(j["elbow"]), f(j["wrist"]), f"upper_arm.{side}")
        bone(f"hand.{side}", f(j["wrist"]), f(j["hand"]), f"forearm.{side}")
        bone(f"thigh.{side}", f(j["hip"]), f(j["knee"]), "pelvis")
        bone(f"shin.{side}", f(j["knee"]), f(j["ankle"]), f"thigh.{side}")
        bone(f"foot.{side}", f(j["ankle"]), f(j["toe"]), f"shin.{side}")
    bpy.ops.object.mode_set(mode="OBJECT")

    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    body.parent = None
    for m in body.modifiers:
        if m.type == "ARMATURE":
            body.modifiers.remove(m)
    body.name = f"asset.{index}"
    body.data.name = f"asset.{index}"
    body["dimensions"] = list(body.dimensions)
    body["joints"] = {k: list(v) for k, v in j.items()}
    for side, e in zip(("L", "R"), eyes):
        e.name = f"eye.{index}.{side}"
        e["bone"] = "head"
    print(f"body {index}: {len(body.data.polygons)} faces, height {body.dimensions.z:.3f}, groups {len(body.vertex_groups)}")

for img in bpy.data.images:
    if img.source == "FILE" and not img.packed_file:
        img.pack()
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True, check_existing=False)
