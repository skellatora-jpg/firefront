"""Generic auto-rigger for Meshy T-pose characters and simple creatures/vehicles.
blender -b --python autorig.py -- in.glb out.glb kind height style [hover] [extra_json]
kind: hum (T-pose humanoid) | blob | float | rigid
style (hum): rifle | pistol | melee | dual | throw | cast | heavy (shoulder weapon) | unarmed
"""
import bpy, sys, math, json
from mathutils import Vector, Matrix, Quaternion
argv = sys.argv[sys.argv.index('--')+1:]
SRC, DST, KIND, HEIGHT, STYLE = argv[0], argv[1], argv[2], float(argv[3]), argv[4]
HOVER = float(argv[5]) if len(argv) > 5 else 0.0
EXTRA = json.loads(argv[6]) if len(argv) > 6 else {}
D = math.radians
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in bpy.data.objects:
    if o.type not in ('MESH',): pass
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active; o.name = 'body'
o.parent = None
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for x in list(bpy.data.objects):
    if x is not o: bpy.data.objects.remove(x)
# optional yaw fix so model faces -Y
if EXTRA.get('yaw'):
    R = Matrix.Rotation(D(EXTRA['yaw']), 4, 'Z'); o.data.transform(R)
tris = sum(len(p.vertices)-2 for p in o.data.polygons)
if tris > EXTRA.get('maxtris', 16000):
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = EXTRA.get('maxtris', 16000)/tris; bpy.ops.object.modifier_apply(modifier='d')
V = [v.co.copy() for v in o.data.vertices]
zmin = min(v.z for v in V); zmax = max(v.z for v in V)
S = HEIGHT / (zmax - zmin)
# centre on the body (lower half median) and put feet on ground
import statistics as st
low = [v for v in V if v.z < zmin + (zmax-zmin)*0.5]
cx = st.median(v.x for v in low); cy = st.median(v.y for v in low)
if KIND == 'rigid' or KIND == 'blob' or KIND == 'float':
    cx = (min(v.x for v in V)+max(v.x for v in V))/2; cy = (min(v.y for v in V)+max(v.y for v in V))/2
off = Vector((-cx, -cy, -zmin))
for v in o.data.vertices: v.co = (v.co + off) * S + Vector((0, 0, HOVER))
o.data.update()
V = [v.co.copy() for v in o.data.vertices]
H = HEIGHT
for im in bpy.data.images:
    if im.size[0] > 1024: im.scale(1024, 1024)
sc = bpy.context.scene; sc.render.fps = 30

arm = bpy.data.armatures.new('rig'); ao = bpy.data.objects.new('rig', arm); sc.collection.objects.link(ao)
bpy.ops.object.select_all(action='DESELECT'); bpy.context.view_layer.objects.active = ao; ao.select_set(True)
def med(vals, d=0.0): vals = list(vals); return st.median(vals) if vals else d
def slab(z0, z1, cond=lambda v: True): return [v for v in V if z0 <= v.z <= z1 and cond(v)]
J = {}; info = {}
if KIND == 'hum':
    z0 = HOVER
    # arm height: z band 0.55..0.92 H with max x extent
    best = None
    for i in range(55, 93):
        z = z0 + H*i/100; sl = slab(z-0.02*H, z+0.02*H)
        if len(sl) < 10: continue
        ext = max(abs(v.x) for v in sl)
        if not best or ext > best[1]: best = (z, ext)
    za, reach = best
    za = EXTRA.get('za', (za - z0)/H)*H + z0 if 'za' in EXTRA else za
    torso = slab(za - 0.13*H, za - 0.07*H, lambda v: abs(v.x) < reach*0.6)
    xs = sorted(abs(v.x) for v in torso)
    tw = xs[int(len(xs)*0.92)] if xs else 0.18*H
    shx = tw*0.85
    def ymid(x, z, r=0.05*H, d=0.0):
        s = [v.y for v in V if abs(v.x-x) < r and abs(v.z-z) < r]; return med(s, d) if s else d
    yb = ymid(0, z0+0.6*H, 0.08*H)
    def pz(f): return z0 + H*f
    hipz = pz(EXTRA.get('hip', 0.50)); kneez = pz(EXTRA.get('knee', 0.27)); anklez = pz(0.055)
    def legx(z, side):
        s = [v.x for v in slab(z-0.03*H, z+0.03*H, lambda v: (v.x < 0) == (side < 0) and abs(v.x) < tw*1.6)]
        return med(s, side*0.1*H)
    kx = {s: legx(kneez, s) for s in (-1, 1)}; ax_ = {s: legx(anklez + 0.03*H, s) for s in (-1, 1)}
    hx = {s: (kx[s]*0.7 + s*0.09*H*0.3) for s in (-1, 1)}
    chestz = za - 0.12*H if za - 0.12*H > hipz + 0.1*H else hipz + 0.18*H
    neckz = za + 0.03*H; headz = za + 0.08*H
    J['Hips'] = ((0, yb, hipz), (0, yb, hipz + (chestz-hipz)*0.45), None)
    J['Spine'] = (J['Hips'][1], (0, yb, chestz), 'Hips')
    J['Chest'] = ((0, yb, chestz), (0, yb, neckz), 'Spine')
    J['Neck'] = ((0, yb, neckz), (0, yb, headz), 'Chest')
    J['Head'] = ((0, yb, headz), (0, yb, z0 + H), 'Neck')
    for s, n in ((-1, 'R'), (1, 'L')):
        sh = Vector((s*shx, yb, za)); hand = Vector((s*reach*0.97, ymid(s*reach*0.9, za, 0.06*H, yb), za))
        wrist = sh.lerp(hand, 0.84); elbow = sh.lerp(hand, 0.48)
        elbow.y = ymid(elbow.x, za, 0.05*H, yb); wrist.y = ymid(wrist.x, za, 0.05*H, yb)
        J['Shoulder.'+n] = ((s*0.04*H, yb, za+0.01*H), tuple(sh), 'Chest')
        J['UpperArm.'+n] = (tuple(sh), tuple(elbow), 'Shoulder.'+n)
        J['LowerArm.'+n] = (tuple(elbow), tuple(wrist), 'UpperArm.'+n)
        J['Hand.'+n] = (tuple(wrist), tuple(hand), 'LowerArm.'+n)
        J['UpperLeg.'+n] = ((hx[s], yb, hipz - 0.02*H), (kx[s], ymid(kx[s], kneez, 0.05*H, yb), kneez), 'Hips')
        ay = ymid(ax_[s], anklez+0.02*H, 0.05*H, yb)
        J['LowerLeg.'+n] = (J['UpperLeg.'+n][1], (ax_[s], ay, anklez), 'UpperLeg.'+n)
        J['Foot.'+n] = ((ax_[s], ay, anklez), (ax_[s], ay - 0.13*H, z0 + 0.01*H), 'LowerLeg.'+n)
    if EXTRA.get('wings'):
        J['Wing.L'] = ((0.08*H, yb+0.08*H, za-0.02*H), (0.45*H, yb+0.2*H, za+0.15*H), 'Chest')
        J['Wing.R'] = ((-0.08*H, yb+0.08*H, za-0.02*H), (-0.45*H, yb+0.2*H, za+0.15*H), 'Chest')
    info.update(za=za, reach=reach, shx=shx, yb=yb)
elif KIND in ('blob', 'float'):
    z0 = HOVER; h = max(v.z for v in V) - z0
    J['Hips'] = ((0, 0, z0), (0, 0, z0+h*0.35), None)
    J['Spine'] = ((0, 0, z0+h*0.35), (0, 0, z0+h*0.7), 'Hips')
    J['Chest'] = ((0, 0, z0+h*0.7), (0, 0, z0+h*1.0), 'Spine')
    J['Head'] = ((0, 0, z0+h*0.85), (0, 0, z0+h*1.1), 'Chest')
else:
    h = max(v.z for v in V)
    J['Hips'] = ((0, 0, 0), (0, 0, h*0.5), None)
bpy.ops.object.mode_set(mode='EDIT')
for n, (hd, tl, p) in J.items():
    b = arm.edit_bones.new(n); b.head = Vector(hd); b.tail = Vector(tl); b.roll = 0
for n, (hd, tl, p) in J.items():
    if p: arm.edit_bones[n].parent = arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao
if KIND == 'rigid':
    bpy.ops.object.parent_set(type='ARMATURE_NAME')
    g = o.vertex_groups['Hips']; g.add(list(range(len(o.data.vertices))), 1.0, 'REPLACE')
else:
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')
vg = {g.index: g.name for g in o.vertex_groups}
def setw(v, name):
    for g in list(v.groups): o.vertex_groups[vg[g.group]].remove([v.index])
    o.vertex_groups[name].add([v.index], 1.0, 'REPLACE')
# hands own everything beyond the wrist (weapons held in the hand)
if KIND == 'hum':
    for n in ('R', 'L'):
        w = Vector(J['Hand.'+n][0]); s = -1 if n == 'R' else 1
        for v in o.data.vertices:
            if (v.co.x - w.x)*s > 0 and abs(v.co.z - info['za']) < 0.6*H:
                setw(v, 'Hand.'+n)
for v in o.data.vertices:
    if not any(g.weight > 0 for g in v.groups): o.vertex_groups['Chest' if 'Chest' in o.vertex_groups else 'Hips'].add([v.index], 1.0, 'REPLACE')
# empties
def empty(name, bone, pos):
    e = bpy.data.objects.new(name, None); sc.collection.objects.link(e)
    e.parent = ao; e.parent_type = 'BONE'; e.parent_bone = bone; e.matrix_world = Matrix.Translation(pos); return e
mz = None
if KIND == 'hum':
    hv = [v.co for v in o.data.vertices if any(vg[g.group] == 'Hand.R' and g.weight > 0.9 for g in v.groups)]
    wr = Vector(J['Hand.R'][0])
    WD = Vector(EXTRA.get('wdir', (0, 0, -1)))
    tip = max(hv, key=lambda c: (c - wr).dot(WD)) if hv else Vector(J['Hand.R'][1])
    if (tip - wr).dot(WD) < 0.12*H: tip = Vector(J['Hand.R'][1]); WD = Vector((-1, 0, 0))
    mz = empty('muzzle', 'Hand.R', tip); empty('eye', 'Head', Vector((0, J['Head'][0][1] - 0.06*H, J['Head'][0][2] + 0.06*H)))
    info['wd'] = tuple(WD)
else:
    top = max(V, key=lambda c: c.z); fr = min(V, key=lambda c: c.y)
    mz = empty('muzzle', 'Chest' if 'Chest' in J else 'Hips', Vector((0, fr.y, (top.z + HOVER)/2 if KIND != 'rigid' else top.z*0.6)))
    empty('eye', 'Chest' if 'Chest' in J else 'Hips', Vector((0, fr.y*0.5, top.z*0.9)))

# ---------------- animation ----------------
for pb in ao.pose.bones: pb.rotation_mode = 'QUATERNION'
X = Vector((1, 0, 0)); Y = Vector((0, 1, 0)); Z = Vector((0, 0, 1))
def lq(name, axis, ang):
    B = ao.data.bones[name].matrix_local.to_3x3(); R = Matrix.Rotation(ang, 3, Vector(axis).normalized()); return (B.inverted() @ R @ B).to_quaternion()
def qd(name, q):
    B = ao.data.bones[name].matrix_local.to_3x3(); return (B.inverted() @ q.to_matrix() @ B).to_quaternion()
def bdir(n): b = ao.data.bones[n]; return (b.tail_local - b.head_local).normalized()
def has(n): return n in ao.data.bones
def armq(n, up, fore, wdir=None, wtarget=None, roll=0):
    """quats for UpperArm/LowerArm/Hand of side n so the upper arm points `up`, forearm `fore` (armature space)"""
    qu = bdir('UpperArm.'+n).rotation_difference(Vector(up).normalized())
    fl = qu.inverted() @ Vector(fore).normalized()
    ql = bdir('LowerArm.'+n).rotation_difference(fl)
    out = {'UpperArm.'+n: qd('UpperArm.'+n, qu), 'LowerArm.'+n: qd('LowerArm.'+n, ql)}
    if wdir is not None and wtarget is not None:
        c = qu @ ql; qh = Vector(wdir).rotation_difference(c.inverted() @ Vector(wtarget).normalized())
        out['Hand.'+n] = qd('Hand.'+n, qh)
    return out
def mix(a, b, t):
    out = dict(a)
    for k, q in b.items(): out[k] = a.get(k, Quaternion()).slerp(q, t)
    return out
WD = Vector(info.get('wd', (0, 0, -1))) if KIND == 'hum' else None
FW = Vector((0, -1, 0))
def P(sideR, sideL):  # helper to merge arm dicts
    d = {}; d.update(sideR); d.update(sideL); return d
s = math.sin; c = math.cos; TAU = 2*math.pi
if KIND == 'hum':
    relaxR = armq('R', (-0.2, 0.02, -1), (-0.08, -0.25, -1), WD, (0.05, -0.35, -1))
    relaxL = armq('L', (0.2, 0.02, -1), (0.08, -0.25, -1), WD, (-0.05, -0.35, -1))
    if STYLE in ('rifle', 'heavy'):
        readyR = armq('R', (-0.35, -0.15, -0.92), (0.45, -0.88, 0.05), WD, (0.15, -1, -0.25))
        readyL = armq('L', (0.3, -0.45, -0.85), (-0.25, -0.95, 0.1), WD, (0, -1, -0.2))
        aimR = armq('R', (-0.45, -0.55, -0.55), (0.3, -0.95, 0.12), WD, (0.02, -1, 0.02))
        aimL = armq('L', (0.25, -0.85, -0.35), (-0.35, -0.92, 0.12), WD, (0.0, -1, 0.0))
    elif STYLE == 'pistol' or STYLE == 'dual':
        readyR = armq('R', (-0.25, -0.35, -0.9), (-0.05, -0.85, 0.5), WD, (0, -0.6, 0.8))
        readyL = relaxL if STYLE == 'pistol' else armq('L', (0.25, -0.35, -0.9), (0.05, -0.85, 0.5), WD, (0, -0.6, 0.8))
        aimR = armq('R', (-0.12, -1, 0.0), (-0.05, -1, 0.04), WD, (0, -1, 0.03))
        aimL = relaxL if STYLE == 'pistol' else armq('L', (0.12, -1, 0.0), (0.05, -1, 0.04), WD, (0, -1, 0.03))
    elif STYLE == 'cast':
        readyR = armq('R', (-0.3, -0.3, -0.9), (-0.1, -0.9, 0.3), WD, (0, 0, 1)); readyL = armq('L', (0.3, -0.3, -0.9), (0.1, -0.9, 0.3))
        aimR = armq('R', (-0.2, -0.9, 0.25), (-0.05, -1, 0.15), WD, (0, 0, 1)); aimL = armq('L', (0.2, -0.9, 0.25), (0.05, -1, 0.15))
    else:  # melee / throw / unarmed
        readyR = armq('R', (-0.3, -0.25, -0.92), (-0.05, -0.9, 0.4), WD, (0, -0.4, 1)); readyL = armq('L', (0.3, -0.25, -0.92), (0.1, -0.9, 0.3), WD, (0, -0.4, 1))
        aimR, aimL = readyR, readyL
    windR = armq('R', (-0.45, 0.45, 0.75), (-0.1, 0.35, 0.93), WD, (0, 0.6, 0.8))
    strikeR = armq('R', (-0.15, -0.95, -0.25), (0.05, -0.75, -0.65), WD, (0.1, -0.6, -0.8))
    windL = armq('L', (0.45, 0.45, 0.75), (0.1, 0.35, 0.93), WD, (0, 0.6, 0.8))
    strikeL = armq('L', (0.15, -0.95, -0.25), (-0.05, -0.75, -0.65), WD, (-0.1, -0.6, -0.8))
    READY = P(readyR, readyL); AIM = P(aimR, aimL)
    def body(t, mode):
        out = {}; loc = Vector()
        def R(n, ax, a):
            if has(n): out[n] = lq(n, ax, a) @ out.get(n, Quaternion())
        if mode in ('walk', 'run'):
            amp, knee = (24, 38) if mode == 'walk' else (40, 68)
            for side, o2 in (('L', 0), ('R', 0.5)):
                a = (t + o2) % 1; sw = s(a*TAU); bend = knee*max(0, s(a*TAU + 1.3))
                R('UpperLeg.'+side, X, -D(amp)*sw); R('LowerLeg.'+side, X, D(6+bend)); R('Foot.'+side, X, -D(6+bend*0.5) + D(amp*0.4)*sw)
            R('Hips', Z, D(5*s(t*TAU))); R('Spine', Z, D(-5*s(t*TAU))); R('Spine', X, D(4 if mode == 'walk' else 12))
            loc = Vector((0.01*H*s(t*TAU), 0, -0.01*H - (0.012 if mode == 'walk' else 0.03)*H*c(t*2*TAU)))
        return out, loc
    def armswing(t, amp):
        return {'UpperArm.R': lq('UpperArm.R', X, D(amp*s(t*TAU))), 'UpperArm.L': lq('UpperArm.L', X, D(-amp*s(t*TAU)))}
    def compose(base, extra):  # extra rotations applied on top (in parent space)
        out = dict(base)
        for k, q in extra.items(): out[k] = q @ out.get(k, Quaternion())
        return out
    armed = STYLE not in ('unarmed', 'cast')
    def f_idle(t):
        b, l = body(t, 'idle'); b = compose(READY if armed else P(relaxR, relaxL), b)
        b = compose(b, {'Chest': lq('Chest', X, D(1.5*s(t*TAU))), 'Head': lq('Head', Z, D(10*s(t*TAU*0.5+0.4)))}); return b, Vector((0, 0, 0.004*H*s(t*TAU)))
    def f_walk(t):
        b, l = body(t, 'walk'); base = READY if armed else P(relaxR, relaxL)
        b2 = compose(base, b)
        if not armed or STYLE in ('melee', 'throw'): b2 = compose(b2, armswing(t, 14))
        return b2, l
    def f_run(t):
        b, l = body(t, 'run'); base = READY if armed else P(relaxR, relaxL); b2 = compose(base, b)
        b2 = compose(b2, armswing(t, 22 if not armed or STYLE in ('melee', 'throw') else 6)); return b2, l
    def f_aim(t):
        b = compose(AIM, {'Spine': lq('Spine', X, D(4)), 'Chest': lq('Chest', X, D(0.6*s(t*TAU))), 'UpperLeg.R': lq('UpperLeg.R', X, D(-12)), 'LowerLeg.R': lq('LowerLeg.R', X, D(16)),
                          'UpperLeg.L': lq('UpperLeg.L', X, D(8)), 'LowerLeg.L': lq('LowerLeg.L', X, D(10)), 'Foot.L': lq('Foot.L', X, D(-16))})
        return b, Vector((0, 0, -0.025*H))
    def ease(x): x = max(0, min(1, x)); return x*x*(3-2*x)
    def f_attack(t):
        if STYLE in ('melee', 'unarmed'):
            if t < 0.35: a = mix(READY, P(windR, readyL), ease(t/0.35))
            elif t < 0.55: a = mix(P(windR, readyL), P(strikeR, readyL), ease((t-0.35)/0.2))
            else: a = mix(P(strikeR, readyL), READY, ease((t-0.55)/0.45))
            tw = (-25 if t < 0.35 else 30) * (s(min(t, 1)*math.pi))
            a = compose(a, {'Spine': lq('Spine', Z, D(tw*0.5)), 'Chest': lq('Chest', Z, D(tw*0.5))})
            return a, Vector((0, -0.05*H*s(min(1, t/0.6)*math.pi), -0.02*H))
        if STYLE == 'throw':
            if t < 0.4: a = mix(READY, P(windR, readyL), ease(t/0.4))
            elif t < 0.55: a = mix(P(windR, readyL), P(strikeR, readyL), ease((t-0.4)/0.15))
            else: a = mix(P(strikeR, readyL), READY, ease((t-0.55)/0.45))
            return compose(a, {'Spine': lq('Spine', X, D(10*s(t*math.pi)))}), Vector((0, 0, -0.02*H))
        if STYLE == 'cast':
            k = s(min(1, t/0.6)*math.pi)
            a = mix(READY, AIM, ease(t/0.3)) if t < 0.6 else mix(AIM, READY, ease((t-0.6)/0.4))
            return compose(a, {'Spine': lq('Spine', X, D(8*k)), 'Head': lq('Head', X, D(6*k))}), Vector((0, -0.02*H*k, -0.02*H))
        k = 0 if t < 0.3 else 14*math.exp(-(t-0.3)*14)
        a, l = f_aim(0); return compose(a, {'Chest': lq('Chest', X, D(-k*0.6)), 'UpperArm.R': lq('UpperArm.R', X, D(-k)), 'UpperArm.L': lq('UpperArm.L', X, D(-k))}), l
    def f_hit(t):
        k = s(t*math.pi); a = READY if armed else P(relaxR, relaxL)
        return compose(a, {'Spine': lq('Spine', X, D(-10*k)), 'Chest': lq('Chest', X, D(-8*k)), 'Head': lq('Head', X, D(-14*k))}), Vector((0, 0.02*H*k, -0.02*H*k))
    def f_death(t):
        a = ease(t/0.45); b = ease((t-0.3)/0.55); base = mix(READY if armed else P(relaxR, relaxL), P(relaxR, relaxL), a)
        r = compose(base, {'UpperLeg.L': lq('UpperLeg.L', X, D(-60*a+40*b)), 'UpperLeg.R': lq('UpperLeg.R', X, D(-45*a+30*b)), 'LowerLeg.L': lq('LowerLeg.L', X, D(100*a-70*b)),
                           'LowerLeg.R': lq('LowerLeg.R', X, D(90*a-60*b)), 'Hips': lq('Hips', X, D(-88*b)), 'Spine': lq('Spine', X, D(-10*a)), 'Head': lq('Head', X, D(-20*a+10*b)),
                           'UpperArm.R': lq('UpperArm.R', Y, D(-50*b)), 'UpperArm.L': lq('UpperArm.L', Y, D(50*b))})
        return r, Vector((0, 0.16*H*b, -(0.2*H*a)*(1-b) - (J['Hips'][0][2]-HOVER-0.1*H)*b))
    def f_death2(t):
        a = ease(t/0.35); b = ease((t-0.2)/0.6); base = mix(READY if armed else P(relaxR, relaxL), P(relaxR, relaxL), a)
        r = compose(base, {'Hips': lq('Hips', X, D(85*b)) @ lq('Hips', Z, D(60*a)), 'Spine': lq('Spine', X, D(12*a)), 'Head': lq('Head', Z, D(-20*b)),
                           'UpperLeg.L': lq('UpperLeg.L', X, D(-30*a+20*b)), 'LowerLeg.L': lq('LowerLeg.L', X, D(40*a)), 'LowerLeg.R': lq('LowerLeg.R', X, D(60*a-20*b)),
                           'UpperArm.R': lq('UpperArm.R', Y, D(40*b)), 'UpperArm.L': lq('UpperArm.L', Y, D(-40*b))})
        return r, Vector((0.05*H*b, -0.18*H*b, -(0.14*H*a)*(1-b) - (J['Hips'][0][2]-HOVER-0.1*H)*b))
    if EXTRA.get('wings'):
        for fn in ('f_idle', 'f_walk', 'f_run', 'f_aim', 'f_attack'):
            pass
    CLIPS = [('idle', 3.0, f_idle, 3), ('walk', 1.0, f_walk, 1), ('run', 0.7, f_run, 1), ('aim', 1.6, f_aim, 4), ('attack', 0.6 if STYLE in ('melee', 'throw', 'cast') else 0.5, f_attack, 1),
             ('hit', 0.3, f_hit, 1), ('death', 1.3, f_death, 1), ('death2', 1.1, f_death2, 1)]
    FIRE = 0.45 if STYLE in ('melee', 'unarmed') else 0.5 if STYLE == 'throw' else 0.4 if STYLE == 'cast' else 0.3
elif KIND in ('blob', 'float'):
    def sq(sx, sz):  # squash: scale via bone scale on Hips
        return sx, sz
    def f(t, mode):
        rot = {}; sc_ = (1, 1); loc = Vector()
        if mode == 'idle': k = s(t*TAU); sc_ = (1+0.03*k, 1-0.04*k); loc = Vector((0, 0, (0.03*H*k if KIND == 'float' else 0)))
        if mode == 'walk':
            k = abs(s(t*TAU)); sc_ = (1+0.08*(1-k), 1-0.1*(1-k)) if KIND == 'blob' else (1, 1)
            loc = Vector((0, 0, 0.12*H*k if KIND == 'blob' else 0.05*H*s(t*TAU))); rot = {'Spine': lq('Spine', X, D(8*s(t*TAU)))}
        if mode == 'run':
            k = abs(s(t*TAU)); sc_ = (1+0.12*(1-k), 1-0.15*(1-k)) if KIND == 'blob' else (1, 1)
            loc = Vector((0, 0, 0.2*H*k if KIND == 'blob' else 0.06*H*s(t*TAU))); rot = {'Spine': lq('Spine', X, D(14))}
        if mode == 'aim': k = s(t*TAU); sc_ = (1+0.02*k, 1-0.02*k); loc = Vector((0, 0, 0.02*H*k if KIND == 'float' else 0))
        if mode == 'attack':
            k = s(min(1, t/0.5)*math.pi) if t < 0.5 else 0; pre = s(min(1, t/0.3)*math.pi*0.5) if t < 0.3 else 0
            sc_ = (1+0.15*pre-0.1*k, 1-0.15*pre+0.2*k); rot = {'Spine': lq('Spine', X, D(25*k)), 'Chest': lq('Chest', X, D(15*k))}; loc = Vector((0, -0.08*H*k, 0))
        if mode == 'hit': k = s(t*math.pi); sc_ = (1+0.1*k, 1-0.12*k); rot = {'Spine': lq('Spine', X, D(-10*k))}
        if mode == 'death':
            k = min(1, t/0.9); sc_ = (1+0.7*k, max(0.08, 1-0.92*k)); loc = Vector((0, 0, -HOVER*min(1, t/0.6)))
        return rot, loc, sc_
    def mk(mode): return lambda t: f(t, mode)
    CLIPS = [('idle', 2.0, mk('idle'), 2), ('walk', 0.9, mk('walk'), 1), ('run', 0.6, mk('run'), 1), ('aim', 1.6, mk('aim'), 4), ('attack', 0.6, mk('attack'), 1), ('hit', 0.3, mk('hit'), 1),
             ('death', 1.2, mk('death'), 1), ('death2', 1.2, mk('death'), 1)]
    FIRE = 0.35
else:
    def f(t, mode):
        loc = Vector(); rot = {}
        if mode == 'idle': loc = Vector((0, 0, 0.004*s(t*TAU*8)))
        if mode in ('walk', 'run'): loc = Vector((0, 0, 0.012*abs(s(t*TAU*2)) + (0.05*H*s(t*TAU) if HOVER else 0)))
        if mode == 'aim': loc = Vector((0, 0, 0.03*H*s(t*TAU) if HOVER else 0))
        if mode == 'attack': k = 0 if t < 0.2 else math.exp(-(t-0.2)*10); loc = Vector((0, 0.06*H*k, 0)); rot = {'Hips': lq('Hips', X, D(-3*k))}
        if mode == 'hit': k = s(t*math.pi); rot = {'Hips': lq('Hips', Y, D(3*k))}
        if mode == 'death': k = min(1, t); loc = Vector((0, 0, -HOVER*k)); rot = {'Hips': lq('Hips', Y, D(8*k))}
        return rot, loc, (1, 1)
    def mk(mode): return lambda t: f(t, mode)
    CLIPS = [('idle', 2.0, mk('idle'), 1), ('walk', 1.0, mk('walk'), 1), ('run', 0.7, mk('run'), 1), ('aim', 2.0, mk('aim'), 4), ('attack', 0.6, mk('attack'), 1), ('hit', 0.3, mk('hit'), 1), ('death', 1.0, mk('death'), 2)]
    FIRE = 0.2
ao.animation_data_create()
for name, length, fn, step in CLIPS:
    act = bpy.data.actions.new(name); ao.animation_data.action = act
    n = max(2, round(length*30)); frames = list(range(0, n+1, step))
    if frames[-1] != n: frames.append(n)
    for fr in frames:
        res = fn(fr/n)
        rot, loc = res[0], res[1]; scl = res[2] if len(res) > 2 else None
        for pb in ao.pose.bones:
            pb.rotation_quaternion = rot.get(pb.name, Quaternion()); pb.keyframe_insert('rotation_quaternion', frame=fr+1)
            if pb.name == 'Hips':
                B = ao.data.bones['Hips'].matrix_local.to_3x3(); pb.location = B.inverted() @ Vector(loc); pb.keyframe_insert('location', frame=fr+1)
                if scl is not None:
                    # bone local Y is the up axis for the Hips bone
                    pb.scale = (scl[0], scl[1], scl[0]); pb.keyframe_insert('scale', frame=fr+1)
    tr = ao.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 1, act); ao.animation_data.action = None
for pb in ao.pose.bones: pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
bpy.ops.wm.save_as_mainfile(filepath=DST.replace('.glb', '.blend'))
kw = dict(filepath=DST, export_format='GLB', export_animations=True, export_nla_strips=True, export_image_format='JPEG', export_yup=True, export_skins=True, export_force_sampling=True)
bpy.ops.export_scene.gltf(**kw)
toG = lambda v: [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]
res = dict(kind=KIND, height=HEIGHT, hover=HOVER, tris=sum(len(p.vertices)-2 for p in o.data.polygons), fireAt=FIRE,
           clips={n: l for n, l, f, st_ in CLIPS}, muzzle=toG(mz.matrix_world.translation),
           eye=toG(bpy.data.objects['eye'].matrix_world.translation), bones={b.name.replace('.', ''): b.name for b in ao.data.bones})
open(DST.replace('.glb', '.json'), 'w').write(json.dumps(res)); print('RESULT', json.dumps(res)[:300])
