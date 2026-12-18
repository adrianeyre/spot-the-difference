"""Builds a level's 3D scene in Blender from its scene description (ADR-0015).

Both scenes are built side by side, in two collections: "original" (the description's
`objects`) and "altered" (its `altered` list). Objects that are the same in both share their
mesh and their materials, so the two scenes can only differ where a difference says so. Every
object's pass index is its id + 1, so the object-ID pass tells the measurement which pixels
show which object; detail parts have ids of their own (PART_INDEX_BASE + …).
"""

import math
import os
import zlib

import bpy

import farm
import materials as M
import people
import procedural as P
import underwater as U

PROPS = {**P.PROPS, **farm.PROPS, **U.PROPS}

PART_INDEX_BASE = 10000
PART_ORDER = [
    "parasol", "umbrella", "hat", "glasses", "bag", "scarf", "cup", "bird", "book", "ball",
    "fish", "starfish", "torch",
]
PART_COLOURS = {
    "parasol": ("#e9e2d0", "#d8d2c4"),
    "umbrella": ("#1f2a44", "#2a2a2a"),
    "hat": ("#c9b48a", "#3a2a1e"),
    "glasses": ("#101418", "#1a1a1a"),
    "bag": ("#6b3a26", "#2b2219"),
    "scarf": ("#b23a3a", "#b23a3a"),
    "cup": ("#f2efe8", "#f2efe8"),
    "bird": ("#6e6a64", "#d6a23a"),
    "book": ("#2b4f8a", "#2b4f8a"),
    "ball": ("#f2f0ea", "#f2f0ea"),
    "fish": ("#e3c13a", "#1f2a44"),
    "starfish": ("#e07a1f", "#e07a1f"),
    "torch": ("#1c1d20", "#f4f1e6"),
}


def part_index(object_id, part):
    return PART_INDEX_BASE + object_id * 16 + PART_ORDER.index(part)


class Builder:
    def __init__(self, desc, stores, manifest):
        self.desc = desc
        self.stores = stores
        self.assets = {a["id"]: a for a in manifest["assets"]}
        self.templates = {}
        self.material_cache = {}
        self.person_cache = {}
        self.lamps = {"original": [], "altered": []}
        # Lamps a light difference switches on or off (see make_lamp_light).
        self.toggled_lamps = {
            d["objectId"] for d in desc["differences"] if d["change"]["op"] == "light"
        }

    # -- assets -------------------------------------------------------------------------------

    def asset_file(self, asset_id):
        entry = self.assets.get(asset_id)
        if entry is None:
            raise SystemExit(f"asset {asset_id} has no manifest entry (ADR-0016)")
        path = os.path.join(self.stores[entry["store"]], entry["path"])
        if not os.path.exists(path):
            hint = (
                " (a private asset: it needs the private asset store, see ADR-0016)"
                if entry["store"] == "private"
                else " (run pnpm render:assets)"
            )
            raise SystemExit(f"asset {asset_id}: {path} is missing{hint}")
        return path

    def template(self, asset_id, variant):
        key = (asset_id, variant)
        if key not in self.templates and asset_id in PROPS:
            self.templates[key] = PROPS[asset_id](variant)
        if key not in self.templates:
            path = self.asset_file(asset_id)
            with bpy.data.libraries.load(path, link=False) as (src, dst):
                dst.objects = sorted(
                    (n for n in src.objects if n.startswith("asset.")), key=lambda n: int(n[6:])
                )
            # Appended names may gain a suffix; keep the file's order (asset.0, asset.1, …).
            for i, obj in enumerate(dst.objects):
                self.templates[(asset_id, i)] = obj
        return self.templates.get(key) or self.templates[(asset_id, 0)]

    # -- materials ------------------------------------------------------------------------------

    def styled(self, asset_id, base, o, lit):
        color = o.get("color")
        preset = o.get("material")
        pattern = o.get("pattern")
        tint = M.should_tint(asset_id, base.name)
        glow = lit and any(k in base.name.lower() for k in M.LAMP_GLOW)
        if not tint and not glow:
            return base
        key = (base.name, color if tint else None, preset if tint else None, pattern if tint else None, glow)
        if key not in self.material_cache:
            m = base
            if tint and (color or preset or (pattern and pattern != "plain")):
                m = M.restyle(base, asset_id, color, preset, pattern)
            if glow:
                m = M.glow(m, 60 if self.desc["environment"]["dusk"] else 25)
            self.material_cache[key] = m
        return self.material_cache[key]

    # -- objects ----------------------------------------------------------------------------------

    def make(self, o, collection, state):
        kind = self.desc["kinds"][o["kind"]]
        if o["asset"] == "proc:person":
            obj, anchors = self.make_person(o)
            norm = 1.0
            obj.scale = (1, 1, 1)
        elif o["asset"] == "proc:puddle":
            obj = P.puddle(f"puddle-{o['id']}", o["radius"], o["id"])
            anchors, norm = {}, 1.0
        elif o["asset"] == "proc:blanket":
            key = ("blanket", o.get("color"), o.get("material"), o.get("pattern"))
            if key not in self.material_cache:
                base = P.blanket_material(o.get("color", "#b83a2e"))
                self.material_cache[key] = M.restyle(
                    base, "proc:blanket", o.get("color"), o.get("material"), o.get("pattern")
                )
            obj = P.blanket(f"blanket-{o['id']}", 1.0 * o["scale"], self.material_cache[key])
            anchors, norm = {}, 1.0
        else:
            tpl = self.template(o["asset"], o.get("variant", 0))
            obj = tpl.copy()
            natural = tpl["dimensions"][2] if "dimensions" in tpl else tpl.dimensions.z
            norm = kind["height"] / max(natural, 1e-4)
            obj.scale = (norm * o["scale"],) * 3
            lit = bool(o.get("lit"))
            for slot in obj.material_slots:
                if slot.material is None:
                    continue
                styled = self.styled(o["asset"], slot.material, o, lit)
                if styled is not slot.material:
                    slot.link = "OBJECT"
                    slot.material = styled
            anchors = {}
        obj.name = f"{state}-{o['id']}"
        obj.location = (o["x"], o["y"], 0)
        obj.rotation_euler = (0, 0, math.radians(o["rotation"]))
        obj.pass_index = o["id"] + 1
        # The backdrop buildings don't shade the square: every object there keeps its own shadow
        # (shadow differences) and the scene stays evenly lit.
        if o.get("noShadow") or o["asset"] in ("proc:building", "proc:barn", "proc:silo"):
            obj.visible_shadow = False
        if o.get("noReflection"):
            obj.visible_glossy = False
        collection.objects.link(obj)
        made = [obj]
        for part in o.get("parts", []):
            made.append(self.make_part(o, obj, part, kind, anchors, norm, collection, state))
        if o.get("lit") or o["id"] in self.toggled_lamps:
            self.make_lamp_light(o, obj, collection, state, on=bool(o.get("lit")))
        return made

    def make_person(self, o):
        p = o["person"]
        top_key = ("top", o.get("color"), o.get("material"), o.get("pattern"))
        if top_key not in self.material_cache:
            # A diver's wetsuit is neoprene; everyone else's top is woven cotton.
            if p.get("wetsuit"):
                base = M.neoprene(f"top-{o['id']}", o.get("color", "#16181b"))
            else:
                base = M.cloth(f"top-{o['id']}", o.get("color", "#1f2a44"), "cotton")
            self.material_cache[top_key] = M.restyle(
                base, "proc:person", o.get("color"), o.get("material"), o.get("pattern")
            )
        key = (repr(sorted(p.items())), top_key)
        if key not in self.person_cache:
            # Seeded by the person alone, not their top: a colour, material or pattern difference
            # on a person changes only their top, never their hair, sleeves or shoes (V6).
            seed = zlib.crc32(repr(key[0]).encode())
            self.person_cache[key] = people.person(
                f"person-{o['id']}", p, self.material_cache[top_key], seed,
                self.asset_file("bs:human-base-meshes"),
                summer=self.desc.get("theme") == "beach",
            )
        tpl, anchors = self.person_cache[key]
        return tpl.copy(), anchors

    def make_part(self, o, host, part, kind, anchors, norm, collection, state):
        colors = PART_COLOURS[part]
        hint = None
        if o["asset"] == "proc:person":
            hint = anchors["neck_r"] if part == "scarf" else anchors["head_r"]
            at = anchors[part]
        else:
            at = (kind.get("parts") or {}).get(part, (0, 0, kind["height"]))
            at = tuple(v * o["scale"] for v in at)
        obj = P.part(f"{state}-{o['id']}-{part}", part, colors, hint)
        # Parts sit in the host's frame (they turn with it) at real size.
        s = host.scale.x
        obj.parent = host
        obj.location = (at[0] / s, at[1] / s, at[2] / s)
        obj.scale = (1 / s, 1 / s, 1 / s)
        if part == "glasses":
            obj.rotation_euler = (0, 0, 0)
        obj.pass_index = part_index(o["id"], part)
        collection.objects.link(obj)
        return obj

    def make_lamp_light(self, o, host, collection, state, on=True):
        """A lit lamp's light. A lamp a light difference switches off keeps its light in the
        unlit scene too, reaching nothing: Cycles then samples the same lights in both scenes,
        so the render noise in every other lamp's pool is the same in both images (V6)."""
        dusk = self.desc["environment"]["dusk"]
        data = bpy.data.lights.new(f"{state}-{o['id']}-light", "POINT")
        data.energy = 1500 if dusk else 150
        data.color = (1.0, 0.82, 0.6)
        data.shadow_soft_size = 0.15
        light = bpy.data.objects.new(data.name, data)
        light.location = (o["x"], o["y"], o["height"] * 0.9)
        if not on:
            for ray in ("camera", "diffuse", "glossy", "transmission", "volume_scatter"):
                setattr(light, f"visible_{ray}", False)
        collection.objects.link(light)

    # -- world ---------------------------------------------------------------------------------

    def build_world(self):
        env = self.desc["environment"]
        if env.get("water"):
            # Underwater: light down through the water, haze, caustics and particles (AD4).
            U.build_water(self.desc)
            return self.build_ground(env)
        world = bpy.data.worlds.new("sky")
        world.use_nodes = True
        nt = world.node_tree
        bg = nt.nodes["Background"]
        tex = nt.nodes.new("ShaderNodeTexEnvironment")
        tex.image = bpy.data.images.load(self.asset_file(env["sky"]))
        coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Rotation"].default_value = (0, 0, math.radians(env["skyRotation"]))
        nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bg.inputs["Color"])
        # At dusk the sky is dim, so lit lamps light their surroundings (light differences).
        bg.inputs["Strength"].default_value = 0.2 if env["dusk"] else 1.0
        bpy.context.scene.world = world
        ground = self.build_ground(env)
        if env.get("sea"):
            self.build_sea(env["sea"])
        return ground

    def build_ground(self, env):
        ground_folder = self.asset_file(env["ground"])
        bpy.ops.mesh.primitive_plane_add(size=2000, location=(0, 0, 0))
        ground = bpy.context.active_object
        ground.name = "ground"
        ground.data.materials.append(M.textured_ground(
                "ground", ground_folder, tile=2.5, tint=M.GROUND_TINT.get(env["ground"])
            ))
        ground.pass_index = 0
        if env["path"] and env["pathWidth"] > 0:
            bpy.ops.mesh.primitive_plane_add(size=1, location=(0, env["pathOffset"], 0.003))
            path = bpy.context.active_object
            path.name = "path"
            path.scale = (300, env["pathWidth"], 1)
            path.rotation_euler = (0, 0, math.radians(env["pathAngle"]))
            path.data.materials.append(
                M.textured_ground("path", self.asset_file(env["path"]), tile=1.5, variation=False)
            )
            path.pass_index = 0
        return ground

    def build_sea(self, sea):
        """The sea beyond the shoreline (y = shore): damp sand, a line of surf, open water."""
        shore = sea["shore"]
        for name, y, depth, z, mat in (
            ("damp-sand", shore - 3, 6, 0.002, M.textured_ground("damp-sand", self.asset_file(sea["sand"]), tile=2.5)),
            ("surf", shore - 0.4, 2.2, 0.008, M.surf("surf")),
            ("sea", shore + 1000, 2000, 0.012, M.sea("sea")),
        ):
            bpy.ops.mesh.primitive_plane_add(size=1, location=(0, y, z))
            plane = bpy.context.active_object
            plane.name = name
            plane.scale = (3000, depth, 1)
            plane.data.materials.append(mat)
            plane.pass_index = 0

    # -- cameras -------------------------------------------------------------------------------

    def camera(self, name, spec):
        data = bpy.data.cameras.new(name)
        data.sensor_fit = "HORIZONTAL"
        data.angle = math.radians(spec["fov"])
        data.clip_start = 0.05
        data.clip_end = 3000
        cam = bpy.data.objects.new(name, data)
        cam.location = spec["position"]
        cam.rotation_euler = (math.radians(90 - spec["pitch"]), 0, math.radians(spec["yaw"]))
        bpy.context.scene.collection.objects.link(cam)
        return cam

    def build(self):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        scene = bpy.context.scene
        self.build_world()
        self.collections = {}
        self.objects = {"original": {}, "altered": {}}
        for state, key in (("original", "objects"), ("altered", "altered")):
            col = bpy.data.collections.new(state)
            scene.collection.children.link(col)
            self.collections[state] = col
            for o in self.desc[key]:
                made = self.make(o, col, state)
                self.objects[state][o["id"]] = made
        views = self.desc["views"]
        self.cameras = {
            "original": self.camera("cam-original", views["original"]),
            "altered": self.camera("cam-altered", views["altered"]),
        }
        return self

    def show(self, state):
        for name, col in self.collections.items():
            col.hide_render = name != state
