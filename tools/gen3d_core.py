# IRONVEIL v2: shared library for rigged GLB unit generation (Blender 4.0, headless)
import bpy, bmesh, math, os, json
from mathutils import Vector, Matrix, Quaternion
from math import sin, cos, pi, sqrt, radians as rad

V = Vector
SK = [1.0]  # global model scale applied when emitting geometry / bones / keys
FPS = 30
I3 = Matrix.Identity(3)

def Rx(a): return Matrix.Rotation(a, 3, 'X')
def Ry(a): return Matrix.Rotation(a, 3, 'Y')
def Rz(a): return Matrix.Rotation(a, 3, 'Z')
def E(p=0, y=0, r=0):
    """degrees. pitch>0 = nose down / lean forward, yaw>0 = turn left, roll>0 = lean left (model faces -Y, Z up)."""
    return Rz(rad(y)) @ Rx(rad(p)) @ Ry(rad(r))
def lerp(a, b, t): return a + (b - a) * t
def ss(t): t = max(0.0, min(1.0, t)); return t * t * (3 - 2 * t)
def clamp(x, a=0.0, b=1.0): return max(a, min(b, x))

# ---------------- scene ----------------
def reset_scene():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for d in list(coll):
            if d.users == 0: coll.remove(d)
    MATS.clear(); RIGS.clear(); MATINFO.clear()

# ---------------- materials ----------------
def lin(h):
    h = h.lstrip('#')
    r = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in r) + (1,)
def shade(h, a):
    h = h.lstrip('#'); r = [int(h[i:i + 2], 16) for i in (0, 2, 4)]
    r = [c * (1 + a) for c in r] if a < 0 else [c + (255 - c) * a for c in r]
    return '#' + ''.join('%02x' % max(0, min(255, int(c))) for c in r)
MATS = {}
def M(col, metal=0.0, rough=0.6, emit=None, estr=3.0, alpha=1.0):
    key = (col, metal, rough, emit, estr, alpha)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('m_%s_%d' % (col.lstrip('#'), len(MATS))); m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = lin(col); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
    if emit:
        p.inputs['Emission Color'].default_value = lin(emit); p.inputs['Emission Strength'].default_value = estr
    if alpha < 1:
        p.inputs['Alpha'].default_value = alpha; m.blend_method = 'BLEND'; m.shadow_method = 'HASHED'
    MATS[key] = m; MATINFO[m.name] = key; return m
MATINFO = {}
def CM(metal):
    """shared vertex-coloured material class (cuts draw calls): matte or metal"""
    key = ('@class', metal)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new('vc_metal' if metal else 'vc_matte'); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']; p.inputs['Metallic'].default_value = 0.85 if metal else 0.0; p.inputs['Roughness'].default_value = 0.42 if metal else 0.72
    at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; nt.links.new(at.outputs['Color'], p.inputs['Base Color'])
    MATS[key] = m; return m
def GLOW(col, s=4.0): return M(col, 0, 0.4, emit=col, estr=s)
def METAL(col, r=0.38): return M(col, 0.9, r)

# ---------------- mesh builder ----------------
class MB:
    """Accumulates geometry with per-vertex bone weights into one mesh."""
    def __init__(s, name, skinned=True):
        s.name = name; s.bm = bmesh.new(); s.dl = s.bm.verts.layers.deform.verify() if skinned else None
        s.mats = []; s.groups = []; s.skinned = skinned; s.xf = None; s.bone = None; s.cl = s.bm.loops.layers.color.new('Col')
    def mi(s, mat):
        if mat not in s.mats: s.mats.append(mat)
        return s.mats.index(mat)
    def gi(s, name):
        if name not in s.groups: s.groups.append(name)
        return s.groups.index(name)
    def _w(s, v, w):
        if not s.skinned: return
        if w is None: w = s.bone
        if isinstance(w, str): v[s.dl][s.gi(w)] = 1.0; return
        tot = sum(w.values()) or 1.0
        for k, x in w.items():
            if x > 0.001: v[s.dl][s.gi(k)] = x / tot
    def add(s, verts, faces, mat, w=None, xf=None, smooth=True):
        """w: bone name | {bone: weight} | list of those per vertex | callable(co)->those"""
        if xf is not None and s.xf is not None: xf = s.xf @ xf
        elif xf is None: xf = s.xf
        col = (1, 1, 1, 1); inf = MATINFO.get(mat.name)
        if inf and inf[3] is None and inf[5] >= 1.0:
            h_ = inf[0].lstrip('#'); col = tuple(int(h_[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,); mat = CM(inf[1] >= 0.5)
        mi = s.mi(mat); vs = []
        for i, co in enumerate(verts):
            c = (xf @ co) if xf is not None else co
            v = s.bm.verts.new(c * SK[0]); vs.append(v)
            ww = w[i] if isinstance(w, list) else w
            if callable(ww): ww = ww(c)
            s._w(v, ww)
        for f in faces:
            try:
                fc = s.bm.faces.new([vs[i] for i in f]); fc.material_index = mi; fc.smooth = smooth
                for lp in fc.loops: lp[s.cl] = col
            except ValueError: pass
    def tris(s): return sum(len(f.verts) - 2 for f in s.bm.faces)
    def finish(s, coll=None):
        me = bpy.data.meshes.new(s.name)
        bmesh.ops.recalc_face_normals(s.bm, faces=s.bm.faces[:])
        s.bm.to_mesh(me); s.bm.free()
        for m in s.mats: me.materials.append(m)
        try: me.color_attributes.render_color_index = 0; me.color_attributes.active_color_index = 0
        except Exception as e: print('colattr', e)
        try: me.use_auto_smooth = True; me.auto_smooth_angle = rad(50)
        except Exception: pass
        ob = bpy.data.objects.new(s.name, me); (coll or bpy.context.scene.collection).objects.link(ob)
        for g in s.groups: ob.vertex_groups.new(name=g)
        return ob

# ---------------- primitive geometry (return verts, faces) ----------------
def from_bm(bm):
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    vs = [v.co.copy() for v in bm.verts]; fs = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free(); return vs, fs
def g_sphere(rx, ry=None, rz=None, u=10, v=6):
    ry = rx if ry is None else ry; rz = rx if rz is None else rz
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1)
    for vt in bm.verts: vt.co.x *= rx; vt.co.y *= ry; vt.co.z *= rz
    return from_bm(bm)
def g_ico(r, sub=1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); return from_bm(bm)
def g_box(sx, sy, sz, bev=0.012, seg=1):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for vt in bm.verts: vt.co.x *= sx; vt.co.y *= sy; vt.co.z *= sz
    b = min(bev, min(sx, sy, sz) * 0.4)
    if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=seg, affect='EDGES', profile=0.5)
    return from_bm(bm)
def g_taper(sx, sy, sz, tx=1.0, ty=1.0, bev=0.012, shear=(0, 0)):
    """box whose top (z+) face is scaled by tx,ty and sheared"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for vt in bm.verts:
        top = vt.co.z > 0
        vt.co.x *= sx * (tx if top else 1); vt.co.y *= sy * (ty if top else 1); vt.co.z *= sz
        if top: vt.co.x += shear[0]; vt.co.y += shear[1]
    b = min(bev, min(sx, sy, sz) * 0.4)
    if b > 0: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=b, segments=1, affect='EDGES', profile=0.5)
    return from_bm(bm)
def g_lathe(prof, n=10, cap=True):
    """prof: list of (r, z) revolved around Z"""
    vs = []; fs = []
    for (r, z) in prof:
        for j in range(n):
            a = 2 * pi * j / n; vs.append(V((r * cos(a), r * sin(a), z)))
    for i in range(len(prof) - 1):
        for j in range(n):
            a = i * n + j; b = i * n + (j + 1) % n; fs.append((a, b, b + n, a + n))
    if cap:
        fs.append(tuple(reversed(range(n)))); fs.append(tuple(range((len(prof) - 1) * n, len(prof) * n)))
    return vs, fs
def g_slab(outline, t, inset=0.75, zinset=None):
    """2D outline [(x,z)] in XZ plane, thickness t along Y, chamfered rim"""
    n = len(outline); cx = sum(p[0] for p in outline) / n; cz = sum(p[1] for p in outline) / n
    vs = []
    for (yy, k) in ((-t / 2, inset), (0, 1.0), (t / 2, inset)):
        for (x, z) in outline: vs.append(V((cx + (x - cx) * k, yy, cz + (z - cz) * k)))
    fs = []
    for L in range(2):
        for j in range(n):
            a = L * n + j; b = L * n + (j + 1) % n; fs.append((a, a + n, b + n, b))
    fs.append(tuple(range(n))); fs.append(tuple(reversed(range(2 * n, 3 * n))))
    return vs, fs
def ering(c, ru, rv, u, v, n=10, pw=2.0, ph=0.0):
    pts = []
    for j in range(n):
        a = 2 * pi * j / n + ph; ca = cos(a); sa = sin(a)
        if pw != 2.0:
            ca = math.copysign(abs(ca) ** (2 / pw), ca); sa = math.copysign(abs(sa) ** (2 / pw), sa)
        pts.append(c + u * (ru * ca) + v * (rv * sa))
    return pts
def tube(mb, path, mat, n=10, ref=None, pw=2.0, cap=True, rnd=True, w=None, xf=None):
    """path: list of (center, r | (ru, rv), weight|None). Rings follow the path."""
    P = [V(p[0]) for p in path]; rings = []; ws = []
    ref = V(ref) if ref is not None else V((1, 0, 0))
    for i, p in enumerate(path):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)])
        if t.length < 1e-6: t = V((0, 0, 1))
        t.normalize(); rr = ref
        if abs(t.dot(rr)) > 0.92: rr = V((0, 1, 0)) if abs(ref.x) > 0.5 else V((1, 0, 0))
        u = (rr - t * rr.dot(t)).normalized(); vv = t.cross(u)
        r = p[1]; ru, rv = (r, r) if isinstance(r, (int, float)) else r
        ww = p[2] if len(p) > 2 and p[2] is not None else w
        if rnd and i == 0: rings.append(ering(P[i] - t * min(ru, rv) * 0.45, ru * 0.55, rv * 0.55, u, vv, n, pw)); ws.append(ww)
        rings.append(ering(P[i], ru, rv, u, vv, n, pw)); ws.append(ww)
        if rnd and i == len(P) - 1: rings.append(ering(P[i] + t * min(ru, rv) * 0.45, ru * 0.55, rv * 0.55, u, vv, n, pw)); ws.append(ww)
    vs = []; wl = []; fs = []
    for ri, ring in enumerate(rings):
        vs += ring; wl += [ws[ri]] * n
    for i in range(len(rings) - 1):
        for j in range(n):
            a = i * n + j; b = i * n + (j + 1) % n; fs.append((a, b, b + n, a + n))
    if cap:
        fs.append(tuple(reversed(range(n)))); fs.append(tuple(range((len(rings) - 1) * n, len(rings) * n)))
    mb.add(vs, fs, mat, wl, xf=xf)
def T(loc=(0, 0, 0), rot=None, scl=None):
    m = Matrix.Translation(V(loc))
    if rot is not None: m = m @ (rot.to_4x4() if len(rot) == 3 else rot)
    if scl is not None:
        s = Matrix.Identity(4); s[0][0], s[1][1], s[2][2] = scl; m = m @ s
    return m
# convenience emitters
def sph(mb, loc, r, mat, w=None, rot=None, u=10, v=6):
    r = (r, r, r) if isinstance(r, (int, float)) else r
    vs, fs = g_sphere(r[0], r[1], r[2], u, v); mb.add(vs, fs, mat, w, T(loc, rot))
def box(mb, loc, size, mat, w=None, rot=None, bev=0.012):
    vs, fs = g_box(size[0], size[1], size[2], bev); mb.add(vs, fs, mat, w, T(loc, rot), smooth=True)
def taper(mb, loc, size, mat, w=None, rot=None, tx=1, ty=1, bev=0.012, shear=(0, 0)):
    vs, fs = g_taper(size[0], size[1], size[2], tx, ty, bev, shear); mb.add(vs, fs, mat, w, T(loc, rot))
def lathe(mb, loc, prof, mat, w=None, rot=None, n=10, scl=None, cap=True):
    vs, fs = g_lathe(prof, n, cap); mb.add(vs, fs, mat, w, T(loc, rot, scl))
def ring(mb, loc, R, r, mat, w=None, rot=None, n=14, scl=None, rz=None):
    rz = r if rz is None else rz
    lathe(mb, loc, [(R - r, 0), (R, rz), (R + r, 0), (R, -rz), (R - r, 0)], mat, w, rot, n, scl, cap=False)
def blade(mb, pts, t, mat, w=None, z0=-0.033, loc=(0, 0, 0), rot=None, inset=0.6):
    """pts: [(along_forward, width_z)] blade in the YZ plane pointing -Y"""
    vs, fs = g_slab([(-a, b + z0) for a, b in pts], t, inset)
    m = T(loc, rot) @ Rz(rad(90)).to_4x4(); mb.add(vs, fs, mat, w, m)
def slab(mb, loc, outline, t, mat, w=None, rot=None, inset=0.75):
    vs, fs = g_slab(outline, t, inset); mb.add(vs, fs, mat, w, T(loc, rot))
def cylY(mb, y0, y1, r, mat, w=None, x=0, z=0, n=8, r1=None):
    """cylinder along Y from y0 to y1 (y1<y0 means forward)"""
    r1 = r if r1 is None else r1
    tube(mb, [(V((x, y0, z)), r), (V((x, y1, z)), r1)], mat, n=n, rnd=False, w=w, ref=(1, 0, 0))

# ---------------- rig ----------------
RIGS = []
class Rig:
    def __init__(s, name): s.name = name; s.defs = []; s.h = {}; s.par = {}; s.order = []; s.pending = []; RIGS.append(s)
    def bone(s, name, head, tail=None, parent=None):
        head = V(head); tail = V(tail) if tail is not None else head + V((0, 0, 0.1))
        s.defs.append((name, head, tail, parent)); s.h[name] = head; s.par[name] = parent; s.order.append(name)
    def build(s):
        ad = bpy.data.armatures.new(s.name); ob = bpy.data.objects.new(s.name, ad)
        bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode='EDIT')
        for (n, h, t, p) in s.defs:
            eb = ad.edit_bones.new(n); eb.head = h * SK[0]; eb.tail = t * SK[0]; eb.roll = 0
            if p: eb.parent = ad.edit_bones[p]
        bpy.ops.object.mode_set(mode='OBJECT')
        s.ob = ob; s.R = {}; s.Rrot = {}; s.len = {}
        for b in ad.bones:
            s.R[b.name] = b.matrix_local.copy(); s.Rrot[b.name] = b.matrix_local.to_3x3().to_4x4(); s.len[b.name] = b.length
        ob.animation_data_create(); s.clips = {}
        return ob
    def world(s, pose):
        """returns per-bone armature-space 4x4 (scaled positions) + local basis matrices"""
        pos = pose.get('@pos', {}); Dm = {}; H = {}; P = {}; B = {}
        for b in s.order:
            par = s.par[b]
            D = pose.get(b)
            if D is None: D = Dm[par] if par else I3
            Dm[b] = D
            if b in pos: h = V(pos[b])
            elif par: h = H[par] + Dm[par] @ (s.h[b] - s.h[par])
            else: h = s.h[b]
            H[b] = h
            Pb = Matrix.Translation(h * SK[0]) @ D.to_4x4() @ s.Rrot[b]; P[b] = Pb
            if par: B[b] = (s.R[par].inverted() @ s.R[b]).inverted() @ (P[par].inverted() @ Pb)
            else: B[b] = s.R[b].inverted() @ Pb
        return P, B, H, Dm
    def bake(s, name, frames):
        s.pending.append((name, frames))
    def commit(s):
        """create actions; location/scale channels are keyed in every clip for any bone that uses them in any clip"""
        locb = set(b for b in s.order if not s.par[b]); sclb = set()
        for name, frames in s.pending:
            for f in frames: locb |= set(f.get('@pos', {}).keys()); sclb |= set(f.get('@scl', {}).keys())
        for name, frames in s.pending: s._bake(name, frames, locb, sclb)
        s.pending = []
    def _bake(s, name, frames, locb, sclb):
        act = bpy.data.actions.new(name); n = len(frames)
        rot = {b: [] for b in s.order}; loc = {}; scl = {}
        for f in frames:
            P, B, H, Dm = s.world(f)
            for b in s.order:
                q = B[b].to_quaternion()
                if rot[b] and rot[b][-1].dot(q) < 0: q.negate()
                rot[b].append(q)
                if b in locb: loc.setdefault(b, []).append(B[b].to_translation())
                if b in sclb: scl.setdefault(b, []).append(V(f.get('@scl', {}).get(b, (1, 1, 1))))
        def fc(path, idx, vals, grp):
            c = act.fcurves.new(path, index=idx, action_group=grp); c.keyframe_points.add(n)
            co = []
            for i, v in enumerate(vals): co += [float(i), v]
            c.keyframe_points.foreach_set('co', co)
            for k in c.keyframe_points: k.interpolation = 'LINEAR'
            c.update()
        for b in s.order:
            base = 'pose.bones["%s"].' % b
            for i in range(4): fc(base + 'rotation_quaternion', i, [q[i] for q in rot[b]], b)
            if b in loc:
                for i in range(3): fc(base + 'location', i, [v[i] for v in loc[b]], b)
            if b in scl:
                for i in range(3): fc(base + 'scale', i, [v[i] for v in scl[b]], b)
        act.use_fake_user = True
        tr = s.ob.animation_data.nla_tracks.new(); tr.name = name
        st = tr.strips.new(name, 0, act); st.name = name
        s.clips[name] = (act, (n - 1) / FPS)
        return act
    def attach(s, ob, bone, world):
        """parent object to a bone keeping the given rest world matrix (unscaled translation is scaled here)"""
        ob.parent = s.ob; ob.parent_type = 'BONE'; ob.parent_bone = bone
        bm = s.R[bone] @ Matrix.Translation((0, s.len[bone], 0))
        ob.matrix_parent_inverse = Matrix.Identity(4)
        ob.matrix_basis = bm.inverted() @ world
    def empty(s, name, bone, loc):
        e = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(e)
        e.empty_display_size = 0.05
        s.attach(e, bone, Matrix.Translation(V(loc) * SK[0])); return e
    def skin(s, ob):
        ob.parent = s.ob; md = ob.modifiers.new('Armature', 'ARMATURE'); md.object = s.ob

def clip(rig, name, dur, fn):
    """fn(t01, tsec) -> pose dict. Samples at FPS, inclusive of both ends."""
    n = max(2, int(round(dur * FPS)) + 1)
    rig.bake(name, [fn(i / (n - 1), i / FPS) for i in range(n)])

def ik2(s, t, l1, l2, pole):
    v = t - s; d = v.length
    n = v / d if d > 1e-6 else V((0, 0, -1))
    d = min(d, (l1 + l2) * 0.998); d = max(d, abs(l1 - l2) + 1e-3)
    a = (l1 * l1 - l2 * l2 + d * d) / (2 * d); h = sqrt(max(0.0, l1 * l1 - a * a))
    perp = pole - n * pole.dot(n)
    if perp.length < 1e-5: perp = V((0, 1, 0)) - n * n.y
    perp.normalize()
    j = s + n * a + perp * h
    return j, s + n * d, perp
def limbD(d, f):
    """rotation taking rest limb frame (along -Z, front -Y) to (along d, front f)"""
    d = d.normalized(); f = (f - d * f.dot(d))
    if f.length < 1e-5: f = V((0, -1, 0)) - d * (-d.y)
    f.normalize(); x = f.cross(d)
    m = Matrix((x, -f, -d)).transposed(); return m
def slerpM(a, b, t):
    if t <= 0: return a
    if t >= 1: return b
    return a.to_quaternion().slerp(b.to_quaternion(), t).to_matrix()

# ---------------- export + inspect ----------------
def export_glb(path):
    for o in bpy.data.objects: o.select_set(False)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_animation_mode='NLA_TRACKS', export_frame_step=2,
        export_texcoords=False, export_normals=True, export_colors=True, export_yup=True, export_skins=True, export_apply=False,
        export_optimize_animation_size=True, export_force_sampling=True, export_cameras=False, export_lights=False,
        export_morph=False, export_extras=False, export_optimize_animation_keep_anim_armature=False, export_anim_slide_to_zero=True, export_bake_animation=False)
