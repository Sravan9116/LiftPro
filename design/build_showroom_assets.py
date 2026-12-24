r"""
LAVISH — Architectural 3D Elevator & Showroom Asset Pipeline (Blender 5.3)
Generates editable .blend source files in design/blends/ and Draco-compressed
.glb assets in frontend/models/ with proper UV mapping, weighted normals,
metric real-world proportions, pivot points, and named sub-assemblies.

Run:
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b -P design/build_showroom_assets.py
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PBR_DIR = os.path.join(ROOT_DIR, "frontend", "textures", "pbr")
BLEND_DIR = os.path.join(ROOT_DIR, "design", "blends")
GLB_DIR = os.path.join(ROOT_DIR, "frontend", "models")

os.makedirs(BLEND_DIR, exist_ok=True)
os.makedirs(GLB_DIR, exist_ok=True)

FLOOR_COUNT = 7
FLOOR_HEIGHT = 3.6  # meters per architectural floor (G=0 .. 06=21.6m)


def reset_scene():
    _img_cache.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    return scene


# ---------------------------------------------------------------------------
# PBR Material Cache
# ---------------------------------------------------------------------------
_img_cache = {}


def load_img(filename, colorspace="sRGB"):
    key = (filename, colorspace)
    if key in _img_cache:
        return _img_cache[key]
    path = os.path.join(PBR_DIR, filename)
    if not os.path.exists(path):
        return None
    img = bpy.data.images.load(path, check_existing=True)
    img.colorspace_settings.name = colorspace
    _img_cache[key] = img
    return img


def make_pbr_mat(
    name,
    pbr_prefix=None,
    base_color=(0.75, 0.77, 0.8),
    metallic=0.0,
    roughness=0.35,
    emission_color=None,
    emission_strength=0.0,
    transmission=0.0,
    alpha=1.0,
    ior=1.5,
    uv_scale=1.0,
):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "IOR" in bsdf.inputs:
        bsdf.inputs["IOR"].default_value = ior
    if "Transmission Weight" in bsdf.inputs:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    elif "Transmission" in bsdf.inputs:
        bsdf.inputs["Transmission"].default_value = transmission
    if "Alpha" in bsdf.inputs:
        bsdf.inputs["Alpha"].default_value = alpha
    if emission_color and emission_strength > 0:
        if "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = emission_strength

    if alpha < 1.0 or transmission > 0.0:
        mat.blend_method = "BLEND" if hasattr(mat, "blend_method") else "OPAQUE"

    if pbr_prefix:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (uv_scale, uv_scale, uv_scale)
        nt.links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

        alb = load_img(f"{pbr_prefix}_albedo.png", "sRGB")
        if alb:
            n_alb = nt.nodes.new("ShaderNodeTexImage")
            n_alb.image = alb
            nt.links.new(mapping.outputs["Vector"], n_alb.inputs["Vector"])
            nt.links.new(n_alb.outputs["Color"], bsdf.inputs["Base Color"])

        rgh = load_img(f"{pbr_prefix}_roughness.png", "Non-Color")
        if rgh:
            n_rgh = nt.nodes.new("ShaderNodeTexImage")
            n_rgh.image = rgh
            nt.links.new(mapping.outputs["Vector"], n_rgh.inputs["Vector"])
            nt.links.new(n_rgh.outputs["Color"], bsdf.inputs["Roughness"])

        met = load_img(f"{pbr_prefix}_metallic.png", "Non-Color")
        if met:
            n_met = nt.nodes.new("ShaderNodeTexImage")
            n_met.image = met
            nt.links.new(mapping.outputs["Vector"], n_met.inputs["Vector"])
            nt.links.new(n_met.outputs["Color"], bsdf.inputs["Metallic"])

        nrm = load_img(f"{pbr_prefix}_normal.png", "Non-Color")
        if nrm:
            n_nrm = nt.nodes.new("ShaderNodeTexImage")
            n_nrm.image = nrm
            bump = nt.nodes.new("ShaderNodeNormalMap")
            bump.inputs["Strength"].default_value = 0.35
            nt.links.new(mapping.outputs["Vector"], n_nrm.inputs["Vector"])
            nt.links.new(n_nrm.outputs["Color"], bump.inputs["Color"])
            nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    return mat


def get_material_palette():
    return {
        "stainless": make_pbr_mat("Mat_BrushedStainless", "brushed_stainless", base_color=(0.573, 0.616, 0.659), metallic=0.90, roughness=0.28),
        "chrome": make_pbr_mat("Mat_PolishedChrome", "brushed_stainless", base_color=(0.76, 0.80, 0.84), metallic=0.96, roughness=0.14),
        "gunmetal": make_pbr_mat("Mat_BrushedGunmetal", "gunmetal_steel", base_color=(0.204, 0.239, 0.275), metallic=0.85, roughness=0.32),
        "door_edge": make_pbr_mat("Mat_CarbonDoorEdge", base_color=(0.071, 0.094, 0.125), metallic=0.80, roughness=0.35),
        "shaft_steel": make_pbr_mat("Mat_IndustrialShaftSteel", base_color=(0.141, 0.176, 0.212), metallic=0.78, roughness=0.38),
        "guide_rail": make_pbr_mat("Mat_GuideRailSteel", base_color=(0.349, 0.404, 0.451), metallic=0.90, roughness=0.22),
        "cable_steel": make_pbr_mat("Mat_ElevatorCable", base_color=(0.090, 0.106, 0.129), metallic=0.82, roughness=0.38),
        "white_arch": make_pbr_mat("Mat_PearlWhiteWall", base_color=(0.88, 0.89, 0.91), metallic=0.02, roughness=0.62),
        "frost_arch": make_pbr_mat("Mat_ConcreteGrey", base_color=(0.62, 0.65, 0.69), metallic=0.04, roughness=0.56),
        "platinum": make_pbr_mat("Mat_TitaniumSilver", base_color=(0.573, 0.616, 0.659), metallic=0.84, roughness=0.28),
        "gold": make_pbr_mat("Mat_CopperBronze", "copper_bronze", base_color=(0.722, 0.451, 0.271), metallic=0.90, roughness=0.24),
        "rose_gold": make_pbr_mat("Mat_RoseGold", "rose_gold", metallic=0.92, roughness=0.21),
        "bronze": make_pbr_mat("Mat_CopperBronzeTrim", "copper_bronze", base_color=(0.722, 0.451, 0.271), metallic=0.90, roughness=0.24),
        "titanium": make_pbr_mat("Mat_GunmetalTrim", "gunmetal_steel", base_color=(0.204, 0.239, 0.275), metallic=0.85, roughness=0.32),
        "walnut": make_pbr_mat("Mat_NaturalWalnut", "walnut_wood", metallic=0.0, roughness=0.36),
        "oak": make_pbr_mat("Mat_OakWood", "oak_wood", metallic=0.0, roughness=0.42),
        "carrara": make_pbr_mat("Mat_GreyMarbleFloor", "grey_marble", metallic=0.04, roughness=0.14),
        "black_marble": make_pbr_mat("Mat_BlackMarquina", "black_marquina", metallic=0.04, roughness=0.14),
        "travertine": make_pbr_mat("Mat_ConcreteHoned", base_color=(0.64, 0.67, 0.70), metallic=0.02, roughness=0.42),
        "granite": make_pbr_mat("Mat_GreyGranite", "grey_granite", metallic=0.06, roughness=0.24),
        "checker": make_pbr_mat("Mat_CheckerPlate", "checker_plate", metallic=0.85, roughness=0.42),
        "arch_rib": make_pbr_mat("Mat_ConcreteRib", base_color=(0.68, 0.71, 0.74), metallic=0.05, roughness=0.48),
        "mirror": make_pbr_mat("Mat_Mirror", base_color=(0.78, 0.81, 0.85), metallic=1.0, roughness=0.04),
        "glass_clear": make_pbr_mat("Mat_BlueArchGlass", base_color=(0.66, 0.83, 0.94), metallic=0.16, roughness=0.07, transmission=0.0, alpha=0.24, ior=1.5),
        "glass_smoked": make_pbr_mat("Mat_SmokedGlass", base_color=(0.40, 0.46, 0.54), metallic=0.18, roughness=0.09, transmission=0.0, alpha=0.44, ior=1.5),
        "frame_dark": make_pbr_mat("Mat_GunmetalFrame", "gunmetal_steel", base_color=(0.204, 0.239, 0.275), metallic=0.85, roughness=0.32),
        "steel_machined": make_pbr_mat("Mat_PolishedGuideRail", base_color=(0.349, 0.404, 0.451), metallic=0.90, roughness=0.22),
        "safety_amber": make_pbr_mat("Mat_CopperSafetyAccent", base_color=(0.722, 0.451, 0.271), metallic=0.6, roughness=0.30),
        "safety_red": make_pbr_mat("Mat_EmergencyRed", base_color=(0.75, 0.16, 0.16), metallic=0.2, roughness=0.32),
        "led_warm": make_pbr_mat("Mat_Warm3200KLED", base_color=(1.0, 0.94, 0.84), emission_color=(1.0, 0.91, 0.76), emission_strength=3.4, roughness=0.16),
        "led_gold": make_pbr_mat("Mat_WarmAmberLED", base_color=(0.85, 0.62, 0.40), emission_color=(1.0, 0.86, 0.66), emission_strength=2.6, roughness=0.18),
        "led_cyan": make_pbr_mat("Mat_ArcticCyanLED", base_color=(0.0, 0.72, 0.85), emission_color=(0.0, 0.72, 0.85), emission_strength=3.0, roughness=0.18),
        "led_blue": make_pbr_mat("Mat_NavyLED", base_color=(0.06, 0.22, 0.38), emission_color=(0.0, 0.65, 0.82), emission_strength=2.4, roughness=0.18),
        "led_lime": make_pbr_mat("Mat_ArcticAccent", base_color=(0.0, 0.72, 0.85), emission_color=(0.0, 0.72, 0.85), emission_strength=2.8, roughness=0.18),
        "screen_dark": make_pbr_mat("Mat_DigitalGlassCOP", base_color=(0.03, 0.06, 0.09), metallic=0.25, roughness=0.10, emission_color=(0.0, 0.72, 0.85), emission_strength=0.9),
    }


# ---------------------------------------------------------------------------
# Geometry Builders (With Cubic UVs + Bevels + Weighted Normals)
# ---------------------------------------------------------------------------
def make_empty(name, parent=None, loc=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def apply_box_uv(mesh, scale=1.0):
    if not mesh.uv_layers:
        mesh.uv_layers.new(name="UVMap")
    uv_layer = mesh.uv_layers.active.data
    verts = mesh.vertices
    for poly in mesh.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop_idx in poly.loop_indices:
            v = verts[mesh.loops[loop_idx].vertex_index].co
            if az >= ax and az >= ay:
                uv = (v.x * scale, v.y * scale)
            elif ax >= ay and ax >= az:
                uv = (v.y * scale, v.z * scale)
            else:
                uv = (v.x * scale, v.z * scale)
            uv_layer[loop_idx].uv = uv


def finalize_mesh(obj, mat, bevel_width=0.003, bevel_segments=2, uv_scale=1.0):
    if mat:
        obj.data.materials.append(mat)
    if bevel_width > 0:
        min_dim = min(max(obj.dimensions.x, 1e-4), max(obj.dimensions.y, 1e-4), max(obj.dimensions.z, 1e-4))
        bw = min(bevel_width, min_dim * 0.22)
        if bw > 0.0004:
            bev = obj.modifiers.new("Bevel", "BEVEL")
            bev.width = bw
            bev.segments = bevel_segments
            bev.limit_method = "ANGLE"
            bev.angle_limit = math.radians(30)
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=bev.name)
    tri = obj.modifiers.new("Triangulate", "TRIANGULATE")
    tri.quad_method = "BEAUTY"
    tri.ngon_method = "BEAUTY"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=tri.name)
    for poly in obj.data.polygons:
        poly.use_smooth = True
    apply_box_uv(obj.data, scale=uv_scale)
    obj.data.update()
    return obj


def add_box(name, loc, dims, mat, parent=None, bevel=0.003, uv_scale=1.0, pivot_at_origin=False):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= dims[0]
        v.co.y *= dims[1]
        v.co.z *= dims[2]
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return finalize_mesh(obj, mat, bevel_width=bevel, uv_scale=uv_scale)


def add_cylinder(name, loc, radius, height, mat, parent=None, rot=(0, 0, 0), segs=24, bevel=0.002):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segs,
        radius1=radius,
        radius2=radius,
        depth=height,
    )
    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return finalize_mesh(obj, mat, bevel_width=bevel)


def add_t_rail(name, loc, height, mat, parent=None, rot_z=0.0):
    """Create a realistic T-section elevator guide rail profile."""
    bm = bmesh.new()
    # T-cross-section extruded vertically
    flange_w = 0.09
    flange_t = 0.012
    web_t = 0.014
    web_d = 0.062
    pts = [
        (-flange_w / 2, 0),
        (flange_w / 2, 0),
        (flange_w / 2, flange_t),
        (web_t / 2, flange_t),
        (web_t / 2, flange_t + web_d),
        (-web_t / 2, flange_t + web_d),
        (-web_t / 2, flange_t),
        (-flange_w / 2, flange_t),
    ]
    verts_bot = [bm.verts.new((x, y, 0)) for (x, y) in pts]
    face_bot = bm.faces.new(verts_bot)
    ret = bmesh.ops.extrude_face_region(bm, geom=[face_bot])
    ext_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=ext_verts, vec=(0, 0, height))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = (0, 0, rot_z)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return finalize_mesh(obj, mat, bevel_width=0.001)


def add_curved_arc_panel(name, center_loc, radius, arc_deg, height, thickness, mat, parent=None, segs=24):
    """Create a sculpted curved panoramic glass/metal panel for Capsule Elevator."""
    bm = bmesh.new()
    start_a = -math.radians(arc_deg / 2.0) + math.pi / 2.0
    end_a = math.radians(arc_deg / 2.0) + math.pi / 2.0
    r_in = radius - thickness / 2.0
    r_out = radius + thickness / 2.0

    inner_bot, outer_bot = [], []
    for i in range(segs + 1):
        t = i / segs
        a = start_a + (end_a - start_a) * t
        ca, sa = math.cos(a), math.sin(a)
        inner_bot.append(bm.verts.new((ca * r_in, sa * r_in, 0)))
        outer_bot.append(bm.verts.new((ca * r_out, sa * r_out, 0)))

    bot_faces = []
    for i in range(segs):
        bot_faces.append(bm.faces.new([inner_bot[i], outer_bot[i], outer_bot[i + 1], inner_bot[i + 1]]))

    ret = bmesh.ops.extrude_face_region(bm, geom=bot_faces)
    ext_verts = [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=ext_verts, vec=(0, 0, height))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name + "_mesh")
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = center_loc
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return finalize_mesh(obj, mat, bevel_width=0.002)


# ---------------------------------------------------------------------------
# Modular Detailed Elevator Builder (Used for all 8 Distinct Lift Models)
# ---------------------------------------------------------------------------
def build_elevator_model(spec):
    reset_scene()
    P = get_material_palette()

    slug = spec["slug"]
    w = spec["width"]        # internal cabin width (m)
    d = spec["depth"]        # internal cabin depth (m)
    h = spec["height"]       # internal cabin height (m)
    door_w = spec["door_w"]  # clear entrance width
    door_h = spec["door_h"]  # clear entrance height

    root = make_empty("ElevatorRoot")

    # ---- 1. CABIN FRAME & STRUCTURAL SLING ----
    cabin_frame = make_empty("CabinFrame", root)
    wall_t = 0.045
    hw, hd = w / 2.0, d / 2.0

    # Bottom chassis + isolation pads + lower apron guard
    add_box("ChassisBase", (0, 0, -0.08), (w + 0.16, d + 0.14, 0.12), P["frame_dark"], cabin_frame, bevel=0.004)
    add_box("ToeGuardApron", (0, -hd - 0.04, -0.28), (door_w + 0.08, 0.02, 0.34), P["steel_machined"], cabin_frame, bevel=0.002)

    # Structural side uprights & top crosshead beam
    for sx in (-1, 1):
        add_box(f"SlingUpright_{'L' if sx < 0 else 'R'}", (sx * (hw + 0.10), 0.02, h / 2.0), (0.09, 0.18, h + 0.35), P["frame_dark"], cabin_frame, bevel=0.004)
    add_box("CrossheadBeam", (0, 0.02, h + 0.22), (w + 0.30, 0.24, 0.18), P["frame_dark"], cabin_frame, bevel=0.005)
    add_box("RoofDeck", (0, 0, h + 0.07), (w + 0.14, d + 0.12, 0.08), P["frame_dark"], cabin_frame, bevel=0.004)

    # ---- 2. CABIN INTERIOR ----
    interior = make_empty("CabinInterior", root)
    wall_mat = P[spec["wall_mat"]]
    trim_mat = P[spec["trim_mat"]]
    floor_mat = P[spec["floor_mat"]]
    door_mat = P[spec["door_mat"]]

    # Flooring + flush brass/steel perimeter border + sill threshold
    add_box("Flooring", (0, 0, 0.015), (w - 0.08, d - 0.08, 0.03), floor_mat, interior, bevel=0.002, uv_scale=0.8)
    add_box("FloorBorder", (0, 0, 0.01), (w + 0.02, d + 0.02, 0.022), trim_mat, interior, bevel=0.002)

    # Corner profiles & Skirting
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(
                f"CornerProfile_{'L' if sx < 0 else 'R'}{'F' if sy < 0 else 'B'}",
                (sx * (hw + 0.015), sy * (hd + 0.015), h / 2.0),
                (0.065, 0.065, h + 0.04),
                trim_mat,
                interior,
                bevel=0.004,
            )
    add_box("Skirting_Rear", (0, hd - 0.01, 0.065), (w - 0.04, 0.025, 0.10), trim_mat, interior, bevel=0.002)
    add_box("Skirting_Left", (-hw + 0.01, 0, 0.065), (0.025, d - 0.04, 0.10), trim_mat, interior, bevel=0.002)
    add_box("Skirting_Right", (hw - 0.01, 0, 0.065), (0.025, d - 0.04, 0.10), trim_mat, interior, bevel=0.002)

    # Walls (Multi-panel architectural assembly or curved capsule)
    if slug == "capsule-elevator":
        # Sculpted curved rear bay with gold vertical shroud ribs
        add_curved_arc_panel("RearWall", (0, 0.05, 0.02), hw * 1.05, 165.0, h - 0.02, 0.032, P["glass_clear"], interior, segs=28)
        for ang_deg in (-60, -20, 20, 60):
            rad = math.radians(ang_deg + 90)
            rx = math.cos(rad) * hw * 1.06
            ry = 0.05 + math.sin(rad) * hw * 1.06
            add_box(f"CapsuleRib_{ang_deg}", (rx, ry, h / 2.0), (0.045, 0.06, h + 0.06), trim_mat, interior, bevel=0.003)
        # Side architectural return piers
        add_box("LeftWall", (-hw, -hd * 0.42, h / 2.0), (wall_t, d * 0.42, h), wall_mat, interior, bevel=0.003)
        add_box("RightWall", (hw, -hd * 0.42, h / 2.0), (wall_t, d * 0.42, h), wall_mat, interior, bevel=0.003)
        # Sculpted tapered underside architectural shroud cone
        add_cylinder("CapsuleBottomShroud", (0, 0.08, -0.34), hw * 0.85, 0.46, trim_mat, cabin_frame, segs=28, bevel=0.005)
        add_cylinder("CapsuleShroudRing", (0, 0.08, -0.13), hw * 1.02, 0.04, P["led_gold"], cabin_frame, segs=32, bevel=0.002)
    else:
        # Three distinct rear wall panels separated by recessed metallic strips (walnut focal center on panoramic)
        panel_w = (w - 0.08) / 3.0
        rear_parent = make_empty("RearWall", interior)
        for idx, px in enumerate((-panel_w - 0.012, 0.0, panel_w + 0.012)):
            r_mat = P["walnut"] if (slug == "glass-panoramic" and idx == 1) else wall_mat
            add_box(f"RearPanel_{idx}", (px, hd + 0.01, h / 2.0), (panel_w - 0.008, wall_t, h - 0.06), r_mat, rear_parent, bevel=0.003)
        for rx in (-panel_w * 0.5 - 0.006, panel_w * 0.5 + 0.006):
            add_box(f"DecorativeStrip_R_{rx:.2f}", (rx, hd - 0.008, h / 2.0), (0.022, 0.022, h - 0.04), trim_mat, interior, bevel=0.002)

        # Left & Right multi-panel walls (2 panels + gunmetal vertical mullion/reveal strip)
        side_panel_d = (d - 0.08) / 2.0
        left_parent = make_empty("LeftWall", interior)
        right_parent = make_empty("RightWall", interior)
        for idx, py in enumerate((-side_panel_d * 0.5 - 0.008, side_panel_d * 0.5 + 0.008)):
            l_mat = P["glass_clear"] if slug == "glass-panoramic" else wall_mat
            r_mat = P["glass_clear"] if slug == "glass-panoramic" else wall_mat
            add_box(f"LeftPanel_{idx}", (-hw - 0.01, py, h / 2.0), (wall_t, side_panel_d - 0.008, h - 0.06), l_mat, left_parent, bevel=0.003)
            add_box(f"RightPanel_{idx}", (hw + 0.01, py, h / 2.0), (wall_t, side_panel_d - 0.008, h - 0.06), r_mat, right_parent, bevel=0.003)
        mull_mat = P["gunmetal"] if slug == "glass-panoramic" else trim_mat
        add_box("DecorativeStrip_L", (-hw + 0.008, 0, h / 2.0), (0.028, 0.024, h - 0.04), mull_mat, interior, bevel=0.002)
        add_box("DecorativeStrip_R", (hw - 0.008, 0, h / 2.0), (0.028, 0.024, h - 0.04), mull_mat, interior, bevel=0.002)

        if slug == "industrial-freight":
            # Heavy horizontal crash protection bumpers on walls
            for bz in (0.42, 1.08):
                add_box(f"FreightBumper_Back_{bz}", (0, hd - 0.03, bz), (w - 0.08, 0.055, 0.14), P["safety_amber"], interior, bevel=0.004)
                add_box(f"FreightBumper_L_{bz}", (-hw + 0.03, 0, bz), (0.055, d - 0.12, 0.14), P["safety_amber"], interior, bevel=0.004)
                add_box(f"FreightBumper_R_{bz}", (hw - 0.03, 0, bz), (0.055, d - 0.12, 0.14), P["safety_amber"], interior, bevel=0.004)

    # Front return wall framing (brushed gunmetal outer architectural frame separating cabin from light walls)
    front_framing = make_empty("FrontFraming", interior)
    return_w = max(0.08, (w - door_w) / 2.0)
    add_box("FrontReturn_L", (-door_w / 2.0 - return_w / 2.0, -hd - 0.01, h / 2.0), (return_w, 0.05, h), P["gunmetal"], front_framing, bevel=0.003)
    add_box("FrontReturn_R", (door_w / 2.0 + return_w / 2.0, -hd - 0.01, h / 2.0), (return_w, 0.05, h), P["gunmetal"], front_framing, bevel=0.003)
    header_h = max(0.14, h - door_h)
    add_box("FrontHeader", (0, -hd - 0.01, door_h + header_h / 2.0), (w + 0.04, 0.055, header_h), P["gunmetal"], front_framing, bevel=0.003)

    # Ceiling & LED Diffuser Assembly
    ceiling = make_empty("Ceiling", interior, (0, 0, h - 0.03))
    add_box("CeilingCofferFrame", (0, 0, 0.02), (w - 0.04, d - 0.04, 0.04), P["frame_dark"], ceiling, bevel=0.003)
    lighting_group = make_empty("Lighting", interior, (0, 0, h - 0.055))
    for lx in (-w * 0.26, 0.0, w * 0.26):
        add_box(f"CeilingDiffuser_{lx:.2f}", (lx, 0, 0), (w * 0.18, d - 0.26, 0.022), P["led_warm"], lighting_group, bevel=0.002)

    # Mirror (Rear upper on passenger/residential/hospital models; vertical feature mirror strip on panoramic)
    if slug not in ("industrial-freight", "capsule-elevator"):
        mirror_h = h - 0.28 if slug == "luxury-residential" else (h * 0.56 if slug == "glass-panoramic" else h * 0.52)
        mirror_w = w * 0.28 if slug == "glass-panoramic" else w * 0.68
        mirror_z = h * 0.52 if slug == "luxury-residential" else h * 0.62
        mirror_obj = make_empty("Mirror", interior)
        add_box("MirrorPane", (0, hd - 0.022, mirror_z), (mirror_w, 0.012, mirror_h), P["mirror"], mirror_obj, bevel=0.002)
        add_box("MirrorFrame", (0, hd - 0.018, mirror_z), (mirror_w + 0.03, 0.018, mirror_h + 0.03), trim_mat, mirror_obj, bevel=0.002)

    # Handrails + Standoff Brackets
    if slug != "industrial-freight":
        hr_group = make_empty("Handrails", interior)
        rail_h = 0.90
        add_cylinder("RearHandrail", (0, hd - 0.085, rail_h), 0.020, w * 0.72, trim_mat, hr_group, rot=(0, math.pi / 2.0, 0), bevel=0.002)
        for bx in (-w * 0.28, w * 0.28):
            add_cylinder(f"HandrailBracket_R_{bx:.2f}", (bx, hd - 0.048, rail_h), 0.011, 0.075, trim_mat, hr_group, rot=(math.pi / 2.0, 0, 0), bevel=0.001)
        if slug in ("hospital-elevator", "commercial-passenger"):
            for sx in (-1, 1):
                add_cylinder(f"SideHandrail_{'L' if sx < 0 else 'R'}", (sx * (hw - 0.085), 0.04, rail_h), 0.020, d * 0.68, trim_mat, hr_group, rot=(math.pi / 2.0, 0, 0), bevel=0.002)

    # Accessories: Ventilation Grille + Info Screen
    add_box("VentGrille", (0, hd - 0.02, h - 0.12), (w * 0.45, 0.015, 0.04), P["titanium"], interior, bevel=0.001)

    # ---- 3. DOOR ASSEMBLY (DARK #343D46 GUNMETAL FRAME · #929DA8 STAINLESS DOORS · #121820 EDGES) ----
    door_asm = make_empty("DoorAssembly", root)
    frame_grp = make_empty("DoorFrame", door_asm)
    jamb_w = 0.105
    add_box("DoorFrame_LeftJamb", (-door_w / 2.0 - jamb_w / 2.0, -hd - 0.055, door_h / 2.0), (jamb_w, 0.085, door_h + 0.08), P["gunmetal"], frame_grp, bevel=0.004)
    add_box("DoorFrame_RightJamb", (door_w / 2.0 + jamb_w / 2.0, -hd - 0.055, door_h / 2.0), (jamb_w, 0.085, door_h + 0.08), P["gunmetal"], frame_grp, bevel=0.004)
    add_box("DoorFrame_TopHeader", (0, -hd - 0.055, door_h + 0.055), (door_w + jamb_w * 2.0, 0.085, 0.11), P["gunmetal"], frame_grp, bevel=0.004)
    add_box("DoorTrack", (0, -hd - 0.03, door_h + 0.06), (w + 0.12, 0.09, 0.08), P["guide_rail"], door_asm, bevel=0.002)

    # Grooved Threshold Sill
    thresh = make_empty("Threshold", door_asm, (0, -hd - 0.04, 0.004))
    for gy in (-0.018, 0.018):
        add_box(f"SillRib_{gy:.3f}", (0, gy, 0), (door_w + 0.12, 0.024, 0.012), P["guide_rail"], thresh, bevel=0.001)

    # Doors (centred pivot + crisp dark #121820 center meeting vertical stiles)
    if slug == "hospital-elevator":
        leaf_w = door_w * 0.52
        ld = add_box("LeftDoor", (-door_w * 0.25, -hd - 0.028, door_h / 2.0), (leaf_w - 0.006, 0.038, door_h - 0.02), door_mat, door_asm, bevel=0.003)
        rd = add_box("RightDoor", (door_w * 0.25, -hd - 0.072, door_h / 2.0), (leaf_w - 0.006, 0.038, door_h - 0.02), door_mat, door_asm, bevel=0.003)
        add_box("DoorEdge_L", (leaf_w * 0.5 - 0.008, 0, 0), (0.014, 0.042, door_h - 0.02), P["door_edge"], ld, bevel=0.001)
        add_box("DoorEdge_R", (-leaf_w * 0.5 + 0.008, 0, 0), (0.014, 0.042, door_h - 0.02), P["door_edge"], rd, bevel=0.001)
    elif slug == "industrial-freight":
        leaf_w = door_w * 0.5
        ld = add_box("LeftDoor", (-leaf_w * 0.5, -hd - 0.035, door_h / 2.0), (leaf_w - 0.008, 0.055, door_h - 0.02), P["titanium"], door_asm, bevel=0.004)
        rd = add_box("RightDoor", (leaf_w * 0.5, -hd - 0.035, door_h / 2.0), (leaf_w - 0.008, 0.055, door_h - 0.02), P["titanium"], door_asm, bevel=0.004)
        add_box("DoorEdge_L", (leaf_w * 0.5 - 0.009, 0, 0), (0.016, 0.059, door_h - 0.02), P["door_edge"], ld, bevel=0.001)
        add_box("DoorEdge_R", (-leaf_w * 0.5 + 0.009, 0, 0), (0.016, 0.059, door_h - 0.02), P["door_edge"], rd, bevel=0.001)
        add_box("FreightGateVision_L", (0, -0.028, 0.32), (0.18, 0.015, 0.42), P["glass_smoked"], ld, bevel=0.002)
        add_box("FreightGateVision_R", (0, -0.028, 0.32), (0.18, 0.015, 0.42), P["glass_smoked"], rd, bevel=0.002)
    else:
        leaf_w = door_w * 0.5
        ld = add_box("LeftDoor", (-leaf_w * 0.5, -hd - 0.032, door_h / 2.0), (leaf_w - 0.008, 0.04, door_h - 0.02), door_mat, door_asm, bevel=0.003)
        rd = add_box("RightDoor", (leaf_w * 0.5, -hd - 0.032, door_h / 2.0), (leaf_w - 0.008, 0.04, door_h - 0.02), door_mat, door_asm, bevel=0.003)
        add_box("DoorEdge_L", (leaf_w * 0.5 - 0.009, 0, 0), (0.014, 0.044, door_h - 0.02), P["door_edge"], ld, bevel=0.001)
        add_box("DoorEdge_R", (-leaf_w * 0.5 + 0.009, 0, 0), (0.014, 0.044, door_h - 0.02), P["door_edge"], rd, bevel=0.001)

    # ---- 4. CONTROL PANEL (COP WITH NAMED FLOOR BUTTONS) ----
    cop_root = make_empty("ControlPanel", root, (hw - 0.032, -hd * 0.42, 1.25))
    add_box("COP_Plate", (0, 0, 0), (0.022, 0.24, 1.18), P["shaft_steel"], cop_root, bevel=0.003)
    add_box("DigitalDisplay", (-0.012, 0, 0.42), (0.012, 0.16, 0.24), P["screen_dark"], cop_root, bevel=0.002)
    add_box("COP_BraillePlate", (-0.012, -0.075, -0.05), (0.008, 0.025, 0.46), P["gold"], cop_root, bevel=0.001)

    btn_names = ["Button_G", "Button_01", "Button_02", "Button_03", "Button_04", "Button_05", "Button_06", "Button_07"]
    for idx, bname in enumerate(btn_names):
        row = idx // 2
        col = idx % 2
        by = -0.045 + col * 0.09
        bz = -0.22 + row * 0.105
        # Bezel + physical movable button cap
        add_cylinder(f"Bezel_{bname}", (-0.011, by, bz), 0.022, 0.008, P["stainless"], cop_root, rot=(0, math.pi / 2.0, 0), segs=18, bevel=0.001)
        add_cylinder(bname, (-0.015, by, bz), 0.017, 0.009, P["led_cyan"], cop_root, rot=(0, math.pi / 2.0, 0), segs=18, bevel=0.001)

    # Utility buttons (Door Open, Door Close, Alarm, Comm)
    for idx, (uname, umat) in enumerate([
        ("Button_DoorOpen", P["led_warm"]),
        ("Button_DoorClose", P["led_warm"]),
        ("Button_Alarm", P["safety_amber"]),
        ("Button_Comm", P["led_cyan"]),
    ]):
        col = idx % 2
        row = idx // 2
        add_cylinder(uname, (-0.015, -0.045 + col * 0.09, -0.36 - row * 0.095), 0.016, 0.009, umat, cop_root, rot=(0, math.pi / 2.0, 0), segs=16, bevel=0.001)

    # ---- 5. MECHANICAL ASSEMBLY (DISTINCT PER LIFT CLASS + EXPLODABLE) ----
    mech = make_empty("MechanicalAssembly", root)

    # Guide Rails (always present on left/right of shaft envelope)
    add_t_rail("GuideRail_Left", (-hw - 0.22, 0.02, -0.4), h + 1.8, P["steel_machined"], mech, rot_z=-math.pi / 2.0)
    add_t_rail("GuideRail_Right", (hw + 0.22, 0.02, -0.4), h + 1.8, P["steel_machined"], mech, rot_z=math.pi / 2.0)

    # Safety Gear blocks mounted beneath cabin base
    for sx in (-1, 1):
        add_box(f"SafetyGear_{'L' if sx < 0 else 'R'}", (sx * (hw + 0.14), 0.02, -0.14), (0.14, 0.18, 0.16), P["safety_red"], mech, bevel=0.003)

    # Door Operator header drive on top front of cabin
    add_box("DoorOperator", (0, -hd - 0.02, h + 0.12), (door_w + 0.24, 0.16, 0.14), P["steel_machined"], mech, bevel=0.003)
    add_cylinder("DoorOperatorMotor", (-door_w * 0.35, -hd - 0.02, h + 0.12), 0.06, 0.22, P["frame_dark"], mech, rot=(0, math.pi / 2.0, 0), bevel=0.002)

    # Shaft Buffers at pit level
    for sx in (-0.42, 0.42):
        add_cylinder(f"PitBuffer_{sx:.2f}", (sx, 0.02, -0.52), 0.065, 0.34, P["safety_amber"], mech, bevel=0.002)

    if slug == "hydraulic-elevator":
        # Visible telescopic hydraulic cylinder & ram beside the sling + power pack
        add_cylinder("HydraulicCylinderOuter", (-hw - 0.34, 0.06, 0.45), 0.085, 1.9, P["frame_dark"], mech, bevel=0.003)
        add_cylinder("HydraulicPistonRam", (-hw - 0.34, 0.06, 1.55), 0.055, 1.8, P["stainless"], mech, bevel=0.002)
        add_box("HydraulicPowerPack", (-hw - 0.56, 0.36, 0.35), (0.38, 0.44, 0.72), P["titanium"], mech, bevel=0.004)
    else:
        # Traction machine / MRL flat PMSM or heavy geared motor + counterweight + ropes
        if slug == "machine-room-less":
            # Compact MRL pancake PMSM motor mounted on top of right guide rail
            add_cylinder("TractionMotor", (hw + 0.12, 0.02, h + 0.92), 0.24, 0.18, P["frame_dark"], mech, rot=(0, math.pi / 2.0, 0), bevel=0.004)
            add_cylinder("DriveSheave", (hw + 0.02, 0.02, h + 0.92), 0.19, 0.09, P["gold"], mech, rot=(0, math.pi / 2.0, 0), bevel=0.003)
        else:
            add_cylinder("TractionMotor", (-0.28, 0.05, h + 1.05), 0.26, 0.44, P["frame_dark"], mech, rot=(0, math.pi / 2.0, 0), bevel=0.005)
            add_cylinder("DriveSheave", (0.12, 0.05, h + 1.05), 0.28, 0.12, P["gold"], mech, rot=(0, math.pi / 2.0, 0), bevel=0.003)

        # Counterweight frame behind cabin
        cw_group = make_empty("Counterweight", mech, (0, hd + 0.34, h * 0.48))
        add_box("CW_Frame", (0, 0, 0), (w * 0.52, 0.12, 1.35), P["shaft_steel"], cw_group, bevel=0.004)
        for wz in (-0.38, -0.18, 0.02, 0.22, 0.42):
            add_box(f"CW_Block_{wz:.2f}", (0, 0, wz), (w * 0.44, 0.14, 0.14), P["guide_rail"], cw_group, bevel=0.002)

        # Suspension ropes (4 darker high-contrast parallel steel cables)
        for rx in (-0.12, -0.04, 0.04, 0.12):
            add_cylinder(f"SuspensionRope_{rx:.2f}", (rx, 0.02, h + 0.65), 0.011, 0.95, P["cable_steel"], mech, segs=10, bevel=0)

    # Controller, Overspeed Governor, ARD & Optical Sensors
    add_box("ControllerCabinet", (hw + 0.36, -0.25, h + 0.45), (0.24, 0.42, 0.72), P["titanium"], mech, bevel=0.004)
    add_box("ARD_Unit", (hw + 0.36, 0.24, h + 0.25), (0.20, 0.32, 0.42), P["safety_amber"], mech, bevel=0.003)
    add_cylinder("OverspeedGovernor", (-hw - 0.24, -0.18, h + 0.85), 0.14, 0.06, P["safety_red"], mech, rot=(0, math.pi / 2.0, 0), bevel=0.002)
    add_box("ShaftSensorBar", (-hw - 0.10, -hd + 0.15, h * 0.82), (0.04, 0.08, 0.22), P["led_cyan"], mech, bevel=0.001)

    # Save editable .blend and export Draco GLB
    blend_path = os.path.join(BLEND_DIR, f"lift_{slug.replace('-', '_')}.blend")
    glb_path = os.path.join(GLB_DIR, f"{slug}.glb")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"Exported {glb_path} ({os.path.getsize(glb_path) // 1024} KB)")


# ---------------------------------------------------------------------------
# Continuous 8-Floor Architectural Lobby, Shaft & Rooftop Model
# ---------------------------------------------------------------------------
def build_showroom_building():
    reset_scene()
    P = get_material_palette()

    root = make_empty("ShowroomWorld")

    # ---- GROUND LOBBY ARCHITECTURE (Z = 0) — High-Contrast Architectural Hierarchy ----
    # Walls (#F3F4F6 Pearl White) > Concrete Floor & Pilasters (#C8CDD2) > Stainless Doors (#929DA8) > Gunmetal Frame (#343D46) > Shaft (#242D36)
    lobby = make_empty("LobbyEnvironment", root)
    add_box("LobbyMarbleFloor", (0, -3.2, -0.05), (14.0, 9.6, 0.10), P["frost_arch"], lobby, bevel=0.002, uv_scale=3.0)
    # Recessed dark gunmetal threshold & floor inlay lines leading clearly to portal
    add_box("LobbyThresholdPlate", (0, 0.02, 0.006), (1.72, 0.24, 0.012), P["gunmetal"], lobby, bevel=0.001)
    add_box("LobbyFloorTrim_L", (-1.15, -3.2, 0.005), (0.045, 7.2, 0.01), P["gunmetal"], lobby, bevel=0)
    add_box("LobbyFloorTrim_R", (1.15, -3.2, 0.005), (0.045, 7.2, 0.01), P["gunmetal"], lobby, bevel=0)

    # Pearl White Architectural Walls + Concrete Shadow Pilasters + Sealed Return Walls + Gunmetal Portal Frame
    for sx in (-1, 1):
        add_box(f"LobbyWall_{sx}", (sx * 4.05, 0.10, 1.98), (5.2, 0.20, 3.96), P["white_arch"], lobby, bevel=0.004)
        add_box(f"LobbyReturnWall_{sx}", (sx * 1.18, 0.04, 1.98), (0.62, 0.18, 3.96), P["white_arch"], lobby, bevel=0.004)
        add_box(f"LobbyPilaster_{sx}", (sx * 1.56, -0.02, 1.98), (0.36, 0.18, 3.96), P["frost_arch"], lobby, bevel=0.003)
        add_box(f"LobbyOuterPilaster_{sx}", (sx * 3.85, -0.25, 1.98), (0.42, 0.52, 3.96), P["frost_arch"], lobby, bevel=0.004)
        add_box(f"LobbyCoveLED_{sx}", (sx * 1.36, -0.06, 1.82), (0.024, 0.035, 3.55), P["led_warm"], lobby, bevel=0.001)
        add_box(f"LobbyPortalJamb_{sx}", (sx * 0.78, -0.06, 1.32), (0.24, 0.30, 2.64), P["gunmetal"], lobby, bevel=0.004)

    # Dark Brushed Gunmetal Header (#343D46), Sealed Transom Jamb Backing, Arctic Cyan Display (#00B8D9), Warm Ceiling
    add_box("LobbyPortalHeader", (0, -0.06, 2.75), (1.80, 0.30, 0.24), P["gunmetal"], lobby, bevel=0.004)
    add_box("LobbyPortalRevealTop", (0, -0.03, 2.53), (1.36, 0.22, 0.22), P["gunmetal"], lobby, bevel=0.002)
    add_box("LobbyPortalBronzeInlay", (0, -0.215, 2.64), (1.80, 0.014, 0.018), P["bronze"], lobby, bevel=0.001)
    add_box("LobbyTransomHousing", (0, -0.212, 2.76), (0.46, 0.025, 0.13), P["door_edge"], lobby, bevel=0.002)
    add_box("LobbyTransomScreen", (0, -0.222, 2.76), (0.38, 0.01, 0.085), P["led_cyan"], lobby, bevel=0.001)
    add_box("LobbyUpperFacade", (0, 0.06, 3.36), (2.30, 0.18, 0.98), P["frost_arch"], lobby, bevel=0.004)
    add_box("LobbyCeilingSlab", (0, -3.4, 3.95), (13.6, 7.6, 0.20), P["white_arch"], lobby, bevel=0.004)
    for cx in (-2.4, 0.0, 2.4):
        add_box(f"LobbyCeilingLight_{cx:.1f}", (cx, -2.5, 3.83), (0.14, 4.6, 0.03), P["led_warm"], lobby, bevel=0.001)

    # Wall-Mounted Dark Gunmetal & Metallic LOP with Arctic Cyan Ring (#00B8D9)
    lop = make_empty("Lobby_LOP", lobby, (1.14, -0.06, 1.15))
    add_box("LOP_Backplate", (0, 0, 0), (0.16, 0.038, 0.44), P["stainless"], lop, bevel=0.003)
    add_box("LOP_GlassFace", (0, -0.020, 0), (0.13, 0.014, 0.40), P["shaft_steel"], lop, bevel=0.002)
    add_cylinder("LOP_CallRing_Up", (0, -0.028, 0.02), 0.026, 0.008, P["led_cyan"], lop, rot=(math.pi / 2.0, 0, 0), segs=18, bevel=0.001)
    add_cylinder("LOP_CallButton_Up", (0, -0.032, 0.02), 0.020, 0.010, P["gunmetal"], lop, rot=(math.pi / 2.0, 0, 0), segs=18, bevel=0.001)

    # ---- CONTINUOUS 7-FLOOR INDUSTRIAL STEEL & BLUE GLASS SKYSCRAPER SHAFT ----
    shaft = make_empty("HoistwayShaft", root)
    shaft_h = FLOOR_COUNT * FLOOR_HEIGHT + 1.8
    shaft_w = 2.60
    shaft_d = 2.40
    shaft_cy = 1.28

    # 4 Industrial Steel (#242D36) Shaft Columns
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(
                f"ShaftColumn_{sx}_{sy}",
                (sx * (shaft_w / 2.0), shaft_cy + sy * (shaft_d / 2.0), shaft_h / 2.0 - 0.5),
                (0.15, 0.15, shaft_h),
                P["shaft_steel"],
                shaft,
                bevel=0.003,
            )

    # Polished Metallic Steel Guide Rails (#596773) inside Shaft
    add_t_rail("ShaftRail_Left", (-1.12, shaft_cy, -0.4), shaft_h, P["guide_rail"], shaft, rot_z=-math.pi / 2.0)
    add_t_rail("ShaftRail_Right", (1.12, shaft_cy, -0.4), shaft_h, P["guide_rail"], shaft, rot_z=math.pi / 2.0)

    # Subtle Blue-Tinted Transparent Glass Shaft Walls with Structural Edge Contrast
    add_box("ShaftGlass_Rear", (0, shaft_cy + shaft_d / 2.0, shaft_h / 2.0), (shaft_w - 0.16, 0.02, shaft_h - 0.5), P["glass_clear"], shaft, bevel=0)
    add_box("ShaftGlass_Left", (-shaft_w / 2.0, shaft_cy, shaft_h / 2.0), (0.02, shaft_d - 0.16, shaft_h - 0.5), P["glass_clear"], shaft, bevel=0)
    add_box("ShaftGlass_Right", (shaft_w / 2.0, shaft_cy, shaft_h / 2.0), (0.02, shaft_d - 0.16, shaft_h - 0.5), P["glass_clear"], shaft, bevel=0)

    # Per-Floor Contrasting Atrium Slabs, Steel Shaft Collars (#242D36), Gunmetal Portal & Stainless Doors (#929DA8) + Dark Seam (#121820)
    for f in range(FLOOR_COUNT):
        fz = f * FLOOR_HEIGHT
        fl_group = make_empty(f"FloorLevel_{f}", shaft, (0, 0, fz))
        if f > 0:
            if f == FLOOR_COUNT - 1:
                add_box(f"FloorSlab_{f}", (0, -2.35, -0.10), (11.2, 4.5, 0.20), P["frost_arch"], fl_group, bevel=0.003)
            else:
                add_box(f"FloorWingL_{f}", (-3.5, -1.6, -0.09), (4.2, 3.6, 0.18), P["white_arch"], fl_group, bevel=0.003)
                add_box(f"FloorWingR_{f}", (3.9, -1.6, -0.09), (3.6, 3.6, 0.18), P["white_arch"], fl_group, bevel=0.003)
                collar_b = 0.22
                add_box(f"ShaftCollarBack_{f}", (0, shaft_cy + shaft_d / 2.0 + collar_b / 2.0, -0.08), (shaft_w + collar_b * 2.0, collar_b, 0.16), P["shaft_steel"], fl_group, bevel=0.002)
                add_box(f"ShaftCollarLeft_{f}", (-shaft_w / 2.0 - collar_b / 2.0, shaft_cy, -0.08), (collar_b, shaft_d, 0.16), P["shaft_steel"], fl_group, bevel=0.002)
                add_box(f"ShaftCollarRight_{f}", (shaft_w / 2.0 + collar_b / 2.0, shaft_cy, -0.08), (collar_b, shaft_d, 0.16), P["shaft_steel"], fl_group, bevel=0.002)
                add_box(f"ShaftCollarFront_{f}", (0, -0.06, -0.08), (shaft_w + collar_b * 2.0, collar_b, 0.16), P["shaft_steel"], fl_group, bevel=0.002)
            # Clean Gunmetal Slab Edge Trim + Gunmetal Landing Portal Jambs & Header
            add_box(f"FloorEdgeTrim_{f}", (0, 0.04, 0.02), (9.8, 0.06, 0.055), P["gunmetal"], fl_group, bevel=0.002)
            for sx in (-1, 1):
                add_box(f"LandingJamb_{f}_{sx}", (sx * 0.72, -0.02, 1.25), (0.13, 0.16, 2.50), P["gunmetal"], fl_group, bevel=0.003)
            add_box(f"LandingHeader_{f}", (0, -0.02, 2.56), (1.58, 0.16, 0.14), P["gunmetal"], fl_group, bevel=0.003)

        if f in (0, FLOOR_COUNT - 1):
            ld_f = add_box(f"LandingLeftDoor_{f}", (-0.32, 0.04, 1.22), (0.632, 0.036, 2.42), P["stainless"], fl_group, bevel=0.003)
            rd_f = add_box(f"LandingRightDoor_{f}", (0.32, 0.04, 1.22), (0.632, 0.036, 2.42), P["stainless"], fl_group, bevel=0.003)
            add_box(f"LandingDoorEdge_L_{f}", (0.310, 0, 0), (0.015, 0.042, 2.42), P["door_edge"], ld_f, bevel=0.001)
            add_box(f"LandingDoorEdge_R_{f}", (-0.310, 0, 0), (0.015, 0.042, 2.42), P["door_edge"], rd_f, bevel=0.001)
        add_box(f"ShaftCoveStrip_{f}", (-1.22, shaft_cy - 0.85, 1.75), (0.022, 0.03, 2.8), P["led_warm"], fl_group, bevel=0)
        add_box(f"ShaftFloorBeacon_{f}", (1.38, -0.15, 2.35), (0.14, 0.04, 0.14), P["led_cyan"], fl_group, bevel=0)

    # Overhead Traction Machine Deck above Floor 06 Rooftop
    machine_z = FLOOR_COUNT * FLOOR_HEIGHT + 0.6
    machine_deck = make_empty("ShaftMachineDeck", shaft, (0, shaft_cy, machine_z))
    add_box("MachineDeckSlab", (0, 0, -0.1), (shaft_w + 0.4, shaft_d + 0.4, 0.18), P["shaft_steel"], machine_deck, bevel=0.003)
    add_cylinder("TopTractionMotor", (-0.36, 0, 0.34), 0.30, 0.52, P["gunmetal"], machine_deck, rot=(0, math.pi / 2.0, 0), bevel=0.004)
    add_cylinder("TopDriveSheave", (0.14, 0, 0.34), 0.34, 0.14, P["chrome"], machine_deck, rot=(0, math.pi / 2.0, 0), bevel=0.003)
    add_cylinder("TopDiverterPulley", (0.14, 0.62, 0.18), 0.22, 0.12, P["guide_rail"], machine_deck, rot=(0, math.pi / 2.0, 0), bevel=0.003)

    # ---- FLOOR 06 ROOFTOP TERRACE BALUSTRADE & ARCHITECTURAL CANOPY ----
    rooftop = make_empty("RooftopTerrace", root, (0, 0, (FLOOR_COUNT - 1) * FLOOR_HEIGHT))
    add_box("RooftopParapetGlass", (0, -4.55, 0.55), (10.8, 0.03, 1.10), P["glass_clear"], rooftop, bevel=0)
    add_box("RooftopParapetRail", (0, -4.55, 1.12), (10.9, 0.06, 0.045), P["bronze"], rooftop, bevel=0.002)
    for px in (-4.8, -2.4, 0.0, 2.4, 4.8):
        add_box(f"RooftopPost_{px:.1f}", (px, -4.55, 0.56), (0.06, 0.06, 1.12), P["gunmetal"], rooftop, bevel=0.002)
    add_box("RooftopCanopyBeam_L", (-3.8, -2.2, 3.65), (0.18, 4.6, 0.18), P["gunmetal"], rooftop, bevel=0.003)
    add_box("RooftopCanopyBeam_R", (3.8, -2.2, 3.65), (0.18, 4.6, 0.18), P["gunmetal"], rooftop, bevel=0.003)
    add_box("RooftopCanopyFascia", (0, -4.4, 3.65), (7.8, 0.24, 0.22), P["frost_arch"], rooftop, bevel=0.004)

    blend_path = os.path.join(BLEND_DIR, "showroom_lobby_shaft.blend")
    glb_path = os.path.join(GLB_DIR, "showroom_lobby_shaft.glb")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"Exported {glb_path} ({os.path.getsize(glb_path) // 1024} KB)")


ELEVATOR_SPECS = [
    {"slug": "luxury-residential", "width": 1.24, "depth": 1.38, "height": 2.38, "door_w": 0.90, "door_h": 2.12, "wall_mat": "walnut", "trim_mat": "bronze", "floor_mat": "carrara", "door_mat": "stainless"},
    {"slug": "commercial-passenger", "width": 1.62, "depth": 1.50, "height": 2.48, "door_w": 1.10, "door_h": 2.18, "wall_mat": "stainless", "trim_mat": "gunmetal", "floor_mat": "granite", "door_mat": "stainless"},
    {"slug": "glass-panoramic", "width": 1.48, "depth": 1.56, "height": 2.45, "door_w": 1.00, "door_h": 2.15, "wall_mat": "stainless", "trim_mat": "bronze", "floor_mat": "carrara", "door_mat": "stainless"},
    {"slug": "hospital-elevator", "width": 1.52, "depth": 2.38, "height": 2.42, "door_w": 1.22, "door_h": 2.18, "wall_mat": "stainless", "trim_mat": "gunmetal", "floor_mat": "travertine", "door_mat": "stainless"},
    {"slug": "industrial-freight", "width": 2.08, "depth": 2.42, "height": 2.52, "door_w": 1.55, "door_h": 2.25, "wall_mat": "platinum", "trim_mat": "gunmetal", "floor_mat": "checker", "door_mat": "titanium"},
    {"slug": "capsule-elevator", "width": 1.54, "depth": 1.66, "height": 2.50, "door_w": 1.00, "door_h": 2.16, "wall_mat": "glass_clear", "trim_mat": "bronze", "floor_mat": "carrara", "door_mat": "glass_clear"},
    {"slug": "hydraulic-elevator", "width": 1.20, "depth": 1.32, "height": 2.32, "door_w": 0.88, "door_h": 2.08, "wall_mat": "walnut", "trim_mat": "bronze", "floor_mat": "travertine", "door_mat": "stainless"},
    {"slug": "machine-room-less", "width": 1.56, "depth": 1.46, "height": 2.44, "door_w": 1.04, "door_h": 2.16, "wall_mat": "stainless", "trim_mat": "gunmetal", "floor_mat": "granite", "door_mat": "stainless"},
]


def main():
    build_showroom_building()
    for spec in ELEVATOR_SPECS:
        build_elevator_model(spec)
    print("All LAVISH Blender source files (.blend) and optimized GLB models built successfully!")


if __name__ == "__main__":
    main()
