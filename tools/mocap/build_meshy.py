# Turn a Meshy auto-rigged (mixamo skeleton) T-pose body + separately generated weapon models into a FireFront rig.blend
# (armature 'rig', mesh 'body', bones per ASSET_SPEC + Spine1/Toe extras, rigid Weapon/Weapon2 bones on the hands,
# empties muzzle/muzzle2/eye/lh_t) ready for retarget.py.
# blender -b --python build_meshy.py -- build.json
# build.json: {"rig": rigged.glb, "out": rig.blend, "height": 1.84,
#   "weapons": [{"bone": "Weapon", "hand": "R", "glb": w.glb, "scale": 1.15, "grip": [x, z], "muzzle": [x, z], "lh": [x, z]?,
#                "hold": "gun"|"sword", "part": "all"|"pistol"|"sword"}]}
# Weapon glbs are Meshy side views normalised to 1 m: long axis X with the muzzle/tip at -X, Z up; points are in those units.
import bpy, bmesh, sys, json, math
from mathutils import Vector, Matrix
cfg = json.load(open(sys.argv[-1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=cfg['rig'])
ao = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
body = [o for o in bpy.data.objects if o.type == 'MESH' and o.parent == ao][0]
for o in list(bpy.data.objects):
    if o not in (ao, body): bpy.data.objects.remove(o, do_unlink=True)
ao.name = 'rig'; ao.data.name = 'rig'; body.name = 'body'
# ---- scale to game height, apply transforms ----
top = max((body.matrix_world @ v.co).z for v in body.data.vertices); bot = min((body.matrix_world @ v.co).z for v in body.data.vertices)
k = cfg.get('height', 1.84) / (top - bot)
ao.location.z -= bot; ao.scale = ao.scale * k; ao.location *= k
bpy.context.view_layer.update()
for o in (ao, body): o.select_set(True)
bpy.context.view_layer.objects.active = ao
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.object.select_all(action='DESELECT')
# ---- rename mixamo bones ----
REN = {'Hips': 'Hips', 'Spine': 'Spine', 'Spine1': 'Spine1', 'Spine2': 'Chest', 'Neck': 'Neck', 'Head': 'Head', 'HeadTop_End': 'HeadEnd'}
for s, S in (('L', 'Left'), ('R', 'Right')):
    REN.update({S + 'Shoulder': 'Shoulder.' + s, S + 'Arm': 'UpperArm.' + s, S + 'ForeArm': 'LowerArm.' + s, S + 'Hand': 'Hand.' + s,
                S + 'HandMiddle4': 'HandEnd.' + s, S + 'UpLeg': 'UpperLeg.' + s, S + 'Leg': 'LowerLeg.' + s, S + 'Foot': 'Foot.' + s,
                S + 'ToeBase': 'Toe.' + s, S + 'Toe_End': 'ToeEnd.' + s})
for b in ao.data.bones:
    n = b.name.split(':')[-1]
    if n in REN: b.name = REN[n]
for g in body.vertex_groups:
    n = g.name.split(':')[-1]
    if n in REN: g.name = REN[n]
A = ao.data
hf = A.bones.get('headfront')
headfront = hf.head_local.copy() if hf else None
bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
for n in ('headfront',):
    if n in A.edit_bones: A.edit_bones.remove(A.edit_bones[n])
bpy.ops.object.mode_set(mode='OBJECT')
if 'headfront' in body.vertex_groups: body.vertex_groups.remove(body.vertex_groups['headfront'])
REST = {b.name: b.matrix_local.copy() for b in A.bones}
H = cfg.get('height', 1.84); s18 = H / 1.8
def LR(p, R): return Matrix.LocRotScale(p, R, None)
def basis(y, z):
    y = y.normalized(); z = (z - y * z.dot(y)).normalized(); x = y.cross(z)
    return Matrix((x, y, z)).transposed()
def hand_rot(side, ydir, palm):
    # world rotation of Hand.<side> whose finger axis (bone Y) is ydir and palm normal is palm; palm normal in bone space from the
    # T-pose (palms face down)
    R0 = REST['Hand.' + side].to_3x3(); pl = R0.inverted() @ Vector((0, 0, -1)); yl = Vector((0, 1, 0))
    Bl = basis(yl, pl); Bw = basis(ydir, palm)
    return (Bw @ Bl.transposed()).to_quaternion()
HL = (REST['Hand.R'].to_translation() - (A.bones['HandEnd.R'].head_local if 'HandEnd.R' in A.bones else A.bones['Hand.R'].tail_local)).length
FWD = Vector((0, -1, 0)); UP = Vector((0, 0, 1))
RF = basis(Vector((-1, 0, 0)), Vector((0, 0, 1)))  # weapon-bone axes in file coords (columns): Y = file -X (muzzle), Z = file Z
def classify(part, c, ext):
    if part == 'pistol': return c.x > 0.15 or (c.z > 0.05 and c.x > -0.02)
    if part == 'sword': return not (c.x > 0.15 or (c.z > 0.05 and c.x > -0.02)) and not (ext.z > 0.3 and ext.x < 0.12) and abs(c.z) < 0.15
    return True
def load_weapon(w):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=w['glb'])
    new = [o for o in bpy.data.objects if o not in before]; ms = [o for o in new if o.type == 'MESH']
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o, do_unlink=True)
    o = ms[0]
    if len(ms) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for m in ms: m.select_set(True)
        bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
    o.parent = None; bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.select_all(action='DESELECT')
    if w.get('part', 'all') != 'all':
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
        seen = set(); kill = []
        for v0 in bm.verts:
            if v0.index in seen: continue
            comp = []; st = [v0]; seen.add(v0.index)
            while st:
                v = st.pop(); comp.append(v)
                for e in v.link_edges:
                    u = e.other_vert(v)
                    if u.index not in seen: seen.add(u.index); st.append(u)
            mn = Vector([min(v.co[i] for v in comp) for i in range(3)]); mx = Vector([max(v.co[i] for v in comp) for i in range(3)])
            if not classify(w['part'], (mn + mx) / 2, mx - mn): kill += comp
        bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(o.data); bm.free()
    return o
def P(w, key):  # file point (x, z) -> weapon bone frame (scaled)
    x, z = w[key]; g = Vector((w['grip'][0], 0, w['grip'][1])); p = Vector((x, 0, z))
    return RF.inverted() @ ((p - g) * w['scale'])
EMPTIES = []
def empty(name, bone, Mw):
    e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
    e.parent = ao; e.parent_type = 'BONE'; e.parent_bone = bone
    bpy.context.view_layer.update(); e.matrix_world = Mw; EMPTIES.append(e); return e
WR = {}
for w in cfg['weapons']:
    side = w['hand']; sgn = 1 if side == 'R' else -1; hold = w.get('hold', 'gun')
    # hold space: grip at origin, weapon bone Y (barrel) forward, Z up
    if hold == 'sword':
        bd = Vector((0, -0.35, 1)).normalized(); Rw = basis(bd, FWD).to_quaternion()
        yd = FWD; palm = Vector((sgn, 0, 0))
    else:
        Rw = basis(FWD, UP).to_quaternion(); yd = Vector((0, -1, -0.22)).normalized(); palm = Vector((sgn, 0, 0))
    Wh = LR(Vector(), Rw)
    Rh = hand_rot(side, yd, palm)
    wrist = -yd * (0.55 * HL) - palm * (0.028 * s18) + Vector((0, 0, w.get('dz', 0)))
    Hh = LR(wrist, Rh); HinW = Wh.inverted() @ Hh
    Wr = REST['Hand.' + side] @ HinW.inverted(); WR[w['bone']] = Wr
    # weapon bone
    bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT')
    eb = A.edit_bones.new(w['bone']); eb.head = (0, 0, 0); eb.tail = (0, 0.1, 0); eb.matrix = Wr; eb.parent = A.edit_bones['Hand.' + side]; eb.use_deform = True
    bpy.ops.object.mode_set(mode='OBJECT')
    # mesh into rest place
    o = load_weapon(w); g = Vector((w['grip'][0], 0, w['grip'][1]))
    M = Wr @ RF.inverted().to_4x4() @ Matrix.Scale(w['scale'], 4) @ Matrix.Translation(-g)
    for v in o.data.vertices: v.co = M @ v.co
    o.data.update(); o.name = 'weapon_' + w['bone']
    vg = o.vertex_groups.new(name=w['bone']); vg.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); body.select_set(True); bpy.context.view_layer.objects.active = body
    bpy.ops.object.join(); bpy.ops.object.select_all(action='DESELECT')
    # empties
    mz = 'muzzle' if w['bone'] == 'Weapon' else 'muzzle2'
    empty(mz, w['bone'], Matrix.Translation(Wr @ P(w, 'muzzle')))
    if 'lh' in w:
        F = Wh @ P(w, 'lh')
        ydl = Vector((-0.55, -0.75, 0.12)).normalized(); pl = Vector((0.15, 0, 1)).normalized()
        RhL = hand_rot('L', ydl, pl); wl = F - ydl * (0.5 * HL) - pl * (0.03 * s18)
        empty('lh_t', w['bone'], Wr @ Wh.inverted() @ LR(wl, RhL))
# eye
hd = REST['Head'].to_translation(); ht = A.bones['HeadEnd'].head_local if 'HeadEnd' in A.bones else hd + Vector((0, 0, 0.17 * s18))
ez = hd.z + 0.48 * (ht.z - hd.z); ey = (headfront.y if headfront else hd.y - 0.06 * s18) + 0.02 * s18
empty('eye', 'Head', Matrix.Translation(Vector((hd.x, ey, ez))))
# make sure the armature modifier is there and body is parented
if not any(m.type == 'ARMATURE' for m in body.modifiers):
    m = body.modifiers.new('arm', 'ARMATURE'); m.object = ao
for im in bpy.data.images:
    if im.size[0] > 1024: im.scale(1024, 1024)
print('tris', sum(len(p.vertices) - 2 for p in body.data.polygons), 'HL', round(HL, 3), 'bones', [b.name for b in A.bones])
bpy.ops.wm.save_as_mainfile(filepath=cfg['out'])
