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
    # The cart's body only: "cart" alone would also match its coffee machine and mugs
    # (CoffeeCart_01_props, CoffeeCart_01_mugs), tinting the whole thing.
    "ph:CoffeeCart_01": ("_cart",),
    "ph:wooden_picnic_table": ("table",),
    "ph:standing_chalkboard_01": ("frame",),
    "ph:potted_plant_01": ("pot",),
    "ph:potted_plant_02": ("pot",),
    "ph:island_tree_01": ("leaves",),
    "ph:island_tree_03": ("leaves",),
    "proc:parasol": ("canopy",),
    "proc:deckchair": ("sling",),
    "proc:surfboard": ("board",),
    "proc:beachball": ("ball",),
    "proc:building": ("wall",),
    "proc:brain-coral": ("coral",),
    "proc:branch-coral": ("coral",),
    "proc:sea-fan": ("coral",),
    "proc:tube-sponge": ("sponge",),
    "proc:anemone": ("tentacle",),
    "proc:giant-clam": ("mantle",),
    "proc:starfish": ("starfish",),
    "proc:fish": ("body",),
    "proc:kelp": ("blade",),
    "proc:sea-grass": ("blade",),
    "proc:anchor": ("iron",),
    "proc:diving-helmet": ("brass",),
    "proc:beacon": ("housing",),
    "proc:cow": ("coat",),
    "proc:sheep": ("coat",),
    "proc:pig": ("coat",),
    "proc:chicken": ("coat",),
    "proc:bale": ("hay", "wrap"),
    "proc:tractor": ("paint",),
    "proc:wheelbarrow": ("tray",),
    "proc:trough": ("tank",),
    "proc:churn": ("churn",),
    "proc:fence": ("fence",),
    "proc:pumpkin": ("skin",),
    "proc:barn": ("wall",),
    "proc:silo": ("silo-steel",),
    "ph:compost_bags": ("compost",),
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
            tinted = _pattern(nt, tinted, pattern, _contrast(accent, target), asset)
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


def _luminance(h):
    r, g, b, _ = hex_rgba(h)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _contrast(accent, base):
    """The accent, or a dark one when the base is as light as it (a cream top's stripes)."""
    if base and abs(_luminance(accent) - _luminance(base)) < 0.25:
        return "#1f2a44" if _luminance(base) > 0.18 else "#f2f0ea"
    return accent


# How stripes lie on an asset (direction, bands per object unit). They run up upright things;
# a flat blanket has no height, so its stripes run across it. On clothing (people are built in
# metres) they are fine enough that a top shows several.
STRIPES = {"proc:blanket": ("X", 2.6), "proc:person": ("Z", 9.0)}


def _pattern(nt, base_socket, pattern, accent, asset=None):
    """Mixes an accent colour over `base_socket` in stripes, checks or spots (object space)."""
    coord = nt.nodes.new("ShaderNodeTexCoord")
    if pattern == "stripes":
        direction, scale = STRIPES.get(asset, ("Z", 2.2))
        tex = nt.nodes.new("ShaderNodeTexWave")
        tex.wave_type = "BANDS"
        tex.bands_direction = direction
        tex.inputs["Scale"].default_value = scale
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


def simple(name, color, roughness=0.6, metallic=0.0, sheen=0.0, subsurface=0.0, emission=0.0, coat=0.0):
    """A plain physically based material (procedural people and parts)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = principled(mat)
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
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


# Woven and knitted cloth: how fine the weave is (per metre), how deep it reads, and whether
# the colour varies across the yarn (denim's faded twill).
CLOTH = {
    "cotton": {"scale": 900, "bump": 0.12, "roughness": 0.85, "sheen": 0.45, "fade": 0.0},
    "knit": {"scale": 420, "bump": 0.3, "roughness": 0.95, "sheen": 0.7, "fade": 0.0},
    "twill": {"scale": 700, "bump": 0.18, "roughness": 0.8, "sheen": 0.35, "fade": 0.0},
    "denim": {"scale": 650, "bump": 0.22, "roughness": 0.82, "sheen": 0.3, "fade": 0.18},
}


def cloth(name, color, kind="cotton"):
    """
    Clothing: a rough, sheened fabric with a fine woven bump (and, for denim, faded yarn).
    The base colour stays a plain value (except denim's), so a colour difference can retint it.
    """
    spec = CLOTH[kind]
    mat = simple(name, color, roughness=spec["roughness"], sheen=spec["sheen"])
    nt = mat.node_tree
    bsdf = principled(mat)
    coord = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "DIAGONAL"
    # Fine enough to read as cloth, never as stripes, at any distance a person is seen from.
    wave.inputs["Scale"].default_value = spec["scale"] / 3
    nt.links.new(coord.outputs["Object"], wave.inputs["Vector"])
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = spec["scale"]
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    weave = nt.nodes.new("ShaderNodeMath")
    weave.operation = "ADD"
    nt.links.new(wave.outputs["Fac"], weave.inputs[0])
    nt.links.new(noise.outputs["Fac"], weave.inputs[1])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = spec["bump"]
    bump.inputs["Distance"].default_value = 0.001
    nt.links.new(weave.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if spec["fade"]:
        # Lighter, uneven yarn: slow patches and the twill's diagonal lines.
        patches = nt.nodes.new("ShaderNodeTexNoise")
        patches.inputs["Scale"].default_value = 6
        nt.links.new(coord.outputs["Object"], patches.inputs["Vector"])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "SCREEN"
        mix.inputs[6].default_value = hex_rgba(color)
        mix.inputs[7].default_value = (0.55, 0.6, 0.7, 1)
        amount = nt.nodes.new("ShaderNodeMath")
        amount.operation = "MULTIPLY"
        amount.inputs[1].default_value = spec["fade"]
        both = nt.nodes.new("ShaderNodeMath")
        both.operation = "MULTIPLY"
        nt.links.new(patches.outputs["Fac"], both.inputs[0])
        nt.links.new(wave.outputs["Fac"], both.inputs[1])
        nt.links.new(both.outputs[0], amount.inputs[0])
        nt.links.new(amount.outputs[0], mix.inputs[0])
        nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
    return mat


def neoprene(name, color):
    """Wetsuit neoprene: a soft, slightly glossy rubber with a fine knit face."""
    mat = simple(name, color, roughness=0.5, sheen=0.25, coat=0.12)
    nt = mat.node_tree
    coord = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 500
    nt.links.new(coord.outputs["Object"], noise.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.08
    bump.inputs["Distance"].default_value = 0.001
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], principled(mat).inputs["Normal"])
    return mat


def glow(mat, strength):
    """A lit lamp's glass and bulb glow warm."""
    out = mat.copy()
    bsdf = principled(out)
    if bsdf is not None:
        bsdf.inputs["Emission Color"].default_value = hex_rgba("#ffd9a0")
        bsdf.inputs["Emission Strength"].default_value = strength
    return out


# Ground textures recoloured for their theme (asset id → (lush, dry) hex, with an optional
# brightness gain for a darker texture): Poly Haven's leafy grass is a dry, leaf-strewn ground,
# and its sparse grass mostly dark earth; a park lawn and a farm's pasture are green, lusher in
# some patches and drier, yellower in others.
GROUND_TINT = {
    "ph:leafy_grass": ("#5a8a3c", "#8a9244"),
    "ph:sparse_grass": ("#6f9238", "#8a9244", 5.5),
}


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
    # World position, so a scaled strip (a path) keeps the texture's real size.
    coord = nt.nodes.new("ShaderNodeNewGeometry")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / tile, 1 / tile, 1 / tile)
    nt.links.new(coord.outputs["Position"], mapping.inputs["Vector"])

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
        nt.links.new(coord.outputs["Position"], noise.inputs["Vector"])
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
        lush, dry, *rest = tint if isinstance(tint, tuple) else (tint, tint)
        k = 3.2 * (rest[0] if rest else 1.0)
        bw = nt.nodes.new("ShaderNodeRGBToBW")
        nt.links.new(color, bw.inputs["Color"])
        # Between the lush and the dry colour by slow, irregular patches (worn and sunlit
        # ground), so the lawn isn't one flat green.
        patches = nt.nodes.new("ShaderNodeTexNoise")
        patches.inputs["Scale"].default_value = 0.035
        patches.inputs["Detail"].default_value = 4
        patches.inputs["Roughness"].default_value = 0.6
        nt.links.new(coord.outputs["Position"], patches.inputs["Vector"])
        ramp = nt.nodes.new("ShaderNodeMapRange")
        ramp.inputs["From Min"].default_value = 0.42
        ramp.inputs["From Max"].default_value = 0.68
        nt.links.new(patches.outputs["Fac"], ramp.inputs["Value"])
        hue = nt.nodes.new("ShaderNodeMix")
        hue.data_type = "RGBA"
        nt.links.new(ramp.outputs["Result"], hue.inputs[0])
        r, g, b, _ = hex_rgba(lush)
        hue.inputs[6].default_value = (r * k, g * k, b * k, 1)
        r, g, b, _ = hex_rgba(dry)
        hue.inputs[7].default_value = (r * k, g * k, b * k, 1)
        tinted = nt.nodes.new("ShaderNodeMix")
        tinted.data_type = "RGBA"
        tinted.blend_type = "MULTIPLY"
        tinted.inputs[0].default_value = 1
        nt.links.new(bw.outputs["Val"], tinted.inputs[6])
        nt.links.new(hue.outputs[2], tinted.inputs[7])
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


def sea(name):
    """Open sea: deep blue-green water with wind ripples and swell, reflecting the sky."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = principled(mat)
    bsdf.inputs["Base Color"].default_value = hex_rgba("#1c4a57")
    bsdf.inputs["Roughness"].default_value = 0.06
    bsdf.inputs["IOR"].default_value = 1.33
    coord = nt.nodes.new("ShaderNodeNewGeometry")
    ripples = nt.nodes.new("ShaderNodeTexNoise")
    ripples.inputs["Scale"].default_value = 1.2
    ripples.inputs["Detail"].default_value = 6
    nt.links.new(coord.outputs["Position"], ripples.inputs["Vector"])
    swell = nt.nodes.new("ShaderNodeTexWave")
    swell.inputs["Scale"].default_value = 0.08
    swell.inputs["Distortion"].default_value = 3
    nt.links.new(coord.outputs["Position"], swell.inputs["Vector"])
    add = nt.nodes.new("ShaderNodeMath")
    nt.links.new(ripples.outputs["Fac"], add.inputs[0])
    nt.links.new(swell.outputs["Fac"], add.inputs[1])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.3
    nt.links.new(add.outputs[0], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def surf(name):
    """The broken white water where the waves run up the beach (alpha-blended over the sand)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = principled(mat)
    bsdf.inputs["Base Color"].default_value = hex_rgba("#eef1ef")
    bsdf.inputs["Roughness"].default_value = 0.35
    coord = nt.nodes.new("ShaderNodeNewGeometry")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 0.9
    noise.inputs["Detail"].default_value = 10
    nt.links.new(coord.outputs["Position"], noise.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.5
    ramp.color_ramp.elements[1].position = 0.62
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Alpha"])
    return mat
