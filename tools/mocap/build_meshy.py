# Turn a Meshy auto-rigged (mixamo skeleton) T-pose body + separately generated weapon models into a FireFront rig.blend
# (armature 'rig', mesh 'body', bones per ASSET_SPEC + Spine1/Toe extras, rigid Weapon/Weapon2 bones on the hands,
# empties muzzle/muzzle2/eye/lh_t) ready for retarget.py.
# blender -b --python build_meshy.py -- build.json
# build.json: {"rig": rigged.glb, "out": rig.blend, "height": 1.84,
#   "weapons": [{"bone": "Weapon", "hand": "R", "glb": w.glb, "scale": 1.15, "grip": [x, z], "muzzle": [x, z], "lh": [x, z]?,
#                "hold": "gun"|"sword", "part": "all"|"pistol"|"sword"}]}
# Weapon glbs are Meshy side views normalised to 1 m: long axis X with the muzzle/tip at -X, Z up; points are in those units.
import bpy, bmesh, sys, json, math
from mathutils import Vector, Matrix, Quaternion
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
for w in cfg.get('weapons', []):
    side = w['hand']; sgn = 1 if side == 'R' else -1; hold = w.get('hold', 'gun')
    # hold space: grip at origin, weapon bone Y (barrel) forward, Z up
    if hold in ('sword', 'staff', 'bow'):
        bd = Vector((0, -0.35, 1)).normalized() if hold == 'sword' else Vector((0, -0.1, 1)).normalized()
        Rw = basis(bd, FWD).to_quaternion(); yd = FWD; palm = Vector((sgn, 0, 0))
    elif hold == 'down':   # dagger held blade-down (reverse grip)
        bd = Vector((0, -0.2, -1)).normalized(); Rw = basis(bd, FWD).to_quaternion(); yd = FWD; palm = Vector((sgn, 0, 0))
    elif hold == 'shield':   # held by its centre handle: face (weapon -X = file -Y) outward/forward, top (file +Z = weapon Z) up
        xw = Vector((-sgn, 0.7, 0)).normalized(); zw = Vector((0, -0.15, 1)); zw = (zw - xw * zw.dot(xw)).normalized(); yw = zw.cross(xw)
        Rw = Matrix((xw, yw, zw)).transposed().to_quaternion(); yd = FWD; palm = Vector((sgn, 0, 0))
    else:
        Rw = basis(FWD, UP).to_quaternion(); yd = Vector((0, -1, -0.22)).normalized(); palm = Vector((sgn, 0, 0))
    if w.get('roll'):   # spin the weapon about its own blade/barrel axis (e.g. a sabre's edge the right way round)
        ax = (Rw @ Vector((0, 1, 0))).normalized(); Rw = Quaternion(ax, math.radians(w['roll'])) @ Rw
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
    o = load_weapon(w); g = Vector((w['grip'][0], w.get('gy', 0), w['grip'][1]))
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
        if w.get('lhhold') == 'sword': ydl = Vector((0, -1, 0)); pl = Vector((-1, 0, 0))
        RhL = hand_rot('L', ydl, pl); wl = F - ydl * (0.5 * HL) - pl * (0.03 * s18)
        empty('lh_t', w['bone'], Wr @ Wh.inverted() @ LR(wl, RhL))

# ---- extra soft parts Meshy's biped rig doesn't know about: tails and wings get their own bone chains ----
def segd(p, a, b):
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / max(1e-9, ab.length_squared))); return (a + ab * t - p).length
BW = body.matrix_world
def core_dist(co, names):
    return min(segd(co, A.bones[n].head_local, A.bones[n].tail_local) for n in names if n in A.bones)
CORE = ['Hips', 'Spine', 'Spine1', 'Chest', 'Neck', 'Head', 'UpperLeg.L', 'LowerLeg.L', 'Foot.L', 'UpperLeg.R', 'LowerLeg.R', 'Foot.R',
        'Shoulder.L', 'UpperArm.L', 'LowerArm.L', 'Hand.L', 'Shoulder.R', 'UpperArm.R', 'LowerArm.R', 'Hand.R']
def add_chain(names, pts, parent):
    bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT'); prev = A.edit_bones[parent]
    for i, n in enumerate(names):
        eb = A.edit_bones.new(n); eb.head = pts[i]; eb.tail = pts[i + 1]; eb.roll = 0; eb.parent = prev; eb.use_deform = True
        eb.use_connect = i > 0; prev = eb
    bpy.ops.object.mode_set(mode='OBJECT')
def weight_chain(vidx, names, pts, root, blend0=0.25):
    # weight by projection onto the polyline; first fraction blends with the root bone so the base stays attached
    L = [0]; segs = list(zip(pts[:-1], pts[1:]))
    for a, b in segs: L.append(L[-1] + (b - a).length)
    for n in names:
        if n in body.vertex_groups: body.vertex_groups.remove(body.vertex_groups[n])
        body.vertex_groups.new(name=n)
    allg = [g for g in body.vertex_groups]
    for vi in vidx:
        co = BW @ body.data.vertices[vi].co; best = None
        for i, (a, b) in enumerate(segs):
            ab = b - a; t = max(0, min(1, (co - a).dot(ab) / ab.length_squared)); d = (a + ab * t - co).length
            if best is None or d < best[0]: best = (d, i, t)
        _, i, t = best; s_ = (L[i] + t * (L[i + 1] - L[i])) / L[-1]
        for g in allg: g.remove([vi])
        f = s_ * len(names) - 0.5; i0 = max(0, min(len(names) - 1, int(math.floor(f)))); i1 = min(len(names) - 1, i0 + 1); k = max(0, min(1, f - i0))
        wr = max(0, 1 - s_ / blend0) if blend0 > 0 else 0
        body.vertex_groups[names[i0]].add([vi], (1 - k) * (1 - wr), 'ADD'); body.vertex_groups[names[i1]].add([vi], k * (1 - wr), 'ADD')
        if wr > 0: body.vertex_groups[root].add([vi], wr, 'ADD')
if 'tail' in cfg:
    tc = cfg['tail'] if isinstance(cfg['tail'], dict) else {}
    hp = A.bones['Hips'].head_local; ch = A.bones['Chest'].head_local; sh = s18
    vidx = []; cos = []
    for v in body.data.vertices:
        co = BW @ v.co
        if co.y > hp.y + tc.get('back', 0.08) * sh and co.z < ch.z and core_dist(co, CORE) > tc.get('r', 0.09) * sh:
            vidx.append(v.index); cos.append(co)
    if vidx:
        root = Vector((hp.x, hp.y + 0.06 * sh, hp.z - 0.02 * sh))
        # order along the tail by graph distance (BFS over mesh edges inside the tail set)
        S = set(vidx); adj = {i: [] for i in vidx}
        for e in body.data.edges:
            a, b = e.vertices
            if a in S and b in S: adj[a].append(b); adj[b].append(a)
        start = min(vidx, key=lambda i: ((BW @ body.data.vertices[i].co) - root).length)
        dist = {start: 0.0}; fr = [start]
        import heapq; hq = [(0.0, start)]
        while hq:
            d0, i = heapq.heappop(hq)
            if d0 > dist[i]: continue
            for j in adj[i]:
                nd = d0 + ((BW @ body.data.vertices[i].co) - (BW @ body.data.vertices[j].co)).length
                if nd < dist.get(j, 1e9): dist[j] = nd; heapq.heappush(hq, (nd, j))
        far = {i: d for i, d in dist.items()}; vidx = list(far); mx = max(far.values())
        N = tc.get('bones', 4); pts = [root]
        for k in range(1, N + 1):
            lo, hi = (mx * (k - 0.35) / N, mx * (k + 0.35) / N) if k < N else (mx * 0.97, mx * 1.01)
            sel = [BW @ body.data.vertices[i].co for i, d in far.items() if lo <= d <= hi]
            if not sel: sel = [pts[-1] + Vector((0, 0.1 * sh, 0))]
            pts.append(sum(sel, Vector()) / len(sel))
        names = ['Tail%d' % (k + 1) for k in range(N)]
        add_chain(names, pts, 'Hips'); weight_chain(vidx, names, pts, 'Hips')
        print('tail verts', len(vidx), 'len', round(mx, 2))
if 'wings' in cfg:
    wc = cfg['wings'] if isinstance(cfg['wings'], dict) else {}
    ch = A.bones['Chest'].head_local; nk = A.bones['Neck'].head_local; sh = s18
    arms = ['Shoulder.L', 'UpperArm.L', 'LowerArm.L', 'Hand.L', 'Shoulder.R', 'UpperArm.R', 'LowerArm.R', 'Hand.R']
    def finger_d(co):   # hands + fingers (the Hand bone stops at the knuckles)
        d = 9
        for s_ in 'LR':
            h = A.bones['Hand.' + s_].head_local; e = A.bones['HandEnd.' + s_].head_local if 'HandEnd.' + s_ in A.bones else A.bones['Hand.' + s_].tail_local
            d = min(d, segd(co, h, h + (e - h) * 2.6))
        return d
    # wing membranes are skinned by the auto-rigger to the torso, so: torso-weighted verts that sit out where only arms should be
    TORSO = {'Chest', 'Spine1', 'Spine', 'Neck', 'Shoulder.L', 'Shoulder.R'}
    vgn = {g.index: g.name for g in body.vertex_groups}
    hipz = A.bones['Hips'].head_local.z
    for side, sg in (('L', 1), ('R', -1)):
        shx = abs(A.bones['UpperArm.' + side].head_local.x - ch.x)
        vidx = []
        for v in body.data.vertices:
            co = BW @ v.co
            if 'back' in wc:   # membranes folded flat behind the back: everything far enough behind the chest, off the spine line
                if (co.y - ch.y) > wc['back'] * H and sg * (co.x - ch.x) > wc.get('minx', 0.06) * H and co.z > hipz - wc.get('below', 0.3) * H: vidx.append(v.index)
                continue
            if sg * (co.x - ch.x) < wc.get('minx', 0.8) * shx or co.z < hipz: continue
            tw = sum(g.weight for g in v.groups if vgn.get(g.group) in TORSO); aw = sum(g.weight for g in v.groups if vgn.get(g.group, '').startswith(('UpperArm', 'LowerArm', 'Hand')))
            if tw + aw > 0.6 and finger_d(co) > wc.get('rf', 0.08) * sh and core_dist(co, arms) > wc.get('r', 0.07) * sh: vidx.append(v.index)
        if not vidx: continue
        cs = [BW @ body.data.vertices[i].co for i in vidx]
        base = Vector((ch.x + sg * 0.07 * sh, ch.y + 0.1 * sh, (ch.z + nk.z) / 2))
        tip = max(cs, key=lambda c: (c - base).length); mid = base.lerp(tip, 0.5)
        names = ['Wing1.' + side, 'Wing2.' + side]; pts = [base, mid, tip]
        add_chain(names, pts, 'Chest'); weight_chain(vidx, names, pts, 'Chest', 0.12)
        if 'back' in wc:   # feather the membrane's border so edge verts left on torso/legs don't stretch into spikes
            sel = set(vidx); co_sel = {tuple(round(c, 4) for c in BW @ body.data.vertices[i].co) for i in vidx}
            for v in body.data.vertices:   # glTF splits verts at UV seams: pull in coincident twins
                if v.index not in sel and tuple(round(c, 4) for c in BW @ v.co) in co_sel: sel.add(v.index)
            for _ in range(wc.get('feather', 3)):
                grow = set()
                for e in body.data.edges:
                    a_, b_ = e.vertices
                    if (a_ in sel) != (b_ in sel): grow.add(a_); grow.add(b_)
                sel |= grow
            bpy.context.view_layer.objects.active = body; body.select_set(True)
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
            for i in sel: body.data.vertices[i].select = True
            bpy.ops.object.mode_set(mode='WEIGHT_PAINT'); body.data.use_paint_mask_vertex = True
            bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.6, repeat=wc.get('smooth', 6))
            bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
            body.data.use_paint_mask_vertex = False; bpy.ops.object.mode_set(mode='OBJECT')
        print('wing', side, len(vidx), 'span', round((tip - base).length, 2))
# rigid parts the auto-rigger skinned to the wrong bone (back banners, packs): pin verts inside a box (in units of body height) to one bone
for rg in cfg.get('rigid', []):
    H = max((BW @ v.co).z for v in body.data.vertices) - min((BW @ v.co).z for v in body.data.vertices)
    sel = []
    for v in body.data.vertices:
        co = BW @ v.co; ok = True
        for k, ax in (('x', 0), ('y', 1), ('z', 2)):
            if k + 'min' in rg and co[ax] < rg[k + 'min'] * H: ok = False
            if k + 'max' in rg and co[ax] > rg[k + 'max'] * H: ok = False
        if ok: sel.append(v.index)
    if rg['bone'] not in body.vertex_groups: body.vertex_groups.new(name=rg['bone'])
    for g in body.vertex_groups: g.remove(sel)
    body.vertex_groups[rg['bone']].add(sel, 1.0, 'REPLACE'); print('rigid', rg['bone'], len(sel))
# upper-body verts the auto-rigger bound to leg bones (chest plates, jaw guards) get dragged by the thighs: rebind to the spine
if 'Hips' in A.bones and 'Neck' in A.bones:
    _hz = A.bones['Hips'].head_local.z; _nz = A.bones['Neck'].head_local.z; _lim = _hz + 0.4 * (_nz - _hz)
    _legs = [g for g in body.vertex_groups if g.name.split('.')[0] in ('UpperLeg', 'LowerLeg', 'Foot', 'Toe')]
    _sp = [(A.bones[b].head_local.z, b) for b in ('Spine', 'Spine1', 'Chest', 'Neck') if b in A.bones]
    _fix = {}
    for v in body.data.vertices:
        z = (BW @ v.co).z
        if z < _lim: continue
        lw = sum(g.weight for g in v.groups if body.vertex_groups[g.group] in _legs)
        if lw > 0.01: _fix[v.index] = (lw, max((b for bz, b in _sp if bz <= z), key=lambda b: A.bones[b].head_local.z, default=_sp[0][1]))
    for g in _legs: g.remove(list(_fix))
    for i, (lw, b) in _fix.items():
        if b not in body.vertex_groups: body.vertex_groups.new(name=b)
        body.vertex_groups[b].add([i], lw, 'ADD')
    print('legfix', len(_fix))
# casters/throwers without a gun: projectiles leave from the right hand
if cfg.get('muzzleHand') and not any(w['bone'] == 'Weapon' for w in cfg.get('weapons', [])):
    sd = cfg['muzzleHand']; he = A.bones['HandEnd.' + sd].head_local if 'HandEnd.' + sd in A.bones else A.bones['Hand.' + sd].tail_local
    empty('muzzle', 'Hand.' + sd, Matrix.Translation(he))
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
