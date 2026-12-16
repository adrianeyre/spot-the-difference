"""Prepares one downloaded glTF model as a render-ready .blend (ADR-0016).

    blender -b --factory-startup -P render/blender/prepare_asset.py -- in.gltf out.blend [keep] [join]

Imports the model and turns each top-level node into one variant object, named "asset.0",
"asset.1", … in name order (Poly Haven often ships several variants of a plant or rock side by
side). Each variant's meshes are joined, optionally decimated to `keep` (the fraction of faces
kept, 1 = untouched), get all transforms applied and the origin at the centre of their base (so
z = 0 is the ground). Textures are packed and the file saved compressed. The renderer appends
the variant objects from it.
"""

import sys

import bpy
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1 :]
src, out = argv[0], argv[1]
keep = float(argv[2]) if len(argv) > 2 else 1.0
# "join": the top-level nodes are parts of one object (a cart, its mugs and its parasol), not
# variants of it.
join = len(argv) > 3 and argv[3] == "join"

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)


def top(o):
    while o.parent:
        o = o.parent
    return o


groups = {}
for o in bpy.context.scene.objects:
    if o.type == "MESH":
        groups.setdefault(top(o).name, []).append(o)
if not groups:
    raise SystemExit(f"{src}: no meshes")
if join:
    groups = {min(groups): [o for meshes in groups.values() for o in meshes]}

# Bake every parent transform into the meshes, then drop empties and parents.
for meshes in groups.values():
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
for o in list(bpy.context.scene.objects):
    if o.type != "MESH":
        bpy.data.objects.remove(o, do_unlink=True)

for index, name in enumerate(sorted(groups)):
    meshes = groups[name]
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = f"asset.{index}"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if keep < 1:
        if obj.data.shape_keys:
            obj.shape_key_clear()
        mod = obj.modifiers.new("decimate", "DECIMATE")
        mod.ratio = keep
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    # Origin at the centre of the base.
    co = [v.co for v in obj.data.vertices]
    mn = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co)))
    mx = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    base = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    obj.data.transform(Matrix.Translation(-base))
    obj.location = (0, 0, 0)
    obj["dimensions"] = [mx.x - mn.x, mx.y - mn.y, mx.z - mn.z]
    obj["source_node"] = name
    print(
        f"variant {index} ({name}): {len(obj.data.polygons)} faces, "
        f"size {[round(v, 3) for v in obj['dimensions']]}"
    )

for img in bpy.data.images:
    if img.source == "FILE" and not img.packed_file:
        img.pack()

bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.wm.save_as_mainfile(filepath=out, compress=True, check_existing=False)
