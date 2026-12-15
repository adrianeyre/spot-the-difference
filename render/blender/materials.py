"""Materials: tinting textured CC0 models, finish presets, patterns and the ground (ADR-0015).

Every look a difference can change (colour, finish, pattern, a lit lamp) is built here from the
scene description, so the Original and Altered scenes differ only where a difference says so.
"""

import bpy

# Which of an asset's materials a colour applies to (substring match); default: all except
# glass, bulbs and props. Trees only tint their leaves.
TINT_ONLY = {
    "ph:island_tree_02": ("leaves",),
    "ph:tree_small_02": ("leaves",),
    "ph:CoffeeCart_01": ("cart",),
    "ph:wooden_picnic_table": ("table",),
}
NEVER_TINT = ("glass", "bulb", "mugs", "props", "trunk", "branches", "base")
LAMP_GLOW = ("glass", "bulb")

# Finishes (material differences). colour None = use the object's own colour.
PRESETS = {
    "wood": {"color": "#8a5e3c", "metallic": 0.0, "roughness": 0.7, "texture": 1.0},
    "painted-wood": {"color": None, "metallic": 0.0, "roughness": 0.55, "texture": 0.6},
    "painted-metal": {"color": None, "metallic": 0.55, "roughness": 0.32, "texture": 0.25},
    "brushed-metal": {"color": "#b9bcc0", "metallic": 1.0, "roughness": 0.28, "texture": 0.2},
    "stone": {"color": "#a8a29a", "metallic": 0.0, "roughness": 0.92, "texture": 0.9},
    "bronze": {"color": "#6b4f2c", "metallic": 1.0, "roughness": 0.38, "texture": 0.5},
    "plastic": {"color": None, "metallic": 0.0, "roughness": 0.22, "texture": 0.1},
    "fabric": {"color": None, "metallic": 0.0, "roughness": 0.95, "texture": 0.4, "sheen": 0.6},
    "leather": {"color": None, "metallic": 0.0, "roughness": 0.4, "texture": 0.3, "coat": 0.3},
}


def hex_rgba(h):
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, 1.0)


def principled(mat):
    for n in mat.node_tree.nodes:
        if n.bl_idname == "ShaderNodeBsdfPrincipled":
            return n
    return None


def should_tint(asset, name):
    name = name.lower()
    only = TINT_ONLY.get(asset)
    if only:
        return any(k in name for k in only)
    return not any(k in name for k in NEVER_TINT)


def _base_source(mat, bsdf):
    """The socket feeding Base Color (a texture), or None if it is a plain colour."""
    links = [l for l in mat.node_tree.links if l.to_socket == bsdf.inputs["Base Color"]]
    return links[0].from_socket if links else None


def restyle(mat, asset, color=None, preset=None, pattern=None, accent="#f2f0ea"):
    """Returns a copy of `mat` tinted to `color`, with a finish preset and a pattern."""
    out = mat.copy()
    nt = out.node_tree
    bsdf = principled(out)
    if bsdf is None:
        return out
    src = _base_source(out, bsdf)
    spec = PRESETS.get(preset or "", None)
    target = (spec and spec["color"]) or color
    if target:
        tint = nt.nodes.new("ShaderNodeRGB")
        tint.outputs[0].default_value = hex_rgba(target)
        tinted = tint.outputs[0]
        if src is not None:
            # Keep the texture's detail: tint × (its brightness, recentred), blended by preset.
            bw = nt.nodes.new("ShaderNodeRGBToBW")
            nt.links.new(src, bw.inputs[0])
            gain = nt.nodes.new("ShaderNodeMath")
            gain.operation = "MULTIPLY_ADD"
            gain.inputs[1].default_value = 1.6
            gain.inputs[2].default_value = 0.35
            nt.links.new(bw.outputs[0], gain.inputs[0])
            mul = nt.nodes.new("ShaderNodeMix")
            mul.data_type = "RGBA"
            mul.blend_type = "MULTIPLY"
            mul.inputs[0].default_value = 1.0
            nt.links.new(tint.outputs[0], mul.inputs[6])
            nt.links.new(gain.outputs[0], mul.inputs[7])
            detail = spec["texture"] if spec else 0.5
            # Less texture detail = mostly the flat tint.
            flat = nt.nodes.new("ShaderNodeMix")
            flat.data_type = "RGBA"
            flat.inputs[0].default_value = detail
            nt.links.new(tint.outputs[0], flat.inputs[6])
            nt.links.new(mul.outputs[2], flat.inputs[7])
            tinted = flat.outputs[2]
        if pattern and pattern != "plain":
            tinted = _pattern(nt, tinted, pattern, accent)
        nt.links.new(tinted, bsdf.inputs["Base Color"])
    if spec:
        _unlink(nt, bsdf.inputs["Metallic"])
        _unlink(nt, bsdf.inputs["Roughness"])
        bsdf.inputs["Metallic"].default_value = spec["metallic"]
        bsdf.inputs["Roughness"].default_value = spec["roughness"]
        if spec.get("sheen"):
            bsdf.inputs["Sheen Weight"].default_value = spec["sheen"]
        if spec.get("coat"):
            bsdf.inputs["Coat Weight"].default_value = spec["coat"]
    return out


def _unlink(nt, socket):
    for l in list(nt.links):
        if l.to_socket == socket:
            nt.links.remove(l)


def _pattern(nt, base_socket, pattern, accent):
    """Mixes an accent colour over `base_socket` in stripes, checks or spots (object space)."""
    coord = nt.nodes.new("ShaderNodeTexCoord")
    if pattern == "stripes":
        tex = nt.nodes.new("ShaderNodeTexWave")
        tex.wave_type = "BANDS"
        tex.bands_direction = "Z"
        tex.inputs["Scale"].default_value = 2.2
        tex.inputs["Distortion"].default_value = 0
        nt.links.new(coord.outputs["Object"], tex.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeMath")
        ramp.operation = "GREATER_THAN"
        ramp.inputs[1].default_value = 0.5
        nt.links.new(tex.outputs["Fac"], ramp.inputs[0])
        mask = ramp.outputs[0]
    elif pattern == "checks":
        tex = nt.nodes.new("ShaderNodeTexChecker")
        tex.inputs["Scale"].default_value = 6
        nt.links.new(coord.outputs["Object"], tex.inputs["Vector"])
        mask = tex.outputs["Fac"]
    else:  # spots
        tex = nt.nodes.new("ShaderNodeTexVoronoi")
        tex.feature = "DISTANCE_TO_EDGE"
        tex.inputs["Scale"].default_value = 9
        nt.links.new(coord.outputs["Object"], tex.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeMath")
        ramp.operation = "GREATER_THAN"
        ramp.inputs[1].default_value = 0.22
        nt.links.new(tex.outputs["Distance"], ramp.inputs[0])
        mask = ramp.outputs[0]
    acc = nt.nodes.new("ShaderNodeRGB")
    acc.outputs[0].default_value = hex_rgba(accent)
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    nt.links.new(mask, mix.inputs[0])
    nt.links.new(base_socket, mix.inputs[6])
    nt.links.new(acc.outputs[0], mix.inputs[7])
    return mix.outputs[2]


def simple(name, color, roughness=0.6, metallic=0.0, sheen=0.0, subsurface=0.0, emission=0.0):
    """A plain physically based material (procedural people and parts)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = principled(mat)
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if sheen:
        bsdf.inputs["Sheen Weight"].default_value = sheen
    if subsurface:
        bsdf.inputs["Subsurface Weight"].default_value = subsurface
        bsdf.inputs["Subsurface Radius"].default_value = (0.9, 0.35, 0.2)
        bsdf.inputs["Subsurface Scale"].default_value = 0.01
    if emission:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(color)
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def glow(mat, strength):
    """A lit lamp's glass and bulb glow warm."""
    out = mat.copy()
    bsdf = principled(out)
    if bsdf is not None:
        bsdf.inputs["Emission Color"].default_value = hex_rgba("#ffd9a0")
        bsdf.inputs["Emission Strength"].default_value = strength
    return out


# Ground textures recoloured for their theme (asset id → hex): Poly Haven's leafy grass is
# a dry, leaf-strewn ground; a park lawn is green.
GROUND_TINT = {"ph:leafy_grass": "#5a8a3c"}


def textured_ground(name, folder, tile=2.5, variation=True, tint=None):
    """
    A PBR ground material from a texture folder (diff/nor/rough), tiled every `tile` metres.
    `tint` (hex) recolours the texture while keeping its detail: a mown park lawn from a
    texture of leafy, patchy grass.
    """
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = principled(mat)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / tile, 1 / tile, 1 / tile)
    nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])

    def image(file, non_color):
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = bpy.data.images.load(f"{folder}/{file}", check_existing=True)
        if non_color:
            node.image.colorspace_settings.name = "Non-Color"
        node.interpolation = "Cubic"
        nt.links.new(mapping.outputs["Vector"], node.inputs["Vector"])
        return node

    diff = image("diff.jpg", False)
    rough = image("rough.jpg", True)
    nor = image("nor.jpg", True)
    color = diff.outputs["Color"]
    if variation:
        # Large, soft patches of lighter and darker ground break up the tiling.
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 0.08
        noise.inputs["Detail"].default_value = 3
        nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
        shade = nt.nodes.new("ShaderNodeMath")
        shade.operation = "MULTIPLY_ADD"
        shade.inputs[1].default_value = 0.5
        shade.inputs[2].default_value = 0.75
        nt.links.new(noise.outputs["Fac"], shade.inputs[0])
        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs[0].default_value = 1
        nt.links.new(diff.outputs["Color"], mul.inputs[6])
        nt.links.new(shade.outputs[0], mul.inputs[7])
        color = mul.outputs[2]
    if tint:
        bw = nt.nodes.new("ShaderNodeRGBToBW")
        nt.links.new(diff.outputs["Color"], bw.inputs["Color"])
        tinted = nt.nodes.new("ShaderNodeMix")
        tinted.data_type = "RGBA"
        tinted.blend_type = "MULTIPLY"
        tinted.inputs[0].default_value = 1
        nt.links.new(bw.outputs["Val"], tinted.inputs[6])
        r, g, b, _ = hex_rgba(tint)
        tinted.inputs[7].default_value = (r * 3.2, g * 3.2, b * 3.2, 1)
        blend = nt.nodes.new("ShaderNodeMix")
        blend.data_type = "RGBA"
        blend.inputs[0].default_value = 0.8
        nt.links.new(color, blend.inputs[6])
        nt.links.new(tinted.outputs[2], blend.inputs[7])
        color = blend.outputs[2]
    nt.links.new(color, bsdf.inputs["Base Color"])
    nt.links.new(rough.outputs["Color"], bsdf.inputs["Roughness"])
    nmap = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(nor.outputs["Color"], nmap.inputs["Color"])
    nt.links.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def water(name):
    """A shallow puddle: dark, glassy and reflective."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = principled(mat)
    bsdf.inputs["Base Color"].default_value = hex_rgba("#1d1a16")
    bsdf.inputs["Roughness"].default_value = 0.03
    bsdf.inputs["Specular IOR Level"].default_value = 1.0
    bsdf.inputs["IOR"].default_value = 1.33
    return mat
