# Replace the mesh of a procedural (gen3d) unit with a high-detail Meshy mesh, keeping its custom rig and clips.
#   blender -b --python mesh_swap.py -- proc.glb meshy.glb out.glb '{"rotz":0,"fit":"height","tris":20000,...}' [preview.png]
# The Meshy mesh is fitted to the procedural mesh's rest-pose bounds, then bone weights are transferred from the
# procedural mesh (nearest-face interpolated), so slime tentacles, turrets, rotors etc. keep their own bones.
# cfg keys:
#   rotz      degrees to spin the Meshy mesh about Z before fitting (its front must end up facing -Y)
#   fit       'height' (match z extent) | 'max' (match largest extent) | 'xy' (match largest horizontal extent)
#   scale     extra uniform scale after fitting;  dz: extra lift
#   tris      decimate above this many triangles
#   regions   [{"bone": name, "zmin":, "zmax":, "rmax":, "cx":, "cy":, "ymin":, "ymax":, "xmin":, "xmax":}] -> rigid 100% weight
#   alpha     material alpha (slimes/spirits), emit: emission strength from the base colour
#   muzzle    [x,y,z] new muzzle position in procedural rest space (Blender coords), optional
import bpy, sys, json, math, bmesh
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:]
PROC, MESHY, OUT, CFG = a[0], a[1], a[2], json.loads(a[3]); PREV = a[4] if len(a) > 4 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene

def imp(path):
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path); return [o for o in bpy.data.objects if o not in before]

old = imp(PROC)
arm = next(o for o in old if o.type == 'ARMATURE')
arm.data.pose_position = 'REST'; bpy.context.view_layer.update()
oldm = [o for o in old if o.type == 'MESH' and (o.parent == arm or any(m.type == 'ARMATURE' for m in o.modifiers))]
for o in old:
    if o.type == 'MESH' and o not in oldm: bpy.data.objects.remove(o, do_unlink=True)

def wbbox(objs):
    dg = bpy.context.evaluated_depsgraph_get(); lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in objs:
        e = o.evaluated_get(dg); me = e.to_mesh()
        for v in me.vertices:
            p = e.matrix_world @ v.co; lo = Vector(map(min, lo, p)); hi = Vector(map(max, hi, p))
        e.to_mesh_clear()
    return lo, hi

lo0, hi0 = wbbox(oldm)

# ---- source mesh for weight transfer: all procedural meshes, evaluated at rest, rigid children as weight-1 groups
dg = bpy.context.evaluated_depsgraph_get()
src_me = bpy.data.meshes.new('src'); bm = bmesh.new(); groups = [b.name for b in arm.data.bones]
dl = bm.verts.layers.deform.verify()
for o in oldm:
    e = o.evaluated_get(dg); me = e.to_mesh(); off = len(bm.verts); vs = []
    rigid = o.parent_type == 'BONE' and o.parent_bone
    for v in me.vertices:
        nv = bm.verts.new(e.matrix_world @ v.co); vs.append(nv)
        if rigid: nv[dl][groups.index(o.parent_bone)] = 1.0
        else:
            for g in v.groups:
                nm = o.vertex_groups[g.group].name
                if nm in groups and g.weight > 0: nv[dl][groups.index(nm)] = g.weight
    for p in me.polygons:
        try: bm.faces.new([vs[i] for i in p.vertices])
        except ValueError: pass
    e.to_mesh_clear()
bm.to_mesh(src_me); bm.free()
src = bpy.data.objects.new('src', src_me); sc.collection.objects.link(src)
for g in groups: src.vertex_groups.new(name=g)

# ---- import + fit Meshy mesh
new = [o for o in imp(MESHY) if o.type == 'MESH' and o.users_collection and o.users_collection[0].name != 'glTF_not_exported']
for o in new:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
bpy.ops.object.select_all(action='DESELECT')
for o in new: o.select_set(True)
bpy.context.view_layer.objects.active = new[0]
if len(new) > 1: bpy.ops.object.join()
nm = bpy.context.view_layer.objects.active; nm.name = 'body'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
nm.data.transform(Matrix.Rotation(math.radians(CFG.get('rotz', 0)), 4, 'Z'))
vs = [v.co for v in nm.data.vertices]
lo1 = Vector([min(v[i] for v in vs) for i in range(3)]); hi1 = Vector([max(v[i] for v in vs) for i in range(3)])
d0 = hi0 - lo0; d1 = hi1 - lo1; fit = CFG.get('fit', 'height')
s = {'height': d0.z / d1.z, 'max': max(d0) / max(d1), 'xy': max(d0.x, d0.y) / max(d1.x, d1.y)}[fit] * CFG.get('scale', 1.0)
c1 = Vector(((lo1.x + hi1.x) / 2, (lo1.y + hi1.y) / 2, lo1.z)); c0 = Vector(((lo0.x + hi0.x) / 2, (lo0.y + hi0.y) / 2, lo0.z + CFG.get('dz', 0)))
nm.data.transform(Matrix.Translation(c0) @ Matrix.Scale(s, 4) @ Matrix.Translation(-c1))
# decimate
tris = sum(len(p.vertices) - 2 for p in nm.data.polygons); T = CFG.get('tris', 20000)
if tris > T:
    md = nm.modifiers.new('dec', 'DECIMATE'); md.ratio = T / tris; bpy.ops.object.modifier_apply(modifier='dec')

# ---- weights
for g in groups: nm.vertex_groups.new(name=g)
dt = nm.modifiers.new('dt', 'DATA_TRANSFER'); dt.object = src; dt.use_vert_data = True; dt.data_types_verts = {'VGROUP_WEIGHTS'}
dt.vert_mapping = 'POLYINTERP_NEAREST'; dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
bpy.ops.object.modifier_apply(modifier='dt')
pivots = {}
for r in CFG.get('regions', []):
    gi = nm.vertex_groups[r['bone']].index; hit = 0; sel = []
    for v in nm.data.vertices:
        p = v.co
        if not (r.get('zmin', -1e9) <= p.z <= r.get('zmax', 1e9)): continue
        if not (r.get('ymin', -1e9) <= p.y <= r.get('ymax', 1e9)) or not (r.get('xmin', -1e9) <= p.x <= r.get('xmax', 1e9)): continue
        if 'rmax' in r and math.hypot(p.x - r.get('cx', 0), p.y - r.get('cy', 0)) > r['rmax']: continue
        for g in v.groups: g.weight = 0.0
        nm.vertex_groups[r['bone']].add([v.index], 1.0, 'REPLACE'); hit += 1; sel.append(p.copy())
    print('region', r['bone'], hit)
    if r.get('pivot') and sel:   # move the bone so it rotates about the centre of its new geometry
        c = Vector([(min(q[i] for q in sel) + max(q[i] for q in sel)) / 2 for i in range(3)])
        if r.get('pivot') == 'top': c.z = min(q.z for q in sel)
        pivots[r['bone']] = c
# smooth weight transitions (avoids shards where a limb of the new mesh straddles two procedural bones)
if CFG.get('smooth', 3):
    bpy.ops.object.select_all(action='DESELECT'); nm.select_set(True); bpy.context.view_layer.objects.active = nm
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.5, repeat=CFG.get('smooth', 3))
    bpy.ops.object.mode_set(mode='OBJECT')
    for r in CFG.get('regions', []):   # re-pin rigid regions after smoothing
        for v in nm.data.vertices:
            p = v.co
            if r.get('zmin', -1e9) <= p.z <= r.get('zmax', 1e9) and r.get('ymin', -1e9) <= p.y <= r.get('ymax', 1e9) and r.get('xmin', -1e9) <= p.x <= r.get('xmax', 1e9) and ('rmax' not in r or math.hypot(p.x - r.get('cx', 0), p.y - r.get('cy', 0)) <= r['rmax']):
                for g in v.groups: g.weight = 0.0
                nm.vertex_groups[r['bone']].add([v.index], 1.0, 'REPLACE')
# weld weights of vertices that share a position (UV-seam splits) so seams don't open when deformed
from mathutils import kdtree
kd = kdtree.KDTree(len(nm.data.vertices))
for v in nm.data.vertices: kd.insert(v.co, v.index)
kd.balance(); done = set(); vg = nm.vertex_groups
for v in nm.data.vertices:
    if v.index in done: continue
    grp = [i for (_, i, _) in kd.find_range(v.co, 1e-5)]
    if len(grp) < 2: continue
    acc = {}
    for i in grp:
        done.add(i)
        for g in nm.data.vertices[i].groups: acc[g.group] = acc.get(g.group, 0) + g.weight / len(grp)
    for i in grp:
        for g in nm.data.vertices[i].groups: g.weight = 0.0
        for gi, w in acc.items(): vg[gi].add([i], w, 'REPLACE')
# normalise
for v in nm.data.vertices:
    t = sum(g.weight for g in v.groups)
    if t > 0:
        for g in v.groups: g.weight /= t
    else: nm.vertex_groups[groups[0]].add([v.index], 1.0, 'REPLACE')

# ---- materials
for m in nm.data.materials:
    if not m or not m.use_nodes: continue
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not b: continue
    if 'alpha' in CFG:
        b.inputs['Alpha'].default_value = CFG['alpha']; m.blend_method = 'BLEND'
    if 'rough' in CFG: b.inputs['Roughness'].default_value = CFG['rough']
    if CFG.get('emit'):
        lk = b.inputs['Base Color'].links
        if lk: m.node_tree.links.new(lk[0].from_socket, b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = CFG['emit']

# ---- swap
for o in oldm: bpy.data.objects.remove(o, do_unlink=True)
bpy.data.objects.remove(src, do_unlink=True)
if pivots:
    bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT'); inv = arm.matrix_world.inverted()
    for bn, c in pivots.items():
        eb = arm.data.edit_bones[bn]; d = inv @ c - eb.head; eb.head += d; eb.tail += d; print('pivot', bn, [round(x, 2) for x in c])
    bpy.ops.object.mode_set(mode='OBJECT')
nm.parent = arm; ma = nm.modifiers.new('Armature', 'ARMATURE'); ma.object = arm
if 'muzzleAuto' in CFG:   # muzzle at the front-most vertex inside a box (proc rest space)
    r = CFG['muzzleAuto']; best = None
    for v in nm.data.vertices:
        p = v.co
        if r.get('zmin', -1e9) <= p.z <= r.get('zmax', 1e9) and r.get('xmin', -1e9) <= p.x <= r.get('xmax', 1e9) and r.get('ymin', -1e9) <= p.y <= r.get('ymax', 1e9):
            if best is None or p.y < best.y: best = p.copy()
    if best is not None: CFG['muzzle'] = [best.x, best.y - 0.05, best.z]; print('muzzle', [round(x, 2) for x in best])
if 'muzzle' in CFG:
    mz = bpy.data.objects.get('muzzle')
    if mz:
        mw = Matrix.Translation(Vector(CFG['muzzle'])); mz.matrix_world = mw
arm.data.pose_position = 'POSE'
print('SWAP tris', sum(len(p.vertices) - 2 for p in nm.data.polygons), 'scale', round(s, 3), 'oldbox', [round(x, 2) for x in d0], 'newbox', [round(x * s, 2) for x in d1])
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_skins=True, export_apply=False)

if PREV:   # quick workbench preview: front-3/4 + side, rest and mid-attack
    arm.data.pose_position = 'REST'
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.cycles.device = 'CPU'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .52, .55, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.2
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (0.7, 0.2, -0.6); sc.collection.objects.link(sun)
    sc.render.resolution_x, sc.render.resolution_y = 512, 512; sc.render.film_transparent = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    ctr = (lo0 + hi0) / 2; R = max(d0) * 1.6
    import os
    base = os.path.splitext(PREV)[0]
    for i, (az, el) in enumerate(((-30, 15), (-90, 5), (150, 25))):
        A = math.radians(az); E = math.radians(el)
        cam.location = ctr + Vector((R * math.cos(E) * math.sin(A), -R * math.cos(E) * math.cos(A), R * math.sin(E)))
        cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{base}_{i}.png'; bpy.ops.render.render(write_still=True)
    arm.data.pose_position = 'POSE'; A = math.radians(-30); E = math.radians(15)
    cam.location = ctr + Vector((R * math.cos(E) * math.sin(A), -R * math.cos(E) * math.cos(A), R * math.sin(E)))
    cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if arm.animation_data is None: arm.animation_data_create()
    for tr in arm.animation_data.nla_tracks: tr.mute = True
    for j, (cn, f) in enumerate((('walk', .3), ('attack', .45), ('death', 1.0))):
        act = next((x for x in bpy.data.actions if x.name.split('_')[0] == cn), None) or next((x for x in bpy.data.actions if x.name.startswith(cn)), None)
        if not act: continue
        arm.animation_data.action = act; fr = act.frame_range; sc.frame_set(int(fr[0] + (fr[1] - fr[0]) * f))
        sc.render.filepath = f'{base}_{3 + j}.png'; bpy.ops.render.render(write_still=True)
