"""Renders one level from its scene description and measures it (ADR-0015, PRD 0003 LI1–LI7).

    blender -b --factory-startup -P render/blender/render_level.py -- \
        --scene scene.json --out dir --manifest render/assets/manifest.json \
        --cc0 render/assets/cc0 --private render/assets/private \
        [--quality full|low] [--measure-only]

Writes to `dir`:
  original.png, altered.png   the two images, 1600 × 1200 (the Original and Altered views)
  measure.json                measurements for validation and the hit areas, all measured from
                              the renders (object-ID passes and pixels), never estimated

Measuring first renders object-ID passes only (fast), so a level that can't pass (a hidden or
overlapping difference) is known before the slow beauty renders; `--measure-only` stops there.
"""

import argparse
import json
import math
import os
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import bpy  # noqa: E402
import numpy as np  # noqa: E402
import OpenImageIO as oiio  # noqa: E402

from scene import Builder, part_index  # noqa: E402

W, H = 800, 600  # measurement resolution = the game's viewBox units
OVERSCAN = 1.5
QUALITY = {
    # Samples per pixel (adaptive) for the two level images; cross-view renders use fewer.
    # Low quality (pull requests' sample, on CPU) renders at half size; encoding scales it up.
    "full": {"samples": 160, "cross": 48, "threshold": 0.01, "scale": 1.0},
    "low": {"samples": 10, "cross": 6, "threshold": 0.05, "scale": 0.5},
}


def args():
    p = argparse.ArgumentParser()
    p.add_argument("--scene", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--manifest", required=True)
    p.add_argument("--cc0", required=True)
    p.add_argument("--private", required=True)
    p.add_argument("--quality", default="full", choices=["full", "low"])
    p.add_argument("--measure-only", action="store_true")
    p.add_argument("--cpu", action="store_true")
    p.add_argument("--preview", action="store_true", help="only a quick low-quality Original image")
    return p.parse_args(sys.argv[sys.argv.index("--") + 1 :])


def use_gpu(scene, cpu):
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    if cpu:
        return "CPU"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("METAL", "OPTIX", "CUDA", "HIP", "ONEAPI"):
        try:
            prefs.compute_device_type = kind
            prefs.get_devices()
        except TypeError:
            continue
        gpus = [d for d in prefs.devices if d.type != "CPU"]
        if gpus:
            for d in prefs.devices:
                d.use = d.type != "CPU"
            scene.cycles.device = "GPU"
            return kind
    return "CPU"


def set_camera(builder, view, overscan=1.0):
    cam = builder.cameras[view]
    fov = math.radians(builder.desc["views"][view]["fov"])
    cam.data.angle = 2 * math.atan(overscan * math.tan(fov / 2))
    bpy.context.scene.camera = cam


def id_settings(scene, overscan=1.0):
    scene.cycles.samples = 1
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 0
    scene.cycles.transparent_max_bounces = 32
    scene.cycles.filter_width = 0.01
    scene.render.resolution_x = int(W * overscan)
    scene.render.resolution_y = int(H * overscan)
    scene.render.resolution_percentage = 100
    scene.view_layers[0].use_pass_object_index = True
    scene.render.image_settings.media_type = "MULTI_LAYER_IMAGE"
    scene.render.image_settings.file_format = "OPEN_EXR_MULTILAYER"


def read_index(path):
    inp = oiio.ImageInput.open(path)
    sub = 0
    while inp.seek_subimage(sub, 0):
        names = inp.spec().channelnames
        if any(n.endswith("Object Index.X") for n in names):
            px = inp.read_image(sub, 0, 0, 1, "float")
            inp.close()
            return np.rint(np.asarray(px)[:, :, 0]).astype(np.int32)
        sub += 1
    inp.close()
    raise RuntimeError(f"{path}: no object index pass")


def render_ids(builder, state, view, tmp, solo=None):
    scene = bpy.context.scene
    overscan = OVERSCAN if solo is not None else 1.0
    id_settings(scene, overscan)
    builder.show(state)
    hidden = []
    if solo is not None:
        for obj in builder.collections[state].all_objects:
            if obj.type == "MESH" and obj.pass_index not in solo and not obj.hide_render:
                obj.hide_render = True
                hidden.append(obj)
    # Underwater, a single-sample camera ray may scatter in the water before it reaches a
    # surface, leaving random holes in the ID pass: measure what stands there, without the water.
    water = bpy.data.objects.get("sea-water")
    if water is not None:
        water.hide_render = True
        hidden.append(water)
    set_camera(builder, view, overscan)
    path = os.path.join(tmp, f"ids-{state}-{view}-{'solo' if solo is not None else 'all'}.exr")
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for obj in hidden:
        obj.hide_render = False
    set_camera(builder, view)
    return read_index(path)


def render_beauty(builder, state, view, path, quality, scale=1.0, samples=None):
    scene = bpy.context.scene
    q = QUALITY[quality]
    scene.cycles.samples = samples or q["samples"]
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = q["threshold"]
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 8
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 3
    scene.cycles.transparent_max_bounces = 32
    scene.cycles.filter_width = 1.5
    scene.cycles.seed = 0
    scene.view_layers[0].use_pass_object_index = False
    scale *= q["scale"]
    scene.render.resolution_x = int(1600 * scale)
    scene.render.resolution_y = int(1200 * scale)
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.image_settings.color_depth = "8"
    builder.show(state)
    set_camera(builder, view)
    scene.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    return time.time() - t


def read_luminance(path):
    """Relative luminance per pixel at measurement resolution (800 × 600)."""
    inp = oiio.ImageInput.open(path)
    px = np.asarray(inp.read_image(0, 0, 0, 3, "float"))
    inp.close()
    lin = np.where(px <= 0.04045, px / 12.92, ((px + 0.055) / 1.055) ** 2.4)
    lum = lin[:, :, 0] * 0.2126 + lin[:, :, 1] * 0.7152 + lin[:, :, 2] * 0.0722
    f = lum.shape[0] // H
    if f > 1:
        lum = lum.reshape(H, f, W, f).mean(axis=(1, 3))
    elif lum.shape[0] < H:
        # A half-size render (low quality, cross views): each pixel covers a block of the grid.
        k = H // lum.shape[0]
        lum = np.repeat(np.repeat(lum, k, axis=0), k, axis=1)
    return lum


def hull(mask):
    """Convex hull of a mask's pixels, in viewBox units (pixel edges), as [[x, y], …]."""
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return []
    pts = set()
    for y in np.unique(ys):
        row = xs[ys == y]
        lo, hi = int(row.min()), int(row.max()) + 1
        pts.update({(lo, int(y)), (hi, int(y)), (lo, int(y) + 1), (hi, int(y) + 1)})
    pts = sorted(pts)

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return [list(p) for p in lower[:-1] + upper[:-1]]


def bounds(mask):
    ys, xs = np.nonzero(mask)
    if len(xs) == 0:
        return None
    return {
        "x": int(xs.min()),
        "y": int(ys.min()),
        "w": int(xs.max() - xs.min() + 1),
        "h": int(ys.max() - ys.min() + 1),
    }


def dilate(mask, r):
    out = mask.copy()
    for _ in range(r):
        grown = out.copy()
        grown[1:, :] |= out[:-1, :]
        grown[:-1, :] |= out[1:, :]
        grown[:, 1:] |= out[:, :-1]
        grown[:, :-1] |= out[:, 1:]
        out = grown
    return out


def erode(mask, r):
    return ~dilate(~mask, r)


def involved(desc, d):
    """The pass indices a difference changes, and whether its change shows in pixels only."""
    c = d["change"]
    if c["op"] == "detail":
        return [part_index(d["objectId"], c["part"])], False
    ids = [d["objectId"] + 1]
    if c["op"] in ("swap", "add"):
        ids = ([d["objectId"] + 1] if c["op"] == "swap" else []) + [c["object"]["id"] + 1]
    return ids, c["op"] in ("shadow", "reflection", "light")


def present(desc, state, index):
    """Whether a pass index (object or part) exists in a state's scene."""
    key = "objects" if state == "original" else "altered"
    for o in desc[key]:
        if o["id"] + 1 == index:
            return True
        for p in o.get("parts", []):
            if part_index(o["id"], p) == index:
                return True
    return False


def measure(builder, desc, tmp):
    """Object-ID measurements: visibility, hit masks and stray (undeclared) changes."""
    views = ["original", "altered"]
    states = ["original", "altered"]
    diffs = desc["differences"]
    all_ids = sorted({i for d in diffs for i in involved(desc, d)[0]})
    ids = {}
    solo = {}
    for state in states:
        for view in views:
            if desc["mode"] == "classic" and view == "altered":
                ids[(state, view)] = ids[(state, "original")]
                solo[(state, view)] = solo[(state, "original")]
                continue
            ids[(state, view)] = render_ids(builder, state, view, tmp)
            solo[(state, view)] = render_ids(builder, state, view, tmp, solo=set(all_ids))
    result = {"differences": [], "stray": {}}
    masks = {view: {} for view in views}
    for d in diffs:
        indices, pixel_only = involved(desc, d)
        entry = {"id": d["id"], "kind": d["kind"], "views": {}}
        for view in views:
            mask = np.zeros((H, W), bool)
            visible = 1.0
            for state in states:
                for i in indices:
                    if not present(desc, state, i):
                        continue
                    seen = ids[(state, view)] == i
                    mask |= seen
                    full = int((solo[(state, view)] == i).sum())
                    visible = min(visible, float(seen.sum()) / full if full else 0.0)
            masks[view][d["id"]] = mask
            entry["views"][view] = {"visible": round(visible, 4), "objectMask": mask}
        result["differences"].append(entry)
    for view in views:
        changed = ids[("original", view)] != ids[("altered", view)]
        allowed = np.zeros((H, W), bool)
        for m in masks[view].values():
            allowed |= m
        allowed = dilate(allowed, 3)
        result["stray"][view] = int((changed & ~allowed).sum())
    return result, ids


# A visible change in perceived lightness (cube root of luminance, as CIE L*, 0–1): well above
# the render noise (99% of unchanged pixels differ by under 0.025 at either quality).
PERCEIVED_CHANGE = 0.05


def smooth(img):
    """A 3 × 3 box blur (render noise is per pixel; a real change covers an area)."""
    pad = np.pad(img, 1, mode="edge")
    return sum(pad[dy : dy + H, dx : dx + W] for dy in range(3) for dx in range(3)) / 9


def beauty_masks(desc, result, images):
    """Pixel-change masks (shadows, reflections, lamp light) and luminance deltas (LI7)."""
    for entry, d in zip(result["differences"], desc["differences"]):
        for view, v in entry["views"].items():
            a, b = images[view]
            obj = v["objectMask"]
            mask = obj.copy()
            if d["change"]["op"] in ("shadow", "reflection", "light", "texture"):
                # A 3 × 3 box blur, then a threshold: what really changed, not render noise. In
                # linear luminance, and in perceived lightness too: a reflection going from a
                # dark puddle changes linear luminance by under 0.02, though anyone can see it.
                changed = (smooth(np.abs(a - b)) > 0.02) | (
                    smooth(np.abs(np.cbrt(a) - np.cbrt(b))) > PERCEIVED_CHANGE
                )
                bx = bounds(obj)
                if bx:
                    near = np.zeros((H, W), bool)
                    grow = max(60, int(1.5 * max(bx["w"], bx["h"])))
                    near[
                        max(0, bx["y"] - grow) : bx["y"] + bx["h"] + grow,
                        max(0, bx["x"] - grow) : bx["x"] + bx["w"] + grow,
                    ] = True
                    changed &= near
                changed = dilate(erode(changed, 1), 1)
                # The hit area is the object and what its change did to the picture: a player
                # may click the bench whose shadow went, or the shadow's place.
                mask = changed | obj
                v["pixelArea"] = int(changed.sum())
            # A pattern change keeps the mean luminance: it is judged by its changed pixels.
            if d["kind"] in ("colour-large", "colour-small", "material", "light"):
                sel = obj
                if d["change"]["op"] == "light" and v.get("pixelArea"):
                    # The area the lamp visibly lights, not the faint edge of its pool.
                    lit = changed & (smooth(np.abs(a - b)) > 0.06)
                    sel = lit if lit.sum() >= 120 else changed
                elif obj.sum():
                    # A colour or finish changes the object's painted part (a coat, a bench's
                    # slats), not its skin, glass or frame: measure the part that changed, as
                    # long as it is a fair share of the object (a speck of colour is no find).
                    region = obj & (smooth(np.abs(a - b)) > 0.015)
                    v["changedShare"] = round(float(region.sum()) / float(obj.sum()), 4)
                    if v["changedShare"] >= 0.2:
                        sel = region
                if sel.sum():
                    v["luminanceDelta"] = round(float(abs(a[sel].mean() - b[sel].mean())), 4)
                else:
                    v["luminanceDelta"] = 0.0
            v["mask"] = mask


def finish(result):
    """Turns masks into exported outlines, bounds and areas."""
    for entry in result["differences"]:
        for view, v in entry["views"].items():
            mask = v.pop("mask", None)
            if mask is None:
                mask = v["objectMask"]
            v.pop("objectMask", None)
            v["outline"] = hull(mask)
            v["bounds"] = bounds(mask)
            v["area"] = int(mask.sum())
    return result


def main():
    a = args()
    with open(a.scene) as f:
        desc = json.load(f)
    with open(a.manifest) as f:
        manifest = json.load(f)
    os.makedirs(a.out, exist_ok=True)
    t0 = time.time()
    builder = Builder(desc, {"cc0": a.cc0, "private": a.private}, manifest).build()
    scene = bpy.context.scene
    device = use_gpu(scene, a.cpu)
    build_s = time.time() - t0
    tmp = tempfile.mkdtemp(prefix="render-")
    if a.preview:
        for view in ("original", "altered"):
            render_beauty(builder, view, view, os.path.join(a.out, f"preview-{view}.png"), "low")
        return
    t1 = time.time()
    result, _ = measure(builder, desc, tmp)
    measure_s = time.time() - t1
    info = {
        "id": desc["id"],
        "mode": desc["mode"],
        "level": desc["level"],
        "attempt": desc["attempt"],
        "fingerprint": desc["fingerprint"],
        "generatorVersion": desc["generatorVersion"],
        "quality": a.quality,
        "device": device,
        "blender": bpy.app.version_string,
        "seconds": {"build": round(build_s, 2), "measure": round(measure_s, 2)},
    }
    if a.measure_only:
        for entry in result["differences"]:
            for v in entry["views"].values():
                v["mask"] = v["objectMask"]
        out = {**info, "stage": "measure", **finish(result)}
        with open(os.path.join(a.out, "measure.json"), "w") as f:
            json.dump(out, f, indent=1)
        return
    secs = {}
    secs["original"] = render_beauty(builder, "original", "original", os.path.join(a.out, "original.png"), a.quality)
    secs["altered"] = render_beauty(builder, "altered", "altered", os.path.join(a.out, "altered.png"), a.quality)
    orig = read_luminance(os.path.join(a.out, "original.png"))
    alt = read_luminance(os.path.join(a.out, "altered.png"))
    if desc["mode"] == "classic":
        images = {"original": (orig, alt), "altered": (orig, alt)}
    else:
        # The other scene from each camera, at half size, to compare like with like.
        cross = QUALITY[a.quality]["cross"]
        p1 = os.path.join(tmp, "altered-from-original.png")
        p2 = os.path.join(tmp, "original-from-altered.png")
        secs["cross"] = render_beauty(builder, "altered", "original", p1, a.quality, 0.5, cross)
        secs["cross"] += render_beauty(builder, "original", "altered", p2, a.quality, 0.5, cross)
        images = {
            "original": (orig, read_luminance(p1)),
            "altered": (read_luminance(p2), alt),
        }
    beauty_masks(desc, result, images)
    info["seconds"].update({k: round(v, 2) for k, v in secs.items()})
    info["seconds"]["total"] = round(time.time() - t0, 2)
    out = {**info, "stage": "full", **finish(result)}
    with open(os.path.join(a.out, "measure.json"), "w") as f:
        json.dump(out, f, indent=1)


main()
