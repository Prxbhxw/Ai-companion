"""Build the knight kitten, its animation library, and portable assets in Blender."""
from pathlib import Path
import math
import random
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.render.fps_base = 1
scene.render.film_transparent = True
scene.world = bpy.data.worlds.new("Preview ambience")
scene.world.use_nodes = True
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value = .35
random.seed(22)

palette = {
    "fur": "#bc906b", "light": "#cda783", "cream": "#e2c7ae",
    "stripe": "#ac7955", "ear": "#c98e87", "nose": "#a76362",
    "eyelid": "#6c4937", "eyes": "#251918", "iris": "#684529",
    "pupil": "#100d14", "glint": "#fff4e2", "bow": "#eaa9b5",
    "bow_fold": "#f6c1c8", "steel": "#9696a2", "rim": "#c6c5ce",
    "dark_steel": "#676874", "mail": "#645e61", "leather": "#5c3a2c",
    "strap": "#805437", "gold": "#b28b52", "cape": "#e5cfaa",
    "cape_edge": "#b59d82", "mouth": "#61373a", "whisker": "#e7c9b0",
}
swatches = list(palette)
atlas = bpy.data.images.new("Knight palette · pixel atlas", width=256, height=256, alpha=False)
pixels = [0.0] * (256 * 256 * 4)
for i, name in enumerate(swatches):
    rgb = [int(palette[name][j:j+2], 16) / 255 for j in (1, 3, 5)]
    for y in range(32):
        for x in range(32):
            noise = random.choice((-.035, -.02, 0, 0, .018, .033))
            if name == "mail":
                noise += .19 if (x + (y // 2 % 2) * 2) % 4 < 2 and y % 4 == 1 else 0
            elif name in {"steel", "rim", "dark_steel"} and random.random() < .12:
                noise += random.choice((-.12, .11))
            elif name in {"fur", "light", "stripe", "cape", "cape_edge"}:
                noise += .025 * math.sin(x * 2 + y * .65)
            offset = (((i // 8) * 32 + y) * 256 + (i % 8) * 32 + x) * 4
            pixels[offset:offset+4] = [min(1, max(0, value + noise)) for value in rgb] + [1]
# Angular fur texture for the fused head. Stripes and cream markings share the atlas.
for y in range(128):
    z = y/127
    for x in range(128):
        angle = (x/127-.5)*math.tau
        front = max(0, math.cos(angle))**3
        fiber = math.sin(x*2.23 + y*.57 + 2*math.sin(y*.065+x*.21))*.015
        fiber += math.sin(x*.72 + y*.19 + math.sin(y*.18)*.45)*.012
        fiber += random.uniform(-.013,.013)
        muzzle = front * math.exp(-((z-.22)/.22)**2) * .88
        blaze = .26 * front * math.exp(-(angle/.20)**2) * math.exp(-((z-.50)/.24)**2)
        stripe = max(0, math.cos(angle*13.4 + math.sin(z*11)*2.1))**5
        stripe *= (.066 if z>.48 else .022) * (max(0,math.sin(z*math.pi))**.4)
        russet, cream = (.703,.499,.365), (.895,.784,.649)
        mix = min(1, muzzle + blaze)
        rgb = [min(1,max(0,a*(1-mix)+b*mix+fiber-stripe)) for a,b in zip(russet,cream)]
        offset = ((y+128)*256+x)*4
        pixels[offset:offset+4] = rgb+[1]
atlas.pixels.foreach_set(pixels)
atlas.pack()

materials = {}
for name, metal, rough in (("Fur, cloth & leather", 0, .83), ("Brushed armor", .52, .39), ("Polished eyes", 0, .25)):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (.45, .36, .28, 1)
    tree = mat.node_tree
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image, tex.interpolation = atlas, "Linear"
    tex.extension = "EXTEND"
    surface = tree.nodes["Principled BSDF"]
    surface.inputs["Metallic"].default_value = metal
    surface.inputs["Roughness"].default_value = rough
    tree.links.new(tex.outputs["Color"], surface.inputs["Base Color"])
    materials[name] = mat
material_name = {
    **dict.fromkeys(("steel", "rim", "dark_steel", "gold"), "Brushed armor"),
    **dict.fromkeys(("eyes", "iris", "pupil", "glint"), "Polished eyes"),
}
components = {}

bpy.ops.object.armature_add()
rig = bpy.context.object
rig.name = "Knight Kitten Rig"
rig.show_in_front = True
rig.data.display_type = "OCTAHEDRAL"
bpy.ops.object.mode_set(mode="EDIT")
bones = rig.data.edit_bones
bones.remove(bones[0])

def bone(name, start, end, parent=None):
    b = bones.new(name)
    b.head, b.tail = start, end
    if parent:
        b.parent = bones[parent]

bone("Root", (0,0,.09), (0,0,.42))
bone("Pelvis", (0,0,1.08), (0,0,1.42), "Root")
bone("Spine", (0,0,1.42), (0,0,1.86), "Pelvis")
bone("Chest", (0,0,1.86), (0,0,2.28), "Spine")
bone("Neck", (0,0,2.26), (0,0,2.47), "Chest")
bone("Head", (0,0,2.47), (0,0,3.27), "Neck")
bone("Jaw", (0,-.31,2.70), (0,-.62,2.57), "Head")
bone("Cape.Upper", (0,.29,2.19), (0,.49,1.49), "Chest")
bone("Cape.Lower", (0,.49,1.49), (0,.67,.55), "Cape.Upper")
for sign, side in ((1, "L"), (-1, "R")):
    def flip(x, y, z):
        return (sign*x, y, z)
    bone("Eye."+side, flip(.322,-.58,3.00), flip(.322,-.58,3.17), "Head")
    bone("Ear."+side, flip(.49,.01,3.47), flip(.75,.03,3.91), "Head")
    bone("UpperArm."+side, flip(.55,0,2.10), flip(.74,-.08,1.69), "Chest")
    bone("Forearm."+side, flip(.74,-.08,1.69), flip(.46,-.43,1.53), "UpperArm."+side)
    bone("Hand."+side, flip(.46,-.43,1.53), flip(.41,-.58,1.53), "Forearm."+side)
    bone("Thigh."+side, flip(.29,.02,1.15), flip(.34,-.03,.66), "Pelvis")
    bone("Shin."+side, flip(.34,-.03,.66), flip(.35,.01,.25), "Thigh."+side)
    bone("Foot."+side, flip(.35,.01,.25), flip(.35,-.31,.16), "Shin."+side)
bone("Sword", (-.41,-.58,1.53), (-.41,-.58,2.0), "Hand.R")
bpy.ops.object.mode_set(mode="OBJECT")

def finish(obj, name, color, group, joint=None, weights=None):
    obj.name = name
    obj.data.materials.append(materials[material_name.get(color, "Fur, cloth & leather")])
    index = swatches.index(color)
    uv = obj.data.uv_layers.active or obj.data.uv_layers.new(name="Atlas UV")
    uv.name = "Atlas UV"
    if not uv.active_render:
        uv.active_render = True
    for polygon in obj.data.polygons:
        custom = not any(abs(uv.data[n].uv.x) + abs(uv.data[n].uv.y) for n in polygon.loop_indices)
        for corner, loop in enumerate(polygon.loop_indices):
            if custom:
                u, v = ((.08,.09),(.88,.08),(.94,.92),(.12,.96))[corner % 4]
            else:
                u, v = uv.data[loop].uv
            uv.data[loop].uv = ((32*(index%8)+2+28*u)/256, (32*(index//8)+2+28*v)/256)
    if joint:
        obj.vertex_groups.new(name=joint).add(list(range(len(obj.data.vertices))), 1, "REPLACE")
    elif weights:
        groups = {name: obj.vertex_groups.new(name=name) for name in weights[0]}
        for index, vertex_weights in enumerate(weights):
            for key, weight in vertex_weights.items():
                if weight > 0:
                    groups[key].add([index], weight, "REPLACE")
    components.setdefault(group, []).append(obj)
    return obj

def orb(name, loc, scale, color, group, joint, seg=12, rings=8, tilt=None):
    min_segments, min_rings = (14, 9) if max(scale) >= .13 else (8, 5)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=max(seg, min_segments), ring_count=max(rings, min_rings), location=loc)
    obj = bpy.context.object
    for face in obj.data.polygons:
        face.use_smooth = True
    obj.scale = scale
    if tilt:
        obj.rotation_euler = tilt
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(obj, name, color, group, joint)

def mesh(name, verts, faces, color, group, joint=None, weights=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    return finish(obj, name, color, group, joint, weights)

def beam(name, a, b, width, depth, color, group, joint, vertices=8, taper=None):
    direction = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cone_add(vertices=vertices, radius1=width, radius2=taper if taper is not None else width,
                                    depth=direction.length, location=(Vector(a)+Vector(b))/2)
    obj = bpy.context.object
    if name in {"Armored bracer", "Greave", "Padded thigh", "Upper arm"}:
        for face in obj.data.polygons:
            face.use_smooth = len(face.vertices) == 4
    obj.scale.y = depth / width
    obj.rotation_euler = direction.to_track_quat('Z','Y').to_euler()
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(obj, name, color, group, joint)

def plate(name, points, depth, color, group, joint):
    count = len(points)
    verts = points + [(x,y+depth,z) for x,y,z in points]
    faces = [tuple(reversed(range(count))), tuple(range(count, 2*count))]
    faces.extend((i, (i+1)%count, (i+1)%count+count, i+count) for i in range(count))
    return mesh(name, verts, faces, color, group, joint)

# Oversized round face, cream muzzle, amber eyes, and sculpted tufts.
main_head = orb("Ginger head", (0,0,3.05), (.79,.65,.75), "fur","Head","Head",36,22)
orb("Cream jaw", (0,-.26,2.70), (.56,.363,.333), "light","Head","Head",28,16)
for s in (-1,1):
    side = "L" if s > 0 else "R"
    orb("Cheek ruff", (s*.46,-.27,2.92), (.34,.31,.33), "light","Head","Head",12,8)
    orb("Muzzle pad", (s*.151,-.55,2.754), (.22,.164,.147), "cream","Head","Head",12,8)
    orb("Eye outline", (s*.322,-.51,3.00), (.191,.102,.205), "eyelid","Eyes."+side,"Eye."+side,16,10)
    orb("Eye globe", (s*.322,-.544,3.00), (.173,.103,.184), "eyes","Eyes."+side,"Eye."+side,16,10)
    orb("Amber iris", (s*.312,-.623,2.99), (.126,.031,.145), "iris","Eyes."+side,"Eye."+side,16,10)
    orb("Pupil", (s*.311,-.647,3.003), (.105,.019,.126), "pupil","Eyes."+side,"Eye."+side,12,8)
    orb("Main catchlight", (s*.311-.038,-.663,3.056), (.030,.009,.031), "glint","Eyes."+side,"Eye."+side,8,6)
    orb("Small catchlight", (s*.311+.043,-.660,2.963), (.012,.006,.013), "glint","Eyes."+side,"Eye."+side,8,5)
    outer = [(s*.26,-.12,3.48),(s*.76,-.10,3.46),(s*.79,-.08,3.67),(s*.77,-.01,3.88),
             (s*.69,-.035,3.88),(s*.48,-.115,3.72),(s*.56,.24,3.53)]
    mesh("Ear shell", outer, [(0,1,2,3,4,5),(0,5,6),(5,4,6),(4,3,6),(3,2,6),(2,1,6),(1,0,6)], "fur","Ear."+side,"Ear."+side)
    plate("Pink inner ear", [(s*.37,-.130,3.51),(s*.70,-.122,3.52),(s*.724,-.067,3.82)],
          .025, "ear","Ear."+side,"Ear."+side)
    for i in range(3):
        start = (s*(.27+i*.014),-.696,2.766-i*.032)
        end = (s*(.65+i*.034),-.59,2.785-i*.079)
        beam("Whisker",start,end,.006,.006,"whisker","Whiskers","Head",5,.002)


# Fuse the jaw, cheeks and muzzle into a continuous fur surface.
face_parts = components.pop("Head")
bpy.ops.object.select_all(action="DESELECT")
for part in face_parts:
    part.select_set(True)
bpy.context.view_layer.objects.active = main_head
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
modifier = main_head.modifiers.new("Fuse facial volumes", 'REMESH')
modifier.mode = 'VOXEL'
modifier.voxel_size = .027
modifier.use_smooth_shade = True
bpy.ops.object.modifier_apply(modifier=modifier.name)
modifier = main_head.modifiers.new("Soften transitions", 'SMOOTH')
modifier.factor = 1.12
modifier.iterations = 9
bpy.ops.object.modifier_apply(modifier=modifier.name)
modifier = main_head.modifiers.new("Realtime face topology", 'DECIMATE')
modifier.ratio = .47
bpy.ops.object.modifier_apply(modifier=modifier.name)
main_head.vertex_groups.clear()
main_head.vertex_groups.new(name="Head").add(list(range(len(main_head.data.vertices))),1,"REPLACE")
main_head.data.materials.clear()
main_head.data.materials.append(materials["Fur, cloth & leather"])
for layer in list(main_head.data.uv_layers):
    main_head.data.uv_layers.remove(layer)
fur_uv = main_head.data.uv_layers.new(name="Atlas UV")
for face in main_head.data.polygons:
    face.material_index = 0
    face.use_smooth = True
    coords = [main_head.data.vertices[main_head.data.loops[n].vertex_index].co for n in face.loop_indices]
    angles = [math.atan2(co.x,-co.y)/math.tau+.5 for co in coords]
    if max(angles)-min(angles)>.5:
        angles = [0 if a>.5 else a for a in angles]
    for loop_index, co, a in zip(face.loop_indices, coords, angles):
        v = min(1,max(0,(co.z - 2.37)/1.43))
        fur_uv.data[loop_index].uv = ((1+125*a)/256,(129+125*v)/256)
components["Head"] = [main_head]

mesh("Triangle nose",[(-.102,-.738,2.841),(.102,-.738,2.841),(0,-.79,2.752),(0,-.803,2.83)],
     [(0,2,3),(2,1,3),(1,0,3),(0,1,2)],"nose","Head","Head")
orb("Mouth shadow",(0,-.652,2.64),(.092,.041,.036),"mouth","Jaw","Jaw",10,6)
orb("Lower muzzle",(0,-.629,2.602),(.164,.074,.060),"cream","Jaw","Jaw",12,7)
for s in (-1,1):
    beam("Smile line",(0,-.736,2.752),(s*.097,-.727,2.712),.010,.009,"mouth","Head","Head",5,.004)

orb("Bow knot",(.62,-.437,3.61),(.09,.07,.085),"bow_fold","Bow","Ear.L",10,7)
for s in (-1,1):
    x = .62
    points = [(x,-.460,3.61),(x+s*.226,-.429,3.755),(x+s*.25,-.44,3.60),(x+s*.161,-.465,3.531)]
    plate("Bow loop",points,.08,"bow","Bow","Ear.L")
    beam("Bow ribbon",(x+s*.037,-.462,3.60),(x+s*.131,-.439,3.429),.056,.026,"bow_fold","Bow","Ear.L",5,.049)

# Mail, steel, leather, and cloth follow the articulated biped.
orb("Padded torso",(0,.01,1.74),(.59,.39,.64),"mail","Body","Spine",14,10)
orb("Breastplate",(0,-.217,1.91),(.61,.33,.46),"steel","Cuirass","Chest",14,9)
orb("Chest ridge",(0,-.494,1.91),(.10,.048,.276),"steel","Cuirass","Chest",8,7)
for z in (1.47,1.56,1.65):
    orb("Abdominal lame",(0,-.18,z),(.54,.34,.145),"dark_steel" if z==1.47 else "steel","Cuirass","Spine",14,6)
beam("Mail skirt",(0,0,.93),(0,0,1.37),.71,.44,"mail","Body","Pelvis",14,.53)
beam("Belt",(0,0,1.284),(0,0,1.43),.62,.427,"leather","Belt","Pelvis",16,.60)
plate("Diagonal strap",[(-.49,-.40,1.43),(-.39,-.48,1.48),(.53,-.39,1.01),(.46,-.44,.929)],.041,"strap","Belt","Pelvis")
for x in (-.43,-.31,.28,.42):
    orb("Belt stud",(x,-(.419-.16*abs(x)),1.367),(.03,.020,.030),"gold","Belt","Pelvis",6,5)
for a,b in [
    ((-.095,-.469,1.31),(.095,-.469,1.31)),((-.095,-.469,1.43),(.095,-.469,1.43)),
    ((-.095,-.469,1.31),(-.095,-.469,1.43)),((.095,-.469,1.31),(.095,-.469,1.43))
]:
    beam("Buckle frame",a,b,.025,.024,"gold","Belt","Pelvis",5)
for s in (-1,1):
    side = "L" if s>0 else "R"
    plate("Skirt tasset",[(s*.12,-.45,1.28),(s*.45,-.386,1.3),(s*.62,-.37,.99),(s*.37,-.47,.88),(s*.17,-.5,1.0)],.06,"steel","Cuirass","Pelvis")
    orb("Tasset rivet",(s*.37,-.476,1.01),(.033,.026,.033),"rim","Cuirass","Pelvis",6,4)
    u,f,h = "UpperArm."+side,"Forearm."+side,"Hand."+side
    thigh,shin,foot = "Thigh."+side,"Shin."+side,"Foot."+side
    group = "Arm."+side
    a,b,c = (s*.55,0,2.10),(s*.74,-.08,1.69),(s*.46,-.43,1.53)
    beam("Upper arm",a,b,.22,.2,"mail",group,u,9)
    orb("Pauldron", (s*.60,-.017,2.07),(.33,.335,.262),"steel",group,u,12,8,(0,s*.28,0))
    orb("Pauldron trim",(s*.638,-.037,1.984),(.306,.34,.114),"rim",group,u,12,6,(0,s*.32,0))
    orb("Shoulder rivet",(s*.59,-.334,2.075),(.044,.025,.044),"gold",group,u,8,5)
    orb("Elbow articulation", b, (.187,.189,.194), "dark_steel",group,f,12,8)
    beam("Armored bracer",b,c,.218,.205,"steel",group,f,12,.16)
    beam("Armored cuff",c,(s*.44,-.475,1.525),.173,.166,"rim",group,f,10)
    orb("Leather gauntlet",(s*.42,-.523,1.53),(.154,.17,.143),"leather",group,h,10,7)
    for j in range(3):
        orb("Finger plate",(s*(.35+j*.064),-.615,1.54),(.051,.039,.089),"dark_steel",group,h,8,5)
    group = "Leg."+side
    beam("Padded thigh",(s*.29,.02,1.16),(s*.34,-.03,.63),.225,.216,"leather",group,thigh,10,.209)
    orb("Knee guard",(s*.34,-.196,.657),(.235,.17,.175),"steel",group,shin,10,7)
    orb("Knee rim",(s*.34,-.206,.60),(.219,.18,.080),"rim",group,shin,10,6)
    beam("Greave",(s*.35,.007,.23),(s*.34,-.025,.63),.189,.188,"dark_steel",group,shin,10,.208)
    orb("Gauntlet boot",(s*.35,-.136,.153),(.222,.331,.145),"steel",group,foot,12,7)
    orb("Sole",(s*.35,-.151,.068),(.224,.329,.057),"leather",group,foot,12,5)
    for j in range(3):
        orb("Toe lame",(s*.35,-.234-j*.067,.162-j*.018),(.205-j*.019,.136,.081),"rim" if j%2==0 else "steel",group,foot,10,5)
    orb("Cape pin",(s*.426,-.323,2.249),(.083,.052,.085),"gold","Cape pins","Chest",10,6)

orb("Ivory collar",(0,.12,2.263),(.625,.437,.163),"cape","Cape collar","Chest",16,8)
orb("Folded cape hood",(0,.39,2.115),(.515,.212,.191),"cape_edge","Cape collar","Chest",14,8)
orb("Cape fold highlight",(0,.505,2.157),(.449,.103,.108),"cape","Cape collar","Chest",14,7)
rows, columns = 12, 18
for panel, color in (("Cloth", "cape"), ("Hem", "cape_edge")):
    verts, faces, weights = [], [], []
    row_range = range(rows+1) if panel=="Cloth" else (rows-.41,rows)
    for r in row_range:
        t = r/rows
        for col in range(columns+1):
            u = col/columns*2-1
            x = u*(.56+.46*t)
            z = 2.24-1.88*t+.105*u*u*t + math.sin(col*.65)*.033*t**5
            y = .36+.36*t-.215*u*u+(.039+.048*t)*math.cos(col*1.08+.4*t)
            if panel == "Hem":
                y += .009
            verts.append((x,y,z))
            lower = min(1,max(0,(t-.29)*2.05))
            weights.append({"Cape.Upper":1-lower, "Cape.Lower":lower})
    for r in range((rows if panel=="Cloth" else 1)):
        for c in range(columns):
            a = r*(columns+1)+c
            faces.append((a, a+1, a+columns+2, a+columns+1))
    cape = mesh(panel,verts,faces,color,"Cape",weights=weights)
    for face in cape.data.polygons:
        face.use_smooth = True
    uv = cape.data.uv_layers.active
    index = swatches.index(color)
    for polygon in cape.data.polygons:
        for loop in polygon.loop_indices:
            n = cape.data.loops[loop].vertex_index
            uv.data[loop].uv = ((index%8*32+2+28*(n%(columns+1))/columns)/256,
                                (index//8*32+2+28*(n//(columns+1))/(rows if panel=="Cloth" else 1))/256)

# Upright longsword offset from the kitten's face.
x,y = -.42,-.624
beam("Wrapped grip",(x,y,1.32),(x,y,1.96),.064,.064,"leather","Sword","Sword",8)
for j in range(7):
    z = 1.36+j*.078
    beam("Grip wrap",(x,y,z),(x,y,z+.029),.07,.07,"strap","Sword","Sword",8)
orb("Pommel",(x,y,1.291),(.106,.069,.099),"gold","Sword","Sword",8,6)
beam("Quillon",(x-.301,y,1.944),(x+.301,y,1.944),.055,.057,"gold","Sword","Sword",6)
for s in (-1,1):
    orb("Quillon finial",(x+s*.282,y,1.962),(.061,.064,.07),"gold","Sword","Sword",8,5)
orb("Sword collar",(x,y,2.005),(.12,.070,.127),"gold","Sword","Sword",8,6)
levels = [(2.01,.109),(2.16,.101),(3.94,.071),(4.205,.041),(4.34,0)]
for side_index, (a,b) in enumerate(((0,1),(1,2),(2,3),(3,0))):
    rings = [[(x-w,y,z),(x,y-.05*(w>0),z),(x+w,y,z),(x,y+.046*(w>0),z)] for z,w in levels]
    vertices = [ring[i] for ring in rings for i in (a,b)]
    polygons = [(i,i+1,i+3,i+2) if i < 6 else (i,i+1,i+2) for i in range(0,8,2)]
    mesh("Blade bevel",vertices,polygons,"rim" if side_index in (0,2) else "steel","Sword","Sword")

# One mesh per logical part, sharing the same small atlas.
for name, objects in components.items():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    if len(objects)>1:
        bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    obj.parent = rig
    modifier = obj.modifiers.new("Knight Kitten Skin", "ARMATURE")
    modifier.object = rig

# Seven actions with separate ear, jaw, cape, and sword controls.
for pose_bone in rig.pose.bones:
    pose_bone.rotation_mode = 'XYZ'
bpy.context.view_layer.objects.active = rig
rig.animation_data_create()
clips = {"Idle": 90, "Walk": 33, "Run": 23, "Sleep": 105, "Wave": 67, "Talk": 43, "Celebrate": 65}

def pose_at(clip, t):
    loop = math.sin(t*math.tau)
    close = math.sin(t*math.pi)
    bob = math.sin(t*math.tau*2)
    values = {
        "Chest": (.019*loop,0,.014*loop),
        "Head": (.021*loop, .035*loop, .022*loop),
        "Ear.L": (.045*loop,0,.03*loop),
        "Ear.R": (-.034*loop,0,.023*bob),
        "Cape.Upper": (.043*loop,0,.022*loop),
        "Cape.Lower": (.066*loop,0,.048*loop),
    }
    offset = (0, .016*loop, 0)
    if clip in ("Walk","Run"):
        power = .38 if clip=="Walk" else .67
        offset = (0,.055*abs(loop)*(1 if clip=="Walk" else 1.9),0)
        values["Chest"] = (.07 if clip=="Walk" else .17,0,.072*loop)
        values["Cape.Upper"] = (.13 + .10*bob,0,.046*loop)
        values["Cape.Lower"] = (.18 + .16*loop,0,.068*bob)
        values["Sword"] = (.27 if clip=="Walk" else .49, .10, -.12)
        for sign, side in ((1,"L"),(-1,"R")):
            swing = sign*loop
            values["Thigh."+side] = (power*swing,0,.04*sign)
            values["Shin."+side] = (-.62*max(0,-swing),0,0)
            values["Foot."+side] = (.19*max(0,swing),0,0)
            values["UpperArm."+side] = (-power*.54*swing,0,.08*sign)
    elif clip == "Sleep":
        offset = (0,-.27+.014*loop,0)
        values.update({"Head":(.32+.026*loop,.10,.16), "Chest":(.21,0,.01),
                       "Thigh.L":(.41,0,.11), "Thigh.R":(.41,0,-.11),
                       "Shin.L":(-.58,0,0), "Shin.R":(-.58,0,0),
                       "Sword":(.38,0,-.41), "Ear.L":(.13,0,.14), "Ear.R":(.10,0,-.13)})
    elif clip == "Wave":
        values["UpperArm.L"] = (.33*close,-.1*close,.67*close)
        values["Forearm.L"] = (.15*close,.22*close,-1.32*close)
        values["Hand.L"] = (.16*close,0,.38*close*math.sin(t*math.tau*4))
        values["Head"] = (.03*loop, .04*loop, -.14*close)
    elif clip == "Talk":
        syllable = max(0,math.sin(t*math.tau*5))
        values["Jaw"] = (-.24*syllable,0,0)
        values["Head"] = (.06*bob,.05*loop,.038*loop)
        values["Ear.L"] = (.09*bob,0,.05*loop)
    elif clip == "Celebrate":
        jump = max(0,math.sin(t*math.tau))**1.1
        offset = (0,.43*jump,0)
        values["UpperArm.L"] = (.23*close,.11*close,.68*close)
        values["Forearm.L"] = (.23*close,0,-1.41*close)
        values["UpperArm.R"] = (.21*close,0,-.54*close)
        values["Forearm.R"] = (.23*close,0,1.16*close)
        values["Sword"] = (.49*close,-.16*close,.21*close)
        values["Thigh.L"] = (.31*jump,0,.14*jump)
        values["Thigh.R"] = (.26*jump,0,-.14*jump)
        values["Cape.Lower"] = (.36*jump,0,.16*loop)
    return values, offset

for label, count in clips.items():
    action = bpy.data.actions.new(label)
    action.use_fake_user = True
    rig.animation_data.action = action
    frames = sorted({1, count, *range(1,count,2)})
    for frame in frames:
        t = (frame-1)/(count-1)
        values, offset = pose_at(label,t)
        for joint in rig.pose.bones:
            joint.rotation_euler = values.get(joint.name,(0,0,0))
            joint.location = offset if joint.name == "Root" else (0,0,0)
            joint.keyframe_insert("rotation_euler", frame=frame, group=joint.name)
            if joint.name.startswith("Eye."):
                openness = .10 if label == "Sleep" else 1-.90*max(0,1-abs(t-.53)/.052) if label == "Idle" else 1
                joint.scale = (1,openness,1)
                joint.keyframe_insert("scale", frame=frame, group=joint.name)
            if joint.name == "Root":
                joint.keyframe_insert("location", frame=frame, group=joint.name)
    slot = rig.animation_data.action_slot
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = label
    strip = track.strips.new(label, 1, action)
    strip.action_slot = slot

def select_character():
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for obj in rig.children:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig

select_character()
bpy.ops.export_scene.gltf(filepath=str(OUT/"knight-kitten.glb"), export_format="GLB", use_selection=True,
                          export_animation_mode="NLA_TRACKS", export_skins=True,
                          export_force_sampling=True, export_yup=True)
for track in rig.animation_data.nla_tracks:
    track.mute = track.name != "Idle"

def aim(obj,target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

bpy.ops.object.camera_add()
camera = bpy.context.object
camera.name = "Turnaround camera"
camera.data.type = "ORTHO"
camera.data.ortho_scale = 4.9
scene.camera = camera
for name, loc, power, size, color in (
    ("Warm key", (3,-4,6), 535, 4, (1,.89,.78)),
    ("Cool fill", (-4,-3,4), 360, 4, (.79,.86,1)),
    ("Ivory rim", (0,3,6), 540, 3, (1,.89,.72)),
    ("Front bounce", (0,-4,1), 65, 3, (.89,.83,1)),
):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.shape, data.size, data.color = power, "DISK",size,color
    light = bpy.data.objects.new(name,data)
    light.location = loc
    scene.collection.objects.link(light)
    aim(light, (0,0,2.35))

scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.resolution_x = scene.render.resolution_y = 650
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.frame_start,scene.frame_end = 1,90
scene.frame_set(1)

def view(angle):
    radians = math.radians(angle)
    camera.location = (7*math.sin(radians),-7*math.cos(radians),3.05)
    aim(camera, (0,0,2.19))

view(23)
select_character()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.region_3d.view_distance = 6.7
            area.spaces.active.region_3d.view_location = (0,0,2.1)
            area.spaces.active.region_3d.view_rotation = camera.rotation_euler.to_quaternion()
            area.spaces.active.overlay.show_extras = False
            area.spaces.active.shading.color_type = 'TEXTURE'

bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"knight-kitten.blend"))
for label, angle in (("front",0),("three-quarter",36),("back",180)):
    view(angle)
    scene.render.filepath = str(OUT/("preview-"+label+".png"))
    bpy.ops.render.render(write_still=True)




