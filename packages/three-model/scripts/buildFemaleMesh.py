# Builds packages/three-model/assets/body-model-female.glb, a
# female-proportioned figure, from body-model.glb (Z-Anatomy derivative,
# CC BY-SA 4.0, see docs/licensing/female-anatomical-mesh-license.md). Run
# headless with Blender 4.x/5.x:
#
#   blender -b --factory-startup --python packages/three-model/scripts/buildFemaleMesh.py -- \
#     packages/three-model/assets/body-model.glb <out.glb> [<preview dir>]
#
# The female demo figure is then built from the output exactly like the male
# one:
#
#   blender -b --factory-startup --python packages/three-model/scripts/buildDemoMesh.py -- \
#     packages/three-model/assets/body-model-female.glb packages/three-model/assets/body-demo-female.glb
#
# This is an APPROXIMATION, not female anatomy: Z-Anatomy (from BodyParts3D)
# only has a male body. Two steps:
#
# 1. Muscle thickness: each muscle vertex keeps its nearest point on the
#    skeleton and scales its distance from it by a per-region factor.
#    Upper-body muscles get thinner and the glutes and hip abductors fuller.
# 2. Width: a smooth sideways scale by height narrows the waist and lower
#    ribcage and widens the pelvis and hips (skeleton included). The scale
#    is 1 at the shoulders, so the shoulder joints and arms stay put, and
#    the hip joints move by under a centimetre.
#
# Joints stay (almost) where they are because buildDemoMesh.py's rig, IK
# targets and props are authored against the male joint positions. That
# keeps the region meshes, names and clips all the same.

import math
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# Muscle thickness factor per mesh (1 = unchanged). Female muscle mass is
# relatively lower in the upper body than in the lower body; the hip and
# gluteal region is kept full.
THICKNESS = {
    'region-neck': 0.75,
    'region-traps': 0.7,
    'region-shoulders': 0.8,
    'region-chest': 0.7,
    'region-lats': 0.8,
    'region-middle_back': 0.85,
    'region-lower_back': 0.9,
    'region-biceps': 0.78,
    'region-triceps': 0.8,
    'region-forearms': 0.85,
    'region-abdominals': 0.85,
    'region-glutes': 1.08,
    'region-abductors': 1.08,
    'region-adductors': 1.05,
    'region-quadriceps': 0.95,
    'region-hamstrings': 1.0,
    'region-calves': 0.95,
    'muscle-context': 0.82,
}


# Sideways (x) scale by height (z, metres; the figure stands z up with feet
# at 0): (height, scale) knots, smoothly interpolated, 1 outside.
WIDTH_KNOTS = (
    (0.55, 1.0),
    (0.80, 1.09),
    (0.92, 1.09),
    (1.06, 0.88),
    (1.12, 0.88),
    (1.28, 1.0),
)
# Arms hang beside the torso: tissue this far out from the midline belongs to
# them (between the hips and the armpit) and is not scaled. Hands (below the
# hip) lie further out still. Values match buildDemoMesh.py's arm gate.
ARM_REGIONS = {'region-biceps', 'region-triceps', 'region-forearms'}
ARM_FADE = (0.15, 0.175)
ARM_MIN_Z, ARM_MAX_Z = 0.95, 1.30
HAND_MIN_X, HAND_MAX_Z = 0.2, 0.88


def smoothstep(edge0, edge1, value):
    t = min(max((value - edge0) / (edge1 - edge0), 0.0), 1.0)
    return t * t * (3 - 2 * t)


def width_scale(z):
    knots = WIDTH_KNOTS
    if z <= knots[0][0] or z >= knots[-1][0]:
        return 1.0
    for (z0, s0), (z1, s1) in zip(knots, knots[1:]):
        if z0 <= z <= z1:
            return s0 + (s1 - s0) * smoothstep(z0, z1, z)
    return 1.0


def arm_share(point):
    """1 for tissue that belongs to a hanging arm or hand, 0 for the torso and legs."""
    side = abs(point.x)
    if side > HAND_MIN_X and point.z < HAND_MAX_Z:
        return 1.0
    if ARM_MIN_Z <= point.z <= ARM_MAX_Z:
        return smoothstep(*ARM_FADE, side)
    return 0.0


def widen(obj):
    if obj.name in ARM_REGIONS:
        return
    world = obj.matrix_world
    to_local = world.inverted()
    for vertex in obj.data.vertices:
        point = world @ vertex.co
        scale = 1 + (width_scale(point.z) - 1) * (1 - arm_share(point))
        vertex.co = to_local @ Vector((point.x * scale, point.y, point.z))
    obj.data.update()


def bone_tree(bone):
    world = bone.matrix_world
    vertices = [world @ v.co for v in bone.data.vertices]
    polygons = [list(p.vertices) for p in bone.data.polygons]
    return BVHTree.FromPolygons(vertices, polygons)


def thin(obj, tree, factor):
    world = obj.matrix_world
    to_local = world.inverted()
    moved = 0
    for vertex in obj.data.vertices:
        point = world @ vertex.co
        nearest, _, _, _ = tree.find_nearest(point)
        if nearest is None:
            continue
        vertex.co = to_local @ (nearest + (point - nearest) * factor)
        moved += 1
    obj.data.update()
    return moved


def render_previews(directory):
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.show_cavity = True
    scene.render.resolution_x, scene.render.resolution_y = 480, 720
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.9
    scene.camera = camera
    # The figure faces -y with z up; angle about z of the camera's view.
    for label, angle in (('front', 0), ('side', math.pi / 2), ('back', math.pi), ('three-quarter', math.pi / 4)):
        camera.rotation_euler = (math.pi / 2, 0, angle)
        camera.location = Vector((0, 0, 0.9)) + camera.rotation_euler.to_quaternion() @ Vector((0, 0, 5))
        scene.render.filepath = f'{directory}/{label}.png'
        bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    source, out_path = args[0], args[1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)
    meshes = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
    if 'bone' not in meshes:
        raise SystemExit(f'no `bone` mesh in {source}: {sorted(meshes)}')
    tree = bone_tree(meshes['bone'])
    for name, obj in sorted(meshes.items()):
        if name == 'bone':
            continue
        if name not in THICKNESS:
            raise SystemExit(f'unexpected mesh {name}')
        factor = THICKNESS[name]
        print(f'{name}: x{factor}, {thin(obj, tree, factor)} vertices')
    for obj in meshes.values():
        widen(obj)

    if len(args) > 2:
        render_previews(args[2])

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=False,
        export_materials='EXPORT',
        export_animations=False,
        export_skins=False,
        export_morph=False,
    )


main()
