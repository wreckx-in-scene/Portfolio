import math
import random
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "mascot.glb"
OUTPUT = ROOT / "amogh-mascot.glb"
BLEND = ROOT / "amogh-mascot.blend"
REFERENCES = (
    ROOT.parent / "assets" / "amogh-mascot.png",
    ROOT.parent / "assets" / "amogh-mascot-closeup.png",
)


def material(name, color, roughness=0.8, metallic=0.0):
    item = bpy.data.materials.new(name)
    item.diffuse_color = (*color, 1)
    item.use_nodes = True
    shader = item.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    return item


def rig_object(obj, bone, armature, surface=None):
    if obj.type != "MESH":
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.convert(target="MESH")
        obj = bpy.context.object
    if surface:
        obj.data.materials.append(surface)
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    modifier = obj.modifiers.new("Mascot armature", "ARMATURE")
    modifier.object = armature
    obj.parent = armature
    obj.matrix_parent_inverse = armature.matrix_world.inverted()
    obj.name = obj.name.replace(".001", "")
    return obj


def sphere(name, location, scale, surface, bone, armature, segments=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments, ring_count=rings, location=location
    )
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return rig_object(obj, bone, armature, surface)


def torus(name, location, rotation, radius, thickness, surface, bone, armature):
    bpy.ops.mesh.primitive_torus_add(
        major_segments=48,
        minor_segments=12,
        major_radius=radius,
        minor_radius=thickness,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.object
    obj.name = name
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return rig_object(obj, bone, armature, surface)


def rounded_box(name, location, dimensions, bevel, surface, bone, armature):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    edge = obj.modifiers.new("Soft garment edges", "BEVEL")
    edge.width = bevel
    edge.segments = 4
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=edge.name)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return rig_object(obj, bone, armature, surface)


def line(name, points, width, surface, bone, armature):
    data = bpy.data.curves.new(name, "CURVE")
    data.dimensions = "3D"
    data.resolution_u = 16
    data.bevel_depth = width
    data.bevel_resolution = 4
    spline = data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for point, position in zip(spline.points, points):
        point.co = (*position, 1)
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return rig_object(obj, bone, armature, surface)


def surface_patch(name, rows, surface, bone, armature, columns=20):
    vertices = []
    faces = []
    for z, half_width in rows:
        for index in range(columns + 1):
            x = half_width * (2 * index / columns - 1)
            face = max(0.08, 1 - (x / 0.17) ** 2 - ((z - 1.808) / 0.233) ** 2)
            y = -0.145 * math.sqrt(face) - 0.018
            vertices.append((x, y, z))
    for row in range(len(rows) - 1):
        for column in range(columns):
            start = row * (columns + 1) + column
            faces.extend(
                (
                    (start, start + 1, start + columns + 2),
                    (start, start + columns + 2, start + columns + 1),
                )
            )
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return rig_object(obj, bone, armature, surface)


def sphere_cluster(name, items, surface, bone, armature, segments=8, rings=6):
    vertices = []
    faces = []
    for center, scale in items:
        offset = len(vertices)
        for row in range(rings + 1):
            latitude = -math.pi / 2 + math.pi * row / rings
            for column in range(segments):
                longitude = math.tau * column / segments
                vertices.append(
                    (
                        center[0] + scale[0] * math.cos(latitude) * math.cos(longitude),
                        center[1] + scale[1] * math.cos(latitude) * math.sin(longitude),
                        center[2] + scale[2] * math.sin(latitude),
                    )
                )
        for row in range(rings):
            for column in range(segments):
                a = offset + row * segments + column
                b = offset + row * segments + (column + 1) % segments
                c = offset + (row + 1) * segments + (column + 1) % segments
                d = offset + (row + 1) * segments + column
                faces.extend(((a, b, c), (a, c, d)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return rig_object(obj, bone, armature, surface)


def add_text(name, text, location, size, surface, bone, armature):
    data = bpy.data.curves.new(name, "FONT")
    data.body = text
    data.size = size
    data.align_x = "CENTER"
    data.align_y = "CENTER"
    data.extrude = 0.001
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler.x = math.pi / 2
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    return rig_object(obj, bone, armature, surface)


def add_reference(image_path, name, location, size):
    image = bpy.data.images.load(str(image_path), check_existing=True)
    image.pack()
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_type = "IMAGE"
    obj.data = image
    obj.empty_display_size = size
    obj.location = location
    obj.rotation_euler.x = math.pi / 2
    obj.hide_render = True
    return obj


def add_studio():
    camera_data = bpy.data.cameras.new("Mascot preview camera")
    camera = bpy.data.objects.new("Mascot preview camera", camera_data)
    bpy.context.collection.objects.link(camera)
    camera.location = (0, -4.8, 1.05)
    target = Vector((0, 0, 1.02))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    camera_data.lens = 52
    bpy.context.scene.camera = camera
    for name, location, power, size, color in (
        ("Key", (-2.5, -3.2, 3.4), 450, 3.0, (1.0, 0.82, 0.68)),
        ("Fill", (2.6, -2.0, 2.3), 280, 2.5, (0.72, 0.73, 1.0)),
        ("Rim", (0.6, 1.5, 2.8), 500, 2.0, (0.68, 0.48, 1.0)),
    ):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = power
        data.shape = "DISK"
        data.size = size
        data.color = color
        light = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(light)
        light.location = location
        light.rotation_euler = (target - light.location).to_track_quat("-Z", "Y").to_euler()


def main():
    if not SOURCE.exists():
        raise FileNotFoundError(f"Base rig not found: {SOURCE}")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(SOURCE))
    armature = next((obj for obj in bpy.context.scene.objects if obj.type == "ARMATURE"), None)
    if armature is None:
        raise RuntimeError("The base GLB has no armature.")
    required_bones = {"Head", "Chest", "Spine"}
    missing = required_bones.difference(armature.data.bones.keys())
    if missing:
        raise RuntimeError(f"The base rig is missing required bones: {sorted(missing)}")

    black = material("Frame black", (0.012, 0.011, 0.014), 0.3)
    beard = material("Soft beard", (0.075, 0.047, 0.040), 0.88)
    pocket = material("Hoodie pocket", (0.034, 0.031, 0.037), 0.9)
    thread = material("Hoodie stitching", (0.075, 0.068, 0.076), 0.88)
    badge = material("Twenty-four badge", (0.095, 0.083, 0.083), 0.72)
    sole = material("Sneaker accent", (0.82, 0.81, 0.80), 0.64)
    curls = material("Curly hair detail", (0.012, 0.009, 0.009), 0.58)

    for side in (-1, 1):
        x = side * 0.077
        line(
            "Bold glasses rim",
            tuple(
                (
                    x + 0.066 * math.cos(math.tau * index / 64),
                    -0.191,
                    1.816 + 0.050 * math.sin(math.tau * index / 64),
                )
                for index in range(65)
            ),
            0.0065,
            black,
            "Head",
            armature,
        )
        line(
            "Glasses temple",
            ((x + side * 0.057, -0.177, 1.816), (side * 0.165, -0.146, 1.82)),
            0.0045,
            black,
            "Head",
            armature,
        )
        line(
            "Eyebrow definition",
            ((x - 0.041, -0.161, 1.874), (x, -0.178, 1.884), (x + 0.041, -0.161, 1.876)),
            0.008,
            black,
            "Head",
            armature,
        )
    line(
        "Glasses bridge",
        ((-0.020, -0.183, 1.818), (0, -0.188, 1.821), (0.020, -0.183, 1.818)),
        0.006,
        black,
        "Head",
        armature,
    )

    surface_patch(
        "Chin beard",
        ((1.615, 0.045), (1.635, 0.070), (1.658, 0.083), (1.680, 0.078), (1.696, 0.052)),
        beard,
        "Head",
        armature,
    )
    rng = random.Random(24)
    stubble = []
    for _ in range(90):
        z = rng.uniform(1.625, 1.700)
        width = 0.042 + 0.041 * math.sin((z - 1.625) / 0.075 * math.pi)
        x = rng.uniform(-width, width)
        face = max(0.08, 1 - (x / 0.17) ** 2 - ((z - 1.808) / 0.233) ** 2)
        y = -0.145 * math.sqrt(face) - 0.021
        radius = rng.uniform(0.0015, 0.0028)
        stubble.append(((x, y, z), (radius, radius * 0.55, radius)))
    sphere_cluster("Beard stubble", stubble, beard, "Head", armature, 6, 4)

    hair_curls = []
    golden_angle = math.pi * (3 - math.sqrt(5))
    for index in range(104):
        height = 0.94 - 1.72 * (index + 0.5) / 104
        if height < -0.18:
            continue
        angle = golden_angle * index
        spread = math.sqrt(1 - height * height)
        center = (
            0.164 * spread * math.cos(angle),
            -0.008 - 0.142 * spread * math.sin(angle),
            1.988 + 0.092 * height,
        )
        radius = 0.014 + 0.005 * (0.5 + 0.5 * math.sin(index * 2.7))
        hair_curls.append((center, (radius, radius * 0.8, radius)))
    sphere_cluster("Tight curls", hair_curls, curls, "Head", armature, 10, 7)
    line(
        "Soft moustache",
        ((-0.055, -0.163, 1.715), (-0.028, -0.170, 1.721), (0, -0.172, 1.717),
         (0.028, -0.170, 1.721), (0.055, -0.163, 1.715)),
        0.004,
        beard,
        "Head",
        armature,
    )

    rounded_box(
        "Kangaroo pocket",
        (0, -0.164, 1.132),
        (0.37, 0.018, 0.17),
        0.025,
        pocket,
        "Spine",
        armature,
    )
    line(
        "Pocket top seam",
        ((-0.165, -0.176, 1.219), (0, -0.179, 1.213), (0.165, -0.176, 1.219)),
        0.0025,
        thread,
        "Spine",
        armature,
    )
    torus(
        "Chest badge border",
        (0.127, -0.153, 1.335),
        (math.pi / 2, 0, 0),
        0.037,
        0.003,
        thread,
        "Chest",
        armature,
    )
    add_text("Badge 24", "24", (0.127, -0.160, 1.335), 0.043, badge, "Chest", armature)

    for side in (-1, 1):
        for stripe in range(2):
            x = side * (0.196 + stripe * 0.018)
            line(
                "Sneaker stripe",
                ((x - 0.023, -0.103, 0.086), (x, -0.119, 0.105), (x + 0.024, -0.105, 0.095)),
                0.004,
                sole,
                "FootLeft" if side > 0 else "FootRight",
                armature,
            )

    bpy.context.scene.render.engine = "BLENDER_EEVEE"
    bpy.context.scene.render.resolution_x = 900
    bpy.context.scene.render.resolution_y = 1200
    bpy.context.scene.render.resolution_percentage = 100
    bpy.context.scene.render.image_settings.file_format = "PNG"
    bpy.context.scene.render.filepath = str(ROOT / "mascot-preview.png")
    bpy.ops.export_scene.gltf(
        filepath=str(OUTPUT),
        export_format="GLB",
        export_animations=True,
        export_skins=True,
        export_apply=True,
    )

    if all(path.exists() for path in REFERENCES):
        add_reference(REFERENCES[0], "Full-body mascot reference", (-1.6, 0.65, 1.02), 1.95)
        add_reference(REFERENCES[1], "Close-up mascot reference", (1.4, 0.65, 1.35), 1.45)
    add_studio()
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
    print(f"Exported rigged mascot: {OUTPUT}")
    print(f"Saved editable Blender scene: {BLEND}")


if __name__ == "__main__":
    main()
