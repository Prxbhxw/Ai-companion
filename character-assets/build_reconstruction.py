"""Bake the photo-based kitten surface and export a compact continuous 3D asset."""
from pathlib import Path
import math

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parent
CACHE = ROOT / "reconstruction-cache"
OUTPUT = ROOT / "reconstructed"
OUTPUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 5
scene.cycles.use_denoising = False
scene.view_settings.view_transform = 'Standard'

def link(tree, output, target):
    tree.links.new(output, target)

def scalar(tree, operation, x, y):
    node = tree.nodes.new('ShaderNodeMath')
    node.operation = operation
    for index, value in enumerate((x, y)):
        if isinstance(value, (int, float)):
            node.inputs[index].default_value = value
        else:
            link(tree, value, node.inputs[index])
    return node.outputs[0]

def vector(tree, operation, x, y):
    node = tree.nodes.new('ShaderNodeVectorMath')
    node.operation = operation
    for index, value in enumerate((x, y)):
        if isinstance(value, (tuple, list)):
            node.inputs[index].default_value = value
        else:
            link(tree, value, node.inputs[index])
    return node.outputs['Value'] if operation == 'DOT_PRODUCT' else node.outputs['Vector']

data = np.load(CACHE / 'hull.npz')
mesh = bpy.data.meshes.new('Continuous reconstructed surface')
mesh.from_pydata(data['points'].tolist(), [], data['faces'].tolist())
mesh.update()
kitten = bpy.data.objects.new('Reference-textured knight kitten', mesh)
scene.collection.objects.link(kitten)
bpy.context.view_layer.objects.active = kitten
kitten.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')
smooth = kitten.modifiers.new('Surface cleanup', 'SMOOTH')
smooth.factor, smooth.iterations = .5, 3
bpy.ops.object.modifier_apply(modifier=smooth.name)
decimate = kitten.modifiers.new('Real-time topology', 'DECIMATE')
decimate.ratio = .45
bpy.ops.object.modifier_apply(modifier=decimate.name)
for face in kitten.data.polygons:
    face.use_smooth = True
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=.006)
bpy.ops.object.mode_set(mode='OBJECT')

projection = bpy.data.materials.new('Reference projection • editable')
projection.use_nodes = True
kitten.data.materials.append(projection)
tree = projection.node_tree
tree.nodes.clear()
output = tree.nodes.new('ShaderNodeOutputMaterial')
emission = tree.nodes.new('ShaderNodeEmission')
link(tree, emission.outputs[0], output.inputs['Surface'])
geometry = tree.nodes.new('ShaderNodeNewGeometry')
position, normal = geometry.outputs['Position'], geometry.outputs['Normal']
v = scalar(tree, 'ADD', scalar(tree, 'MULTIPLY', vector(tree, 'DOT_PRODUCT', position, (0,0,1)), 228/1024), 1-924/1024)
weighted = None
total = None
for name, angle, power, multiplier in [('front', 0, 12, 1.45), ('side', 57, 10, 1),
                                       ('back', 180, 9, 1), ('right', 278, 10, .85)]:
    a = math.radians(angle)
    camera_normal = (math.sin(a),-math.cos(a),0)
    right = (math.cos(a), math.sin(a), 0)
    u = scalar(tree, 'ADD', scalar(tree, 'MULTIPLY', vector(tree, 'DOT_PRODUCT', position, right), 228/512), .5)
    coords = tree.nodes.new('ShaderNodeCombineXYZ')
    link(tree, u, coords.inputs['X'])
    link(tree, v, coords.inputs['Y'])
    photo = tree.nodes.new('ShaderNodeTexImage')
    photo.label = name
    photo.image = bpy.data.images.load(str(CACHE / f'{name}.png'))
    photo.image.pack()
    photo.extension = 'EXTEND'
    link(tree, coords.outputs[0], photo.inputs['Vector'])
    weight = scalar(tree, 'MULTIPLY',
                    scalar(tree, 'POWER', scalar(tree, 'MAXIMUM', vector(tree, 'DOT_PRODUCT', normal, camera_normal), 0), power), multiplier)
    weight = scalar(tree, 'ADD', weight, .000009)
    scale = tree.nodes.new('ShaderNodeVectorMath')
    scale.operation = 'SCALE'
    link(tree, photo.outputs['Color'], scale.inputs[0])
    link(tree, weight, scale.inputs['Scale'])
    weighted = scale.outputs['Vector'] if weighted is None else vector(tree, 'ADD', weighted, scale.outputs['Vector'])
    total = weight if total is None else scalar(tree, 'ADD', total, weight)
final_color = tree.nodes.new('ShaderNodeVectorMath')
final_color.operation = 'SCALE'
link(tree, weighted, final_color.inputs[0])
link(tree, scalar(tree, 'DIVIDE', 1, total), final_color.inputs['Scale'])
link(tree, final_color.outputs[0], emission.inputs['Color'])

baked = bpy.data.images.new('Knight kitten | baked reference color', 1536, 1536, alpha=False)
target = tree.nodes.new('ShaderNodeTexImage')
target.image = baked
tree.nodes.active = target
target.select = True
bpy.ops.object.bake(type='EMIT', margin=10)
baked.filepath_raw = str(CACHE / 'baked-color.png')
baked.file_format = 'PNG'
baked.save()
baked.pack()

surface = bpy.data.materials.new('Kitten reference texture')
surface.use_nodes = True
tree = surface.node_tree
tree.nodes.clear()
image = tree.nodes.new('ShaderNodeTexImage')
image.image = baked
emission = tree.nodes.new('ShaderNodeEmission')
output = tree.nodes.new('ShaderNodeOutputMaterial')
link(tree, image.outputs['Color'], emission.inputs['Color'])
link(tree, emission.outputs[0], output.inputs['Surface'])
kitten.data.materials[0] = surface
projection.use_fake_user = True

# The sword is a separate solid prop. Its front placement matches the reference.
def flat_material(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color,1)
    mat.use_nodes = True
    tree = mat.node_tree
    tree.nodes.clear()
    emission = tree.nodes.new('ShaderNodeEmission')
    emission.inputs['Color'].default_value = (*color,1)
    output = tree.nodes.new('ShaderNodeOutputMaterial')
    link(tree, emission.outputs[0], output.inputs['Surface'])
    return mat

steel = flat_material('Blade satin gray', (.30,.29,.30))
bevel = flat_material('Blade highlight', (.47,.45,.44))
gold = flat_material('Antique gold', (.40,.24,.10))
grip = flat_material('Brown leather grip', (.10,.061,.046))

x, y = -.185, -.78
blade_vertices = []
for z, w in [(2.04,.078),(2.18,.078),(3.73,.059),(3.938,.001)]:
    blade_vertices += [(x-w,y,z),(x,y-.027,z),(x+w,y,z),(x,y+.027,z)]
blade_faces = [(i+j,i+(j+1)%4,i+4+(j+1)%4,i+4+j) for i in range(0,12,4) for j in range(4)]
blade_faces += [(3,2,1,0),(12,13,14,15)]
mesh = bpy.data.meshes.new('Blade geometry')
mesh.from_pydata(blade_vertices, [], blade_faces)
mesh.update()
blade = bpy.data.objects.new('Longsword • blade', mesh)
scene.collection.objects.link(blade)
blade_material = flat_material('Steel photographed from the reference', (.30,.29,.30))
tree = blade_material.node_tree
blade_texture = tree.nodes.new('ShaderNodeTexImage')
blade_texture.image = bpy.data.images.load(str(CACHE / 'sword.png'))
blade_texture.image.pack()
link(tree, blade_texture.outputs['Color'], tree.nodes.get('Emission').inputs['Color'])
mesh.materials.append(blade_material)
blade_uv = mesh.uv_layers.new(name='Blade projection')
for loop in mesh.loops:
    world = mesh.vertices[loop.vertex_index].co
    # Leave a narrow margin around the blade to avoid sampling backdrop pixels.
    taper = max(0, (world.z - 3.72) / .218)
    u = 213.1 + (world.x - x) * 180 - taper * 2
    blade_uv.data[loop.index].uv = (u / 512, (100 + world.z * 228) / 1024)

def rod(name, a, b, rad1, rad2, material):
    direction = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=rad1, radius2=rad2,
                                    depth=direction.length, location=(Vector(a)+Vector(b))*.5)
    part = bpy.context.object
    part.name = name
    part.rotation_euler = direction.to_track_quat('Z','Y').to_euler()
    part.data.materials.append(material)
    return part

parts = [kitten, blade, rod('Longsword • grip', (x,-.49,1.65), (x,y,2.04), .040,.041,grip),
         rod('Longsword • crossguard', (x-.24,y,2.032), (x+.24,y,2.032), .026,.028,gold)]
for end in (-1,1):
    parts.append(rod('Longsword • finial', (x+.226*end,y,2.03), (x+.264*end,y,2.068), .027,.019,gold))

bpy.ops.object.select_all(action='DESELECT')
for part in parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = kitten
bpy.ops.export_scene.gltf(filepath=str(OUTPUT/'kitten-reference.glb'), export_format='GLB', use_selection=True,
                          export_animations=False, export_materials='EXPORT')
scene.render.film_transparent = True
scene.render.resolution_x = 540
scene.render.resolution_y = 650
scene.render.resolution_percentage = 100
scene.render.image_settings.color_mode = 'RGBA'
bpy.ops.object.camera_add()
camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 4.36
scene.camera = camera

def view(angle):
    a = math.radians(angle)
    camera.location = (7*math.sin(a), -7*math.cos(a),1.97)
    camera.rotation_euler = (Vector((0,0,1.97))-camera.location).to_track_quat('-Z','Y').to_euler()

view(0)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUTPUT/'kitten-reference.blend'))
for label, angle in [('front',0),('three-quarter',52),('back',180)]:
    view(angle)
    scene.render.filepath = str(OUTPUT / f'preview-{label}.png')
    bpy.ops.render.render(write_still=True)
