# Blender 4.x procedural model generator + sprite renderer for IRONVEIL
# usage: blender -b --factory-startup -P gen.py -- <mode> <outdir> [filter] [samples]
import bpy, bmesh, json, math, sys, os, random
from mathutils import Vector, Matrix, Quaternion
from bpy_extras.object_utils import world_to_camera_view
from math import sin, cos, pi

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = argv[0] if argv else 'units'
OUT = argv[1] if len(argv) > 1 else '/tmp/frames'
FILT = argv[2] if len(argv) > 2 and argv[2] != '*' else None
SAMPLES = int(argv[3]) if len(argv) > 3 else 28
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
PPM = 96  # pixels per metre
EL = math.radians(32)  # camera elevation
YAW = math.radians(-24)  # model turned toward camera

# ---------------- scene ----------------
scn = bpy.context.scene
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
scn.render.engine = 'CYCLES'
scn.cycles.samples = SAMPLES
scn.cycles.use_adaptive_sampling = True
scn.cycles.max_bounces = 4; scn.cycles.transparent_max_bounces = 8; scn.cycles.transmission_bounces = 6
try:
    scn.cycles.use_denoising = True; scn.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception:
    try: scn.cycles.use_denoising = False
    except Exception: pass
scn.render.film_transparent = True
scn.render.image_settings.file_format = 'PNG'; scn.render.image_settings.color_mode = 'RGBA'
scn.render.resolution_percentage = 100
try: scn.view_settings.view_transform = 'AgX'; scn.view_settings.look = 'AgX - Medium High Contrast'
except Exception:
    try: scn.view_settings.view_transform = 'Filmic'; scn.view_settings.look = 'Medium High Contrast'
    except Exception: pass
scn.view_settings.exposure = 0.35
world = bpy.data.worlds.new('W'); scn.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.32, 0.36, 0.42, 1); bg.inputs[1].default_value = 0.55

def light(name, typ, rot, energy, col, size=0.3):
    ld = bpy.data.lights.new(name, typ); ld.energy = energy; ld.color = col
    if typ == 'SUN': ld.angle = size
    else: ld.size = size
    ob = bpy.data.objects.new(name, ld); scn.collection.objects.link(ob); ob.rotation_euler = rot; return ob
light('key', 'SUN', (math.radians(50), math.radians(-25), math.radians(-35)), 4.2, (1.0, 0.95, 0.86), 0.12)
light('fill', 'SUN', (math.radians(60), math.radians(30), math.radians(140)), 1.0, (0.6, 0.72, 1.0), 0.5)
light('rim', 'SUN', (math.radians(-60), math.radians(0), math.radians(20)), 3.0, (1.0, 0.92, 0.85), 0.1)

camd = bpy.data.cameras.new('cam'); camd.type = 'ORTHO'
cam = bpy.data.objects.new('cam', camd); scn.collection.objects.link(cam); scn.camera = cam
COL = bpy.data.collections.new('M'); scn.collection.children.link(COL)

def clear():
    for o in list(COL.objects): bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        if m.users == 0: bpy.data.meshes.remove(m)
    for m in list(bpy.data.metaballs):
        if m.users == 0: bpy.data.metaballs.remove(m)
    for c in list(bpy.data.curves):
        if c.users == 0: bpy.data.curves.remove(c)

# ---------------- materials ----------------
def lin(h):
    h = h.lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    r = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in r) + (1,)
def shade(h, a):
    h = h.lstrip('#'); r = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
    if a < 0: r = [c * (1 + a) for c in r]
    else: r = [c + (255 - c) * a for c in r]
    return '#' + ''.join('%02x' % max(0, min(255, int(c))) for c in r)
MATS = {}
def M(col, metal=0.0, rough=0.55, emit=None, estr=4.0, alpha=1.0, trans=0.0, sss=0.0, bump=None, coat=0.0, noise_emit=None):
    key = (col, metal, rough, emit, estr, alpha, trans, sss, bump, coat, noise_emit)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('m%d' % len(MATS)); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = lin(col); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat
    if emit: p.inputs['Emission Color'].default_value = lin(emit); p.inputs['Emission Strength'].default_value = estr
    if alpha < 1: p.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'
    if trans: p.inputs['Transmission Weight'].default_value = trans; p.inputs['IOR'].default_value = 1.33
    if sss: p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (0.3, 0.15, 0.1)
    if bump:
        tex = nt.nodes.new('ShaderNodeTexVoronoi' if bump == 'scale' else 'ShaderNodeTexNoise'); tex.inputs['Scale'].default_value = 70 if bump == 'scale' else (14 if bump == 'rust' else 90)
        bn = nt.nodes.new('ShaderNodeBump'); bn.inputs['Strength'].default_value = 0.3 if bump == 'scale' else (0.25 if bump == 'rust' else 0.06)
        nt.links.new(tex.outputs['Distance' if bump == 'scale' else 'Fac'], bn.inputs['Height']); nt.links.new(bn.outputs['Normal'], p.inputs['Normal'])
        if bump == 'rust':
            mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.inputs[6].default_value = lin(col); mix.inputs[7].default_value = lin('#6a3a1a')
            nt.links.new(tex.outputs['Fac'], mix.inputs[0]); nt.links.new(mix.outputs[2], p.inputs['Base Color'])
    if noise_emit:
        tex = nt.nodes.new('ShaderNodeTexVoronoi'); tex.feature = 'DISTANCE_TO_EDGE'; tex.inputs['Scale'].default_value = 3.5
        ramp = nt.nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position = 0.0; ramp.color_ramp.elements[0].color = (1, 1, 1, 1); ramp.color_ramp.elements[1].position = 0.025; ramp.color_ramp.elements[1].color = (0, 0, 0, 1)
        nt.links.new(tex.outputs['Distance'], ramp.inputs['Fac']); p.inputs['Emission Color'].default_value = lin(noise_emit)
        mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 6
        nt.links.new(ramp.outputs['Color'], mul.inputs[0]); nt.links.new(mul.outputs[0], p.inputs['Emission Strength'])
    MATS[key] = m; return m
def GLOW(col, s=8): return M(col, 0, 0.3, emit=col, estr=s)
def GHOST(col, a=0.55, s=2.5): return M(col, 0, 0.4, emit=col, estr=s, alpha=a)

# ---------------- primitives ----------------
ROOT = None
def _obj(me, mat, loc, rot=(0, 0, 0), scl=(1, 1, 1), parent=None, smooth=True):
    ob = bpy.data.objects.new('o', me); COL.objects.link(ob)
    if mat: me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    ob.parent = parent or ROOT; ob.location = loc; ob.rotation_euler = rot; ob.scale = scl
    return ob
def sph(loc, s, mat, rot=(0, 0, 0), seg=24, parent=None):
    if isinstance(s, (int, float)): s = (s, s, s)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=max(8, seg * 2 // 3), radius=1)
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); return _obj(me, mat, loc, rot, s, parent)
def dome(loc, s, mat, rot=(0, 0, 0), cut=0.0, parent=None):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=1)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < cut - 0.01], context='VERTS')
    me = bpy.data.meshes.new('d'); bm.to_mesh(me); bm.free(); ob = _obj(me, mat, loc, rot, s, parent)
    sol = ob.modifiers.new('S', 'SOLIDIFY'); sol.thickness = 0.04; return ob
def box(loc, size, mat, rot=(0, 0, 0), bev=0.02, parent=None, seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); ob = _obj(me, mat, loc, rot, parent=parent, smooth=False)
    if bev > 0:
        b = ob.modifiers.new('B', 'BEVEL'); b.width = min(bev, min(size) * 0.45); b.segments = seg; b.limit_method = 'ANGLE'
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); ob.data.use_auto_smooth = True if hasattr(ob.data, 'use_auto_smooth') else None
    return ob
def cone(loc, r1, r2, depth, mat, rot=(0, 0, 0), seg=20, parent=None, scl=(1, 1, 1)):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=depth)
    me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); ob = _obj(me, mat, loc, rot, scl, parent)
    b = ob.modifiers.new('B', 'BEVEL'); b.width = min(0.01, depth * 0.2); b.segments = 2; b.limit_method = 'ANGLE'
    return ob
def cyl(loc, r, depth, mat, rot=(0, 0, 0), seg=20, parent=None): return cone(loc, r, r, depth, mat, rot, seg, parent)
def torus(loc, R, r, mat, rot=(0, 0, 0), parent=None, scl=(1, 1, 1)):
    bm = bmesh.new(); segs = 24; rs = 8; verts = []
    for i in range(segs):
        a = i / segs * 2 * pi
        ring = []
        for j in range(rs):
            b = j / rs * 2 * pi; ring.append(bm.verts.new(((R + r * cos(b)) * cos(a), (R + r * cos(b)) * sin(a), r * sin(b))))
        verts.append(ring)
    for i in range(segs):
        for j in range(rs): bm.faces.new((verts[i][j], verts[(i + 1) % segs][j], verts[(i + 1) % segs][(j + 1) % rs], verts[i][(j + 1) % rs]))
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); return _obj(me, mat, loc, rot, scl, parent)
def skin(pts, mat, edges=None, sub=2, parent=None, scl=(1, 1, 1), loc=(0, 0, 0)):
    """pts: list of (x,y,z,r) or (x,y,z,rx,ry)"""
    me = bpy.data.meshes.new('k'); vs = [p[:3] for p in pts]
    if edges is None: edges = [(i, i + 1) for i in range(len(pts) - 1)]
    me.from_pydata(vs, edges, []); ob = _obj(me, mat, loc, (0, 0, 0), scl, parent, smooth=False)
    mod = ob.modifiers.new('K', 'SKIN'); mod.use_smooth_shade = True
    for i, v in enumerate(me.skin_vertices[0].data):
        p = pts[i]; v.radius = (p[3], p[4] if len(p) > 4 else p[3])
    me.skin_vertices[0].data[0].use_root = True
    if sub: s = ob.modifiers.new('S', 'SUBSURF'); s.levels = sub; s.render_levels = sub
    return ob
def lathe(prof, mat, loc, seg=32, parent=None, rot=(0, 0, 0), scl=(1, 1, 1)):
    """prof: list of (r, z)"""
    bm = bmesh.new(); rings = []
    for i in range(seg):
        a = i / seg * 2 * pi; rings.append([bm.verts.new((r * cos(a), r * sin(a), z)) for r, z in prof])
    for i in range(seg):
        for j in range(len(prof) - 1):
            bm.faces.new((rings[i][j], rings[(i + 1) % seg][j], rings[(i + 1) % seg][j + 1], rings[i][j + 1]))
    me = bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free(); return _obj(me, mat, loc, rot, scl, parent)
def empty(loc, rot=(0, 0, 0), parent=None):
    e = bpy.data.objects.new('e', None); COL.objects.link(e); e.parent = parent or ROOT; e.location = loc; e.rotation_euler = rot; return e
def aim_empty(loc, d, parent=None):
    d = Vector(d).normalized(); q = d.to_track_quat('X', 'Z'); e = empty(loc, (0, 0, 0), parent); e.rotation_mode = 'QUATERNION'; e.rotation_quaternion = q; return e
def membrane(pts, mat, parent=None):
    me = bpy.data.meshes.new('w'); me.from_pydata(pts, [], [list(range(len(pts)))]); ob = _obj(me, mat, (0, 0, 0), parent=parent)
    s = ob.modifiers.new('S', 'SOLIDIFY'); s.thickness = 0.012; return ob

V = lambda *a: Vector(a)
def ik(S, H, l1, l2, pole=(-0.3, 0, -1)):
    S = Vector(S); H = Vector(H); d = H - S; L = d.length
    if L > l1 + l2 - 0.005: H = S + d.normalized() * (l1 + l2 - 0.005); d = H - S; L = d.length
    if L < 1e-4: return S + Vector(pole).normalized() * l1, H
    a = (l1 * l1 - l2 * l2 + L * L) / (2 * L); b = math.sqrt(max(0, l1 * l1 - a * a))
    n = d.normalized(); pv = Vector(pole); pv = (pv - n * pv.dot(n)).normalized()
    return S + n * a + pv * b, H

# ---------------- HUMANOID ----------------
def _weapon_pose(w, f):
    atk = f >= 4; fire = f == 5; rec = -0.05 if fire else 0
    rifle = dict(gN=V(0.10, -0.15, 1.10), gF=V(0.40, -0.09, 1.20)) if not atk else dict(gN=V(0.08 + rec, -0.15, 1.44), gF=V(0.40 + rec, -0.10, 1.45))
    P = {
        'launcher': dict(gN=V(0.08 + rec, -0.19, 1.37), gF=V(0.32 + rec, -0.15, 1.44), dirv=V(1, 0, 0.02), at=V(0.0 + rec, -0.2, 1.56)),
        'longbow': dict(gN=V(0.12 if atk else 0.28, -0.13, 1.38), gF=V(0.46, -0.08, 1.38), bow=True),
        'staff': dict(gN=V(0.34, -0.17, 1.55), gF=V(0.30, -0.1, 1.25), dirv=V(0.55, 0, 1)) if atk else dict(gN=V(0.26, -0.17, 1.12), gF=V(0.24, -0.1, 0.92), dirv=V(0.12, 0, 1)),
        'empty': dict(gN=V(0.42, -0.14, 1.36), gF=V(0.40, 0.02, 1.30)) if atk else dict(gN=V(0.06, -0.26, 0.86), gF=V(-0.04, 0.26, 0.88)),
        'big': (dict(gN=V(0.40, -0.17, 1.02), dirv=V(1, 0, -0.55)) if fire else dict(gN=V(-0.02, -0.19, 1.62), dirv=V(-0.45, 0, 1)) if atk else dict(gN=V(0.24, -0.17, 1.02), dirv=V(0.55, 0, 0.85))),
        'dual': (dict(gN=V(0.44, -0.16, 1.15), dirv=V(1, 0, -0.6), gF=V(0.28, 0.18, 1.42), dirF=V(0.5, 0, 1)) if fire else dict(gN=V(0.08, -0.2, 1.56), dirv=V(0.3, 0, 1), gF=V(0.3, 0.18, 1.15), dirF=V(1, 0, 0.2)) if atk else dict(gN=V(0.22, -0.2, 1.02), dirv=V(1, 0, 0.35), gF=V(0.16, 0.22, 1.02), dirF=V(1, 0, 0.35))),
        'spear': dict(gN=V(0.04 + (0.28 if fire else 0), -0.16, 1.15), gF=V(0.36 + (0.28 if fire else 0), -0.09, 1.24)),
        'whip': (dict(gN=V(0.44, -0.16, 1.25), dirv=V(1, 0, 0.2)) if fire else dict(gN=V(-0.08, -0.2, 1.66), dirv=V(-0.3, 0, 1)) if atk else dict(gN=V(0.16, -0.22, 0.98), dirv=V(0.3, 0, -1))),
        'sling': (dict(gN=V(0.42, -0.16, 1.42), dirv=V(1, 0, 0.5)) if fire else dict(gN=V(-0.12, -0.2, 1.72), dirv=V(-0.3, 0, 1)) if atk else dict(gN=V(0.12, -0.22, 0.95), dirv=V(0.2, 0, -1))),
        'pistol': dict(gN=V(0.50 + rec, -0.14, 1.38), dirv=V(1, 0, 0)) if atk else dict(gN=V(0.20, -0.22, 1.02), dirv=V(1, 0, -0.5)),
        'blowpipe': dict(gN=V(0.12, -0.08, 1.50), gF=V(0.36, -0.04, 1.52)),
    }
    fam = {'lasrifle': None, 'hellgun': None, 'shotgun': None, 'shurikencat': None, 'plasmacannon': None, 'flamer': None, 'rokkit': 'launcher', 'launcher': 'launcher', 'longbow': 'longbow', 'staff': 'staff',
           'claws': 'empty', 'none': 'empty', 'fireball': 'empty', 'cleaver': 'big', 'flamesword': 'big', 'choppa': 'big', 'scythe': 'big', 'twinblades': 'dual', 'knives': 'dual', 'spear': 'spear', 'whip': 'whip', 'sling': 'sling',
           'pistol': 'pistol', 'plasmapistol': 'pistol', 'pistolsword': 'pistol', 'blowpipe': 'blowpipe', 'grenade': 'sling', 'stikkbomb': 'sling'}.get(w)
    p = dict(P[fam]) if fam else dict(rifle)
    p['fam'] = fam or 'rifle'
    if 'dirv' not in p and 'gF' in p: p['dirv'] = p['gF'] - p['gN']
    if fam == 'big' and w in ('cleaver', 'flamesword', 'scythe'): p['gF'] = p['gN'] - p['dirv'].normalized() * 0.14 + V(0, 0.08, 0)
    if fam == 'pistol': p['gF'] = V(-0.04, 0.24, 0.9) if w != 'pistolsword' else (V(0.32, 0.16, 1.18) if not atk else V(0.1, 0.2, 1.5)); p['dirF'] = V(0.6, 0, 0.8) if not atk else V(0.2, 0, 1)
    if fam in ('whip', 'sling'): p['gF'] = V(-0.04, 0.24, 0.92)
    return p

ANIM = {'state': 'walk', 't': 0.0, 'mode': 'walk'}
def _lerpd(A, B, k):
    out = dict(A)
    for key, v in A.items():
        if isinstance(v, Vector) and isinstance(B.get(key), Vector): out[key] = v.lerp(B[key], k)
    return out
def weapon_pose(w, f):
    m = ANIM.get('mode', 'walk')
    if m == 'follow':
        P = _weapon_pose(w, 5); fam = P['fam']
        if fam in ('big', 'dual', 'whip'):
            P['gN'] = P['gN'] + V(0.05, 0, -0.12); P['dirv'] = (P['dirv'] + V(0, 0, -0.6)).normalized()
        elif fam == 'spear': P = _lerpd(P, _weapon_pose(w, 4), 0.4)
        else: P = _lerpd(_weapon_pose(w, 4), P, 0.5); P['gN'] = P['gN'] + V(-0.02, 0, 0.015)
        return P
    if m == 'recover': return _lerpd(_weapon_pose(w, 4), _weapon_pose(w, 0), 0.5)
    return _weapon_pose(w, f)
def build_weapon(w, a, pose, f):
    m = a.get('metal', '#777777'); gl = a.get('glow', '#ffaa00'); fire = f == 5; atk = f >= 4
    MET = M(m, 0.85, 0.32); DARK = M('#26262a', 0.6, 0.45); WOOD = M('#5a3a22', 0, 0.6); G = GLOW(gl, 10)
    def flash(e, x, s=0.12):
        if False: sph((x, 0, 0), s, GLOW(gl if w not in ('lasrifle', 'shotgun', 'pistol', 'rokkit', 'launcher') else '#ffcc66', 25), parent=e)
    if pose['fam'] == 'longbow':
        e = empty(pose['gF']); col = M(shade(a['c1'], -0.3), 0, 0.5)
        pts = [(0, 0, -0.7 + i * 0.14 + 0, 0.018) for i in range(11)]
        pts = [(0.16 * cos((i - 5) / 5 * pi / 2) - 0.06, 0, (i - 5) * 0.14, 0.02 - abs(i - 5) * 0.0025) for i in range(11)]
        skin(pts, col, parent=e, sub=1)
        sx = (pose['gN'] - pose['gF']).x
        skin([(-0.06, 0, 0.7, 0.004), (sx, 0, 0, 0.004), (-0.06, 0, -0.7, 0.004)], M('#e8e8d0', 0, 0.5), parent=e, sub=0)
        if not fire: cyl((sx / 2 + 0.25, 0, 0), 0.012, 0.75 - sx, G, rot=(0, pi / 2, 0), parent=e)
        return
    e = aim_empty(pose['gN'], pose['dirv'])
    def second(dirF, gF, kind):
        e2 = aim_empty(gF, dirF); return e2
    if w == 'lasrifle':
        box((-0.17, 0, -0.02), (0.22, 0.05, 0.09), WOOD, parent=e); box((0.12, 0, 0.02), (0.36, 0.07, 0.1), MET, parent=e)
        cyl((0.42, 0, 0.03), 0.022, 0.3, DARK, rot=(0, pi / 2, 0), parent=e); box((0.06, 0, 0.07), (0.12, 0.05, 0.03), G, parent=e); box((0.05, 0, -0.08), (0.06, 0.04, 0.12), DARK, parent=e); flash(e, 0.6)
    elif w == 'hellgun':
        box((-0.15, 0, -0.01), (0.2, 0.06, 0.1), DARK, parent=e); box((0.14, 0, 0.02), (0.42, 0.09, 0.13), MET, parent=e); cyl((0.46, 0, 0.03), 0.03, 0.3, DARK, rot=(0, pi / 2, 0), parent=e)
        box((0.12, 0, 0.09), (0.26, 0.06, 0.025), G, parent=e); flash(e, 0.64)
    elif w == 'shotgun':
        box((-0.16, 0, -0.03), (0.22, 0.06, 0.1), WOOD, parent=e); box((0.1, 0, 0.0), (0.3, 0.08, 0.12), M('#5a5a5a', 0.7, 0.5, bump='rust'), parent=e)
        for dz in (0.03, -0.02): cyl((0.36, 0, dz), 0.025, 0.3, DARK, rot=(0, pi / 2, 0), parent=e)
        box((0.1, 0, 0.08), (0.12, 0.05, 0.03), M('#c83a2a', 0, 0.5), parent=e); flash(e, 0.55, 0.15)
    elif w == 'shurikencat':
        b = box((0.12, 0, 0), (0.5, 0.07, 0.09), M(a['c2'], 0.2, 0.25, coat=1), parent=e, bev=0.035); cyl((0.04, 0, 0.09), 0.08, 0.025, M(a['c1'], 0.3, 0.3), rot=(pi / 2, 0, 0), parent=e)
        box((0.24, 0, 0.05), (0.2, 0.03, 0.015), G, parent=e)
    elif w == 'plasmacannon':
        sph((0.12, 0, 0), (0.32, 0.12, 0.12), M(m, 0.6, 0.3), parent=e); cyl((0.5, 0, 0), 0.06, 0.3, DARK, rot=(0, pi / 2, 0), parent=e)
        for i in range(3): sph((0.0 + i * 0.12, -0.1, 0.03), 0.03, G, parent=e)
        sph((0.66, 0, 0), 0.07 if not fire else 0.085, G, parent=e)
    elif w == 'flamer':
        box((0.08, 0, 0), (0.32, 0.07, 0.09), MET, parent=e); cyl((0.36, 0, 0.0), 0.03, 0.25, DARK, rot=(0, pi / 2, 0), parent=e); cyl((0.0, 0, -0.1), 0.04, 0.14, M('#7a2a1a', 0.3, 0.5), parent=e)
        sph((0.5, 0, 0), 0.035 if not fire else 0.05, GLOW('#ff8a20', 12), parent=e)
    elif w in ('launcher', 'rokkit'):
        at = pose['at']; e2 = aim_empty(at, V(1, 0, 0.02)); col = M('#8a6a3a', 0.4, 0.6, bump='rust') if w == 'rokkit' else M(shade(a['c1'], -0.1), 0.2, 0.55)
        cyl((0.1, 0, 0), 0.075, 1.0, col, rot=(0, pi / 2, 0), parent=e2); cyl((0.6, 0, 0), 0.085, 0.08, DARK, rot=(0, pi / 2, 0), parent=e2); cyl((-0.42, 0, 0), 0.085, 0.08, DARK, rot=(0, pi / 2, 0), parent=e2)
        box((0.1, 0, -0.12), (0.06, 0.05, 0.14), DARK, parent=e2); box((0.0, -0.06, 0.08), (0.08, 0.04, 0.06), DARK, parent=e2)
        if not fire: cone((0.72, 0, 0), 0.06, 0.0, 0.18, M('#c83a2a' if w == 'rokkit' else '#5a6a4a', 0.3, 0.5), rot=(0, pi / 2, 0), parent=e2)
    elif w == 'staff':
        cyl((0.3, 0, 0), 0.02, 1.6, M(shade(m, -0.2), 0.6, 0.4), rot=(0, pi / 2, 0), parent=e); sph((1.12, 0, 0), 0.07 if not atk else 0.1, G, parent=e)
        torus((1.05, 0, 0), 0.08, 0.012, M(m, 0.9, 0.25), rot=(0, pi / 2, 0), parent=e)
    elif pose['fam'] == 'empty':
        if w == 'fireball': sph(pose['gN'] + V(0.06, 0, 0.04), 0.12 if atk else 0.08, GLOW('#ff7a20', 14))
        elif w == 'none' and atk: sph(pose['gN'] + V(0.06, 0, 0), 0.1, G)
        elif w == 'claws':
            for i in range(3): cone(pose['gN'] + V(0.06, -0.02 + i * 0.02, 0.0), 0.012, 0.0, 0.1, M('#f0e0c0', 0, 0.4), rot=(0, pi / 2 + 0.3, 0))
    elif w in ('cleaver', 'flamesword', 'choppa', 'scythe'):
        if w == 'cleaver':
            cyl((0, 0, 0), 0.025, 0.4, WOOD, rot=(0, pi / 2, 0), parent=e); box((0.55, 0, 0.06), (0.75, 0.03, 0.3), M('#7a7a7a', 0.9, 0.45, bump='rust'), parent=e, bev=0.01)
        elif w == 'flamesword':
            cyl((-0.06, 0, 0), 0.025, 0.25, DARK, rot=(0, pi / 2, 0), parent=e); box((0.08, 0, 0), (0.04, 0.2, 0.06), M('#c9a43a', 1, 0.3), parent=e)
            box((0.65, 0, 0), (1.1, 0.025, 0.08), M('#2a1010', 0.8, 0.3), parent=e, bev=0.01); box((0.65, 0, 0.0), (1.08, 0.03, 0.02), GLOW('#ff7a10', 14), parent=e)
        elif w == 'choppa':
            cyl((0.1, 0, 0), 0.03, 0.5, M('#5a4a3a', 0.2, 0.6), rot=(0, pi / 2, 0), parent=e); box((0.45, 0, 0.0), (0.35, 0.05, 0.5), M('#8a8a7a', 0.85, 0.45, bump='rust'), parent=e)
            for i in range(4): cone((0.64, 0, -0.18 + i * 0.12), 0.03, 0.0, 0.08, M('#d0d0d0', 1, 0.3), rot=(0, pi / 2, 0), parent=e)
    elif w in ('twinblades', 'knives'):
        L = 0.3 if w == 'knives' else 0.6; bl = M('#e0e8f0', 1, 0.15)
        for ee, d in ((e, None), (aim_empty(pose['gF'], pose['dirF']), 1)):
            cyl((-0.04, 0, 0), 0.02, 0.12, DARK, rot=(0, pi / 2, 0), parent=ee); box((L / 2 + 0.03, 0, 0), (L, 0.012, 0.05), bl, parent=ee, bev=0.005)
            if w == 'twinblades': box((L / 2 + 0.03, 0, 0), (L * 0.9, 0.016, 0.008), G, parent=ee)
    elif w == 'spear':
        cyl((0.2, 0, 0), 0.02, 1.7, WOOD, rot=(0, pi / 2, 0), parent=e); cone((1.15, 0, 0), 0.05, 0.0, 0.28, M('#2a2a3a', 0.6, 0.2), rot=(0, pi / 2, 0), parent=e, seg=4)
        torus((1.0, 0, 0), 0.03, 0.01, M(a.get('c1', '#d8b040'), 0.9, 0.3), rot=(0, pi / 2, 0), parent=e)
    elif w == 'whip':
        cyl((0, 0, 0), 0.025, 0.2, DARK, rot=(0, pi / 2, 0), parent=e)
        if fire: pts = [(0.1 + i * 0.12, 0, sin(i * 0.8) * 0.06, 0.012 - i * 0.001) for i in range(9)]
        elif atk: pts = [(0.1, 0, 0, 0.012)] + [(0.1 - i * 0.08, 0, -i * 0.09, 0.011 - i * 0.001) for i in range(1, 8)]
        else: pts = [(0.1 + i * 0.03, 0, -i * 0.1, 0.012 - i * 0.001) for i in range(8)]
        skin(pts, M('#3a1a2a', 0, 0.4), parent=e, sub=1)
    elif w == 'sling': sph((0.0, 0, 0.25), 0.07, M('#8a8a7a', 0, 0.8), parent=e)
    elif w == 'grenade':
        if not fire: sph((0.0, 0, 0.03), (0.08, 0.08, 0.1), M('#4a5a2a', 0.3, 0.5), parent=e); cyl((0.0, 0, 0.13), 0.03, 0.05, M('#8a8a8a', 0.8, 0.3), parent=e)
    elif w == 'stikkbomb':
        if not fire: cyl((0.0, 0, 0.1), 0.015, 0.28, M('#6a4a2a', 0, 0.7), parent=e); cyl((0.0, 0, 0.26), 0.05, 0.1, M('#5a5a4a', 0.6, 0.5, bump='rust'), parent=e)
    elif w in ('pistol', 'plasmapistol', 'pistolsword'):
        col = M('#6a7a90', 0.7, 0.3) if w == 'plasmapistol' else M('#5a4a3a', 0.6, 0.5, bump='rust') if w == 'pistol' else M('#2a2a2a', 0.8, 0.3)
        box((0.08, 0, 0.02), (0.2, 0.04, 0.06), col, parent=e); box((-0.01, 0, -0.06), (0.05, 0.035, 0.11), DARK, parent=e, rot=(0, -0.3, 0))
        if w == 'plasmapistol': sph((0.12, 0, 0.05), 0.03, G, parent=e)
        flash(e, 0.22, 0.09)
        if w == 'pistolsword':
            e2 = aim_empty(pose['gF'], pose['dirF']); box((0.45, 0, 0), (0.8, 0.012, 0.045), M('#c8d0d8', 1, 0.15), parent=e2, bev=0.005); box((0.02, 0, 0), (0.03, 0.14, 0.03), M('#c9a43a', 1, 0.3), parent=e2)
    elif w == 'blowpipe':
        cyl((0.3, 0, 0), 0.016, 0.75, M('#7a5a3a', 0, 0.5), rot=(0, pi / 2, 0), parent=e)
        for x in (0.1, 0.45): torus((x, 0, 0), 0.018, 0.006, M('#d8b040', 1, 0.3), rot=(0, pi / 2, 0), parent=e)

def build_head(a, H, f):
    h = a['head']; sk = a['skin']; SK = M(sk, 0, 0.5, sss=0.15, bump='scale' if h == 'lizard' else None); gl = a.get('glow', '#ffcc00')
    EYE = M('#101010', 0, 0.15); hat = a.get('hat', 'none'); c1 = a.get('c1', '#555555'); c2 = a.get('c2', '#888888'); MET = M(a.get('metal', '#888888'), 0.85, 0.3)
    if h == 'human':
        sph(H, (0.1, 0.088, 0.115), SK); sph(H + V(0.025, 0, -0.06), (0.08, 0.072, 0.065), SK); sph(H + V(0.1, 0, -0.01), (0.03, 0.02, 0.03), SK)
        for s in (-1, 1): sph(H + V(-0.01, s * 0.088, 0), (0.02, 0.012, 0.035), SK); sph(H + V(0.088, s * 0.035, 0.015), 0.012, EYE); box(H + V(0.09, s * 0.036, 0.042), (0.015, 0.03, 0.008), M('#3a2a1a', 0, 0.7), bev=0)
        box(H + V(0.095, 0, -0.055), (0.01, 0.04, 0.006), M('#6a3a30', 0, 0.6), bev=0)
        if hat == 'helmet': dome(H + V(-0.005, 0, 0.02), (0.13, 0.12, 0.12), M(c1, 0.2, 0.55)); torus(H + V(0, 0, 0.02), 0.125, 0.012, M(shade(c1, -0.2), 0.2, 0.6), scl=(1.05, 0.98, 1))
        elif hat == 'cap': cyl(H + V(-0.01, 0, 0.08), 0.105, 0.07, M(c1, 0, 0.5)); cyl(H + V(-0.02, 0, 0.13), 0.125, 0.05, M(c1, 0, 0.5), rot=(0, -0.15, 0)); box(H + V(0.1, 0, 0.06), (0.09, 0.15, 0.015), M('#111111', 0.3, 0.2), rot=(0, 0.25, 0)); torus(H + V(-0.01, 0, 0.09), 0.105, 0.012, M(c2, 0, 0.5)); sph(H + V(0.1, 0, 0.12), 0.02, M('#c9a43a', 1, 0.25))
        elif hat == 'gasmask':
            sph(H + V(0.0, 0, 0.0), (0.125, 0.11, 0.135), M(shade(c1, -0.25), 0.1, 0.6))
            for s in (-1, 1): cyl(H + V(0.1, s * 0.04, 0.02), 0.03, 0.04, GLOW(gl, 4), rot=(0, pi / 2, 0)); torus(H + V(0.115, s * 0.04, 0.02), 0.03, 0.008, MET, rot=(0, pi / 2, 0))
            cyl(H + V(0.13, 0, -0.07), 0.04, 0.08, M('#3a3a3a', 0.6, 0.5), rot=(0, pi / 2 + 0.4, 0)); dome(H + V(-0.01, 0, 0.03), (0.135, 0.125, 0.12), M(c1, 0.2, 0.6))
        elif hat == 'visor':
            sph(H, (0.13, 0.115, 0.14), M(c1, 0.5, 0.35)); box(H + V(0.1, 0, 0.015), (0.06, 0.16, 0.03), GLOW(gl, 12)); box(H + V(0.08, 0, -0.07), (0.08, 0.1, 0.05), M(shade(c1, -0.3), 0.5, 0.4))
    elif h == 'elf':
        if hat != 'hood': skin([(H.x - 0.05, 0, H.z + 0.06, 0.07), (H.x - 0.12, 0, H.z - 0.05, 0.06), (H.x - 0.16, 0, H.z - 0.25, 0.04)], M(a.get('hair', '#f0f0f8'), 0, 0.35), scl=(1, 1.3, 1))
        sph(H, (0.095, 0.078, 0.112), SK); sph(H + V(0.025, 0, -0.06), (0.07, 0.06, 0.06), SK)
        for s in (-1, 1): cone(H + V(-0.03, s * 0.08, 0.04), 0.022, 0.0, 0.14, SK, rot=(s * 1.25, -0.5, 0)); sph(H + V(0.082, s * 0.032, 0.015), 0.011, GLOW(gl, 3))
        if hat == 'elfhelm': dome(H + V(0, 0, 0.0), (0.12, 0.105, 0.15), M(c1, 0.3, 0.25, coat=1)); skin([(H.x, 0, H.z + 0.14, 0.02), (H.x - 0.1, 0, H.z + 0.18, 0.03), (H.x - 0.22, 0, H.z + 0.1, 0.012)], M(c2, 0, 0.5), scl=(1, 0.4, 1)); sph(H + V(0.1, 0, 0.07), 0.02, GLOW(gl, 8))
        elif hat == 'crest': dome(H + V(0, 0, 0.0), (0.115, 0.1, 0.13), M(c1, 0.4, 0.25, coat=1)); col = '#d03050' if c2 == '#e8e4d0' else c2; skin([(H.x + 0.02, 0, H.z + 0.12, 0.03), (H.x - 0.06, 0, H.z + 0.24, 0.045), (H.x - 0.22, 0, H.z + 0.22, 0.035), (H.x - 0.34, 0, H.z + 0.05, 0.015)], M(col, 0, 0.6, bump='noise'), scl=(1, 0.5, 1)); sph(H + V(0.1, 0, 0.06), 0.018, GLOW(gl, 8))
        elif hat == 'hood': sph(H + V(-0.02, 0, 0.02), (0.13, 0.12, 0.14), M(c1, 0, 0.8, bump='noise')); cone(H + V(-0.1, 0, 0.12), 0.06, 0.0, 0.14, M(c1, 0, 0.8), rot=(0, -0.9, 0))
    elif h == 'goblin':
        sph(H, (0.13, 0.12, 0.115), SK); sph(H + V(0.04, 0, -0.065), (0.1, 0.1, 0.06), SK); cone(H + V(0.14, 0, 0.0), 0.035, 0.008, 0.1, SK, rot=(0, pi / 2 + 0.3, 0))
        for s in (-1, 1): cone(H + V(-0.03, s * 0.16, 0.02), 0.045, 0.0, 0.22, SK, rot=(-s * pi / 2 - s * 0.2, 0, 0), scl=(0.5, 1, 1)); sph(H + V(0.1, s * 0.05, 0.035), 0.022, GLOW('#ff2a10', 10))
        for i in range(5): cone(H + V(0.115, -0.04 + i * 0.02, -0.06), 0.008, 0.0, 0.025, M('#f0ecd0', 0, 0.4), rot=(pi, 0, 0))
        if hat == 'mohawk': skin([(H.x + 0.06, 0, H.z + 0.11, 0.025), (H.x - 0.04, 0, H.z + 0.15, 0.03), (H.x - 0.12, 0, H.z + 0.1, 0.02)], M(a.get('hair', '#ff3a1a'), 0, 0.7), scl=(1, 0.4, 1))
        elif hat == 'goggles': torus(H + V(0, 0, 0.06), 0.125, 0.015, M('#3a2a1a', 0, 0.7)); [cyl(H + V(0.11, s * 0.05, 0.065), 0.035, 0.04, M('#c8a03a', 1, 0.3), rot=(0, pi / 2, 0)) for s in (-1, 1)]
        elif hat == 'hood': sph(H + V(-0.03, 0, 0.03), (0.14, 0.13, 0.13), M(c1, 0, 0.85, bump='noise'))
        elif hat == 'boss':
            dome(H + V(0, 0, 0.03), (0.15, 0.14, 0.13), M('#5a5a5a', 0.8, 0.45, bump='rust'))
            for s in (-1, 1): skin([(H.x - 0.02, s * 0.11, H.z + 0.08, 0.035), (H.x - 0.04, s * 0.2, H.z + 0.2, 0.025), (H.x + 0.02, s * 0.22, H.z + 0.32, 0.006)], M('#d0c8a0', 0, 0.5))
    elif h == 'lizard':
        skin([(H.x - 0.04, 0, H.z + 0.01, 0.085), (H.x + 0.08, 0, H.z - 0.01, 0.065), (H.x + 0.2, 0, H.z - 0.04, 0.038)], SK, scl=(1, 0.9, 1))
        skin([(H.x + 0.02, 0, H.z - 0.06, 0.05), (H.x + 0.18, 0, H.z - 0.08, 0.025)], M(shade(sk, -0.15), 0, 0.5, bump='scale'))
        for s in (-1, 1): sph(H + V(0.05, s * 0.055, 0.03), 0.02, GLOW('#ffd040', 5))
        for i in range(5): cone(H + V(-0.06 - i * 0.03, 0, 0.08 - i * 0.02), 0.025, 0.0, 0.09, M(c2 if i % 2 else shade(sk, -0.3), 0, 0.5), rot=(0, -0.7 - i * 0.15, 0))
        if hat == 'feather':
            for i, cc in enumerate(['#ff3a3a', '#3ad0ff', '#ffd040']): skin([(H.x - 0.02, (i - 1) * 0.03, H.z + 0.07, 0.015), (H.x - 0.08 + i * 0.02, (i - 1) * 0.05, H.z + 0.28, 0.025), (H.x - 0.1 + i * 0.03, (i - 1) * 0.06, H.z + 0.38, 0.005)], M(cc, 0, 0.6), scl=(1, 0.5, 1))
        if hat == 'crown':
            lathe([(0.09, 0), (0.1, 0.06), (0.12, 0.12)], M('#ffd040', 1, 0.25), H + V(-0.01, 0, 0.05))
            for i in range(5): cone(H + V(-0.01 + 0.1 * cos(i * 1.2), 0.1 * sin(i * 1.2), 0.2), 0.02, 0.0, 0.1, M('#ffd040', 1, 0.25))
            sph(H + V(0.08, 0, 0.12), 0.025, GLOW('#40ffd0', 6))
    elif h in ('demon', 'imp', 'succubus'):
        fem = h == 'succubus'
        if fem: skin([(H.x - 0.03, 0, H.z + 0.08, 0.09), (H.x - 0.12, 0, H.z - 0.06, 0.08), (H.x - 0.16, 0, H.z - 0.3, 0.06), (H.x - 0.12, 0, H.z - 0.45, 0.03)], M(a.get('hair', '#1a0a1a'), 0, 0.3, coat=0.5), scl=(1, 1.4, 1))
        sph(H, (0.1, 0.085, 0.11) if fem else (0.11, 0.095, 0.115), SK); sph(H + V(0.03, 0, -0.065), (0.075, 0.065, 0.06) if fem else (0.09, 0.08, 0.07), SK)
        if h == 'imp':
            for s in (-1, 1): cone(H + V(-0.02, s * 0.1, 0.02), 0.03, 0.0, 0.14, SK, rot=(-s * pi / 2 - s * 0.4, 0, 0), scl=(0.5, 1, 1))
        for s in (-1, 1): sph(H + V(0.09, s * 0.035, 0.015), 0.016, GLOW(gl, 12))
        hc = M('#2a1a1a', 0, 0.35) if fem else M('#3a2a20', 0, 0.4)
        if hat == 'horns':
            for s in (-1, 1): skin([(H.x + 0.02, s * 0.06, H.z + 0.08, 0.03), (H.x - 0.06, s * 0.09, H.z + 0.16, 0.022), (H.x - 0.16, s * 0.1, H.z + 0.16, 0.012), (H.x - 0.22, s * 0.1, H.z + 0.1, 0.004)], hc)
        if hat == 'bighorns':
            for s in (-1, 1): skin([(H.x - 0.02, s * 0.08, H.z + 0.07, 0.05), (H.x - 0.08, s * 0.16, H.z + 0.18, 0.04), (H.x + 0.04, s * 0.22, H.z + 0.26, 0.03), (H.x + 0.14, s * 0.22, H.z + 0.18, 0.018), (H.x + 0.16, s * 0.2, H.z + 0.08, 0.005)], M('#d8cfb0', 0, 0.45, bump='noise'))
        if a.get('magma'): pass
    elif h == 'grey':
        b = 1.35 if a.get('bighead') else 1.0
        sph(H + V(-0.02, 0, 0.05 * b), (0.13 * b, 0.11 * b, 0.14 * b), SK); sph(H + V(0.04, 0, -0.06), (0.06, 0.055, 0.06), SK)
        for s in (-1, 1): sph(H + V(0.09, s * 0.045, 0.02), (0.035, 0.022, 0.05), M('#050508', 0, 0.05, coat=1), rot=(s * 0.4, 0.3, 0))
        if hat == 'psyhalo': torus(H + V(-0.02, 0, 0.24 * b), 0.14, 0.012, GLOW(gl, 10), scl=(1, 1, 0.4))
    elif h == 'xeno':
        sph(H + V(0.03, 0, 0), (0.17, 0.1, 0.11), M(c1, 0.6, 0.3)); box(H + V(0.13, 0, 0.02), (0.08, 0.14, 0.025), GLOW(gl, 12))
        for s in (-1, 1): cone(H + V(0.16, s * 0.05, -0.07), 0.02, 0.0, 0.12, M(shade(c1, 0.2), 0.5, 0.3), rot=(0, pi / 2 + 0.6, s * 0.3))
        cone(H + V(-0.12, 0, 0.08), 0.05, 0.0, 0.2, M(shade(c1, 0.2), 0.5, 0.3), rot=(0, -1.0, 0))

def robe_skirt(ztop, zbot, bulk, p, walking, mat, trim):
    """cloth skirt: fitted waist, flared folds, hem that swings with the stride"""
    seg, nz = 40, 9; bm = bmesh.new(); rings = []
    for j in range(nz):
        t = j / (nz - 1); z = ztop + (zbot - ztop) * t
        base = (0.17 + 0.09 * min(1, t * 2.2) + 0.07 * t ** 1.6) * bulk
        ring = []
        for i in range(seg):
            a = i / seg * 2 * pi
            fold = 1 + (0.03 + 0.09 * t) * sin(7 * a + 1.3 * t) + 0.03 * t * sin(13 * a)
            r = base * fold * (1.12 if abs(sin(a)) > 0.7 else 1.0) ** t
            x, y = r * cos(a), r * sin(a) * 1.08
            if walking: x += sin(p) * 0.09 * t ** 1.5 * (0.6 + 0.4 * cos(a)); z2 = z + max(0, cos(a) * sin(p)) * 0.05 * t
            else: z2 = z
            x -= 0.05 * t ** 2  # cloth trails back
            ring.append(bm.verts.new((x + 0.02, y, z2)))
        rings.append(ring)
    for j in range(nz - 1):
        for i in range(seg):
            bm.faces.new((rings[j][i], rings[j][(i + 1) % seg], rings[j + 1][(i + 1) % seg], rings[j + 1][i]))
    me = bpy.data.meshes.new('robe'); bm.to_mesh(me); bm.free(); o = _obj(me, mat, (0, 0, 0), (0, 0, 0), (1, 1, 1), None)
    sm = o.modifiers.new('s', 'SOLIDIFY'); sm.thickness = 0.015; ss = o.modifiers.new('ss', 'SUBSURF'); ss.levels = 1; ss.render_levels = 2
    for poly in me.polygons: poly.use_smooth = True
    torus(V(0.02, 0, ztop - 0.02), 0.18 * bulk, 0.025, trim, scl=(1, 1.08, 1))
    return o

def robe_dummy(): pass

def humanoid(a, f, rider=False):
    atk = f >= 4; p = (f % 4) * pi / 2; st = ANIM.get('state', 'walk'); walking = (not atk) and st == 'walk'; idle = st in ('idle', 'die') and not atk
    it = ANIM.get('t', 0) * 2 * pi; breath = sin(it) * 0.012 if idle else 0
    bulk = a.get('bulk', 1) * (0.85 if a.get('slim') else 1); fly = bool(a.get('wings')) and a.get('build', 1) < 0.8
    Z0 = (-abs(cos(p)) * 0.045 + 0.015 if walking else 0) + ((0.45 + sin(p if not idle else it) * 0.05) if fly else 0) + (breath * 0.3)
    body = a['body']; skinmat = M(a['skin'], 0, 0.5, sss=0.15, bump='scale' if body == 'scale' else None, noise_emit='#ff7a10' if a.get('magma') else None)
    c1 = M(a['c1'], 0.15 if body in ('armor', 'heavy') else 0, 0.45 if body in ('armor', 'heavy') else 0.75, coat=0.4 if body in ('armor', 'heavy') else 0, bump='noise' if body in ('coat', 'robe', 'light') else None)
    c2 = M(a.get('c2', '#555555'), 0.1, 0.6); boot = M('#2a2420', 0.1, 0.45, coat=0.3) if body not in ('bare', 'scale') else M(shade(a['skin'], -0.2), 0, 0.5)
    legmat = skinmat if body in ('bare', 'scale') else M(shade(a.get('c2', '#555555'), -0.1), 0, 0.7, bump='noise')
    armmat = skinmat if body in ('bare', 'scale', 'light') else c1
    cr = min(1.0, ANIM.get('die', 0) / 0.45) if st == 'die' else 0.0
    hipZ = 0.92 + Z0 - 0.34 * cr; robe = a.get('legs') == 'robe' or body == 'robe'
    lean = (0.08 if walking else (0.035 if atk else 0.015 + breath)) + 0.22 * cr
    # legs
    if not rider and a.get('legs') != 'robe':
        for side, ph in ((-1, p), (1, p + pi)):
            s = sin(ph) * 0.5 if walking else ((0.12 if side < 0 else -0.1) if idle else (0.25 if side < 0 else -0.18))
            if cr: s = s * (1 - cr) + (0.6 if side < 0 else 0.35) * cr
            hip = V(0, side * 0.1 * bulk, hipZ)
            if a.get('legs') == 'digi':
                knee = hip + V(sin(s + 0.5) * 0.36, 0, -cos(s + 0.5) * 0.36); ank = V(knee.x - 0.2 + s * 0.15, hip.y, 0.12 + (max(0, cos(ph)) * 0.05 if walking else 0) + Z0 * (1 if fly else 0))
                skin([(*hip, 0.1 * bulk), (*knee, 0.07 * bulk), (*ank, 0.045 * bulk), (ank.x + 0.14, ank.y, max(0.03, ank.z - 0.1), 0.035)], legmat)
                for i in range(3): cone(V(ank.x + 0.2, ank.y + (i - 1) * 0.025, max(0.02, ank.z - 0.1)), 0.01, 0.0, 0.05, M('#e0d8c0', 0, 0.4), rot=(0, pi / 2 + 0.6, 0))
            else:
                knee = hip + V(sin(s) * 0.44, 0, -cos(s) * 0.44)
                bend = max(0, -sin(ph + 0.6)) * 0.9 if walking else 0.1 + 1.45 * cr
                sa = s - bend; ank = knee + V(sin(sa) * 0.42, 0, -cos(sa) * 0.42); ank.z = max(0.08 + (Z0 if fly else 0), ank.z)
                skin([(*hip, 0.095 * bulk), (*knee, 0.065 * bulk), (*ank, 0.05 * bulk)], legmat)
                heel = max(0.0, -sin(ph)) * 0.6 if walking else 0.0; toe = V(cos(heel) * 0.15 * bulk, 0, -sin(heel) * 0.15 * bulk - 0.04)
                skin([(ank.x - 0.03, ank.y, ank.z + 0.06, 0.058 * bulk), (ank.x, ank.y, ank.z - 0.02, 0.055 * bulk), (ank.x + toe.x, ank.y, max(0.03, ank.z + toe.z), 0.045 * bulk)], boot, sub=2)
                if body in ('armor', 'heavy'): sph(knee + V(0.05, 0, 0), (0.06 * bulk, 0.065 * bulk, 0.06 * bulk), c1)
    # tail
    if a.get('tail'):
        tw = sin(p) * 0.08; TM = M(a['tail'], 0, 0.5, bump='scale' if a['head'] == 'lizard' else None)
        skin([(-0.05, 0, hipZ - 0.02, 0.07), (-0.3, tw, hipZ - 0.12, 0.05), (-0.55, tw * 2, hipZ - 0.1, 0.03), (-0.78, tw * 3, hipZ + 0.02, 0.012)], TM)
        if a['head'] in ('demon', 'imp', 'succubus'): cone(V(-0.82, tw * 3, hipZ + 0.04), 0.04, 0.0, 0.1, TM, rot=(0, -1.2, 0), scl=(1, 0.3, 1))
    # torso
    tz = hipZ
    torso = skin([(0, 0, tz, 0.15 * bulk), (0.01 + lean * 0.5, 0, tz + 0.2, 0.13 * bulk), (0.03 + lean, 0, tz + 0.42, 0.165 * bulk), (0.02 + lean, 0, tz + 0.54, 0.14 * bulk), (0.035 + lean, 0, tz + 0.64, 0.05)], skinmat if body in ('bare', 'scale') else c1, scl=(0.85, 1.3, 1))
    chestC = V(0.03 + lean, 0, tz + 0.42)
    if body == 'coat':
        cm = lathe([(0.15, 0.08), (0.17, 0.0), (0.185, -0.12), (0.2, -0.24), (0.205, -0.3), (0.195, -0.32)], M(shade(a['c1'], -0.06), 0, 0.8, bump='noise'), V(0.01, 0, tz), scl=(0.95 * bulk, 1.2 * bulk, 1)); cm.modifiers.new('S', 'SOLIDIFY').thickness = 0.02; sm = cm.modifiers.new('SS', 'SUBSURF'); sm.levels = 1
        torus(V(0.0, 0, tz + 0.04), 0.155 * bulk, 0.025, M('#3a2a1a', 0, 0.5), scl=(0.85, 1.28, 1))
        box(chestC + V(0.11, 0, 0.0), (0.03, 0.06, 0.4), M(a.get('c2', '#5a4a30'), 0, 0.6), rot=(0.6, 0, 0))
        for i in range(3): sph(chestC + V(0.14, -0.02, 0.1 - i * 0.12), 0.012, M('#c9a43a', 1, 0.3))
    elif body in ('armor', 'heavy'):
        box(chestC + V(0.07, 0, 0.03), (0.2, 0.36 * bulk, 0.3), M(a['c1'], 0.4, 0.32, coat=0.7), bev=0.07, seg=4); box(chestC + V(0.17, 0, 0.05), (0.03, 0.05, 0.22), c2, bev=0.01)
        for i in range(3): box(V(0.06 + lean * 0.5, 0, tz + 0.2 - i * 0.07), (0.16 * bulk, 0.28 * bulk, 0.06), M(shade(a['c1'], -0.1), 0.35, 0.4), bev=0.02)
        torus(V(0.0, 0, tz + 0.02), 0.16 * bulk, 0.03, c2, scl=(0.85, 1.25, 1))
        if body == 'heavy': torus(V(0.03 + lean, 0, tz + 0.6), 0.1 * bulk, 0.04, M(a['c1'], 0.35, 0.35), scl=(1, 1.2, 0.8))
    elif body == 'light':
        torus(V(0.0, 0, tz + 0.02), 0.155 * bulk, 0.025, c2, scl=(0.85, 1.28, 1)); box(chestC + V(0.1, 0, 0), (0.025, 0.05, 0.42), c2, rot=(0.7, 0, 0))
    elif body in ('bare', 'scale'):
        box(V(0.1, 0, tz - 0.12), (0.03, 0.16 * bulk, 0.3), c1, rot=(0, -0.1 + sin(p) * 0.15, 0)); box(V(-0.1, 0, tz - 0.12), (0.03, 0.16 * bulk, 0.28), c1, rot=(0, 0.1, 0))
        torus(V(0.0, 0, tz + 0.02), 0.15 * bulk, 0.025, M(a['c1'], 0.2, 0.5), scl=(0.85, 1.28, 1))
        if body == 'scale': sph(chestC + V(0.04, 0, 0.12), (0.1, 0.2 * bulk, 0.06), M(a['c1'], 1 if a['c1'] in ('#d8b040',) else 0.3, 0.3))
    if robe:
        robe_skirt(tz + 0.5 if not rider else tz + 0.2, (0.02 if not rider else max(0.02, tz - 0.25)), bulk, p, walking, M(a['c1'], 0, 0.75, bump='noise'), M(a.get('c2', '#888888'), 0.3, 0.5))
        box(V(0.17, 0, tz * 0.5), (0.02, 0.12, tz * 0.95), c2, rot=(0, -0.2, 0))
    # pack / cape / wings / banner
    if a.get('pack') == 'tank':
        for s in (-1, 1): cyl(V(-0.2, s * 0.08, tz + 0.38), 0.065, 0.4, M('#8a3a1a', 0.5, 0.35, coat=0.5))
    elif a.get('pack'): box(V(-0.22, 0, tz + 0.38), (0.16, 0.3 * bulk, 0.34), M(shade(a.get('c2', a['c1']), -0.15), 0.1, 0.7, bump='noise'), bev=0.04)
    if a.get('cape'):
        w = sin(p + 1) * 0.06 if walking else 0.04
        pts = [V(-0.12, -0.2, tz + 0.6), V(-0.12, 0.2, tz + 0.6), V(-0.28 - w, 0.26, tz - 0.3), V(-0.42 - w * 2, 0.0, tz - 0.55), V(-0.28 - w, -0.26, tz - 0.3)]
        membrane([tuple(v) for v in pts], M(a['cape'], 0, 0.8, bump='noise'))
    if a.get('wings'):
        wf = sin(p * 2) if fly else (0.5 if atk else sin(p) * 0.15); wcol = shade(a.get('tail') or a['c1'], -0.25)
        WC = M(wcol, 0, 0.5, sss=0.4, alpha=0.95); BN = M(shade(wcol, -0.5), 0, 0.45)
        for s_ in (-1, 1):
            o = V(-0.1, s_ * 0.13, tz + 0.52); el = o + V(-0.18, s_ * 0.22, 0.25 + wf * 0.15); wr = el + V(-0.05, s_ * 0.18, 0.32 + wf * 0.12)
            tips = [wr + V(0.12, s_ * 0.1, 0.32), wr + V(-0.25, s_ * 0.2, 0.22), wr + V(-0.5, s_ * 0.16, -0.05), wr + V(-0.55, s_ * 0.08, -0.4)]
            skin([(*o, 0.03), (*el, 0.025), (*wr, 0.02)], BN, sub=1)
            for t in tips: skin([(*wr, 0.016), (*t, 0.004)], BN, sub=1)
            chain = [el, wr] + tips + [o + V(-0.3, s_ * 0.05, -0.35)]
            poly = [o, el, wr, tips[0]]
            for i in range(len(tips) - 1):
                m = (tips[i] + tips[i + 1]) / 2; m = m + (wr - m) * 0.22; poly += [m, tips[i + 1]]
            end = o + V(-0.25, s_ * 0.04, -0.3); m = (tips[-1] + end) / 2; m = m + (wr - m) * 0.2; poly += [m, end]
            membrane([tuple(v) for v in poly], WC)
    if a.get('banner'):
        cyl(V(-0.2, 0, tz + 0.9), 0.015, 1.4, M('#3a2a1a', 0, 0.6)); membrane([(-0.2, 0, tz + 1.55), (0.25, 0, tz + 1.5 + sin(p) * 0.04), (0.2, 0, tz + 1.15), (-0.2, 0, tz + 1.15)], M(a['banner'], 0, 0.7, bump='noise'))
    # kit
    if body in ('coat', 'armor', 'light', 'heavy') and a['head'] in ('human', 'goblin', 'elf', 'grey'):
        PO = M(shade(a.get('c2', '#5a4a30'), -0.2), 0, 0.7, bump='noise')
        for yy in (-0.13, 0.0, 0.13): box(V(0.12, yy * bulk, tz - 0.0), (0.06, 0.08, 0.09), PO, bev=0.015)
        box(V(-0.08, -0.16 * bulk, tz - 0.06), (0.1, 0.05, 0.12), PO, bev=0.015)
        if a['head'] == 'human' and body == 'coat':
            for i in range(2): sph(V(0.15, -0.06 + i * 0.05, tz + 0.32), 0.028, M('#4a5a3a', 0.4, 0.5))
    if a['head'] == 'goblin' and body in ('light', 'heavy'):
        box(chestC + V(0.12, 0, 0.0), (0.06, 0.26 * bulk, 0.22), M('#7a7a6a', 0.8, 0.5, bump='rust'), rot=(0.1, 0, 0.1), bev=0.01)
        for i in range(4): sph(chestC + V(0.155, -0.09 + i * 0.06, 0.08), 0.01, M('#c8b090', 1, 0.4))
    if a['head'] == 'elf':
        sph(chestC + V(0.15, 0, 0.08), 0.03, GLOW(a.get('glow', '#80ffe0'), 6))
        membrane([(0.14, -0.1, tz + 0.05), (0.14, 0.1, tz + 0.05), (0.2 + (sin(p) * 0.05 if walking else 0), 0.08, tz - 0.45), (0.2 + (sin(p) * 0.05 if walking else 0), -0.08, tz - 0.45)], M(a.get('c2', '#e8e4d0'), 0, 0.6, bump='noise'))
    if a['head'] == 'lizard':
        for i, S_ in enumerate((-1, 1)): torus(V(0.08, S_ * 0.25 * bulk, tz + 0.15), 0.05, 0.012, M('#d8b040', 1, 0.25), rot=(0, 0.3, 0))
    if a['head'] in ('grey', 'xeno') and body in ('heavy', 'light', 'armor'):
        for i in range(3): box(chestC + V(0.16, -0.08 + i * 0.08, -0.02), (0.01, 0.012, 0.22), GLOW(a.get('glow', '#40ffd0'), 6), bev=0)
    # head
    H = V(0.06 + lean, 0, tz + 0.77 + (0.03 if a['head'] == 'grey' and a.get('bighead') else 0))
    build_head(a, H, f)
    # arms + weapon
    pose = weapon_pose(a['weapon'], f)
    if st == 'die' and ANIM.get('die', 0) > 0.3: pose = dict(pose); pose['gN'] = V(-0.1, -0.3, 1.5); pose['gF'] = V(-0.15, 0.3, 1.45)
    sh = [V(0.0 + lean, -0.21 * bulk, tz + 0.53), V(0.0 + lean, 0.21 * bulk, tz + 0.53)]
    base = V(0, 0, tz - 0.92)
    gN = pose['gN'] + base; gF = pose.get('gF', V(-0.04, 0.24, 0.9)) + base
    if walking:
        bobv = V(lean * 0.6, 0, -abs(cos(p)) * 0.025)
        free = pose['fam'] in ('empty', 'pistol', 'whip', 'sling') or (pose['fam'] == 'big' and a['weapon'] not in ('cleaver', 'flamesword', 'scythe'))
        if pose['fam'] in ('empty', 'pistol', 'whip', 'sling', 'big'): gN = gN + V(-sin(p) * 0.16, 0, abs(sin(p)) * 0.04) + bobv
        else: gN = gN + bobv + V(0, 0, sin(p * 2) * 0.012)
        if free or pose['fam'] in ('empty', 'pistol', 'whip', 'sling'): gF = gF + V(sin(p) * 0.18, 0, abs(sin(p)) * 0.05) + bobv
        else: gF = gF + bobv + V(0, 0, sin(p * 2) * 0.012)
    elif idle:
        gN = gN + V(breath * 0.5, 0, breath); gF = gF + V(breath * 0.5, 0, breath)
    pose = dict(pose); pose['gN'] = gN; pose['gF'] = gF
    if 'at' in pose: pose['at'] = pose['at'] + base
    for i, (S, Hh) in enumerate(((sh[0], gN), (sh[1], gF))):
        E, Hh = ik(S, Hh, 0.3 * min(1.2, bulk ** 0.5), 0.29 * min(1.2, bulk ** 0.5))
        skin([(*S, 0.068 * bulk), (*E, 0.052 * bulk), (*Hh, 0.04 * bulk)], armmat)
        sph(Hh, 0.048 * bulk, M('#2a2420', 0, 0.5) if body == 'coat' else (M(a.get('c2', '#444'), 0.4, 0.4) if body in ('armor', 'heavy') else skinmat))
        if body in ('armor', 'heavy'):
            k = 1.45 if body == 'heavy' else 1.0
            sg = -1 if i == 0 else 1
            dome(S + V(-0.01, sg * 0.03, 0.0), (0.12 * k * bulk, 0.11 * k * bulk, 0.1 * k * bulk), M(a['c1'], 0.4, 0.32, coat=0.7), rot=(sg * 0.45, 0, 0))
            torus(S + V(-0.01, sg * 0.05 * k, -0.01), 0.115 * k * bulk, 0.014, c2, rot=(sg * 0.45, 0, 0), scl=(1, 0.95, 1))
    if a.get('shield'):
        e = empty(V(0.3, -0.24, tz + 0.2)); sph((0, 0, 0), (0.05, 0.22 * bulk, 0.34 * bulk), M(a['shield'], 0.9, 0.3), parent=e, rot=(0, 0, 0.3)); sph((0.03, 0, 0), 0.05, GLOW(a.get('glow', '#ffd040'), 6), parent=e)
    if not (ANIM.get('state') == 'die' and ANIM.get('die', 0) > 0.3): build_weapon(a['weapon'], a, pose, f)

# ---------------- OTHER KINDS ----------------
def blob(a, f):
    p = (f % 4) * pi / 2; atk = f >= 4
    S = {'small': 0.32, 'spitter': 0.42, 'bulwark': 0.7, 'nucleus': 0.62, 'colossus': 1.35}.get(a.get('sub'), 0.4)
    sq = (1.25 if f == 5 else 0.82) if atk else 1 + sin(p) * 0.09
    col = a['c1']; GM = M(col, 0, 0.12, trans=0.3, sss=0.5, coat=1)
    mb = bpy.data.metaballs.new('mb'); mb.resolution = 0.04; mb.render_resolution = 0.025 * S
    ob = bpy.data.objects.new('mb', mb); COL.objects.link(ob); ob.parent = ROOT; mb.materials.append(GM)
    def el(co, r, sc=(1, 1, 1)):
        e = mb.elements.new(); e.co = co; e.radius = r; e.type = 'ELLIPSOID'; e.size_x, e.size_y, e.size_z = r * sc[0], r * sc[1], r * sc[2]; e.stiffness = 2
    el((0, 0, S * 0.5 * sq), S * 1.25, (1.1 * (2 - sq), 1.05 * (2 - sq), 0.75 * sq))
    el((S * 0.25, 0, S * 0.75 * sq), S * 0.7)
    el((-S * 0.3, S * 0.2, S * 0.35), S * 0.6)
    if a.get('sub') in ('bulwark', 'colossus'):
        el((S * 0.8 + (0.2 * S if atk else 0), -S * 0.1, S * 0.5), S * 0.5, (1.5, 0.8, 0.8)); el((-S * 0.4, -S * 0.4, S * 0.3), S * 0.55)
    if a.get('sub') == 'spitter': el((S * 0.9, 0, S * 0.75 + (0.08 if atk else 0)), S * 0.35, (1.6, 0.6, 0.6))
    for i in range(int(6 + S * 6)):
        rr = random.Random(i * 7 + int(S * 100)); sph(V(rr.uniform(-0.6, 0.7) * S, rr.uniform(-0.7, 0.7) * S, rr.uniform(0.25, 1.0) * S * sq), S * rr.uniform(0.03, 0.07), M('#ffffff', 0, 0.05, trans=0.9, alpha=0.6))
    # inner bits
    if a.get('sub') in ('bulwark', 'colossus'):
        sph(V(-S * 0.1, 0, S * 0.45), (S * 0.22, S * 0.18, S * 0.2), M('#e8e0c8', 0, 0.5));
        if a.get('sub') == 'colossus': box(V(S * 0.3, S * 0.1, S * 0.35), (S * 0.5, S * 0.3, S * 0.25), M('#5a6a3a', 0.6, 0.5, bump='rust'), rot=(0.3, 0.2, 0.5)); cyl(V(S * 0.5, 0.05, S * 0.5), S * 0.05, S * 0.6, M('#444', 0.8, 0.4), rot=(0, 1.2, 0.2))
    if a.get('sub') == 'nucleus':
        n = sph(V(0, 0, S * 0.55), S * 0.42, M('#e080c0', 0, 0.4, sss=0.5, bump='noise')); sph(V(0, 0, S * 0.5), S * 0.18, GLOW(a.get('glow', '#ffb0f0'), 8))
    else: sph(V(S * 0.1, 0, S * 0.45), S * 0.18, M(shade(col, -0.4), 0, 0.4, sss=0.5))
    ne = 5 if a.get('sub') == 'colossus' else 3 if a.get('sub') == 'nucleus' else 2
    for i in range(ne):
        ex = S * 0.95 + (i % 2) * 0.04 * S; ey = -S * 0.4 + i * S * 0.8 / max(1, ne - 1); ez = S * (0.85 + (i % 2) * 0.15) * sq
        sph(V(ex, ey, ez), S * 0.13, M('#fff8d0', 0, 0.2, coat=1)); sph(V(ex + S * 0.09, ey, ez), S * 0.065, M('#111111', 0, 0.1))
    if f == 5 and a.get('sub') == 'spitter': sph(V(S * 1.45, 0, S * 0.8), S * 0.2, GLOW(a.get('glow'), 10))

def jelly(a, f):
    p = (f % 4) * pi / 2; pul = sin(p) * 0.12; Z = 0.9
    GM = M(a['c1'], 0, 0.1, trans=0.4, sss=0.3, emit=a['c1'], estr=0.6, alpha=0.85)
    dome(V(0, 0, Z), (0.42 * (1 + pul), 0.42 * (1 + pul), 0.36 * (1 - pul)), GM)
    for i in range(6): sph(V(0.25 * cos(i), 0.25 * sin(i), Z + 0.18), 0.04, GLOW(a['glow'], 6))
    for i in range(8):
        a0 = i / 8 * 2 * pi; r = 0.28
        skin([(r * cos(a0) + sin(p + i) * 0.03 * k, r * sin(a0), Z - k * 0.16, 0.025 - k * 0.003) for k in range(6)], M(shade(a['c1'], 0.3), 0, 0.3, emit=a['c1'], estr=0.8, alpha=0.8), sub=1)
    if f == 5: sph(V(0, 0, Z + 0.1), 0.3, GLOW(a['glow'], 6))

def ghost(a, f):
    p = (f % 4) * pi / 2; atk = f >= 4; fl = sin(p) * 0.04
    sub = a.get('sub'); S = {'wisp': 0.8, 'knight': 1.15, 'banshee': 1.05, 'lantern': 1.05, 'reaper': 1.3, 'titan': 2.6}.get(sub, 1)
    e = empty(V(0, 0, 0.15 + fl), parent=ROOT); e.scale = (S, S, S)
    G = GHOST(a['c1'], 0.5, 3.0); GL = GLOW(a['glow'], 12)
    def wispy(top, r):
        return skin([(0, 0, top, r), (-0.03, 0, top - 0.35, r * 0.95), (-0.08 + sin(p) * 0.05, 0, top - 0.75, r * 0.6), (-0.16 + sin(p + 1) * 0.08, 0, top - 1.05, r * 0.25), (-0.3 + sin(p + 2) * 0.1, 0, top - 1.2, 0.01)], G, parent=e, scl=(1, 1.1, 1))
    if sub in ('knight', 'titan', 'banshee'): sph((0.0, 0, 1.0), (0.55, 0.55, 0.85), GHOST(a['glow'], 0.07, 3), parent=e)
    if sub == 'wisp':
        skin([(0, 0, 0.75, 0.16), (-0.1, 0, 0.55, 0.12), (-0.25 + sin(p) * 0.06, 0, 0.4, 0.06), (-0.4, 0, 0.32, 0.01)], G, parent=e)
        sph((0.02, 0, 0.78), (0.16, 0.14, 0.18), M('#d8f0ff', 0, 0.3, emit=a['glow'], estr=2, alpha=0.85), parent=e)
        for s in (-1, 1): sph((0.14, s * 0.05, 0.8), 0.035, M('#021018', 0, 0.2), parent=e)
        sph((0.02, 0, 0.78), 0.32, GHOST(a['glow'], 0.12, 4), parent=e)
    elif sub in ('knight', 'titan'):
        wispy(1.0, 0.18); MT = M(a.get('metal', '#8a9aa0'), 0.85, 0.35, emit=a['glow'], estr=0.4, alpha=0.82)
        sph((0.02, 0, 1.12), (0.16, 0.22, 0.2), MT, parent=e)
        for s in (-1, 1): sph((0.0, s * 0.24, 1.25), (0.12, 0.12, 0.08), MT, parent=e)
        sph((0.05, 0, 1.48), (0.12, 0.11, 0.14), MT, parent=e); box((0.15, 0, 1.48), (0.04, 0.14, 0.025), GL, parent=e)
        skin([(0.0, 0, 1.6, 0.02), (-0.15, 0, 1.68, 0.035), (-0.32, 0, 1.6, 0.01)], M('#c0f0ff' if sub == 'titan' else '#5a8aa8', 0, 0.6, alpha=0.9), parent=e, scl=(1, 0.4, 1))
        if sub == 'titan':
            for i in range(5): cone((0.05 + 0.1 * cos(i * 1.25), 0.1 * sin(i * 1.25), 1.66), 0.02, 0.0, 0.1, M('#c0e8ff', 1, 0.2, emit='#80f0ff', estr=2), parent=e)
        hand = V(0.35, -0.25, 1.05); E, hand = ik(V(0.0, -0.24, 1.25), hand, 0.25, 0.25); skin([(0.0, -0.24, 1.25, 0.06), (*E, 0.05), (*hand, 0.045)], MT, parent=e)
        d = V(1, 0, -0.5) if f == 5 else V(-0.3, 0, 1) if atk else V(0.6, 0, 0.8)
        we = aim_empty(hand, d, parent=e); box((0.5, 0, 0), (0.85, 0.02, 0.06), M('#c0e8f0', 1, 0.15, emit=a['glow'], estr=1.5), parent=we); box((0.02, 0, 0), (0.03, 0.18, 0.03), MT, parent=we)
    elif sub == 'banshee':
        wispy(0.95, 0.15)
        sph((0.04, 0, 1.25), (0.1, 0.085, 0.12), M('#e8f4ff', 0, 0.3, emit='#c0d0ff', estr=1.5, alpha=0.9), parent=e)
        sph((0.13, 0, 1.18), (0.02, 0.025, 0.04 if atk else 0.02), M('#102030', 0, 0.3), parent=e)
        for s in (-1, 1): sph((0.12, s * 0.035, 1.27), 0.018, M('#102030', 0, 0.3), parent=e)
        for i in range(5): skin([(0.0, (i - 2) * 0.04, 1.32, 0.03), (-0.25, (i - 2) * 0.08, 1.3 + sin(p + i) * 0.05, 0.025), (-0.55, (i - 2) * 0.12, 1.15 + sin(p + i + 1) * 0.08, 0.01)], M('#d0e0ff', 0, 0.4, emit='#c0d0ff', estr=1.2, alpha=0.6), parent=e)
        for s in (-1, 1): skin([(0.02, s * 0.14, 1.08, 0.035), (0.25, s * 0.2, 1.25 if atk else 0.9, 0.025)], GHOST('#e0e8ff', 0.6), parent=e)
        if atk: sph((0.3, 0, 1.2), 0.25, GHOST(a['glow'], 0.15, 5), parent=e)
    elif sub in ('lantern', 'reaper'):
        robe = M('#14141e', 0, 0.8, alpha=0.95, emit='#101830', estr=0.3) if sub == 'reaper' else M(a['c1'], 0, 0.8, alpha=0.85, emit=a['c1'], estr=0.5)
        skin([(0, 0, 1.45, 0.1), (0, 0, 1.25, 0.2), (-0.02, 0, 0.8, 0.26), (-0.08 + sin(p) * 0.04, 0, 0.35, 0.22), (-0.2, 0, 0.05, 0.06)], robe, parent=e, scl=(1, 1.1, 1))
        sph((0.02, 0, 1.5), (0.16, 0.15, 0.17), robe, parent=e); sph((0.12, 0, 1.47), (0.08, 0.1, 0.11), M('#020408', 0, 0.9), parent=e)
        cone((-0.1, 0, 1.64), 0.08, 0.0, 0.2, robe, rot=(0, -1.1, 0), parent=e)
        for s_ in (-1, 1): skin([(0.0, s_ * 0.22, 1.32, 0.09), (0.15, s_ * 0.26, 1.12, 0.08), (0.3, s_ * 0.2, 1.1, 0.06)], robe, parent=e)
        for i in range(7): cone((-0.05 + 0.24 * cos(i * 0.9), 0.24 * sin(i * 0.9), 0.12), 0.06, 0.0, 0.22, robe, rot=(pi, 0, 0), parent=e)
        sph((0.0, 0, 1.0), (0.6, 0.6, 0.8), GHOST(a['glow'], 0.06, 3), parent=e)
        if sub == 'reaper':
            sph((0.14, 0, 1.47), (0.06, 0.07, 0.08), M('#d8d4c8', 0, 0.5), parent=e)
            for s in (-1, 1): sph((0.19, s * 0.025, 1.49), 0.015, GL, parent=e)
            hand = V(0.32, -0.2, 1.1); d = V(0.6, 0, 1) if not atk else (V(1, 0, -0.3) if f == 5 else V(-0.4, 0, 1))
            we = aim_empty(hand, d, parent=e); cyl((0.3, 0, 0), 0.02, 1.8, M('#3a2a20', 0, 0.6), rot=(0, pi / 2, 0), parent=we)
            skin([(1.15, 0, 0, 0.02), (1.12, 0, -0.2, 0.025), (1.0, 0, -0.45, 0.012), (0.85, 0, -0.55, 0.002)], M('#c8d0d8', 1, 0.2, emit=a['glow'], estr=0.6), parent=we, scl=(1, 0.3, 1))
        else:
            for s in (-1, 1): sph((0.17, s * 0.03, 1.48), 0.015, GL, parent=e)
            cyl((0.32, -0.15, 0.7), 0.015, 1.4, M('#4a3a2a', 0, 0.6), parent=e); box((0.45, -0.15, 1.38), (0.25, 0.02, 0.02), M('#4a3a2a', 0, 0.6), parent=e)
            box((0.55, -0.15, 1.2), (0.1, 0.1, 0.16), M('#5a5040', 0.6, 0.4, alpha=0.5), parent=e); sph((0.55, -0.15, 1.2), 0.06 if not atk else 0.09, GLOW(a['glow'], 20), parent=e)

def quad(a, f):
    p = (f % 4) * pi / 2; atk = f >= 4; walk = not atk; sub = a['sub']
    C1 = M(a['c1'], 0, 0.5, sss=0.1, bump='scale', noise_emit='#ff6a10' if sub == 'behemoth' else None); C2 = M(a['c2'], 0.3, 0.5)
    if sub == 'raptor':
        bob = -abs(cos(p)) * 0.04 if walk else 0; Z = bob
        for side, ph in ((-1, p), (1, p + pi)):
            s = sin(ph) * 0.6 if walk else 0.2; hip = V(-0.15, side * 0.16, 0.95 + Z)
            knee = hip + V(sin(s + 0.6) * 0.42, 0, -cos(s + 0.6) * 0.42); ank = V(knee.x - 0.28 + s * 0.2, hip.y, 0.13)
            skin([(*hip, 0.15), (*knee, 0.08), (*ank, 0.04), (ank.x + 0.2, ank.y, 0.04, 0.035)], C1)
            cone(V(ank.x + 0.1, ank.y, 0.16), 0.02, 0.0, 0.12, M('#e0d8c0', 0, 0.4), rot=(0, 0.6, 0))
        skin([(-1.1, sin(p) * 0.1, 1.05 + Z, 0.02), (-0.7, sin(p) * 0.06, 1.0 + Z, 0.07), (-0.3, 0, 1.0 + Z, 0.16), (0.15, 0, 1.05 + Z, 0.2), (0.45, 0, 1.25 + Z, 0.1), (0.6, 0, 1.45 + Z, 0.085)], C1, scl=(1, 0.85, 1))
        jaw = (0.15 if f == 5 else 0.06) if atk else 0.02
        skin([(0.58, 0, 1.5 + Z, 0.09), (0.75, 0, 1.52 + Z, 0.07), (0.9, 0, 1.48 + Z, 0.035)], C1)
        skin([(0.6, 0, 1.43 + Z, 0.06), (0.88, 0, 1.42 + Z - jaw, 0.025)], M(shade(a['c1'], -0.2), 0, 0.5, bump='scale'))
        for s in (-1, 1): sph(V(0.72, s * 0.06, 1.56 + Z), 0.018, GLOW('#ffd040', 4))
        for i in range(6): cone(V(-0.4 + i * 0.13, 0, 1.18 + Z + (0.08 if 2 < i < 5 else 0)), 0.035, 0.0, 0.12, C2, rot=(0, -0.3, 0))
        for s in (-1, 1): skin([(0.4, s * 0.12, 1.15 + Z, 0.04), (0.5, s * 0.14, 1.0 + Z, 0.03), (0.6, s * 0.12, 0.98 + Z, 0.015)], C1)
        box(V(-0.05, 0, 1.2 + Z), (0.4, 0.42, 0.08), M('#6a4a2a', 0, 0.6, bump='noise'), bev=0.03)
        if a.get('rider'):
            r = dict(kind='hum', head='lizard', hat='feather', body='bare', skin='#3ab8a0', c1='#2a6a8a', c2='#d8b040', metal='#8a6a3a', weapon='spear', glow='#ffd040', legs='digi')
            global ROOT
            old = ROOT; re = empty(V(-0.08, 0, 0.42 + Z), parent=old); re.scale = (0.72, 0.72, 0.72); ROOT = re
            humanoid(r, f if atk else 0, rider=True); ROOT = old
            for s in (-1, 1): skin([(-0.05, s * 0.12, 1.15 + Z, 0.06), (0.1, s * 0.25, 1.0 + Z, 0.045), (0.05, s * 0.22, 0.85 + Z, 0.035)], M('#3ab8a0', 0, 0.5, bump='scale'))
    else:
        dino = sub == 'dino'; S = 1.35 if dino else 1.2
        e = empty(V(0, 0, 0), parent=ROOT); e.scale = (S, S, S)
        def leg(x, y, ph):
            s = sin(ph) * 0.35 if walk else 0; top = V(x, y, 1.1); knee = V(x + sin(s) * 0.3, y, 0.55); foot = V(knee.x + sin(s) * 0.1, y, 0.08)
            skin([(*top, 0.26), (*knee, 0.17), (*foot, 0.16)], C1, parent=e);
            for i in range(3): cone(foot + V(0.14, (i - 1) * 0.08, -0.04), 0.035, 0.0, 0.1, M('#d8cfb0', 0, 0.4), rot=(0, pi / 2, 0), parent=e)
        leg(-0.7, 0.32, p + pi); leg(0.6, 0.32, p)
        skin([(-2.0, sin(p) * 0.1, 1.0, 0.03), (-1.5, sin(p) * 0.06, 1.15, 0.15), (-0.9, 0, 1.3, 0.45), (0.0, 0, 1.4, 0.58), (0.7, 0, 1.4, 0.48)], C1, parent=e, scl=(1, 0.85, 1))
        if not dino:
            for i in range(7): cone((-0.9 + i * 0.28, 0, 1.92 - abs(i - 3) * 0.06), 0.09, 0.0, 0.35, M('#2a1a1a', 0.3, 0.4), parent=e, rot=(0, -0.35, 0))
            jaw = 0.25 if atk else 0.03
            skin([(0.9, 0, 1.5, 0.32), (1.3, 0, 1.45, 0.26), (1.6, 0, 1.38, 0.18)], C1, parent=e)
            skin([(1.0, 0, 1.25, 0.18), (1.55, 0, 1.22 - jaw, 0.12)], M(shade(a['c1'], -0.3), 0, 0.5), parent=e)
            sph((1.55, 0, 1.3 - jaw / 2), 0.12 if atk else 0.06, GLOW('#ff7a10', 15), parent=e)
            for s in (-1, 1): skin([(1.15, s * 0.18, 1.7, 0.08), (1.0, s * 0.35, 2.0, 0.06), (1.2, s * 0.42, 2.3, 0.02)], M('#d8cfb0', 0, 0.45, bump='noise'), parent=e); sph((1.42, s * 0.15, 1.55), 0.04, GLOW('#ffcc30', 10), parent=e)
        else:
            skin([(0.9, 0, 1.45, 0.3), (1.35, 0, 1.4, 0.28), (1.75, 0, 1.25, 0.16), (1.9, 0, 1.15, 0.06)], C1, parent=e)
            sph((1.1, 0, 1.85), (0.12, 0.6, 0.55), C2, parent=e, rot=(0, -0.5, 0))
            for i in range(5): sph((1.0, -0.45 + i * 0.22, 2.1 - abs(i - 2) * 0.1), 0.05, M('#c03a2a', 0, 0.4), parent=e)
            for s in (-1, 1): cone((1.55, s * 0.18, 1.75), 0.06, 0.0, 0.6, M('#f0e8d0', 0, 0.35), rot=(0, 0.75, 0), parent=e)
            cone((1.95, 0, 1.3), 0.06, 0.0, 0.3, M('#f0e8d0', 0, 0.35), rot=(0, 0.4, 0), parent=e)
            for s in (-1, 1): sph((1.55, s * 0.22, 1.5), 0.04, M('#111111', 0, 0.1), parent=e)
        leg(-0.7, -0.32, p); leg(0.6, -0.32, p + pi)
        if a.get('howdah'):
            box((-0.3, 0, 2.1), (1.2, 0.95, 0.12), M('#6a4a2a', 0, 0.6), parent=e)
            for x in (-0.85, 0.25):
                for y in (-0.42, 0.42): cyl((x, y, 2.45), 0.03, 0.7, M('#5a3a1a', 0, 0.6), parent=e)
            box((-0.3, 0, 2.82), (1.35, 1.05, 0.08), C2, parent=e); box((-0.3, 0, 2.3), (1.18, 0.93, 0.3), M('#8a6a3a', 0, 0.6, bump='noise'), parent=e)
            ce = aim_empty(V(0.0, 0, 2.55), V(1, 0, 0.05), parent=e); cyl((0.4 - (0.1 if f == 5 else 0), 0, 0), 0.08, 0.8, M('#d8b040', 1, 0.3), rot=(0, pi / 2, 0), parent=ce); sph((0, 0, 0), 0.16, M('#d8b040', 1, 0.3), parent=ce)
            sph((0.85, 0, 0), 0.08 if f != 5 else 0.25, GLOW('#ffe060', 20), parent=ce)
            sph((-0.6, 0, 2.6), (0.08, 0.07, 0.09), M('#3ab8a0', 0, 0.5), parent=e)

def tank(a, f):
    p = f % 4; fire = f == 5
    C = M(a['c1'], 0.35, 0.55, bump='noise', coat=0.2); C2 = M(a['c2'], 0.35, 0.6); TR = M('#2a2826', 0.7, 0.6); MT = M(a.get('metal', '#666666'), 0.85, 0.4)
    for s in (-1, 1):
        box((0, s * 1.15, 0.5), (5.4, 0.6, 0.9), TR, bev=0.25, seg=4)
        if s < 0:
            for i in range(7): cyl((-2.1 + i * 0.7, s * 1.47, 0.42), 0.3, 0.08, M('#4a4844', 0.7, 0.5), rot=(pi / 2, 0, 0)); cyl((-2.1 + i * 0.7, s * 1.52, 0.42), 0.1, 0.04, M('#222222', 0.6, 0.5), rot=(pi / 2, 0, 0))
            for i in range(20): box((-2.6 + ((i * 0.28 + p * 0.07) % 5.4), s * 1.46, 0.96), (0.08, 0.6, 0.04), M('#1a1918', 0.6, 0.6), bev=0)
    box((0.0, 0, 1.15), (5.0, 2.0, 0.8), C, bev=0.08); box((2.6, 0, 1.05), (0.9, 2.0, 0.6), C, rot=(0, -0.6, 0), bev=0.06); box((-2.55, 0, 1.2), (0.3, 1.9, 0.6), C2, bev=0.05)
    for s in (-1, 1): box((0.0, s * 1.2, 1.35), (4.6, 0.25, 0.4), C, bev=0.05)
    box((-0.6, -1.05, 1.2), (1.0, 0.3, 0.5), C2, bev=0.05); cyl((-0.6, -1.25, 1.2), 0.08, 0.6, MT, rot=(0, pi / 2, 0))
    for x in (-1.9, -1.6): cyl((x, 0.7, 1.9), 0.09, 0.8, M('#2a2622', 0.6, 0.6))
    box((-1.8, -0.6, 1.7), (0.7, 0.5, 0.35), M('#5a4a30', 0, 0.8, bump='noise'), bev=0.05)
    cyl((1.4, -1.33, 1.3), 0.25, 0.03, M(a['c2'], 0.5, 0.4), rot=(pi / 2, 0, 0)); cyl((1.4, -1.35, 1.3), 0.15, 0.03, M('#c9a43a', 1, 0.3), rot=(pi / 2, 0, 0))
    rec = -0.35 if fire else 0
    box((0.2, 0, 1.9), (2.2, 1.6, 0.6), C, bev=0.12, seg=3); box((1.3, 0, 1.9), (0.5, 0.9, 0.5), C, bev=0.1)
    cyl((2.8 + rec, 0, 1.92), 0.13, 2.6, MT, rot=(0, pi / 2, 0)); cyl((4.15 + rec, 0, 1.92), 0.18, 0.35, M('#3a3a36', 0.8, 0.4), rot=(0, pi / 2, 0))
    cyl((-0.2, 0.3, 2.28), 0.28, 0.12, C2); cyl((-0.2, 0.3, 2.36), 0.2, 0.06, MT); cyl((0.5, -0.5, 2.6), 0.015, 1.2, M('#222222', 0.5, 0.5))

def walker(a, f):
    p = (f % 4) * pi / 2; atk = f >= 4; walk = not atk; bob = -abs(cos(p)) * 0.06 if walk else 0
    if a['sub'] == 'construct':
        B = M(a['c1'], 0.1, 0.18, coat=1, sss=0.1); C2 = M(a['c2'], 0.3, 0.3, coat=1); G = GLOW(a['glow'], 10)
        for side, ph in ((-1, p), (1, p + pi)):
            s = sin(ph) * 0.4 if walk else 0.1; hip = V(0, side * 0.3, 2.2 + bob)
            knee = hip + V(sin(s + 0.45) * 1.1, 0, -cos(s + 0.45) * 1.1); ank = V(knee.x - 0.5 + s * 0.4, hip.y, 0.12)
            skin([(*hip, 0.16), (*knee, 0.11), (*ank, 0.07)], B); sph(knee, 0.12, C2); sph(knee + V(0.08, side * 0.05, 0), 0.04, G)
            box((ank.x + 0.1, ank.y, 0.06), (0.45, 0.18, 0.1), B, bev=0.04)
        skin([(0, 0, 2.2 + bob, 0.28), (0.05, 0, 2.7 + bob, 0.42), (0.02, 0, 3.15 + bob, 0.38), (0.06, 0, 3.4 + bob, 0.12)], B, scl=(0.85, 1.25, 1))
        sph((0.25, 0, 2.85 + bob), (0.12, 0.3, 0.35), C2); sph((0.35, 0, 2.85 + bob), 0.1, G)
        sph((0.1, 0, 3.6 + bob), (0.22, 0.18, 0.28), B); box((0.27, 0, 3.6 + bob), (0.06, 0.24, 0.05), G)
        skin([(0.0, 0, 3.85 + bob, 0.04), (-0.3, 0, 4.05 + bob, 0.06), (-0.7, 0, 3.8 + bob, 0.02)], M(a['c2'], 0, 0.5), scl=(1, 0.4, 1))
        for s in (-1, 1): sph((0.0, s * 0.5, 3.25 + bob), (0.24, 0.2, 0.18), B)
        E, Hh = ik(V(0, 0.5, 3.2 + bob), V(0.4, 0.45, 2.4 + bob), 0.55, 0.55); skin([(0, 0.5, 3.2 + bob, 0.1), (*E, 0.08), (*Hh, 0.07)], B)
        d = V(1, 0, 0.0) if atk else V(1, 0, -0.5); ce = aim_empty(V(0.1, -0.55, 3.0 + bob), d)
        skin([(0, 0, 0, 0.16), (0.6, 0, 0, 0.15), (1.1, 0, 0, 0.09)], B, parent=ce); box((0.6, 0, 0.12), (0.8, 0.05, 0.03), G, parent=ce); sph((1.2, 0, 0), 0.08 if f != 5 else 0.3, G, parent=ce)
    else:
        R = M(a['c1'], 0.6, 0.6, bump='rust'); MT = M(a.get('metal', '#6a6a5a'), 0.8, 0.5, bump='rust'); RED = M(a['c2'], 0.2, 0.55, bump='noise')
        for side, ph in ((-1, p), (1, p + pi)):
            s = sin(ph) * 0.3 if walk else 0
            box((s, side * 0.7, 0.85 + bob * 0.5), (0.6, 0.55, 1.2), MT, bev=0.08); cyl((s * 0.5, side * 0.7, 1.6 + bob), 0.25, 0.65, M('#3a3a36', 0.8, 0.5), rot=(pi / 2, 0, 0))
            box((s, side * 0.7, 0.12), (1.2, 0.8, 0.25), MT, bev=0.06)
        Z = 1.6 + bob
        box((0, 0, Z + 1.1), (2.2, 2.2, 2.0), R, bev=0.18, seg=3); cone((0.1, 0, Z + 2.5), 1.25, 0.5, 0.9, R, seg=8)
        box((0.2, 0, Z + 1.5), (1.9, 2.3, 0.4), RED, bev=0.06)
        box((1.12, 0, Z + 1.0), (0.08, 1.0, 0.6), M('#2a2a26', 0.7, 0.5))
        for i in range(6): cone((1.18, -0.42 + i * 0.17, Z + 1.2), 0.05, 0.0, 0.14, M('#e0d8c0', 0, 0.4), rot=(pi, 0, 0)); cone((1.18, -0.42 + i * 0.17, Z + 0.8), 0.05, 0.0, 0.14, M('#e0d8c0', 0, 0.4))
        for s in (-1, 1): sph((1.1, s * 0.4, Z + 1.85), 0.12, GLOW('#ff3010', 15))
        for x, y in ((-0.6, 0.5), (-0.2, 0.8)): cyl((x, y, Z + 3.0), 0.14, 1.0, M('#4a4a44', 0.8, 0.5, bump='rust'))
        cyl((-0.8, -0.6, Z + 3.4), 0.03, 2.4, M('#3a2a1a', 0, 0.6)); membrane([(-0.8, -0.6, Z + 4.5), (0.0, -0.6, Z + 4.4 + sin(p) * 0.08), (-0.1, -0.6, Z + 3.7), (-0.8, -0.6, Z + 3.8)], RED)
        ge = aim_empty(V(0.4, -1.4, Z + 1.0), V(1, 0, 0.0 if atk else -0.2)); box((0.3, 0, 0), (1.2, 0.5, 0.5), MT, parent=ge)
        for i in range(3): cyl((1.2 - (0.08 if f == 5 else 0), 0, -0.15 + i * 0.15), 0.06, 0.8, M('#2a2a26', 0.8, 0.5), rot=(0, pi / 2, 0), parent=ge)
        if f == 5: sph((1.7, 0, 0), 0.35, GLOW('#ffcc40', 25), parent=ge)
        ce = aim_empty(V(0.2, 1.4, Z + 0.8), V(1, 0, 0.1)); box((0.0, 0, 0), (0.7, 0.6, 0.6), MT, parent=ce); cyl((0.8, 0, 0), 0.18, 1.2, M('#3a3a36', 0.8, 0.5), rot=(0, pi / 2, 0), parent=ce)

def skimmer(a, f):
    p = (f % 4) * pi / 2; fire = f == 5; Z = 0.9 + sin(p) * 0.04
    C1 = M(a['c1'], 0.25, 0.2, coat=1); C2 = M(a['c2'], 0.1, 0.22, coat=1); G = GLOW(a['glow'], 10)
    skin([(-2.1, 0, Z + 0.05, 0.12, 0.3), (-1.2, 0, Z, 0.32, 0.6), (0.2, 0, Z, 0.36, 0.7), (1.3, 0, Z - 0.02, 0.24, 0.45), (2.2, 0, Z - 0.05, 0.06, 0.1)], C1, scl=(1, 1.0, 0.55))
    skin([(-1.5, 0, Z + 0.25, 0.18), (-0.4, 0, Z + 0.32, 0.3), (0.5, 0, Z + 0.25, 0.2)], C2, scl=(1, 1.4, 0.6))
    sph((0.55, 0, Z + 0.35), (0.55, 0.3, 0.22), M('#80c0e0', 0.3, 0.05, trans=0.7, coat=1))
    for side in (-1, 1): skin([(-1.2, side * 0.4, Z + 0.05, 0.08), (-1.9, side * 1.0, Z + 0.25, 0.05), (-2.3, side * 1.1, Z + 0.4, 0.02)], C2, scl=(1, 1, 0.5))
    skin([(-1.7, 0, Z + 0.3, 0.06), (-2.2, 0, Z + 0.9, 0.03)], C2, scl=(1, 0.3, 1))
    ce = aim_empty(V(0.9, -0.42, Z - 0.05), V(1, 0, 0)); cyl((0.8 - (0.1 if fire else 0), 0, 0), 0.05, 1.6, M('#d0d8e0', 0.9, 0.2), rot=(0, pi / 2, 0), parent=ce); sph((1.65, 0, 0), 0.08 if not fire else 0.11, G, parent=ce)
    for i in range(4): sph((-1.3 + i * 0.85, 0, Z - 0.2), (0.22, 0.35, 0.05), G)
    for side in (-1, 1): box((-0.4, side * 0.62, Z + 0.02), (2.2, 0.02, 0.03), G, bev=0)

def saucer(a, f):
    p = f % 4; fire = f == 5; Z = 1.9 + sin(p * pi / 2) * 0.05
    C1 = M(a['c1'], 0.85, 0.25); C2 = M(a['c2'], 0.7, 0.35); G = GLOW(a['glow'], 12)
    lathe([(0.0, -0.35), (0.9, -0.32), (2.0, -0.18), (2.6, -0.02), (2.65, 0.04), (2.2, 0.16), (1.2, 0.3), (0.0, 0.35)], C1, V(0, 0, Z), seg=48)
    dome(V(0, 0, Z + 0.3), (0.95, 0.95, 0.7), M(a['glow'], 0.2, 0.05, trans=0.6, emit=a['glow'], estr=0.8, coat=1))
    sph(V(0.05, 0, Z + 0.45), (0.15, 0.12, 0.22), M('#a8b8c0', 0, 0.4));
    for s in (-1, 1): sph(V(0.18, s * 0.05, Z + 0.5), (0.04, 0.02, 0.05), M('#050508', 0, 0.05))
    torus(V(0, 0, Z + 0.04), 2.45, 0.06, C2)
    for i in range(14):
        an = i / 14 * 2 * pi + p * 0.2; sph(V(2.45 * cos(an), 2.45 * sin(an), Z + 0.04), 0.1, GLOW(a['glow'] if i % 2 else '#ff60c0', 14))
    cyl(V(0, 0, Z - 0.4), 0.5, 0.12, C2); sph(V(0, 0, Z - 0.48), (0.4, 0.4, 0.12) if not fire else (0.7, 0.7, 0.3), G)

def drone(a, f):
    p = (f % 4) * pi / 2; Z = 1.1 + sin(p) * 0.05
    C = M(a['c1'], 0.8, 0.3)
    sph(V(0, 0, Z), (0.3, 0.28, 0.26), C); torus(V(0, 0, Z), 0.29, 0.03, M('#2a3040', 0.7, 0.4), scl=(1, 1, 0.6))
    cyl(V(0.25, 0, Z + 0.02), 0.12, 0.08, M('#101820', 0.5, 0.2), rot=(0, pi / 2, 0)); sph(V(0.3, 0, Z + 0.02), 0.08 if f < 4 else 0.12, GLOW(a['glow'], 12))
    for s in (-1, 1): box(V(-0.15, s * 0.3, Z + 0.05), (0.3, 0.04, 0.18), C, rot=(s * 0.4, 0, 0), bev=0.02)
    cyl(V(-0.1, 0, Z + 0.4), 0.01, 0.3, M('#8090a0', 0.8, 0.3)); sph(V(-0.1, 0, Z + 0.56), 0.03, GLOW('#ff4060', 10))
    sph(V(0, 0, Z - 0.28), (0.12, 0.12, 0.05), GLOW(a['glow'], 8))

def gunship(a, f):
    p = (f % 4) * pi / 2; fire = f == 5; atk = f >= 4; sub = a.get('sub', 'vulture')
    if sub == 'vulture':
        Z = 1.7 + sin(p) * 0.05; C1 = M(a['c1'], 0.3, 0.45, coat=0.5, bump='noise'); C2 = M(a['c2'], 0.5, 0.4); DK = M('#1e2022', 0.6, 0.45); G = GLOW(a.get('glow', '#ffcc66'), 10)
        skin([(-1.9, 0, Z + 0.15, 0.1), (-1.0, 0, Z + 0.05, 0.28), (0.1, 0, Z, 0.42), (0.9, 0, Z - 0.05, 0.38), (1.45, 0, Z - 0.12, 0.2)], C1, scl=(1, 0.85, 0.8))
        box((0.2, 0, Z - 0.28), (1.6, 0.6, 0.22), C1, bev=0.06)
        sph((1.05, 0, Z + 0.08), (0.38, 0.28, 0.2), M('#203038', 0.4, 0.05, coat=1))
        for i in range(4): box((-0.7 + i * 0.35, 0, Z + 0.33), (0.22, 0.42, 0.04), DK, bev=0.01)
        box((-0.3, 0, Z + 0.1), (0.5, 0.86, 0.04), C2, bev=0.005)
        for sd in (-1, 1):
            box((-0.1, sd * 0.85, Z + 0.05), (0.7, 1.2, 0.08), C1, rot=(0, 0, 0), bev=0.03)
            e = V(-0.1, sd * 1.35, Z + 0.05); cyl(e, 0.27, 0.26, DK, rot=(0, 0, 0)); torus(e + V(0, 0, 0.13), 0.27, 0.04, C1); torus(e + V(0, 0, -0.13), 0.27, 0.04, DK)
            sph(e + V(0, 0, -0.17), (0.2, 0.2, 0.04), GLOW('#ffaa40', 10))
            for k in range(3): box(e + V(0, 0, 0.06), (0.5, 0.06, 0.02), DK, rot=(0, 0, p * 0.7 + k * pi / 3), bev=0)
            box((0.4, sd * 0.55, Z - 0.35), (0.6, 0.12, 0.12), DK, bev=0.02)
            for k in range(3): cyl((0.75, sd * 0.55 + (k - 1) * 0.04, Z - 0.35), 0.03, 0.4, M('#6a6a6a', 0.9, 0.3), rot=(0, pi / 2, 0))
        skin([(-1.6, 0, Z + 0.2, 0.06), (-2.0, 0, Z + 0.75, 0.04)], C1, scl=(1, 0.25, 1)); box((-1.9, 0, Z + 0.25), (0.25, 1.1, 0.05), C1, bev=0.01)
        ce = aim_empty(V(1.35, 0, Z - 0.35), V(1, 0, -0.08)); box((0.0, 0, 0), (0.3, 0.22, 0.2), DK, parent=ce, bev=0.03)
        for k in (-1, 1): cyl((0.45 - (0.08 if fire else 0), k * 0.05, 0), 0.035, 0.7, M('#5a5a5a', 0.9, 0.3), rot=(0, pi / 2, 0), parent=ce)
        sph((-0.3, 0, Z + 0.1), 0.05, GLOW('#ff3020', 10))
    else:
        Z = 1.5 + sin(p) * 0.07; RU = M(a['c1'], 0.5, 0.6, bump='rust'); C2 = M(a['c2'], 0.4, 0.5, bump='rust'); DK = M('#2a2420', 0.6, 0.5, bump='rust')
        skin([(-1.5, 0, Z + 0.2, 0.06), (-0.7, 0, Z + 0.05, 0.2), (0.2, 0, Z, 0.36), (0.7, 0, Z - 0.05, 0.3)], RU, scl=(1, 0.9, 0.9))
        for i in range(5): sph((-0.2 + i * 0.2, 0.33, Z + (i % 2) * 0.1), 0.025, M('#c0a060', 0.8, 0.4))
        box((0.1, 0.3, Z - 0.05), (0.35, 0.05, 0.3), C2, rot=(0.1, 0, 0.1), bev=0.01)
        sph((0.45, 0, Z + 0.25), (0.22, 0.2, 0.2), M('#5a8a2a', 0, 0.5, sss=0.2)); sph((0.6, -0.08, Z + 0.3), 0.05, M('#ffd040', 0.2, 0.2, emit='#ffcc33', estr=1)); sph((0.6, 0.08, Z + 0.3), 0.05, M('#ffd040', 0.2, 0.2, emit='#ffcc33', estr=1))
        for sd in (-1, 1): cone((0.38, sd * 0.2, Z + 0.35), 0.06, 0.0, 0.2, M('#5a8a2a', 0, 0.5), rot=(0, 0, 0)); 
        cyl((0.0, 0, Z + 0.5), 0.04, 0.35, DK); sph((0, 0, Z + 0.68), 0.08, DK)
        rot = M('#3a3530', 0.3, 0.6, alpha=0.12)
        cyl((0, 0, Z + 0.7), 1.05, 0.01, rot, seg=40)
        for k in range(2): box((0, 0, Z + 0.71), (2.1, 0.09, 0.02), DK, rot=(0, 0, p * 1.3 + k * pi / 2), bev=0)
        skin([(-1.5, 0, Z + 0.2, 0.04), (-1.6, 0, Z + 0.5, 0.03)], RU); cyl((-1.6, 0.06, Z + 0.45), 0.25, 0.02, rot, rot=(pi / 2, 0, 0), seg=24)
        for sd in (-1, 1):
            skin([(0.1, sd * 0.25, Z - 0.3, 0.03), (0.1, sd * 0.55, Z - 0.45, 0.03)], DK); skin([(-0.4, sd * 0.55, Z - 0.48, 0.03), (0.6, sd * 0.55, Z - 0.48, 0.03)], DK)
            cyl((0.2, sd * 0.45, Z - 0.1), 0.07, 0.6, M('#8a6a3a', 0.4, 0.6, bump='rust'), rot=(0, pi / 2, 0)); cone((0.55, sd * 0.45, Z - 0.1), 0.07, 0.0, 0.14, M('#c83a2a', 0.3, 0.5), rot=(0, pi / 2, 0))
        sph((-0.6, 0, Z - 0.05), (0.15, 0.15, 0.1), GLOW('#ff7a20', 8) if atk else DK)

BUILD = dict(hum=humanoid, blob=blob, jelly=jelly, ghost=ghost, quad=quad, tank=tank, walker=walker, skimmer=skimmer, saucer=saucer, drone=drone, gunship=gunship)
FRAME = dict(hum=(3.0, 3.0, 1.05), blob=(2.0, 2.0, 0.6), jelly=(1.6, 2.0, 0.8), ghost=(2.4, 2.6, 1.0), quad=(4.4, 3.4, 1.3), tank=(9.4, 5.2, 1.5), walker=(5.4, 7.0, 2.4), skimmer=(6.4, 3.4, 1.1), saucer=(6.4, 3.6, 1.6), drone=(1.6, 2.0, 1.0), gunship=(5.4, 4.4, 1.4))

def frame_for(a):
    w, h, zc = FRAME[a['kind']]
    k = (a.get('scale', 1)) * (a.get('build', 1))
    if a['kind'] == 'hum':
        if a.get('wings'): w *= 1.25; h *= 1.1
        if a.get('banner'): h *= 1.2; zc *= 1.15
        if a.get('weapon') in ('staff', 'spear', 'flamesword'): w *= 1.1; h *= 1.08
    if a['kind'] == 'blob': s = {'small': 0.55, 'spitter': 0.8, 'bulwark': 1.25, 'nucleus': 1.15, 'colossus': 2.5}.get(a.get('sub'), 1); w *= s; h *= s; zc *= s
    if a['kind'] == 'ghost': s = {'wisp': 0.75, 'knight': 1.1, 'banshee': 1.05, 'lantern': 1.05, 'reaper': 1.3, 'titan': 2.5}.get(a.get('sub'), 1); w *= s; h *= s; zc *= s
    if a['kind'] == 'quad' and a.get('sub') != 'raptor': w, h, zc = (7.6, 6.2, 2.0) if a['sub'] == 'dino' else (6.8, 5.0, 1.6)
    if a['kind'] == 'walker' and a.get('sub') == 'stompa': w, h, zc = 6.0, 8.2, 3.0
    return w * k, h * k, zc * k

def setup_camera(w, h, zc):
    scn.render.resolution_x = int(round(w * PPM)); scn.render.resolution_y = int(round(h * PPM))
    camd.ortho_scale = max(w, h)
    T = Vector((0, 0, zc)); d = Vector((0, -cos(EL), sin(EL)))
    cam.location = T + d * 30; cam.rotation_euler = (pi / 2 - EL, 0, 0)
    camd.clip_end = 100

def render_model(a, f, path, die=0.0):
    global ROOT
    ROOT = None; clear(); ROOT = empty((0, 0, 0), parent=None); ROOT.parent = None
    k = (a.get('scale', 1)) * (a.get('build', 1)); ROOT.scale = (k, k, k)
    kind = a['kind']
    if die > 0:
        e = die ** 1.4
        if kind == 'hum' or kind == 'walker':
            if kind == 'hum':
                e2 = max(0.0, (die - 0.2) / 0.8); e2 = e2 * e2 * (3 - 2 * e2); bulk_ = a.get('bulk', 1)
                ROOT.rotation_euler = (0, -e2 * 1.5, YAW); ROOT.location = (0.5 * e2 * k * cos(YAW), 0.5 * e2 * k * sin(YAW), 0.13 * e2 * k * bulk_)
            else:
                ROOT.rotation_euler = (0, -e * 1.45, YAW); ROOT.location = (-0.15 * e * k, 0, 0)
        elif kind == 'quad':
            ROOT.rotation_euler = (e * 1.3, 0, YAW); ROOT.location = (0, -0.2 * e * k, 0.0)
        elif kind == 'ghost':
            ROOT.rotation_euler = (0, 0, YAW); s_ = 1 - 0.55 * e; ROOT.scale = (k * (1 + 0.2 * e), k * (1 + 0.2 * e), k * s_); ROOT.location = (0, 0, 0.4 * e * k)
        elif kind == 'blob':
            ROOT.rotation_euler = (0, 0, YAW); ROOT.scale = (k * (1 + 0.7 * e), k * (1 + 0.7 * e), k * max(0.12, 1 - 0.88 * e))
        elif kind in ('skimmer', 'saucer', 'drone', 'jelly', 'gunship'):
            drop = {'skimmer': 0.85, 'saucer': 1.7, 'drone': 1.0, 'jelly': 0.7, 'gunship': 0.95}[kind]
            ROOT.rotation_euler = (e * 0.35, e * 0.25, YAW); ROOT.location = (0, 0, -drop * e * k)
        else:
            ROOT.rotation_euler = (e * 0.12, e * 0.06, YAW); ROOT.location = (0, 0, -0.15 * e * k)
    else:
        ROOT.rotation_euler = (0, 0, YAW)
    BUILD[kind](a, f)
    scn.render.filepath = path; bpy.ops.render.render(write_still=True)

def anchor():
    v = world_to_camera_view(scn, cam, Vector((0, 0, 0)))
    return v.x * scn.render.resolution_x, (1 - v.y) * scn.render.resolution_y

# animation table: (state, mode, f, t, die)
HOVER = ('skimmer', 'saucer', 'drone', 'jelly', 'ghost', 'blob', 'gunship')
def anim_frames(kind):
    out = []
    for i in range(8): out.append(('walk', 'walk', i / 2.0, i / 8, 0))
    for i in range(4): out.append(('idle', 'idle', (i if kind in HOVER else 0) * (0.5 if kind == 'blob' else 1), i / 4, 0))
    for m, f in (('aim', 4), ('fire', 5), ('follow', 5), ('recover', 4)): out.append(('atk', m, f, 0, 0))
    for i in range(5): out.append(('die', 'idle', 0, 0, (i + 1) / 5))
    return out

if MODE == 'units':
    units = json.load(open(os.path.join(HERE, 'units.json')))
    meta = {}
    mp = os.path.join(OUT, 'meta_units.json')
    if os.path.exists(mp): meta = json.load(open(mp))
    for u in units:
        if FILT and not any(fk == u['key'] or (fk.endswith('*') and u['key'].startswith(fk[:-1])) for fk in FILT.split(',')): continue
        a = u['art']; w, h, zc = frame_for(a); setup_camera(w, h, zc)
        fr = anim_frames(a['kind'])
        for i, (st, mode, f, t, die) in enumerate(fr):
            ANIM['state'] = st; ANIM['mode'] = mode; ANIM['t'] = t; ANIM['die'] = die
            if st == 'atk' and mode == 'follow' and a['kind'] != 'hum': f = 5
            render_model(a, f, os.path.join(OUT, '%s_%02d.png' % (u['key'], i)), die)
        ox, oy = anchor(); meta[u['key']] = dict(fw=scn.render.resolution_x, fh=scn.render.resolution_y, ox=ox, oy=oy, ppm=PPM, n=len(fr))
        json.dump(meta, open(mp, 'w')); print('DONE', u['key'], flush=True)
