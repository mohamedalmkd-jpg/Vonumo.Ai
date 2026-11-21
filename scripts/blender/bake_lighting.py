"""
VONUMO pavilion: full lighting bake in Blender Cycles (bpy 5.x, headless).

    python scripts/blender/bake_lighting.py -- <pavilion.glb> <out_dir> [--size 2048] [--samples 256]

Loads the exported pavilion (UV1 = lightmap atlas from pavilion.py), recreates the light rig of
app/components/three/Studio.tsx (moonlight, night sky, warm LED roof edge, recessed downlights, coves,
blue LED strips, blue interior wash) and bakes diffuse DIRECT + INDIRECT light (no albedo) into UV1.

Output:
  <out_dir>/lightmap.exr   linear irradiance (float)
  <out_dir>/lightmap.png   8-bit, encoded as (E / scale)^(1/2.2) → three.js: colorSpace sRGB, lightMapIntensity = scale
  <out_dir>/lightmap.json  { "scale": … } (written by the converter step in this script)

Coordinates: three.js local coordinates of the Studio group (before SINK), Blender = (x, -z, y).
"""
import json
import math
import sys
import time

import bpy  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
GLB, OUT = argv[0], argv[1]
SIZE = int(argv[argv.index("--size") + 1]) if "--size" in argv else 2048
SAMPLES = int(argv[argv.index("--samples") + 1]) if "--samples" in argv else 256

FLOOR, CEIL, FRONT, BACK, LEFT, RIGHT, SINK = 2.125, 5.625, 3.4, -4.7, -5.6, 6.8, 1.4
W, D = RIGHT - LEFT, FRONT - BACK
CX, CZ = (LEFT + RIGHT) / 2, (FRONT + BACK) / 2


def b(x, y, z):
    return (x, -z, y)


def srgb(h, k=1.0):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) * k for v in c)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
pav = next(o for o in scene.objects if o.type == "MESH")
uv_names = [u.name for u in pav.data.uv_layers]
print("uv layers", uv_names)
assert len(uv_names) >= 2, "pavilion.glb needs UV1 (lightmap atlas)"
pav.data.uv_layers.active = pav.data.uv_layers[1]

# ---------------------------------------------------------------- helpers
def emissive_box(name, size, center, color, strength):
    bpy.ops.mesh.primitive_cube_add(size=1, location=b(*center))
    ob = bpy.context.active_object
    ob.name = name
    sx, sy, sz = size
    ob.scale = (sx, sz, sy)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    em.inputs["Strength"].default_value = strength
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], out.inputs[0])
    ob.data.materials.append(m)
    return ob


def spot(name, pos, color, watts, angle=1.3, blend=0.9, radius=0.04):
    li = bpy.data.lights.new(name, "SPOT")
    li.energy = watts
    li.color = color
    li.spot_size = angle
    li.spot_blend = blend
    li.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, li)
    ob.location = b(*pos)
    ob.rotation_euler = (0, 0, 0)  # Blender spots point down -Z = three.js -y
    scene.collection.objects.link(ob)
    return ob


def point(name, pos, color, watts, radius=0.3):
    li = bpy.data.lights.new(name, "POINT")
    li.energy = watts
    li.color = color
    li.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, li)
    ob.location = b(*pos)
    scene.collection.objects.link(ob)
    return ob


def area(name, pos, rot, size, color, watts):
    li = bpy.data.lights.new(name, "AREA")
    li.energy = watts
    li.color = color
    li.shape = "RECTANGLE"
    li.size, li.size_y = size
    ob = bpy.data.objects.new(name, li)
    ob.location = b(*pos)
    ob.rotation_euler = rot
    scene.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------- sky + moon (as in Studio.tsx: navy sky, cool moonlight from front-left)
world = bpy.data.worlds.new("night")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (*srgb("#14204a"), 1)
bg.inputs["Strength"].default_value = 0.35
scene.world = world
sun_d = bpy.data.lights.new("moon", "SUN")
sun_d.energy = 0.35
sun_d.color = srgb("#b8c4ff")
sun_d.angle = math.radians(1.5)
sun = bpy.data.objects.new("moon", sun_d)
# direction from (-30, 40, 30) (three.js) towards the origin
sun.rotation_mode = "QUATERNION"
from mathutils import Vector  # noqa: E402
sun.rotation_quaternion = Vector(b(30, -40, -30)).to_track_quat("-Z", "Y")
scene.collection.objects.link(sun)

# ground plane (wet plaza) – only in the bake, catches/bounces light
bpy.ops.mesh.primitive_plane_add(size=80, location=b(0, SINK, 0))
gnd = bpy.context.active_object
gm = bpy.data.materials.new("ground")
gm.use_nodes = True
gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*srgb("#161a26"), 1)
gm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.25
gnd.data.materials.append(gm)

# ---------------------------------------------------------------- warm architectural light (≈3000 K)
WARM = srgb("#ffd6a0")
# LED line under the roof edge (front + both sides)
emissive_box("led_roof_front", (W + 2.2, 0.035, 0.035), (CX + 0.3, CEIL - 0.02, FRONT + 2.29), WARM, 60)
emissive_box("led_roof_left", (0.035, 0.035, D + 2.6), (CX + 0.3 - (W + 2.2) / 2 + 0.02, CEIL - 0.02, CZ + 1.0), WARM, 60)
emissive_box("led_roof_right", (0.035, 0.035, D + 2.6), (CX + 0.3 + (W + 2.2) / 2 - 0.02, CEIL - 0.02, CZ + 1.0), WARM, 60)
# coves at the back wall and the slat wall
emissive_box("cove_back", (W - 0.6, 0.03, 0.03), (CX, CEIL - 0.06, BACK + 0.22), WARM, 45)
emissive_box("cove_slats", (0.03, 0.03, D - 0.6), (LEFT + 0.42, CEIL - 0.06, CZ), WARM, 45)
# recessed downlights: 9 under the canopy, 15 inside
for i in range(9):
    spot(f"dl_out_{i}", (LEFT + 0.6 + i * 1.5, CEIL - 0.03, FRONT + 1.1), WARM, 55)
for x in (-3.6, -1.2, 1.2, 3.6, 5.6):
    for z in (-3.2, -0.6, 1.8):
        spot(f"dl_in_{x}_{z}", (x, CEIL - 0.06, z), WARM, 32, angle=1.1)

# ---------------------------------------------------------------- blue accents (LED strips + interior wash, as in the reference)
BLUE = srgb("#3d7bff")
emissive_box("led_step", (12, 0.045, 0.03), (CX + 0.4, SINK + 0.03, FRONT + 2.02), BLUE, 40)
emissive_box("led_slab", (13.6, 0.035, 0.035), (CX + 0.1, FLOOR - 0.16, FRONT + 0.65), BLUE, 30)
point("blue_wash_right", (5.8, 3.4, -3.7), srgb("#3f6bff"), 160, 0.6)
point("blue_room", (2.6, CEIL - 0.8, 0.0), srgb("#3f6eff"), 120, 0.8)
# light from the screens on the desks and around the V
area("screens_desks", (-2.0, FLOOR + 1.45, -1.6), (math.radians(90), 0, 0), (3.2, 0.5), srgb("#9fb8ff"), 35)

# ---------------------------------------------------------------- bake: diffuse DIRECT + INDIRECT, no albedo → irradiance
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 4
scene.render.bake.margin = 8
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = False

img = bpy.data.images.new("lightmap", SIZE, SIZE, alpha=False, float_buffer=True)
for m in pav.data.materials:
    m.use_nodes = True
    nt = m.node_tree
    node = nt.nodes.new("ShaderNodeTexImage")
    node.image = img
    nt.nodes.active = node
bpy.ops.object.select_all(action="DESELECT")
pav.select_set(True)
bpy.context.view_layer.objects.active = pav
t0 = time.time()
bpy.ops.object.bake(type="DIFFUSE", use_clear=True)
print(f"bake {SIZE}² @ {SAMPLES} spp: {time.time() - t0:.1f}s")

# ---------------------------------------------------------------- denoise with Intel OpenImageDenoise (bundled with bpy), lightmap filter
import ctypes  # noqa: E402
import glob  # noqa: E402
import os  # noqa: E402

import numpy as np  # noqa: E402

px = np.empty(SIZE * SIZE * 4, dtype=np.float32)
img.pixels.foreach_get(px)
rgb = np.ascontiguousarray(px.reshape(SIZE, SIZE, 4)[:, :, :3])


def oidn_denoise(color):
    # bpy wheel: <site-packages>/bpy/lib/libOpenImageDenoise.so.2
    hits = [h for d in sys.path for h in glob.glob(os.path.join(d, "bpy", "lib", "libOpenImageDenoise.so*"))]
    lib = ctypes.CDLL(hits[0])
    lib.oidnNewDevice.restype = ctypes.c_void_p
    lib.oidnNewFilter.restype = ctypes.c_void_p
    lib.oidnNewFilter.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
    lib.oidnCommitDevice.argtypes = [ctypes.c_void_p]
    lib.oidnSetSharedFilterImage.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_void_p, ctypes.c_int,
                                             ctypes.c_size_t, ctypes.c_size_t, ctypes.c_size_t, ctypes.c_size_t, ctypes.c_size_t]
    lib.oidnSetFilterBool.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_bool]
    lib.oidnCommitFilter.argtypes = [ctypes.c_void_p]
    lib.oidnExecuteFilter.argtypes = [ctypes.c_void_p]
    lib.oidnGetDeviceError.argtypes = [ctypes.c_void_p, ctypes.POINTER(ctypes.c_char_p)]
    dev = lib.oidnNewDevice(1)  # OIDN_DEVICE_TYPE_CPU
    lib.oidnCommitDevice(dev)
    out = np.zeros_like(color)
    # „RT“ im HDR-Modus (der bpy-Build enthält keine Gewichte für den RTLightmap-Filter)
    flt = lib.oidnNewFilter(dev, b"RT")
    h, w, _ = color.shape
    lib.oidnSetSharedFilterImage(flt, b"color", color.ctypes.data, 3, w, h, 0, 0, 0)  # OIDN_FORMAT_FLOAT3
    lib.oidnSetSharedFilterImage(flt, b"output", out.ctypes.data, 3, w, h, 0, 0, 0)
    lib.oidnSetFilterBool(flt, b"hdr", True)
    lib.oidnCommitFilter(flt)
    lib.oidnExecuteFilter(flt)
    err = ctypes.c_char_p()
    if lib.oidnGetDeviceError(dev, ctypes.byref(err)):
        raise RuntimeError(f"OIDN: {err.value}")
    return out


t0 = time.time()
den = oidn_denoise(rgb)
print(f"denoise: {time.time() - t0:.1f}s")

# ---------------------------------------------------------------- save float + 8-bit (gamma-encoded, scaled to 99.7th percentile)
px.reshape(SIZE, SIZE, 4)[:, :, :3] = den
img.pixels.foreach_set(px)
img.filepath_raw = f"{OUT}/lightmap.exr"
img.file_format = "OPEN_EXR"
img.save()
lum = den.max(axis=2).ravel()
scale = float(max(1e-4, np.percentile(lum[lum > 0], 99.7)))
enc8 = np.empty((SIZE, SIZE, 4), dtype=np.float32)
enc8[:, :, :3] = np.clip(den / scale, 0, 1) ** (1 / 2.2)
enc8[:, :, 3] = 1
enc = bpy.data.images.new("lightmap8", SIZE, SIZE, alpha=False, float_buffer=False)
enc.colorspace_settings.name = "Non-Color"
enc.pixels.foreach_set(enc8.ravel())
enc.filepath_raw = f"{OUT}/lightmap.png"
enc.file_format = "PNG"
enc.save()
json.dump({"scale": scale, "size": SIZE, "samples": SAMPLES, "gamma": 2.2, "denoiser": "OIDN RT (hdr)"}, open(f"{OUT}/lightmap.json", "w"))
print("scale", scale)
