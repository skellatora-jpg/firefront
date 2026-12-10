# IRONVEIL v2 environment model generator (props, HQs, turrets, building kit).
# blender -b --factory-startup -P tools/gen_env.py -- <outdir> <names|*>
# blender -b --factory-startup -P tools/gen_env.py -- sheet <modeldir> <out.png> <name,name,...> [cell] [cols]
# Blender space: Z up, front = -Y  ->  glTF: Y up, front = +Z.
import bpy, bmesh, sys, os, json, math, random
from mathutils import Vector, Matrix, Euler, noise
from mathutils.bvhtree import BVHTree
from math import sin, cos, pi, radians as rad

# ---------------------------------------------------------------- materials
MSPEC = {  # name: (rgb, metallic, roughness, emission rgb, strength, alpha)
 'concrete': ((.40,.40,.38),0,.92), 'concrete_d': ((.24,.24,.24),0,.9), 'steel': ((.42,.44,.47),1,.42),
 'steel_d': ((.13,.14,.16),.9,.5), 'rust': ((.33,.15,.07),.35,.85), 'rust_d': ((.17,.09,.05),.3,.9),
 'soot': ((.05,.05,.05),.2,.9), 'wood': ((.33,.21,.11),0,.8), 'wood_d': ((.17,.11,.06),0,.85),
 'olive': ((.19,.24,.12),.2,.6), 'navy': ((.10,.15,.25),.3,.55), 'brass': ((.72,.5,.18),1,.35),
 'gold': ((.9,.62,.15),1,.25), 'stone': ((.47,.45,.41),0,.9), 'stone_d': ((.27,.26,.25),0,.92),
 'sand': ((.62,.5,.33),0,.95), 'moss': ((.17,.27,.10),0,.95), 'bone': ((.80,.75,.60),0,.6),
 'bark': ((.19,.13,.09),0,.95), 'bark_l': ((.38,.3,.2),0,.9), 'leaf': ((.13,.30,.07),0,.8),
 'leaf_l': ((.25,.42,.10),0,.8), 'pine': ((.05,.19,.09),0,.85), 'palm': ((.16,.36,.10),0,.7),
 'red': ((.55,.06,.04),.2,.5), 'yellow': ((.75,.55,.05),.2,.5), 'black': ((.02,.02,.02),0,.6),
 'canvas': ((.50,.44,.30),0,.95), 'cloth_r': ((.45,.05,.05),0,.9), 'cloth_p': ((.25,.08,.35),0,.9),
 'obsidian': ((.035,.03,.045),.3,.18), 'ice': ((.66,.84,.95),0,.08,(.2,.5,.8),.25),
 'crystal': ((.25,.55,.95),0,.08,(.15,.5,1.0),2.2), 'crystal_p': ((.7,.25,.9),0,.08,(.7,.2,1.0),2.2),
 'jade': ((.08,.5,.36),0,.15,(.05,.9,.55),1.6), 'elfw': ((.86,.85,.78),0,.28), 'chrome': ((.82,.84,.88),1,.1),
 'slime': ((.22,.65,.12),0,.12,(.2,.9,.1),.6), 'slime_d': ((.07,.22,.07),0,.3), 'tox': ((.5,1,.1),0,.3,(.5,1,.1),3),
 'flesh': ((.34,.12,.36),0,.4), 'flesh_d': ((.09,.035,.12),.1,.35), 'aglow': ((.2,1,.9),0,.3,(.1,1,.85),3.5),
 'fire': ((1,.5,.1),0,.5,(1,.42,.06),5), 'lava': ((1,.2,.02),0,.6,(1,.16,.02),4), 'hell': ((.9,.05,.05),0,.4,(1,.04,.02),4),
 'lamp': ((1,.9,.6),0,.4,(1,.85,.5),6), 'ghost': ((.6,.85,1),0,.3,(.45,.8,1),3.5), 'glass': ((.03,.05,.07),.5,.1),
 'mush': ((.55,.2,.5),0,.5), 'mush_g': ((.3,1,.8),0,.4,(.2,1,.75),3), 'goblin_g': ((.3,.42,.12),.3,.6),
 'marble': ((.72,.72,.74),0,.35), 'iron': ((.07,.07,.08),.9,.55), 'jungle': ((.36,.34,.26),0,.9),
 'chute': ((.75,.72,.6),0,.9), 'rope': ((.4,.33,.2),0,.9),
}
EMISSIVE = {k for k, v in MSPEC.items() if len(v) > 3}
def mat(name):
    m = bpy.data.materials.get(name)
    if m: return m
    s = MSPEC[name]; m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*s[0], 1); b.inputs['Metallic'].default_value = s[1]; b.inputs['Roughness'].default_value = s[2]
    if len(s) > 3:
        b.inputs['Emission Color'].default_value = (*s[3], 1); b.inputs['Emission Strength'].default_value = min(s[4], 2.6)
    return m

# ---------------------------------------------------------------- groups
class Grp:
    def __init__(s, name, pivot=(0,0,0), parent=None):
        s.name = name; s.bm = bmesh.new(); s.mats = []; s.pivot = Vector(pivot); s.parent = parent; s.empties = []
    def mi(s, m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
GR = {}; CUR = None; RNG = random.Random(1)
def begin(seed=1):
    global GR, CUR, RNG
    GR = {'root': Grp('root')}; CUR = GR['root']; RNG = random.Random(seed)
def group(name, pivot=(0,0,0), parent='root'):
    global CUR
    if name not in GR: GR[name] = Grp(name, pivot, parent)
    CUR = GR[name]
def empty(name, at): CUR.empties.append((name, Vector(at)))
def rr(a, b): return RNG.uniform(a, b)

def emit(bm, m, at=(0,0,0), rot=(0,0,0), smooth=False):
    bm.transform(Matrix.Translation(Vector(at)) @ Euler(rot).to_matrix().to_4x4())
    mi = CUR.mi(m)
    for f in bm.faces: f.material_index = mi; f.smooth = smooth
    tmp = bpy.data.meshes.new('t'); bm.to_mesh(tmp); bm.free(); CUR.bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)

# ---------------------------------------------------------------- primitives (all base-at-origin, then at/rot)
def box(w, d, h, at=(0,0,0), rot=(0,0,0), m='concrete', bev=0.03, taper=1.0, tx=None, ty=None, smooth=False, shear=(0,0)):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    tx = taper if tx is None else tx; ty = taper if ty is None else ty
    for v in bm.verts:
        top = v.co.z > 0
        v.co.x *= w * (tx if top else 1); v.co.y *= d * (ty if top else 1); v.co.z = (v.co.z + .5) * h
        if top: v.co.x += shear[0]; v.co.y += shear[1]
    bev = min(bev, .45 * min(w * min(tx, 1), d * min(ty, 1), h))
    if bev > 0.002: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, offset_type='OFFSET', segments=1, profile=.5, affect='EDGES')
    emit(bm, m, at, rot, smooth)

def cyl(r, h, at=(0,0,0), rot=(0,0,0), m='steel', n=12, r2=None, bev=0.02, flute=0.0, smooth=True):
    bm = bmesh.new(); r2 = r if r2 is None else r2
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=max(r2, .002), depth=h)
    for v in bm.verts: v.co.z += h / 2
    if flute:
        for v in bm.verts:
            a = math.atan2(v.co.y, v.co.x); k = round(a / (2 * pi / n))
            if k % 2: v.co.x *= 1 - flute; v.co.y *= 1 - flute
    bev = min(bev, .4 * min(r, max(r2, .002), h))
    if bev > 0.004:
        ed = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5]
        bmesh.ops.bevel(bm, geom=ed, offset=bev, offset_type='OFFSET', segments=1, profile=.5, affect='EDGES')
    bm.normal_update(); caps = [f for f in bm.faces if abs(f.normal.z) > .99]
    Mx = Matrix.Translation(Vector(at)) @ Euler(rot).to_matrix().to_4x4(); bm.transform(Mx); mi = CUR.mi(m)
    for f in bm.faces: f.material_index = mi; f.smooth = smooth
    for f in caps: f.smooth = False
    tmp = bpy.data.meshes.new('t'); bm.to_mesh(tmp); bm.free(); CUR.bm.from_mesh(tmp); bpy.data.meshes.remove(tmp)

def ball(r, at=(0,0,0), m='stone', sub=2, sc=(1,1,1), nz=0.0, freq=1.5, seed=0, rot=(0,0,0), half=False, smooth=True):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    if half:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0,0,0), plane_no=(0,0,-1), clear_outer=True)
        ed = [e for e in bm.edges if e.is_boundary]
        if ed: bmesh.ops.contextual_create(bm, geom=ed)
    for v in bm.verts:
        d = 1.0
        if nz: d += nz * noise.noise(v.co * freq + Vector((seed * 7.3, seed * 1.7, seed * 3.1)))
        v.co = Vector((v.co.x * sc[0] * r * d, v.co.y * sc[1] * r * d, v.co.z * sc[2] * r * d))
    emit(bm, m, at, rot, smooth)

def rock(sx, sy, sz, at=(0,0,0), m='stone', seed=0, sub=3, cuts=6, rot=(0,0,0), nz=.28):
    rg = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    off = Vector((seed * 3.7, seed * 9.1, seed * 5.3))
    for v in bm.verts:
        v.co *= 1 + nz * noise.noise(v.co * 1.1 + off) + nz * .35 * noise.noise(v.co * 3.2 + off)
    for i in range(cuts):   # chiselled planes
        n = Vector((rg.uniform(-1,1), rg.uniform(-1,1), rg.uniform(-.3,1))).normalized(); d = rg.uniform(.62, .9)
        for v in bm.verts:
            k = v.co.dot(n) - d
            if k > 0: v.co -= n * k * .92
    for v in bm.verts:
        v.co = Vector((v.co.x * sx / 2, v.co.y * sy / 2, max(v.co.z, -.35) * sz / 1.35 + .35 * sz / 1.35))
    emit(bm, m, at, rot, True)

def bag(w, d, h, at=(0,0,0), rot=(0,0,0), m='canvas', seed=0):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1.0)
    for v in bm.verts:
        c = v.co
        f = lambda t, p: math.copysign(abs(t) ** p, t)
        s = 1 + .06 * noise.noise(c * 2.5 + Vector((seed, seed * 2, 0)))
        v.co = Vector((f(c.x, .55) * w / 2 * s, f(c.y, .6) * d / 2 * s, (f(c.z, .75) + 1) * h / 2))
    emit(bm, m, at, rot, True)

def tube(pts, r, m='steel', radii=None, n=8, sub=4, flat=1.0, cap=True, smooth=True, twist=0.0):
    P = [Vector(p) for p in pts]; radii = radii or [1] * len(P); S = []; Rr = []
    for i in range(len(P) - 1):
        p0 = P[max(i - 1, 0)]; p1 = P[i]; p2 = P[i + 1]; p3 = P[min(i + 2, len(P) - 1)]
        for k in range(sub):
            t = k / sub
            S.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
            Rr.append(radii[i] + (radii[i + 1] - radii[i]) * t)
    S.append(P[-1]); Rr.append(radii[-1])
    bm = bmesh.new(); rings = []; nrm = None
    for i, p in enumerate(S):
        tg = (S[min(i + 1, len(S) - 1)] - S[max(i - 1, 0)]).normalized()
        if nrm is None:
            a = Vector((0,0,1)) if abs(tg.z) < .9 else Vector((1,0,0)); nrm = tg.cross(a).normalized()
        else:
            nrm = (nrm - tg * nrm.dot(tg)).normalized()
        bn = tg.cross(nrm); ring = []
        for k in range(n):
            a = 2 * pi * k / n + twist * i
            ring.append(bm.verts.new(p + (nrm * cos(a) + bn * sin(a) * flat) * r * max(Rr[i], .01)))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(n):
            a = rings[i]; b = rings[i + 1]
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if cap:
        bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    emit(bm, m, smooth=smooth)

def ring(R, r, at=(0,0,0), rot=(0,0,0), m='steel', n=6, seg=20, a0=0, a1=2 * pi, flat=1.0):
    Mx = Matrix.Translation(Vector(at)) @ Euler(rot).to_matrix().to_4x4()
    full = abs(a1 - a0 - 2 * pi) < 1e-4; k = seg + (0 if full else 1)
    pts = [Mx @ Vector((R * cos(a0 + (a1 - a0) * i / seg), R * sin(a0 + (a1 - a0) * i / seg), 0)) for i in range(k)]
    if full: pts += pts[:1]
    tube(pts, r, m, n=n, sub=1, flat=flat, cap=not full)

def poly(pts, depth, at=(0,0,0), rot=(0,0,0), m='stone', bev=0.02, smooth=False):
    # pts: (x,z) outline in the XZ plane, extruded along Y, centred on Y
    bm = bmesh.new(); vs = [bm.verts.new((x, -depth / 2, z)) for x, z in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [g for g in r['geom'] if isinstance(g, bmesh.types.BMVert)]: v.co.y += depth
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if bev > 0.002:
        ed = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-5]
        try: bmesh.ops.bevel(bm, geom=ed, offset=min(bev, depth * .4), offset_type='OFFSET', segments=1, profile=.5, affect='EDGES')
        except Exception: pass
    emit(bm, m, at, rot, smooth)

def ribbon(pts, widths, m='leaf', fold=0.3, up=(0,0,1), sub=3, smooth=True, droop=0.0):
    P = [Vector(p) for p in pts]; S = []; W = []
    for i in range(len(P) - 1):
        p0 = P[max(i - 1, 0)]; p1 = P[i]; p2 = P[i + 1]; p3 = P[min(i + 2, len(P) - 1)]
        for k in range(sub):
            t = k / sub
            S.append(.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
            W.append(widths[i] + (widths[i + 1] - widths[i]) * t)
    S.append(P[-1]); W.append(widths[-1]); bm = bmesh.new(); rows = []; upv = Vector(up)
    for i, p in enumerate(S):
        tg = (S[min(i + 1, len(S) - 1)] - S[max(i - 1, 0)]).normalized(); side = tg.cross(upv)
        side = side.normalized() if side.length > 1e-4 else Vector((1,0,0)); nr = side.cross(tg)
        w = W[i] / 2
        rows.append([bm.verts.new(p - side * w + nr * fold * w - upv * droop * w), bm.verts.new(p), bm.verts.new(p + side * w + nr * fold * w - upv * droop * w)])
    for i in range(len(rows) - 1):
        for k in range(2): bm.faces.new((rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i + 1][k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    emit(bm, m, smooth=smooth)

def slab(w, d, h, at=(0,0,0), rot=(0,0,0), m='flesh', nx=6, ny=2, nz=.05, freq=2.0, seed=0, bulge=0.0, smooth=True):
    # subdivided box with noise displacement (organic walls / membranes)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=max(nx, ny), use_grid_fill=True)
    off = Vector((seed * 2.3, seed * 4.1, seed))
    for v in bm.verts:
        p = Vector((v.co.x * w, v.co.y * d, (v.co.z + .5) * h)); n = v.co.normalized()
        edge = min(1, (.5 - abs(v.co.x)) * 6) * min(1, (.5 - abs(v.co.z)) * 6)   # keep tiling edges flat
        dsp = nz * noise.noise(p * freq + off) + bulge * edge
        if abs(v.co.y) > .49: p.y += math.copysign(dsp * edge if nz else 0, v.co.y) + math.copysign(bulge * edge, v.co.y) * 0
        v.co = p
    emit(bm, m, at, rot, smooth)

def cone(r, h, at=(0,0,0), rot=(0,0,0), m='pine', n=14, rings=3, nz=.2, seed=0, droop=.15, r2=.03, smooth=True):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r2, depth=h)
    side = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 1e-5]
    if rings: bmesh.ops.subdivide_edges(bm, edges=side, cuts=rings)
    for v in bm.verts:
        v.co.z += h / 2; t = 1 - v.co.z / h; a = math.atan2(v.co.y, v.co.x)
        k = 1 + nz * noise.noise(Vector((cos(a) * 2, sin(a) * 2, v.co.z * 2 + seed * 5))) + nz * .8 * sin(a * n / 2 + seed) * t
        v.co.x *= k; v.co.y *= k; v.co.z -= droop * r * t * t * (1 + .5 * sin(a * 3 + seed))
    emit(bm, m, at, rot, smooth)

def flame(at, h, r, m='fire', seed=0):
    rg = random.Random(seed + 77); at = Vector(at)
    for i in range(4):
        a = i * 1.6 + seed; k = 1 if i == 0 else rg.uniform(.45, .75); d = 0 if i == 0 else r * .45
        b = at + Vector((cos(a) * d, sin(a) * d, 0))
        tube([b, b + Vector((cos(a + 1) * r * .25, sin(a + 1) * r * .25, h * k * .35)), b + Vector((cos(a + 2.5) * r * .2, sin(a + 2.5) * r * .2, h * k * .7)), b + Vector((cos(a) * r * .1, sin(a) * r * .1, h * k))],
             r * (.62 if i == 0 else .4), m, radii=[.8, 1, .6, .03], n=7, sub=4, flat=.7, twist=.25)

def bolts(pts, r=.025, m='steel_d', axis='y'):
    rot = {'y': (pi / 2, 0, 0), 'z': (0, 0, 0), 'x': (0, pi / 2, 0)}[axis]
    for p in pts: cyl(r, r * 1.2, p, rot, m, n=6, bev=0)

def ibeam(L, s, at, rot, m='rust'):
    box(s, L, s * .14, at, rot, m, bev=.008)
    Mx = Matrix.Translation(Vector(at)) @ Euler(rot).to_matrix().to_4x4()
    box(s, L, s * .14, Mx @ Vector((0, 0, s * .86)), rot, m, bev=.008)
    box(s * .14, L, s * .8, Mx @ Vector((0, 0, s * .1)), rot, m, bev=.005)

def P(at, rot, v):   # local point -> world for a part placed at/rot
    return (Matrix.Translation(Vector(at)) @ Euler(rot).to_matrix().to_4x4()) @ Vector(v)

# ---------------------------------------------------------------- finalise / export
def bake_colors(g):
    bm = g.bm
    if not bm.faces: return
    bm.normal_update(); bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm, epsilon=0.0); cl = bm.loops.layers.color.new('Col')
    emi = [m in EMISSIVE for m in g.mats]
    for f in bm.faces:
        n = f.normal; a = Vector((0,0,1)) if abs(n.z) < .9 else Vector((1,0,0)); t1 = n.cross(a).normalized(); t2 = n.cross(t1)
        dirs = [n, (n + t1).normalized(), (n - t1).normalized(), (n + t2).normalized(), (n - t2).normalized()]
        for l in f.loops:
            if emi[f.material_index]: l[cl] = (1, 1, 1, 1); continue
            co = l.vert.co; o = co + n * .015 + (f.calc_center_median() - co) * .06; occ = 0.0
            for d in dirs:
                h = tree.ray_cast(o, d, 1.2)
                if h[0] is not None: occ += (1 - h[3] / 1.2) ** 1.5
            c = 1 - .62 * occ / 5
            c *= .80 + .20 * min(1, max(0, co.z / .5))                        # ground grime
            c *= .86 + .14 * (.5 + .5 * noise.noise(co * 1.7)) ; c *= .93 + .07 * noise.noise(co * 7.0)
            if n.z < -.3: c *= .8
            c = max(.2, min(1, c)); l[cl] = (c, c, c, 1)

def tris_of(bm): return sum(len(f.verts) - 2 for f in bm.faces)

def finish(name, budget):
    objs = {}; total = 0; mn = Vector((1e9,) * 3); mx = Vector((-1e9,) * 3)
    for key, g in GR.items():
        for v in g.bm.verts:
            for i in range(3): mn[i] = min(mn[i], v.co[i]); mx[i] = max(mx[i], v.co[i])
        bake_colors(g); total += tris_of(g.bm)
    ratio = min(1.0, budget / max(total, 1))
    for key, g in GR.items():
        if g.pivot.length: bmesh.ops.translate(g.bm, verts=g.bm.verts[:], vec=-g.pivot)
        me = bpy.data.meshes.new(name if key == 'root' else key); g.bm.to_mesh(me); g.bm.free()
        for m in g.mats: me.materials.append(mat(m))
        me.use_auto_smooth = True; me.auto_smooth_angle = rad(72)
        if me.color_attributes: me.color_attributes.active_color = me.color_attributes[0]; me.color_attributes.render_color_index = 0
        ob = bpy.data.objects.new(name if key == 'root' else key, me); bpy.context.scene.collection.objects.link(ob)
        ob.location = g.pivot; objs[key] = ob
        if ratio < 1 and len(me.polygons):
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = ratio * .97
    if ratio < 1:
        dg = bpy.context.evaluated_depsgraph_get()
        for key, ob in objs.items():
            if ob.modifiers:
                nm = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); nm.use_auto_smooth = True; nm.auto_smooth_angle = rad(72)
                ob.modifiers.clear(); ob.data = nm
        total = sum(sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in objs.values())
    for key, g in GR.items():
        ob = objs[key]
        if g.parent and key != 'root':
            ob.parent = objs[g.parent]; ob.location = g.pivot - GR[g.parent].pivot
        for en, ep in g.empties:
            e = bpy.data.objects.new(en, None); e.empty_display_size = .1; bpy.context.scene.collection.objects.link(e)
            e.parent = ob; e.location = ep - g.pivot
    return total, mn, mx

def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

def slab(w, d, h, at=(0,0,0), rot=(0,0,0), m='flesh', cuts=5, nz=.05, freq=2.0, seed=0, smooth=True, alld=False):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    off = Vector((seed * 2.3, seed * 4.1, seed))
    for v in bm.verts:
        c = v.co.copy(); p = Vector((c.x * w, c.y * d, (c.z + .5) * h))
        edge = 1 if alld else min(1, (.5 - abs(c.x)) * 5) * min(1, (.5 - abs(c.z)) * 5)
        k = nz * noise.noise(p * freq + off) * edge
        if alld: p += c.normalized() * k
        elif abs(c.y) > .49: p.y += math.copysign(1, c.y) * (k + nz * .6 * edge)
        v.co = p
    emit(bm, m, at, rot, smooth)

# ================================================================ PROPS
def drum(body, band=None, at=(0,0,0), rot=(0,0,0)):
    cyl(.29, .88, P(at, rot, (0,0,0)), rot, body, n=16, bev=.025)
    for z in (.02, .30, .58, .84): cyl(.305, .035, P(at, rot, (0,0,z)), rot, body, n=16, bev=.012)
    if band: cyl(.296, .16, P(at, rot, (0,0,.37)), rot, band, n=16, bev=0)
    cyl(.05, .03, P(at, rot, (.15,0,.875)), rot, 'steel_d', n=8, bev=.008); cyl(.03, .025, P(at, rot, (-.12,.1,.875)), rot, 'steel_d', n=6, bev=0)

def p_crate(v):
    if v == 0:
        box(.9, .9, .8, (0,0,.04), m='wood', bev=.015)
        for sx in (-1, 1):
            for sy in (-1, 1): box(.09, .09, .86, (sx * .43, sy * .43, 0), m='wood_d', bev=.012)
        for z in (.02, .76):
            for s in (-1, 1):
                box(.96, .08, .08, (0, s * .44, z), m='wood_d', bev=.012); box(.08, .96, .08, (s * .44, 0, z), m='wood_d', bev=.012)
        for s in (-1, 1):
            box(1.02, .035, .09, (0, s * .465, .37), (0, rad(40), 0), 'wood_d', bev=.008)
            box(.035, 1.02, .09, (s * .465, 0, .37), (rad(40), 0, 0), 'wood_d', bev=.008)
        for i in range(4): box(.2, .92, .025, (-.33 + i * .22, 0, .84), m='wood', bev=.008)
        for sx in (-1, 1):
            for sy in (-1, 1): box(.14, .14, .03, (sx * .42, sy * .42, .845), m='steel_d', bev=.008)
        box(.3, .01, .2, (0, -.456, .45), m='canvas', bev=0)
    else:
        box(1.1, .6, .5, (0,0,.03), m='olive', bev=.03); box(1.14, .64, .12, (0,0,.5), m='olive', bev=.03)
        for x in (-.4, 0, .4): box(.05, .66, .56, (x, 0, .02), m='steel_d', bev=.01)
        for s in (-1, 1):
            tube([(s * .57, -.12, .3), (s * .65, -.12, .34), (s * .65, .12, .34), (s * .57, .12, .3)], .015, 'steel', n=6)
            box(.08, .03, .1, (s * .25, -.325, .44), m='brass', bev=.01)
        box(.3, .012, .12, (0, -.305, .2), m='yellow', bev=0)
        box(.5, .32, .3, (.2, .05, .62), (0, 0, rad(18)), 'olive', bev=.02); box(.52, .34, .06, P((.2,.05,.62), (0,0,rad(18)), (0,0,.3)), (0, 0, rad(18)), 'steel_d', bev=.015)

def p_barrel(v):
    drum('navy' if v == 0 else 'olive', 'steel_d')
    if v: drum('rust', None, (.52, .25, .3), (rad(90), 0, rad(30)))
def p_xbarrel(v):
    drum('red', 'yellow'); box(.2, .01, .2, (0, -.298, .36), (0, rad(45), 0), 'black', bev=0)
    tube([(.15, 0, .9), (.2, .05, 1.0), (.3, .1, .96)], .018, 'steel_d', n=6)
def p_toxbarrel(v):
    drum('yellow', 'black'); ball(.2, (.02, 0, .86), 'tox', sub=2, sc=(1.2, 1.2, .45), nz=.25, seed=3)
    tube([(.2, -.16, .86), (.3, -.24, .6), (.31, -.25, .2), (.34, -.28, .02)], .04, 'tox', radii=[1, .8, .6, 1.2], n=7)
    ball(.3, (.42, -.36, -.03), 'tox', sub=2, sc=(1.3, 1, .14), nz=.3, seed=5)
    ball(.06, (-.1, .12, .93), 'tox', sub=1); ball(.04, (.12, .1, .95), 'tox', sub=1)

def p_wreck(v):
    m, d = 'rust', 'soot'
    box(2.2, 4.4, .75, (0, 0, .45), (rad(3), rad(-5), 0), m, bev=.06, tx=.85, ty=.8)
    box(2.0, 1.4, .3, (0, -1.9, .65), (rad(28), rad(-5), 0), d, bev=.04)
    for s in (-1, 1):
        box(.48, 4.5, .62, (s * 1.22, 0, .05), (0, rad(-5) if s < 0 else rad(-3), rad(s * 1.5)), d, bev=.08)
        for i in range(6):
            y = -1.8 + i * .72
            if s > 0 and i in (1, 4): continue
            cyl(.3, .16, (s * 1.47, y, .33 + (.04 if s < 0 else -.03)), (0, rad(90), 0), 'steel_d' if i % 2 else m, n=10, bev=.03)
        box(.56, 4.3, .06, (s * 1.22, 0, .7), (0, rad(-5) if s < 0 else rad(-3), 0), m, bev=.02)
        for i in range(5): box(.5, .1, .05, (s * 1.22, -2.0 + i * 1.0, .0), m='steel_d', bev=0)
    cyl(.3, .16, (2.1, -.8, .08), (rad(80), 0, rad(20)), m, n=10, bev=.03)
    # turret blown askew
    tr = (rad(-9), rad(11), rad(38)); ta = (.15, .35, 1.12)
    box(1.7, 2.0, .62, ta, tr, m, bev=.09, tx=.75, ty=.7); box(.9, .5, .4, P(ta, tr, (0, -1.05, .1)), tr, d, bev=.06)
    cyl(.28, .1, P(ta, tr, (.35, .3, .6)), tr, d, n=10); box(.5, .5, .04, P(ta, tr, (.6, .55, .78)), (rad(-70), rad(11), rad(38)), m, bev=.012)
    a = P(ta, tr, (0, -1.2, .32)); b = P(ta, tr, (0, -2.4, .34)); c = P(ta, tr, (.12, -3.2, .12)); e = P(ta, tr, (.3, -3.6, -.25))
    tube([a, b, c, e], .1, 'steel_d', radii=[1.2, 1, .95, 1.05], n=10)
    box(1.2, .9, .05, (-.3, 1.5, .98), (rad(18), rad(-12), rad(8)), d, bev=.012)   # buckled engine deck
    for i in range(4): box(.9, .05, .07, (-.3, 1.2 + i * .2, 1.0 + i * .06), (rad(18), rad(-12), rad(8)), 'steel_d', bev=.01)
    for i in range(5): rock(rr(.25, .5), rr(.2, .4), rr(.12, .25), (rr(-1.9, 1.9), rr(-2.6, 2.6), 0), d if i % 2 else m, seed=i + 20 * v, sub=2)
    tube([(.9, 1.9, .9), (1.2, 2.2, 1.3), (1.1, 2.5, .9), (1.4, 2.7, .3)], .03, 'steel_d', n=5)

def branch(p, dr, L, r, depth, m, rg):
    pts = [p]; d = dr.normalized(); q = Vector(p)
    for i in range(3):
        d = (d + Vector((rg.uniform(-.35, .35), rg.uniform(-.35, .35), rg.uniform(-.1, .3)))).normalized(); q = q + d * L / 3; pts.append(q.copy())
    tube(pts, r, m, radii=[1, .8, .6, .32], n=7 if depth < 2 else 5, sub=3)
    if depth < 2:
        for k in range(3):
            i = rg.choice((1, 2, 3)); nd = (d + Vector((rg.uniform(-1, 1), rg.uniform(-1, 1), rg.uniform(.0, .8)))).normalized()
            branch(pts[i], nd, L * rg.uniform(.5, .72), r * (.6, .6, .45, .32)[i] * 1.05, depth + 1, m, rg)
    return pts

def p_deadtree(v):
    rg = random.Random(11 + v * 5); lean = Vector((rg.uniform(-.2, .2), rg.uniform(-.2, .2), 1))
    tube([(0,0,-.1), (.02, 0, .5), lean * 1.3, lean * 2.2 + Vector((.1, 0, 0))], .2, 'bark', radii=[1.6, 1.05, .85, .6], n=10)
    for i in range(5):
        a = i * 1.26 + v; tube([(cos(a) * .18, sin(a) * .18, .25), (cos(a) * .42, sin(a) * .42, .05), (cos(a) * .75, sin(a) * .75, -.06)], .09, 'bark', radii=[1, .7, .3], n=6)
    top = lean * 2.2 + Vector((.1, 0, 0))
    for k in range(4):
        a = k * 1.7 + v * .8; branch(top if k < 2 else lean * (1.2 + k * .2), Vector((cos(a), sin(a), .7 if k < 2 else .35)), rg.uniform(1.5, 2.3) * (1 if k < 2 else .8), .12 if k < 2 else .09, 1, 'bark', rg)
    tube([lean * .9, lean * .95 + Vector((.3, -.2, .1))], .06, 'bark', radii=[1, .6], n=6)

def p_pine(v):
    rg = random.Random(3 + v); H = 6.4 if v == 0 else 5.2
    tube([(0,0,-.1), (.03,0,H * .3), (0,.03,H * .65), (0,0,H * .97)], .19, 'bark', radii=[1.5, 1, .6, .12], n=9)
    for i in range(4):
        a = i * 1.6; tube([(cos(a) * .2, sin(a) * .2, .2), (cos(a) * .5, sin(a) * .5, 0)], .08, 'bark', radii=[1, .4], n=5)
    n = 7
    for i in range(n):
        t = i / (n - 1); z = H * (.2 + .68 * t); r = (1.75 - 1.4 * t) * (1 if v == 0 else .85)
        cone(r, H * .26 * (1.1 - .45 * t), (rg.uniform(-.04, .04), rg.uniform(-.04, .04), z), (0, 0, rg.uniform(0, 3)), 'pine', n=16, rings=3, nz=.14, seed=i + v * 9, droop=.42)

def p_oak(v):
    rg = random.Random(7 + v * 3)
    tube([(0,0,-.1), (.05,0,.7), (-.05,.05,1.6), (.05,0,2.3)], .32, 'bark', radii=[1.5, 1, .85, .75], n=10)
    for i in range(5):
        a = i * 1.26; tube([(cos(a) * .3, sin(a) * .3, .3), (cos(a) * .65, sin(a) * .65, .04), (cos(a) * 1.05, sin(a) * 1.05, -.08)], .13, 'bark', radii=[1, .7, .3], n=6)
    tips = []
    for k in range(4):
        a = k * 1.57 + .4 + v; d = Vector((cos(a), sin(a), .75))
        pts = [Vector((.05, 0, 2.1)), Vector((.05, 0, 2.1)) + d * .9, Vector((.05, 0, 2.1)) + d * 1.7 + Vector((0, 0, .35))]
        tube(pts, .17, 'bark', radii=[1, .7, .35], n=7); tips.append(pts[2])
    tips.append(Vector((0, 0, 4.4)))
    for i, tp in enumerate(tips):
        ball(rg.uniform(1.1, 1.35), tp + Vector((0, 0, .3)), 'leaf', sub=2, sc=(1.1, 1.1, .82), nz=.17, freq=1.3, seed=i + v * 4)
    for i in range(5):
        a = i * 1.26 + 1; ball(rg.uniform(.75, .95), (cos(a) * 1.55, sin(a) * 1.55, 4.3 + .3 * sin(i * 2)), 'leaf_l', sub=2, sc=(1.1, 1.1, .8), nz=.17, freq=1.5, seed=i + 9)

def p_rock(v):
    s = 30 + v * 11
    rock(2.0, 1.6, 1.25, (0, 0, 0), 'stone', s, rot=(0, 0, v * 1.0)); rock(1.0, .85, .7, (1.0, -.5, 0), 'stone_d', s + 1, sub=2); rock(.6, .5, .4, (-.95, -.6, 0), 'stone', s + 2, sub=2)
    if v: rock(1.2, 1.0, 1.7, (-.4, .5, 0), 'stone', s + 3, rot=(0, 0, .5))
    ball(.5, (.2, .3, .9 if v == 0 else .5), 'moss', sub=2, sc=(1.4, 1.2, .25), nz=.4, seed=s)

def p_statue(v):
    m = 'stone'
    box(1.5, 1.5, .28, m='stone_d', bev=.05); box(1.2, 1.2, .5, (0,0,.28), m=m, bev=.04); box(1.3, 1.3, .1, (0,0,.78), m='stone_d', bev=.03)
    box(.7, .02, .25, (0, -.605, .4), m='brass', bev=.008)
    # robed warrior resting on a sword
    tube([(0, 0, .85), (0, .02, 1.5), (0, .03, 2.1), (0, .02, 2.55)], .4, m, radii=[1.15, .8, .78, .62], n=12, flat=.75)   # robe + torso
    for i in range(6):
        a = i * 1.05; tube([(cos(a) * .2, sin(a) * .15, 1.9), (cos(a) * .38, sin(a) * .28, 1.3), (cos(a) * .47, sin(a) * .34, .88)], .07, m, radii=[.5, 1, 1.2], n=5)   # folds
    ball(.17, (0, -.02, 2.88), m, sub=2, sc=(.95, 1.05, 1.15))
    ball(.2, (0, .02, 2.9), m, sub=2, sc=(1.1, 1.15, 1.1), half=True)                         # helmet
    box(.04, .26, .22, (0, .02, 2.98), m=m, bev=.015)                                     # crest
    cyl(.1, .14, (0, 0, 2.62), m=m, n=8, bev=.01)
    for s in (-1, 1):
        ball(.2, (s * .36, 0, 2.5), m, sub=2, sc=(1.15, 1, .8))                              # pauldron
        if s < 0 and v == 0:
            tube([(s * .38, 0, 2.45), (s * .42, -.08, 2.1)], .085, m, radii=[1, .9], n=7)
            rock(.2, .2, .15, (s * .42, -.08, 2.0), m, 4, sub=1)                             # broken arm stump
        else:
            tube([(s * .38, 0, 2.45), (s * .4, -.16, 2.05), (s * .1, -.36, 1.92)], .085, m, radii=[1, .9, .8], n=7)
    ball(.1, (.06, -.37, 1.92), m, sub=1)
    box(.4, .07, .07, (0, -.38, 1.8), m=m, bev=.015); box(.12, .04, 1.0, (0, -.38, .85), m=m, bev=.015, tx=.9); cyl(.045, .2, (0, -.38, 1.86), m=m, n=6)
    ball(.35, (.3, .2, .88), 'moss', sub=1, sc=(1.2, 1, .2), nz=.4)
    if v: rock(.35, .3, .2, (.5, -.9, 0), m, 8, sub=1); rock(.25, .2, .15, (-.7, -.85, 0), m, 9, sub=1)

def p_lamp(v):
    box(.42, .42, .3, m='concrete', bev=.04, taper=.8); cyl(.11, .5, (0,0,.3), m='iron', n=8, r2=.07)
    cyl(.055, 2.7, (0,0,.8), m='iron', n=8, bev=0)
    for z in (1.3, 2.2, 3.3): cyl(.075, .06, (0,0,z), m='iron', n=8, bev=.012)
    tube([(0, 0, 3.4), (0, -.1, 3.75), (0, -.4, 3.85), (0, -.62, 3.7)], .035, 'iron', n=6)
    tube([(0, 0, 3.0), (0, -.3, 3.3), (0, -.45, 3.72)], .02, 'iron', n=5)
    box(.3, .3, .05, (0, -.62, 3.66), m='iron', bev=.012); box(.2, .2, .26, (0, -.62, 3.4), m='lamp', bev=.02, taper=1.25)
    for sx in (-1, 1):
        for sy in (-1, 1): box(.022, .022, .28, (sx * .12, -.62 + sy * .12, 3.39), m='iron', bev=0)
    box(.2, .2, .04, (0, -.62, 3.36), m='iron', bev=.01)
    box(.3, .02, .2, (0, -.06, 1.6), m='steel_d', bev=.008); tube([(.05, 0, .8), (.09, .03, 1.5), (.06, 0, 2.3), (.07, .02, 3.3)], .012, 'black', n=4)

def p_pillar(v):
    m = 'stone'; H = 3.4 if v == 0 else 2.0
    box(1.0, 1.0, .22, m='stone_d', bev=.04); box(.82, .82, .16, (0,0,.22), m=m, bev=.04); cyl(.36, .1, (0,0,.38), m=m, n=16, bev=.03)
    cyl(.31, H - .5, (0,0,.48), m=m, n=20, r2=.27, flute=.085, bev=0)
    if v == 0:
        cyl(.33, .1, (0,0,H - .02), m=m, n=16, bev=.03); box(.8, .8, .18, (0,0,H + .08), m=m, bev=.05); box(.92, .92, .1, (0,0,H + .26), m='stone_d', bev=.03)
        rock(.5, .4, .3, (.15, .1, H + .34), m, 3, sub=2)
    else:
        rock(.6, .6, .35, (0, 0, H - .12), m, 5, sub=2)
        cyl(.29, 1.3, (1.0, -.3, .3), (rad(90), 0, rad(70)), m, n=20, flute=.085, bev=.02); rock(.4, .35, .25, (.5, -.8, 0), m, 6, sub=1); rock(.3, .3, .2, (-.6, -.6, 0), m, 7, sub=1)
    ball(.3, (-.25, -.3, .2), 'moss', sub=1, sc=(1.3, 1, .25), nz=.4)

def shard(r, h, at, rot, m, n=6):
    cyl(r, h * .72, at, rot, m, n=n, r2=r * .82, bev=0, smooth=False)
    cyl(r * .82, h * .28, P(at, rot, (0, 0, h * .72)), rot, m, n=n, r2=.012, bev=0, smooth=False)

def p_crystal(v):
    rg = random.Random(5 + v * 13); m = 'crystal' if v == 0 else 'crystal_p'
    rock(1.5, 1.3, .45, (0,0,0), 'stone_d', 40 + v, sub=2)
    shard(.24, 2.0 if v == 0 else 1.5, (0, 0, .15), (rad(4), rad(-6), .3), m)
    for i in range(7):
        a = i * .9 + v; d = rg.uniform(.25, .55); shard(rg.uniform(.08, .17), rg.uniform(.6, 1.35), (cos(a) * d, sin(a) * d, .15), (sin(a) * rg.uniform(.3, .7), -cos(a) * rg.uniform(.3, .7), a), m)
    for i in range(4):
        a = i * 1.7 + 1; shard(.05, .3, (cos(a) * .75, sin(a) * .65, .1), (sin(a) * .9, -cos(a) * .9, 0), m, n=5)

def skull(at, rot=(0,0,0), s=1.0, m='bone'):
    ball(.105 * s, P(at, rot, (0, .01 * s, .12 * s)), m, sub=2, sc=(.92, 1.12, .95), rot=rot)
    box(.11 * s, .09 * s, .08 * s, P(at, rot, (0, -.075 * s, .02 * s)), rot, m, bev=.02 * s, tx=.85)
    for sx in (-1, 1): ball(.03 * s, P(at, rot, (sx * .042 * s, -.105 * s, .115 * s)), 'black', sub=1, sc=(1, .6, 1))
    box(.025 * s, .02 * s, .04 * s, P(at, rot, (0, -.12 * s, .06 * s)), rot, 'black', bev=0, tx=.3)

def p_bones(v):
    tube([(-.9, 0, .1), (-.4, .05, .22), (.2, 0, .2), (.8, -.05, .08)], .05, 'bone', n=6)
    for i in range(7):
        x = -.6 + i * .2; h = .5 - abs(i - 3) * .05
        for s in (-1, 1):
            if (i + (s > 0)) % 5 == 4: continue
            tube([(x, 0, .2), (x, s * .3, h), (x + .03, s * .42, h * .55), (x + .05, s * .34, .06)], .028, 'bone', radii=[1.2, 1, .9, .5], n=5, sub=3)
    skull((1.1, -.05, .0), (0, rad(-15), rad(80)), 1.7)
    for (x, y, a) in ((-.3, -.75, .4), (.5, .7, 2.0), (-1.1, .5, 1.2)):
        tube([(x, y, .05), (x + cos(a) * .55, y + sin(a) * .55, .05)], .035, 'bone', radii=[1, 1], n=6)
        for t in (0, .55): ball(.055, (x + cos(a) * t, y + sin(a) * t, .05), 'bone', sub=1, sc=(1.2, 1.2, .9))
    tube([(-.9, 0, .1), (-1.3, -.1, .06), (-1.7, .1, .04)], .035, 'bone', radii=[1, .6, .2], n=5)

def p_tomb(v):
    m = 'stone'
    box(1.3, 2.5, .2, m='stone_d', bev=.04); box(1.05, 2.2, .7, (0,0,.2), m=m, bev=.04, tx=.94, ty=.97)
    for s in (-1, 1):
        for y in (-.7, 0, .7): box(.03, .5, .4, (s * .525, y, .35), m='stone_d', bev=.012)
    lr = (0, rad(4), rad(9))
    box(1.15, 2.3, .14, (.08, .03, .9), lr, 'stone_d', bev=.04); box(.8, 1.95, .1, P((.08,.03,.9), lr, (0,0,.14)), lr, m, bev=.04, tx=.8, ty=.95)
    box(.1, 1.1, .05, P((.08,.03,.9), lr, (0, .1, .24)), lr, 'stone_d', bev=.015); box(.5, .1, .05, P((.08,.03,.9), lr, (0, .35, .24)), lr, 'stone_d', bev=.015)
    skull(P((.08,.03,.9), lr, (0, -.7, .23)), lr, 1.2, m)
    box(.5, .16, .9, (0, 1.4, 0), (rad(-6), 0, 0), m, bev=.04); poly([(-.25, 0), (.25, 0), (.25, .1), (0, .32), (-.25, .1)], .16, (0, 1.4 + .09, .88), (rad(-6), 0, 0), m)
    ball(.3, (-.5, -.9, .15), 'moss', sub=1, sc=(1.2, 1, .3), nz=.4)

def p_obelisk(v):
    m = 'obsidian' if v else 'stone_d'; g = 'crystal_p' if v else 'ghost'
    box(1.5, 1.5, .25, m='stone_d', bev=.05); box(1.15, 1.15, .25, (0,0,.25), m='stone', bev=.05); box(.9, .9, .2, (0,0,.5), m=m, bev=.04)
    box(.72, .72, 3.2, (0,0,.7), m=m, bev=.03, taper=.6); box(.44, .44, .5, (0,0,3.9), m=m, bev=.02, taper=.06)
    for k in range(4):
        r = (0, 0, k * pi / 2)
        for i in range(5):
            z = 1.1 + i * .5; w = .25 - i * .025
            box(w, .02, .07, P((0,0,0), r, (0, -(.36 - (z - .7) / 3.2 * .144) - .0, z)), (rad(-2.6), 0, k * pi / 2), g, bev=0)
            if i % 2 == 0: box(.06, .02, .28, P((0,0,0), r, (0, -(.36 - (z + .1 - .7) / 3.2 * .144), z + .1)), (rad(-2.6), 0, k * pi / 2), g, bev=0)
    box(.2, .2, .2, (0, 0, 4.42), (rad(45), rad(35), 0), g, bev=.02)

def p_pipe(v):
    m = 'rust' if v else 'steel'
    cyl(.45, 3.4, (-1.7, 0, .75), (0, rad(90), 0), m, n=16, bev=.03)
    for x in (-1.7, -.55, .6, 1.66):
        cyl(.54, .1, (x, 0, .75), (0, rad(90), 0), 'steel_d', n=16, bev=.02)
        bolts([(x + .05, cos(a) * .495, .75 + sin(a) * .495) for a in [i * pi / 4 for i in range(8)]], .03, 'steel', 'x')
    for x in (-1.1, 1.1):
        box(.3, 1.2, .14, (x, 0, 0), m='concrete', bev=.03); box(.24, .9, .3, (x, 0, .12), m='concrete', bev=.03, ty=.7)
        ring(.47, .03, (x, 0, .75), (0, rad(90), 0), 'steel_d', n=5, seg=10, a0=0, a1=pi)
    cyl(.12, .45, (0, 0, 1.15), m=m, n=8); ring(.2, .022, (0, 0, 1.66), m='red', n=5, seg=12)
    for a in (0, pi / 2): box(.4, .03, .03, (0, 0, 1.645), (0, 0, a), 'red', bev=0)
    cyl(.03, .12, (0, 0, 1.55), m='steel_d', n=6)
    tube([(.6, -.5, .75), (.6, -.62, .75), (.6, -.7, .5), (.6, -.7, .02)], .07, 'steel_d', n=7)
    ball(.4, (1.72, 0, .74), 'soot', sub=1, sc=(.1, 1, 1))

def cloth(w, h, at, rot, m, tat=.25, nx=8, nz=10, seed=0, wave=.08):
    bm = bmesh.new(); rg = random.Random(seed); V = []
    for j in range(nz + 1):
        row = []
        for i in range(nx + 1):
            x = (i / nx - .5) * w; z = -j / nz * h; y = wave * sin(i * 1.1 + j * .5 + seed) * (j / nz)
            if j == nz: z += rg.uniform(0, tat) * h * (.5 + .5 * (i % 2))
            row.append(bm.verts.new((x, y, z)))
        V.append(row)
    for j in range(nz):
        for i in range(nx): bm.faces.new((V[j][i], V[j][i + 1], V[j + 1][i + 1], V[j + 1][i]))
    emit(bm, m, at, rot, True)

def p_banner(v):
    c = 'cloth_r' if v == 0 else 'cloth_p'
    box(.5, .5, .2, m='stone_d', bev=.04, taper=.8); cyl(.05, 3.6, (0,0,.2), m='wood_d', n=8, bev=0)
    box(1.2, .06, .06, (0, 0, 3.5), m='wood_d', bev=.012); cloth(1.05, 2.3, (0, -.035, 3.48), (0,0,0), c, seed=v + 1)
    for s in (-1, 1): ball(.06, (s * .62, 0, 3.53), 'brass', sub=1)
    box(.26, .06, .26, (0, 0, 3.8), (0, rad(45), 0), 'brass', bev=.02); ball(.07, (0, 0, 4.18), 'brass', sub=1, sc=(1, 1, 1.8))
    box(.45, .012, .45, (0, -.05, 2.3), (0, rad(45), 0), 'gold', bev=0); box(.2, .014, .2, (0, -.055, 2.48), (0, rad(45), 0), c, bev=0)
    for z in (1.0, 2.0): cyl(.062, .05, (0, 0, z), m='brass', n=8, bev=.01)

def p_vent(v):
    box(1.3, 1.3, .2, m='concrete', bev=.04); box(1.05, 1.05, .6, (0,0,.2), m='steel_d', bev=.04)
    for k in range(4):
        r = (0, 0, k * pi / 2)
        box(.8, .03, .4, P((0,0,0), r, (0, -.52, .3)), r, 'fire' if v else 'lamp', bev=0)
        for i in range(5): box(.84, .08, .03, P((0,0,0), r, (0, -.55, .32 + i * .08)), (rad(35), 0, k * pi / 2), 'steel', bev=.006)
        bolts([P((0,0,0), r, (sx * .46, -.53, z)) for sx in (-1, 1) for z in (.27, .73)], .025)
    cyl(.4, .25, (0,0,.8), m='steel', n=14, bev=.03); cyl(.47, .06, (0,0,1.02), m='steel_d', n=14, bev=.015)
    cyl(.34, .03, (0,0,1.07), m='black', n=14, bev=0)
    for a in (0, pi / 3, 2 * pi / 3): box(.7, .04, .03, (0, 0, 1.08), (0, 0, a), 'steel_d', bev=0)
    tube([(.52, .3, .5), (.75, .3, .5), (.8, .3, .3), (.8, .3, 0)], .07, 'rust', n=7); cyl(.09, .04, (.66, .3, .5), (0, rad(90), 0), 'steel_d', n=7, bev=.01)

def p_icespike(v):
    rg = random.Random(2 + v * 7)
    ball(.9, (0, 0, -.05), 'ice', sub=2, sc=(1.1, 1, .22), nz=.3, seed=v)
    for i in range(8):
        a = i * .8 + v; d = 0 if i == 0 else rg.uniform(.3, .65); h = (2.4 if v == 0 else 1.7) if i == 0 else rg.uniform(.6, 1.5)
        rot = (sin(a) * rg.uniform(.15, .5) * (i > 0), -cos(a) * rg.uniform(.15, .5) * (i > 0), a)
        cyl(.26 if i == 0 else rg.uniform(.1, .18), h * .55, (cos(a) * d, sin(a) * d, 0), rot, 'ice', n=7, r2=(.26 if i == 0 else .13) * .62, bev=0, smooth=False)
        cyl((.26 if i == 0 else .13) * .62, h * .45, P((cos(a) * d, sin(a) * d, 0), rot, (0, 0, h * .55)), (rot[0] + .06, rot[1], rot[2]), 'ice', n=7, r2=.01, bev=0, smooth=False)

def p_mushroom(v):
    rg = random.Random(v + 1)
    for i, (x, y, h, r) in enumerate(((0, 0, 1.7, .95), (.8, -.4, .9, .5), (-.6, -.6, .6, .36), (-.5, .7, 1.1, .55))[:4 if v == 0 else 3]):
        bx = rg.uniform(-.15, .15); tube([(x, y, -.05), (x + bx, y, h * .5), (x + bx * 1.5, y, h)], r * .22, 'bone', radii=[1.5, .9, .8], n=8)
        ball(r, (x + bx * 1.5, y, h - .05), 'mush', sub=2, sc=(1, 1, .55), nz=.12, seed=i, half=True)
        ball(r * .9, (x + bx * 1.5, y, h - .06), 'mush_g', sub=1, sc=(1, 1, .12))
        for k in range(5):
            a = k * 1.3 + i; ball(r * .12, (x + bx * 1.5 + cos(a) * r * .55, y + sin(a) * r * .55, h - .05 + r * .43), 'mush_g', sub=1, sc=(1, 1, .5))
    for i in range(5): ball(.07, (rg.uniform(-1, 1), rg.uniform(-1, 1), .03), 'mush_g', sub=1)

def p_arch(v):
    m = 'stone'; rg = random.Random(v + 4)
    for s in (-1, 1):
        box(1.25, 1.25, .3, (s * 1.8, 0, 0), m='stone_d', bev=.05)
        nb = 6 if not (v and s > 0) else 3
        for i in range(nb): box(.95 + rg.uniform(-.04, .04), .95 + rg.uniform(-.04, .04), .42, (s * 1.8 + rg.uniform(-.02, .02), 0, .3 + i * .43), (0, 0, rg.uniform(-.04, .04)), m if i % 2 else 'stone_d', bev=.04)
        if nb == 6: box(1.15, 1.15, .16, (s * 1.8, 0, 2.88), m='stone_d', bev=.04)
    n = 9
    for i in range(n):
        if v and i > 5: continue
        a = pi * (i + .5) / n; x = -cos(a) * 1.8; z = 3.04 + sin(a) * 1.5
        box(.72 if i != n // 2 else .8, .9 if i != n // 2 else 1.02, .62, (x - cos(a) * .0, 0, z), (0, -(pi / 2 - a), 0), 'stone_d' if i == n // 2 else m, bev=.04, tx=1.25)
    if v:
        for i in range(4): rock(rr(.5, .9), rr(.5, .8), rr(.35, .5), (1.2 + rr(-.8, 1.4), rr(-1, 1), 0), m, 50 + i, sub=2)
    else:
        box(.3, .08, .4, (0, -.5, 4.6), m='brass', bev=.03, tx=.5)
    ball(.4, (-1.8, -.5, .3), 'moss', sub=1, sc=(1.3, 1, .3), nz=.4)

def wheel(at, rot, R=.45, m='wood_d'):
    ring(R, .045, at, rot, m, n=6, seg=14); cyl(.08, .14, P(at, rot, (0, 0, -.07)), rot, 'steel_d', n=8, bev=.02)
    for i in range(6):
        a = i * pi / 3; box(.04, .04, R, P(at, rot, (0, 0, 0)), (rot[0] + 0, rot[1], rot[2]), m, bev=0) if False else None
        p0 = P(at, rot, (cos(a) * .06, sin(a) * .06, 0)); p1 = P(at, rot, (cos(a) * R, sin(a) * R, 0)); tube([p0, p1], .022, m, n=4, sub=1)

def p_cart(v):
    box(1.3, 2.1, .08, (0, 0, .62), m='wood', bev=.015)
    for i in range(5): box(.24, 2.12, .03, (-.52 + i * .26, 0, .7), m='wood_d' if i % 2 else 'wood', bev=.008)
    for s in (-1, 1):
        box(.05, 2.1, .38, (s * .65, 0, .7), m='wood', bev=.012); box(.07, .07, .5, (s * .65, -1.0, .66), m='wood_d', bev=.012); box(.07, .07, .5, (s * .65, 1.0, .66), m='wood_d', bev=.012)
        wheel((s * .78, .15, .48), (0, rad(90), 0), .48)
        tube([(s * .45, -1.05, .62), (s * .42, -1.9, .5), (s * .4, -2.7, .12)], .035, 'wood_d', n=6)
    box(1.3, .05, .38, (0, 1.05, .7), m='wood', bev=.012); cyl(.04, 1.7, (-.85, .15, .48), (0, rad(90), 0), 'steel_d', n=6, bev=0)
    box(.9, .05, .05, (0, -2.3, .3), m='wood_d', bev=.01)
    box(.5, .5, .45, (-.3, .55, .73), (0, 0, .2), 'wood_d', bev=.02); bag(.7, .45, .28, (.25, -.3, .72), (0, 0, .5), 'canvas', 1); bag(.65, .42, .26, (.15, -.2, .95), (0, 0, -.3), 'canvas', 2)
    if v == 0: drum('rust', None, (.32, .55, .73))
    box(.12, .12, .5, (0, .9, .1), m='wood_d', bev=.015)

def p_fern(v):
    rg = random.Random(v + 9)
    for i in range(11):
        a = i * 2.4 + v; L = rg.uniform(.8, 1.3); h = rg.uniform(.45, .8); d = Vector((cos(a), sin(a), 0))
        pts = [Vector((0,0,0)) + d * .05, d * L * .35 + Vector((0, 0, h)), d * L * .75 + Vector((0, 0, h * .8)), d * L + Vector((0, 0, h * .25))]
        ribbon(pts, [.1, .34, .26, .02], 'leaf_l' if i % 3 else 'leaf', fold=.45)
        tube(pts, .012, 'leaf', radii=[1, .8, .5, .2], n=4, sub=3)
    ball(.14, (0, 0, .02), 'bark', sub=1, sc=(1, 1, .7))

def p_skullpile(v):
    rg = random.Random(v + 2)
    ball(.6, (0, 0, -.05), 'stone_d', sub=1, sc=(1.1, 1, .3), nz=.3)
    lay = [(0, 0, .5, 1.3)] + [(cos(i * 1.57) * .24, sin(i * 1.57) * .24, .26, 1.15) for i in range(4)] + [(cos(i * .9) * .55, sin(i * .9) * .52, .02, 1.1) for i in range(7)]
    for (x, y, z, s) in lay:
        skull((x, y, z), (rg.uniform(-.4, .4), rg.uniform(-.5, .5), math.atan2(y, x) + pi / 2 + rg.uniform(-.6, .6) if (x or y) else 0), s * rg.uniform(.9, 1.1))
    tube([(.5, -.6, .03), (.9, -.2, .05)], .03, 'bone', n=5); tube([(-.7, .3, .03), (-.3, .75, .1)], .03, 'bone', n=5)
    if v: tube([(0, .1, .3), (.05, .1, 1.4)], .03, 'wood_d', n=5); skull((.05, .1, 1.32), (0, 0, 0), 1.25)

def sandbags(L, rows=3, at=(0,0,0), rot=(0,0,0), seed=0, curve=0.0):
    rg = random.Random(seed); n = max(1, round(L / .5)); bw = L / n
    for r in range(rows):
        k = n if r % 2 == 0 else n - 1
        for i in range(k):
            x = -L / 2 + bw * (i + .5) + (0 if r % 2 == 0 else bw / 2); y = curve * (1 - (2 * x / L) ** 2)
            bag(bw * 1.06, .32, .21, P(at, rot, (x, y + rg.uniform(-.025, .025), r * .17)), (rot[0], rot[1], rot[2] + rg.uniform(-.1, .1) - curve * 2 * x / L), 'canvas' if (i + r) % 3 else 'sand', seed + i + r * 7)

def p_sandbag(v):
    sandbags(2.0, 4, curve=-.25 if v else 0, seed=v)
    if v == 0: bag(.5, .3, .2, (-.5, -.4, 0), (0, 0, .6), 'canvas', 9)
    box(.5, .28, .22, (.6, .35, 0), (0, 0, .2), 'olive', bev=.025)

def p_hedgehog(v):
    L = 1.9; c = Vector((0, 0, .62)); R0 = Vector((1, 1, 1)).normalized().rotation_difference(Vector((0, 0, 1))).to_matrix()
    for i in range(3):
        ax = R0 @ Vector([1 if k == i else 0 for k in range(3)]); rot = tuple(ax.to_track_quat('Y', 'Z').to_euler())
        off = ax.cross(Vector((0, 0, 1))).normalized() * .09
        ibeam(L, .16, P(tuple(c + off), rot, (0, 0, -.08)), rot)
    box(.36, .36, .06, (0, 0, .6), (rad(20), rad(15), 0), 'steel_d', bev=.012); bolts([(sx * .1, sy * .1, .68) for sx in (-1, 1) for sy in (-1, 1)], .03, 'steel', 'z')
    if v: ring(.5, .012, (0, 0, .5), (rad(70), 0, 0), 'steel', n=4, seg=14); ring(.45, .012, (.1, 0, .6), (rad(100), rad(20), 0), 'steel', n=4, seg=14)

def p_ruin(v):
    rg = random.Random(v + 21); m = 'concrete' if v == 0 else 'stone'
    cols = [2.6, 2.9, 2.2, 1.2, 1.5, .8]
    for i, h in enumerate(cols):
        x = -1.5 + i * .5 + .25
        if i in (1, 2) :
            box(.52, .34, 1.0, (x, 0, 0), m=m, bev=.03); box(.52, .34, h - 2.0, (x, 0, 2.0), (0, rg.uniform(-.05, .05), 0), m, bev=.03)
        else: box(.52, .34, h, (x, 0, 0), (0, rg.uniform(-.03, .03), 0), m, bev=.03)
        rock(.5, .4, .3, (x, 0, h - .12), m, i + v * 3, sub=1)
    box(1.1, .4, .1, (-.5, 0, .98), m='stone_d', bev=.02); box(1.1, .4, .12, (-.5, 0, 1.96), m='stone_d', bev=.02)
    for i, h in enumerate((2.4, 1.6, .9)): box(.34, .52, h, (-1.5 + .17, .43 + i * .5, 0), m=m, bev=.03); rock(.4, .5, .3, (-1.33, .43 + i * .5, h - .12), m, i + 9, sub=1)
    box(3.2, .5, .14, (0, 0, -.04), m='stone_d', bev=.03); box(.5, 1.7, .14, (-1.33, .9, -.04), m='stone_d', bev=.03)
    for i in range(3): tube([(-.2 + i * .5, 0, cols[2 + i] - .1), (-.2 + i * .5 + rg.uniform(-.1, .1), rg.uniform(-.1, .1), cols[2 + i] + .35), (-.1 + i * .5, rg.uniform(-.25, .25), cols[2 + i] + .55)], .014, 'rust', n=4)
    for i in range(7): rock(rr(.3, .7), rr(.3, .6), rr(.2, .4), (rr(-.6, 1.6), rr(-1.1, -.3) if i % 2 else rr(.35, 1.2), 0), m if i % 2 else 'stone_d', 70 + i + v, sub=2 if i < 3 else 1)
    box(1.3, .12, .12, (.3, .7, .12), (0, rad(-12), rad(25)), 'wood_d' if v else 'rust', bev=.015)

def p_brazier(v):
    for i in range(3):
        a = i * 2.094; tube([(cos(a) * .42, sin(a) * .42, 0), (cos(a) * .2, sin(a) * .2, .5), (cos(a) * .3, sin(a) * .3, .95)], .03, 'iron', n=6)
    ring(.24, .02, (0, 0, .42), m='iron', n=5, seg=12)
    cyl(.2, .3, (0, 0, .8), m='iron', n=14, r2=.46, bev=.02); cyl(.47, .05, (0, 0, 1.08), m='brass' if v else 'iron', n=14, bev=.015)
    for i in range(7):
        a = i * .9; ball(.1, (cos(a) * .22 * (i > 0), sin(a) * .22 * (i > 0), 1.12), 'fire' if i % 2 else 'soot', sub=1, sc=(1, 1, .7), nz=.3, seed=i)
    flame((0, 0, 1.12), .7, .26, 'fire', 3)
    for i in range(3): tube([(cos(i * 2.1 + 1) * .46, sin(i * 2.1 + 1) * .46, 1.08), (cos(i * 2.1 + 1) * .5, sin(i * 2.1 + 1) * .5, .8)], .012, 'iron', n=4)

def p_palm(v):
    rg = random.Random(v + 31); bend = .9 if v == 0 else -.6
    pts = [Vector((0, 0, -.1)), Vector((bend * .25, 0, 1.4)), Vector((bend * .7, .1, 3.0)), Vector((bend * 1.3, .15, 4.6))]
    tube(pts, .2, 'bark_l', radii=[1.5, 1, .8, .7], n=9, sub=5)
    for i in range(13):
        t = i / 13; p = pts[0].lerp(pts[1], t * 3) if t < 1 / 3 else (pts[1].lerp(pts[2], t * 3 - 1) if t < 2 / 3 else pts[2].lerp(pts[3], t * 3 - 2))
        ring(.2 * (1.4 - .7 * t) + .012, .018, p, (0, bend * .28, 0), 'bark', n=4, seg=9)
    top = pts[3]
    ball(.26, top, 'bark', sub=1, sc=(1, 1, .8))
    for i in range(9):
        a = i * .7 + v; L = rg.uniform(1.9, 2.5); d = Vector((cos(a), sin(a), 0)); up = rg.uniform(.3, .9)
        fp = [top, top + d * L * .35 + Vector((0, 0, up)), top + d * L * .75 + Vector((0, 0, up * .4)), top + d * L + Vector((0, 0, -.9))]
        ribbon(fp, [.12, .62, .5, .04], 'palm', fold=-.55, sub=4); tube(fp, .022, 'leaf', radii=[1, .8, .5, .2], n=4, sub=4)
    for i in range(4): ball(.11, top + Vector((cos(i * 1.6) * .2, sin(i * 1.6) * .2, -.2)), 'wood_d', sub=1)

PROPS = {'crate': (p_crate, 2), 'barrel': (p_barrel, 2), 'xbarrel': (p_xbarrel, 1), 'toxbarrel': (p_toxbarrel, 1), 'wreck': (p_wreck, 1),
 'deadtree': (p_deadtree, 2), 'pine': (p_pine, 2), 'oak': (p_oak, 2), 'rock': (p_rock, 2), 'statue': (p_statue, 2), 'lamp': (p_lamp, 1),
 'pillar': (p_pillar, 2), 'crystal': (p_crystal, 2), 'bones': (p_bones, 1), 'tomb': (p_tomb, 1), 'obelisk': (p_obelisk, 2), 'pipe': (p_pipe, 2),
 'banner': (p_banner, 2), 'vent': (p_vent, 2), 'icespike': (p_icespike, 2), 'mushroom': (p_mushroom, 2), 'arch': (p_arch, 2), 'cart': (p_cart, 2),
 'fern': (p_fern, 2), 'skullpile': (p_skullpile, 2), 'sandbag': (p_sandbag, 2), 'hedgehog': (p_hedgehog, 2), 'ruin': (p_ruin, 2),
 'brazier': (p_brazier, 2), 'palm': (p_palm, 2)}

# ================================================================ MISC
MSPEC['tile'] = ((.40,.18,.11),0,.8)
def m_debris():
    kinds = [lambda: rock(.5, .4, .3, (0,0,-.1), 'concrete', 1, sub=2), lambda: rock(.35, .3, .25, (0,0,-.08), 'stone_d', 2, sub=2),
             lambda: (box(.6, .4, .05, (0,0,-.025), (0, .1, 0), 'rust', bev=.01), box(.2, .3, .04, (.2, .1, 0), (.3, .2, .4), 'rust', bev=.01)),
             lambda: (ibeam(.7, .1, (0, 0, -.05), (0, 0, 0), 'steel_d')), lambda: (box(.7, .1, .08, (0, 0, -.04), m='wood', bev=.012), box(.3, .08, .06, (.1, .1, 0), (0, 0, .7), 'wood_d', bev=.01)),
             lambda: rock(.28, .22, .18, (0,0,-.06), 'soot', 6, sub=1)]
    for i, k in enumerate(kinds): group('chunk%d' % i); k()
def m_supply():
    box(1.1, 1.1, .9, (0,0,.05), m='olive', bev=.04)
    for s in (-1, 1): box(1.16, .08, .96, (0, s * .3, .02), m='steel_d', bev=.012); box(.08, 1.16, .96, (s * .3, 0, .02), m='steel_d', bev=.012)
    box(1.2, 1.2, .08, m='wood', bev=.02); box(.5, .012, .3, (0, -.556, .45), m='yellow', bev=0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube([(sx * .5, sy * .5, .95), (sx * .7, sy * .65, .8), (sx * 1.1 + .6, sy * .7 + .4, .12)], .012, 'rope', n=4)
    ball(1.0, (1.5, .6, .0), 'chute', sub=2, sc=(1.3, 1, .28), nz=.45, freq=2.2, seed=4)
    bolts([(sx * .5, sy * .5, .96) for sx in (-1, 1) for sy in (-1, 1)], .05, 'steel', 'z')
def m_flag():
    cyl(.32, .12, m='stone_d', n=10, bev=.03); cyl(.2, .14, (0,0,.12), m='steel_d', n=10, bev=.03)
    cyl(.045, 4.3, (0,0,.2), m='steel', n=8, bev=0); ball(.09, (0,0,4.55), 'brass', sub=1, sc=(1,1,1.5))
    for z in (1.0, 3.2, 4.35): cyl(.06, .05, (0,0,z), m='steel_d', n=8, bev=.01)
    group('cloth', (.05, 0, 4.3)); cloth(1.5, 1.0, (.05 + .75, 0, 4.3), (0,0,0), 'elfw', tat=0, nx=12, nz=6, wave=0)

# ================================================================ HQs
def arch_pts(w, hs, ha, n=5):
    pts = [(-w / 2, 0)]
    for i in range(n + 1): t = i / n; pts.append((-w / 2 + w / 2 * (1 - cos(t * pi / 2)) ** .9, hs + ha * sin(t * pi / 2)))
    for i in range(n - 1, -1, -1): t = i / n; pts.append((w / 2 - w / 2 * (1 - cos(t * pi / 2)) ** .9, hs + ha * sin(t * pi / 2)))
    pts.append((w / 2, 0)); return pts

def hq_human():
    box(8.2, 8.2, .5, m='concrete_d', bev=.1); box(7.8, 7.8, 1.5, (0,0,.5), m='concrete', bev=.12, taper=.93)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(1.7, 1.7, 3.3, (sx * 3.25, sy * 3.25, 0), (0, 0, 0), 'concrete', bev=.1, taper=.72); box(1.35, 1.35, .25, (sx * 3.25, sy * 3.25, 3.3), m='steel_d', bev=.05)
            bolts([(sx * 3.25 + a * .5, sy * 3.25 + b * .5, 3.56) for a in (-1, 1) for b in (-1, 1)], .06, 'steel', 'z')
        for y in (-1.2, 1.2): box(.7, 1.2, 2.9, (sx * 3.75, y, 0), m='concrete', bev=.08, tx=.4)          # side buttresses
        tube([(sx * 3.3, 2.0, 2.0), (sx * 3.6, 2.0, 2.6), (sx * 3.0, 2.0, 3.6), (sx * 2.72, 2.0, 4.6)], .14, 'rust', n=8)
        tube([(sx * 3.3, 2.4, 2.0), (sx * 3.7, 2.4, 2.8), (sx * 3.0, 2.4, 4.0), (sx * 2.72, 2.4, 5.0)], .1, 'steel', n=7)
    box(5.4, 5.6, 3.6, (0, .2, 2.0), m='concrete', bev=.1); box(5.7, 5.9, .3, (0, .2, 5.5), m='concrete_d', bev=.08)
    for i in range(9): box(.3, .2, .28, (-2.6 + i * .65, -2.72, 5.22), m='concrete_d', bev=.03)                 # dentils
    # nave roof + ridge
    poly([(-2.8, 0), (2.8, 0), (0, 1.9)], 5.8, (0, .2, 5.8), m='steel_d', bev=.05)
    box(.3, 6.0, .22, (0, .2, 7.6), m='brass', bev=.05)
    for sx in (-1, 1):
        for i in range(5): box(.12, .12, 3.3, (sx * 1.45, -2.3 + i * 1.25, 5.82), (0, sx * rad(-55.8), 0), 'steel', bev=.02)
    # gate
    poly(arch_pts(2.9, 2.1, 1.5), .7, (0, -2.75, 2.0), m='concrete_d', bev=.06); poly(arch_pts(2.1, 1.9, 1.2), .2, (0, -3.08, 2.0), m='steel_d', bev=.03)
    box(.08, .06, 3.0, (0, -3.2, 2.0), m='brass', bev=.01)
    bolts([(sx * x, -3.19, z) for sx in (-1, 1) for x in (.35, .8) for z in (2.4, 3.1, 3.8)], .05, 'brass')
    for i in range(4): box(3.6 - i * .3, .45, .5 - i * .0, (0, -4.3 + i * .42, i * .5 - .0), m='concrete_d' if i % 2 else 'concrete', bev=.04)
    # eagle crest over the gate
    for sx in (-1, 1):
        w = [(0, 0), (.5, .35), (1.5, .55), (2.3, .4), (2.0, .15), (2.2, -.05), (1.7, -.15), (1.8, -.4), (1.2, -.4), (.5, -.6), (0, -.5)]
        poly([(sx * x, z) for x, z in (w if sx > 0 else w[::-1])], .12, (0, -2.95, 6.55), m='brass', bev=.03)
    ball(.3, (0, -3.0, 6.85), 'brass', sub=2, sc=(.8, .7, 1)); box(.5, .1, .7, (0, -2.98, 5.85), m='brass', bev=.04, tx=.3)
    # twin towers
    for sx in (-1, 1):
        box(1.5, 1.5, 5.2, (sx * 2.2, -2.2, 2.0), m='concrete', bev=.08); box(1.75, 1.75, .3, (sx * 2.2, -2.2, 7.2), m='concrete_d', bev=.06)
        for a in (-1, 1):
            for b in (-1, 1): box(.35, .35, .5, (sx * 2.2 + a * .68, -2.2 + b * .68, 7.5), m='concrete', bev=.04)
        box(1.2, 1.2, 2.2, (sx * 2.2, -2.2, 7.5), m='steel_d', bev=.04, taper=.08); ball(.1, (sx * 2.2, -2.2, 9.72), 'brass', sub=1, sc=(1, 1, 2))
        for z in (3.4, 4.6, 5.8): box(.22, .04, .7, (sx * 2.2, -2.97, z), m='lamp', bev=0); box(.5, .1, .1, (sx * 2.2, -2.98, z - .1), m='concrete_d', bev=.02)
        cloth(1.0, 2.6, (sx * 2.2, -3.02, 3.1), (0, 0, 0), 'cloth_r', seed=3 + sx, wave=.04); box(1.1, .08, .08, (sx * 2.2, -3.0, 3.1), m='brass', bev=.015)
        for y in (-.6, .9, 2.2): box(.04, .5, .9, (sx * 2.71, y, 3.6), m='lamp', bev=0); poly(arch_pts(.75, .95, .35, 3), .1, (sx * 2.72, y, 3.5), (0, 0, pi / 2), 'concrete_d', bev=.02) if False else None
        cyl(.3, 2.6, (sx * 1.9, 2.6, 5.6), m='rust', n=10, bev=.03); cyl(.36, .2, (sx * 1.9, 2.6, 8.0), m='soot', n=10, bev=.03); cyl(.34, .12, (sx * 1.9, 2.6, 6.6), m='steel_d', n=10, bev=.02)
    # comms mast + dish
    cyl(.07, 2.8, (0, 2.4, 7.5), m='steel', n=6, bev=0); ball(.7, (0, 2.3, 9.3), 'steel', sub=2, sc=(1, .3, 1), rot=(rad(-25), 0, 0)); cyl(.03, .5, (0, 2.1, 9.4), (rad(65), 0, 0), 'steel_d', n=5)
    ball(.08, (0, 2.4, 10.35), 'hell', sub=1)
    for sx in (-1, 1): sandbags(1.8, 3, (sx * 2.6, -4.3, 0), seed=sx + 5)

def hq_elf():
    cyl(4.1, .45, m='elfw', n=28, bev=.08); cyl(3.3, .4, (0,0,.45), m='elfw', n=28, bev=.08); cyl(2.2, .35, (0,0,.85), m='elfw', n=24, bev=.06)
    ring(3.7, .07, (0,0,.46), m='jade', n=5, seg=28); ring(2.75, .06, (0,0,.86), m='gold', n=5, seg=28)
    shard(.95, 8.6, (0, 0, 1.1), (0, 0, .2), 'jade')
    for i in range(6):
        a = i * pi / 3 + pi / 6; c, s = cos(a), sin(a)
        tube([(c * 2.4, s * 2.4, .8), (c * 3.5, s * 3.5, 3.4), (c * 2.7, s * 2.7, 6.6), (c * 1.0, s * 1.0, 9.4)], .75, 'elfw', radii=[.8, 1, .62, .03], n=10, flat=.28, sub=6)
        tube([(c * 2.5, s * 2.5, .8), (c * 3.64, s * 3.64, 3.4), (c * 2.82, s * 2.82, 6.6), (c * 1.0, s * 1.0, 9.45)], .09, 'gold', radii=[1, 1, .7, .1], n=5, sub=6)
        a2 = a + pi / 6; c2, s2 = cos(a2), sin(a2)
        tube([(c2 * 3.0, s2 * 3.0, .45), (c2 * 3.9, s2 * 3.9, 2.0), (c2 * 3.4, s2 * 3.4, 3.8), (c2 * 2.6, s2 * 2.6, 4.9)], .5, 'elfw', radii=[.8, 1, .6, .03], n=8, flat=.3, sub=5)
        shard(.16, 1.2, (c2 * 3.75, s2 * 3.75, .4), (s2 * .2, -c2 * .2, a2), 'crystal')
        ball(.14, (c * 3.52, s * 3.52, 3.4), 'jade', sub=1, sc=(1, 1, 1.6))
    ring(2.3, .09, (0, 0, 5.6), (rad(14), 0, 0), 'gold', n=6, seg=28); ring(1.7, .07, (0, 0, 7.2), (rad(-18), rad(10), 0), 'gold', n=6, seg=24)
    for i in range(4): ball(.16, (cos(i * pi / 2) * 2.3, sin(i * pi / 2) * 2.3 * cos(rad(14)), 5.6 + sin(i * pi / 2) * 2.3 * sin(rad(14))), 'crystal', sub=1, sc=(1, 1, 1.5))
    for i in range(3): box(2.4 - i * .3, .5, .15, (0, -4.6 + i * .45, i * .15), m='elfw', bev=.05)
    for sx in (-1, 1):
        tube([(sx * 1.3, -3.6, .4), (sx * 1.5, -3.8, 2.2), (sx * .8, -3.7, 3.4), (0, -3.6, 3.7)], .16, 'elfw', radii=[1.3, 1, .7, .4], n=8)
        ball(.22, (sx * 1.3, -3.6, .5), 'gold', sub=1)
    shard(.2, .6, (0, -3.6, 3.6), (0, 0, 0), 'crystal')

def hq_slime():
    ball(4.2, (0, 0, -.1), 'slime_d', sub=3, sc=(1, 1, .3), nz=.25, freq=1.3, seed=2)
    ball(3.0, (0, 0, 3.5), 'slime', sub=3, sc=(1, 1, 1.12), nz=.1, freq=1.2, seed=5)
    for i in range(8):
        a = i * pi / 4 + .2; c, s = cos(a), sin(a); k = 1 + .1 * sin(i * 2.3)
        tube([(c * 4.0, s * 4.0, 0), (c * 3.6 * k, s * 3.6 * k, 2.2), (c * 3.2, s * 3.2, 4.6), (c * 1.9, s * 1.9, 6.6), (c * 1.2, s * 1.2, 7.1)], .34, 'slime_d', radii=[1.6, 1.1, .9, .7, .5], n=8, sub=5)
        ball(.5, (c * 3.9, s * 3.9, .3), 'slime', sub=2, sc=(1, 1, .8), nz=.2, seed=i)
        ball(.42, (cos(a + .4) * 2.95, sin(a + .4) * 2.95, 3.2 + sin(i * 1.7) * 1.3), 'tox', sub=2, sc=(1, 1, 1.2), nz=.1, seed=i)
        ball(.25, (cos(a + .15) * 2.6, sin(a + .15) * 2.6, 5.4 + sin(i) * .3), 'tox', sub=1)
    ring(1.25, .34, (0, 0, 7.05), m='slime_d', n=8, seg=18)
    ball(1.15, (0, 0, 6.95), 'tox', sub=2, sc=(1, 1, .3), nz=.25, seed=9)
    for i in range(5): ball(.3 - i * .03, (cos(i * 1.4) * .6, sin(i * 1.4) * .6, 7.25 + i * .12), 'tox', sub=1)
    for i in range(3):
        a = i * 2.1 + 1.2; c, s = cos(a), sin(a)
        tube([(c * 2.6, s * 2.6, 2.4), (c * 4.2, s * 4.2, 2.6), (c * 4.9, s * 4.9, 1.2), (c * 4.6, s * 4.6, -.2)], .42, 'slime_d', radii=[1, 1.1, 1, 1.2], n=9, sub=5)
        for t in range(4): ring(.47, .06, (c * (3.4 + t * .4), s * (3.4 + t * .4), 2.55 - t * .05), (0, rad(90), a), 'slime', n=5, seg=10) if t < 2 else None
    for i in range(6): ball(.8 + .1 * (i % 3), (cos(i * 1.1 + .5) * 4.3, sin(i * 1.1 + .5) * 4.3, -.02), 'tox', sub=2, sc=(1.2, 1, .1), nz=.3, seed=i)
    ring(.9, .22, (0, -2.95, 2.0), (rad(80), 0, 0), 'slime_d', n=7, seg=14); ball(.8, (0, -2.85, 2.0), 'black', sub=1, sc=(1, .3, 1))
    for i in range(4): tube([(-1 + i * .7, -2.9 + .1 * i, 4.8), (-1 + i * .7, -3.1, 4.0 - .3 * (i % 2)), (-1 + i * .7, -3.05, 3.3 - .4 * (i % 2))], .07, 'slime', radii=[1.4, 1, 1.5], n=6)

def horn(p, d, L, r, m='bone', curl=.5, n=8):
    p = Vector(p); d = Vector(d).normalized()
    tube([p, p + d * L * .4, p + d * L * .75 + Vector((0, 0, curl * L * .3)), p + d * L * .9 + Vector((0, 0, curl * L * .75))], r, m, radii=[1, .8, .5, .04], n=n, sub=5)

def hq_demon():
    rock(8.8, 8.0, .9, (0, 0, -.1), 'obsidian', 3, sub=3, cuts=10, nz=.15)
    for i in range(7): box(rr(1, 2.4), .09, .05, (rr(-3, 3), rr(-3.4, 3), .5 + rr(-.03, .0)), (0, 0, rr(0, 3)), 'lava', bev=0)
    for sx in (-1, 1):
        box(1.9, 2.3, 7.2, (sx * 2.7, 0, .3), (0, sx * rad(-5), sx * rad(8)), 'obsidian', bev=.12, taper=.5, shear=(-sx * .2, 0))
        box(1.2, 1.5, 4.6, (sx * 3.7, .9, .2), (rad(-8), sx * rad(12), sx * rad(-25)), 'obsidian', bev=.1, taper=.15)
        box(1.0, 1.2, 3.4, (sx * 3.6, -1.2, .2), (rad(12), sx * rad(16), sx * rad(30)), 'obsidian', bev=.1, taper=.12)
        for i in range(5): horn((sx * (3.3 - i * .12), rr(-.6, .6), 1.6 + i * 1.15), (sx, rr(-.3, .3), .35), 1.3 - i * .1, .17, 'iron', .6, 6)
        horn((sx * 2.0, 0, 7.6), (sx, 0, .5), 3.6, .42, 'bone', .9, 9)
        box(.25, .08, 3.2, (sx * 1.78, -1.18, 1.6), (0, 0, 0), 'hell', bev=0)                         # glowing rune seams
        for z in (2.2, 3.4, 4.6): box(.6, .08, .12, (sx * 2.2, -1.2, z), (0, sx * .5, 0), 'hell', bev=0)
        tube([(sx * 3.0, -1.0, 5.4), (sx * 3.6, -2.4, 3.0), (sx * 3.7, -3.5, 1.6), (sx * 3.6, -3.9, 1.2)], .07, 'iron', n=5, sub=5)
        box(.5, .5, 1.2, (sx * 3.6, -3.9, .2), m='obsidian', bev=.06, taper=.6); ball(.34, (sx * 3.6, -3.9, 1.42), 'lava', sub=2, sc=(1, 1, .6), nz=.3)
        flame((sx * 3.6, -3.9, 1.5), .9, .3, 'fire', sx + 2)
    box(6.6, 1.7, 1.2, (0, 0, 6.6), m='obsidian', bev=.12, tx=1.08); box(4.6, 1.3, .8, (0, 0, 7.75), m='obsidian', bev=.1, tx=.6)
    for i in range(7): horn((-2.7 + i * .9, 0, 8.3 if 1 < i < 5 else 7.6), (rr(-.15, .15), rr(-.1, .1), 1), .9 + .5 * (i == 3), .14, 'iron', 0, 6)
    ball(2.25, (0, .1, 3.7), 'hell', sub=3, sc=(.98, .06, 1.38), nz=.12, freq=2.5, seed=4)
    ball(1.2, (0, -.05, 3.7), 'lava', sub=3, sc=(.9, .08, 1.5), nz=.3, freq=3, seed=6)
    skull((0, -.9, 6.5), (rad(-10), 0, 0), 6.5)
    for sx in (-1, 1): horn((sx * .6, -.6, 7.6), (sx, -.1, .3), 1.8, .2, 'bone', .9, 7)
    for i in range(4): box(4.2 - i * .35, .6, .32, (0, -4.1 + i * .55, i * .22 + .1), (0, 0, rr(-.03, .03)), 'obsidian', bev=.06)
    for i in range(5): rock(rr(.8, 1.6), rr(.8, 1.4), rr(1.5, 3.4), (rr(-3.2, 3.2), rr(2.2, 3.4), 0), 'obsidian', 30 + i, sub=2, cuts=8)

def hq_reptile():
    m, t = 'jungle', 'stone_d'
    tiers = [(8.2, 1.3), (6.5, 1.3), (4.9, 1.3), (3.5, 1.1)]; z = 0
    for i, (w, h) in enumerate(tiers):
        box(w, w, h, (0, 0, z), m=m, bev=.08, taper=.95); box(w * .97, w * .97, .16, (0, 0, z + h - .2), m=t, bev=.05)
        box(w * .99, w * .99, .14, (0, 0, z + .1), m=t, bev=.04)
        for k in range(4):
            r = (0, 0, k * pi / 2)
            if i < 3:
                for x in (-w * .3, w * .3) if k != 0 else (-w * .34, w * .34):
                    cyl(.3, .08, P((0,0,0), r, (x, -w / 2 + .02, z + h * .5)), (pi / 2, 0, k * pi / 2), 'jade', n=10, bev=.02)
                    box(.8, .1, .8, P((0,0,0), r, (x, -w / 2 + .03, z + h * .5 - .4)), r, t, bev=.03)
        z += h
    for i in range(16): box(1.9, .34, .26, (0, -5.1 + i * .29, i * .245), m=t if i % 2 else m, bev=.03)       # stairway
    for sx in (-1, 1):
        box(.45, 4.9, .5, (sx * 1.2, -2.9, 0), (rad(40.2), 0, 0), m, bev=.06)
        # serpent heads at stair foot
        rock(1.0, 1.4, .8, (sx * 1.25, -5.2, 0), m, 5, sub=2); ball(.42, (sx * 1.25, -5.5, .95), m, sub=2, sc=(1, 1.5, .85))
        box(.55, .7, .25, (sx * 1.25, -6.2, .78), (rad(-8), 0, 0), m, bev=.08, ty=.7); box(.5, .6, .12, (sx * 1.25, -6.15, .6), (rad(12), 0, 0), t, bev=.04)
        for e in (-1, 1): ball(.08, (sx * 1.25 + e * .3, -5.75, 1.12), 'jade', sub=1)
        for e in (-1, 1): box(.05, .05, .2, (sx * 1.25 + e * .18, -6.4, .62), m='bone', bev=0, taper=.1)
        for k in range(5): box(.1, .5, .5 - k * .06, (sx * 1.25, -5.0 + k * .12, 1.0 + k * .13), (rad(-35), 0, 0), 'gold' if k % 2 else m, bev=.03)
        # corner totems
        for sy in (-1, 1):
            box(.8, .8, 1.0, (sx * 3.5, sy * 3.5, 1.3), m=t, bev=.06); box(.65, .65, .8, (sx * 3.5, sy * 3.5, 2.3), m=m, bev=.06)
            box(.9, .3, .3, (sx * 3.5, sy * 3.5, 3.1), m='gold', bev=.06); ball(.12, (sx * 3.5 - .15, sy * 3.5 - sy * .34, 2.75), 'jade', sub=1); ball(.12, (sx * 3.5 + .15, sy * 3.5 - sy * .34, 2.75), 'jade', sub=1)
            flame((sx * 3.5, sy * 3.5, 3.4), .6, .22, 'fire', sx + sy)
    # top shrine
    for sx in (-1, 1):
        for sy in (-1, 1): box(.5, .5, 1.9, (sx * 1.2, sy * 1.2, z), m=m, bev=.05); box(.6, .6, .15, (sx * 1.2, sy * 1.2, z + .9), m='gold', bev=.03)
    box(3.4, 3.4, .4, (0, 0, z + 1.9), m=t, bev=.07); box(2.8, 2.8, .5, (0, 0, z + 2.3), m=m, bev=.07, taper=.8)
    comb = [(-1.3, 0), (1.3, 0), (1.3, .5), (.9, .5), (.9, 1.0), (.5, 1.0), (.5, 1.5), (-.5, 1.5), (-.5, 1.0), (-.9, 1.0), (-.9, .5), (-1.3, .5)]
    poly(comb, .5, (0, .2, z + 2.8), m=m, bev=.05); ball(.3, (0, -.08, z + 3.55), 'jade', sub=2, sc=(1, .4, 1)); ring(.42, .06, (0, -.08, z + 3.55), (pi / 2, 0, 0), 'gold', n=5, seg=14)
    box(1.0, 1.0, .5, (0, 0, z), m=t, bev=.06); flame((0, 0, z + .5), 1.3, .5, 'fire', 7); ball(.35, (0, 0, z + .5), 'lava', sub=1, sc=(1, 1, .4))
    for i in range(9):
        a = rr(0, 6.28); k = RNG.choice((0, 1, 2)); w = tiers[k][0] / 2; zz = sum(h for _, h in tiers[:k + 1]); x = rr(-w * .8, w * .8); sd = RNG.choice(((1, 0), (-1, 0), (0, 1)))
        px, py = (sd[0] * w if sd[0] else x), (sd[1] * w if sd[1] else x)
        tube([(px * .9, py * .9, zz + .05), (px * 1.02, py * 1.02, zz - .1), (px * 1.0 + rr(-.2, .2), py * 1.0 + rr(-.2, .2), zz - .9), (px * 1.01, py * 1.01, zz - 1.25)], .05, 'moss', radii=[1, 1, .8, .3], n=5)
        ball(.4, (px * .92, py * .92, zz), 'moss', sub=1, sc=(1.2, 1.2, .25), nz=.4, seed=i)

def hq_goblin():
    rg = random.Random(8); pl = ['rust', 'rust_d', 'goblin_g', 'steel_d', 'wood', 'rust']
    for sx in (-1, 0, 1):
        for sy in (-1, 1):
            tube([(sx * 3.1 + rg.uniform(-.3, .3), sy * 2.9, -.1), (sx * 3.0, sy * 2.8, .8), (sx * 2.9 + rg.uniform(-.15, .15), sy * 2.7, 1.5)], .17, 'wood_d', radii=[1.2, 1, 1], n=7)
        box(.14, 5.6, .14, (sx * 3.0, 0, .7), (0, 0, rg.uniform(-.05, .05)), 'wood_d', bev=.02)
    for s in (-1, 1): box(6.0, .12, .12, (0, s * 2.8, .5), (0, rad(8) * s, 0), 'wood_d', bev=.02)
    box(6.8, 6.4, .25, (0, 0, 1.4), (0, rad(1.5), 0), 'wood', bev=.04)
    for i in range(9): box(.7, 6.5, .05, (-3.0 + i * .75, 0, 1.64), (0, rad(1.5), rg.uniform(-.02, .02)), 'wood_d' if i % 2 else 'wood', bev=.012)
    box(4.6, 4.2, 2.7, (0, .3, 1.65), (0, 0, rad(3)), 'rust_d', bev=.08, taper=.9)
    for k in range(4):                                                                     # patchwork walls
        r = (0, 0, k * pi / 2); L = 6.4 if k % 2 == 0 else 6.0; x = -L / 2
        while x < L / 2 - .3:
            w = rg.uniform(.9, 1.6); h = rg.uniform(1.5, 2.7)
            if k == 0 and -1.1 < x + w / 2 < 1.1: x += w * .9; continue
            ti = (rg.uniform(-.1, .1), 0, k * pi / 2 + rg.uniform(-.06, .06)); mm = rg.choice(pl)
            p = P((0,0,0), r, (x + w / 2, -(3.1 if k % 2 == 0 else 3.3), 1.6))
            box(w, .09, h, p, ti, mm, bev=.015)
            bolts([P(p, ti, (sx * (w / 2 - .1), -.06, zz)) for sx in (-1, 1) for zz in (.15, h - .15)], .04, 'steel')
            if rg.random() < .6: tube([P(p, ti, (0, -.02, h - .1)), P(p, ti, (rg.uniform(-.2, .2), -.25, h + .7))], .06, 'wood', radii=[1, .1], n=5, sub=1)
            if rg.random() < .35: box(w * .5, .05, h * .3, P(p, ti, (rg.uniform(-.2, .2), -.07, h * .3)), ti, rg.choice(pl), bev=.01)
            x += w * .9
    # gate + skull + cog
    for sx in (-1, 1): box(1.0, .12, 2.2, (sx * .52, -3.15, 1.65), (0, 0, sx * rad(-10)), 'steel_d', bev=.02); tube([(sx * 1.1, -3.1, 1.6), (sx * 1.2, -3.15, 4.2)], .14, 'wood_d', radii=[1, .8], n=7, sub=1)
    box(2.7, .2, .3, (0, -3.15, 3.9), (0, rad(4), 0), 'wood_d', bev=.04); skull((0, -3.35, 3.95), (rad(-10), 0, 0), 4.0)
    for sx in (-1, 1): horn((sx * .35, -3.2, 4.5), (sx, 0, .3), 1.1, .12, 'bone', .9, 6)
    ring(.9, .16, (2.3, -3.42, 3.0), (pi / 2, 0, 0), 'rust', n=6, seg=16); cyl(.25, .2, (2.3, -3.32, 3.0), (pi / 2, 0, 0), 'steel_d', n=8)
    for i in range(10): a = i * pi / 5; box(.26, .2, .3, (2.3 + cos(a) * 1.08, -3.42, 3.0 + sin(a) * 1.08 - .0), (0, -(a - pi / 2), 0), 'rust', bev=.03)
    for i in range(4): a = i * pi / 4; box(1.7, .08, .1, (2.3 - cos(a) * 0, -3.42, 3.0), (0, a, 0), 'rust_d', bev=.01) if False else tube([(2.3 - cos(a) * .8, -3.42, 3.0 - sin(a) * .8), (2.3 + cos(a) * .8, -3.42, 3.0 + sin(a) * .8)], .05, 'rust_d', n=4, sub=1)
    for i in range(8): box(1.6, .42, .07, (0, -3.6 - i * .28, 1.45 - i * .2), (rad(-36), 0, rg.uniform(-.04, .04)), 'wood_d' if i % 2 else 'wood', bev=.015)
    # watchtower
    for sx in (-1, 1):
        for sy in (-1, 1): tube([(-1.2 + sx * .8, .9 + sy * .8, 4.3), (-1.2 + sx * .7, .9 + sy * .7, 6.0), (-1.3 + sx * .75, .9 + sy * .75, 7.3)], .09, 'wood_d', n=6)
    box(2.3, 2.3, .14, (-1.25, .9, 7.3), (0, rad(-3), 0), 'wood', bev=.03)
    for k in range(4): r = (0, 0, k * pi / 2); box(2.2, .07, .7, P((-1.25, .9, 7.4), r, (0, -1.1, 0)), (rg.uniform(-.08, .08), 0, k * pi / 2), rg.choice(pl), bev=.015)
    for sx in (-1, 1):
        for sy in (-1, 1): box(.1, .1, 1.5, (-1.25 + sx * 1.0, .9 + sy * 1.0, 7.4), m='wood_d', bev=.015)
    box(3.0, 3.0, .9, (-1.25, .9, 8.85), (rad(5), rad(-7), .3), 'rust', bev=.03, taper=.12); ball(.16, (-1.25, .9, 8.6), 'lamp', sub=1)
    for i in range(9): box(.5, .05, .05, (-.05, .9, 4.5 + i * .34), (0, 0, pi / 2), 'wood', bev=0)
    for s in (-1, 1): box(.06, .06, 3.2, (-.05, .9 + s * .24, 4.3), m='wood_d', bev=0)
    tube([(-1.25, .9, 9.2), (-1.2, .9, 10.4)], .04, 'wood_d', n=5, sub=1); cloth(.9, .7, (-.72, .9, 10.35), (0, 0, 0), 'cloth_r', tat=.4, nx=5, nz=4, seed=2)
    # smokestacks
    for (x, y, h, r) in ((1.5, 1.3, 4.6, .34), (2.1, .2, 3.4, .26)):
        tube([(x, y, 4.2), (x + .15, y, 4.2 + h * .4), (x - .1, y + .1, 4.2 + h * .75), (x + .2, y, 4.2 + h)], r, 'rust', radii=[1.1, 1, .95, .9], n=9)
        ring(r + .03, .05, (x + .14, y, 4.2 + h * .4), m='steel_d', n=5, seg=10); cyl(r + .05, .22, (x + .2, y, 4.2 + h - .1), m='soot', n=9, bev=.03)
    box(1.6, 1.3, 1.0, (.4, -.4, 4.3), (0, 0, .3), 'goblin_g', bev=.05); cyl(.45, .5, (.4, -.4, 5.3), m='rust', n=9, r2=.3)
    tube([(.9, -.3, 4.8), (1.6, -.6, 5.2), (1.8, .1, 5.0), (2.1, .2, 4.6)], .1, 'steel_d', n=6)
    for sx in (-1, 1): ball(.13, (sx * 1.25, -3.3, 4.25), 'lamp', sub=1); ball(.14, (sx * 3.2, -3.2, 3.4), 'fire', sub=1)
    drum('rust', None, (-2.3, -1.5, 0)); drum('red', 'yellow', (-1.7, -1.9, 0)); box(.9, .9, .8, (2.2, -1.2, 0), (0, 0, .3), 'wood', bev=.03); box(.7, .7, .6, (2.0, .2, 0), (0, 0, -.2), 'wood_d', bev=.03)
    for i in range(10): a = i * .63; tube([(cos(a) * 3.6, sin(a) * 3.4, 1.5), (cos(a) * 4.6, sin(a) * 4.4, 2.1)], .08, 'wood', radii=[1, .1], n=5, sub=1)

def hq_spirit():
    mb, sd = 'marble', 'stone_d'
    box(8.2, 8.2, .4, m=sd, bev=.06); box(7.3, 7.3, .4, (0,0,.4), m=mb, bev=.06); box(6.5, 6.5, .4, (0,0,.8), m=sd, bev=.06)
    box(3.9, 3.9, 3.7, (0, .2, 1.2), m=sd, bev=.06)
    poly(arch_pts(1.9, 1.7, 1.0), .3, (0, -1.8, 1.2), m=mb, bev=.05); poly(arch_pts(1.4, 1.6, .8), .12, (0, -1.95, 1.2), m='ghost', bev=0)
    for i in range(5): box(.05, .1, 2.3 - abs(i - 2) * .35, (-.5 + i * .25, -2.05, 1.2), m='iron', bev=0)
    box(1.5, .08, .06, (0, -2.05, 2.3), m='iron', bev=0)
    pos = [(x, -2.75) for x in (-2.75, -1.65, -.9, .9, 1.65, 2.75)] + [(x, 2.75) for x in (-2.75, -.9, .9, 2.75)] + [(s * 2.75, y) for s in (-1, 1) for y in (-.95, .9)]
    for i, (x, y) in enumerate(pos):
        box(.8, .8, .18, (x, y, 1.2), m=mb, bev=.04); cyl(.3, 3.3 if i != 4 else 1.4, (x, y, 1.38), m=mb, n=16, r2=.26, flute=.08, bev=0)
        if i != 4: box(.76, .76, .2, (x, y, 4.68), m=mb, bev=.05)
        else: rock(.6, .6, .4, (x, y, 2.6), mb, 3, sub=1); cyl(.27, 1.3, (x + .6, y - 1.2, .55), (rad(90), 0, rad(30)), mb, n=16, flute=.08, bev=.02)
    box(6.5, 6.5, .5, (0, 0, 4.88), m=mb, bev=.06); box(6.8, 6.8, .16, (0, 0, 5.38), m=sd, bev=.05)
    for s in (-1, 1):
        poly([(-3.3, 0), (3.3, 0), (0, 1.5)], .4, (0, s * 3.0, 5.54), m=mb, bev=.05); poly([(-2.5, .2), (2.5, .2), (0, 1.25)], .1, (0, s * 3.22, 5.54), m=sd, bev=0)
        box(3.75, 6.3, .16, (s * 1.62, 0, 6.2), (0, s * rad(24.4), 0), sd, bev=.04)
    skull((0, -3.3, 5.95), (0, 0, 0), 3.2, mb)
    cyl(1.75, .9, (0, .2, 6.3), m=mb, n=20, bev=.06)
    for i in range(10): a = i * pi / 5; box(.25, .08, .55, (cos(a) * 1.76, .2 + sin(a) * 1.76, 6.5), (0, 0, a + pi / 2), 'ghost', bev=0)
    ball(1.7, (0, .2, 7.2), sd, sub=3, half=True, sc=(1, 1, .9)); ring(1.72, .08, (0, .2, 7.2), m=mb, n=6, seg=24)
    cyl(.25, .4, (0, .2, 8.65), m=mb, n=10, bev=.04); flame((0, .2, 9.0), 1.3, .4, 'ghost', 2)
    ring(.6, .04, (0, .2, 9.4), (rad(90), 0, 0), 'iron', n=5, seg=16); ring(.6, .04, (0, .2, 9.4), (rad(90), 0, rad(90)), 'iron', n=5, seg=16)
    for sx in (-1, 1):
        box(.7, .7, .3, (sx * 3.6, -3.6, .4), m=sd, bev=.05); box(.48, .48, 2.6, (sx * 3.6, -3.6, .7), m=sd, bev=.03, taper=.55); box(.26, .26, .34, (sx * 3.6, -3.6, 3.3), m='ghost', bev=.02, taper=.06)
        for i in range(3):
            x = sx * (1.5 + i * .65); box(.45, .14, .7 - i * .1, (x, -3.75, .4), (rad(rr(-10, 6)), 0, rr(-.1, .1)), sd, bev=.04); poly(arch_pts(.45, .0, .22, 3), .14, (x, -3.75, 1.08 - i * .1), m=sd, bev=.02) if False else None
        for i in range(6):
            y = -2.6 + i * 1.05; cyl(.035, 1.1, (sx * 3.95, y, .4), m='iron', n=5, bev=0); ball(.06, (sx * 3.95, y, 1.55), 'iron', sub=1, sc=(1, 1, 1.8))
        box(.05, 5.4, .05, (sx * 3.95, 0, 1.3), m='iron', bev=0); box(.05, 5.4, .05, (sx * 3.95, 0, .7), m='iron', bev=0)
        ball(.22, (sx * 2.2, -3.4, 3.2 + sx * .5), 'ghost', sub=2, nz=.2); ball(.16, (sx * 3.0, 1.0, 6.4), 'ghost', sub=1)
    for i in range(3): box(2.6 - i * .2, .45, .4, (0, -4.5 + i * .42, i * .4 - .4 + .4), m=mb if i % 2 else sd, bev=.05)

def hq_alien():
    for i in range(9):
        a = i * .7 + .1; c, s = cos(a), sin(a); L = 3.6 + .6 * sin(i * 2.1)
        tube([(c * .8, s * .8, 1.9), (c * 2.0, s * 2.0, 1.2), (c * L * .8, s * L * .8, .35), (c * L * 1.12, s * L * 1.12, -.15)], .42, 'flesh_d', radii=[1.2, 1, .7, .25], n=8, sub=5)
    ball(2.7, (0, 0, 4.4), 'flesh', sub=3, sc=(1, 1, 1.45), nz=.07, freq=1.5, seed=3)
    ball(2.0, (0, 0, 1.5), 'flesh_d', sub=2, sc=(1.25, 1.25, .8), nz=.15, seed=6)
    for i in range(8):
        a = i * pi / 4 + .39; c, s = cos(a), sin(a)
        tube([(c * 1.9, s * 1.9, 1.4), (c * 2.78, s * 2.78, 3.6), (c * 2.45, s * 2.45, 6.0), (c * 1.1, s * 1.1, 7.9), (0, 0, 8.3)], .16, 'flesh_d', radii=[1.3, 1, .8, .5, .3], n=6, sub=5)
        for k in range(4):
            z = 2.9 + k * 1.15; rad_ = 2.7 * math.sqrt(max(0, 1 - ((z - 4.4) / (2.7 * 1.45)) ** 2)); a2 = a + pi / 8
            ball(.2 - k * .02, (cos(a2) * rad_ * 1.0, sin(a2) * rad_ * 1.0, z), 'aglow', sub=1, sc=(1, 1, 1.5))
    for i in range(5):
        a = i * 2 * pi / 5 + pi / 2 + pi / 5; c, s = cos(a), sin(a)
        tube([(c * 4.0, s * 4.0, -.1), (c * 4.3, s * 4.3, 2.6), (c * 3.9, s * 3.9, 5.6), (c * 2.4, s * 2.4, 8.2), (c * 1.1, s * 1.1, 9.5)], .42, 'chrome', radii=[1.3, 1, .8, .5, .03], n=10, flat=.5, sub=6)
        ball(.55, (c * 4.0, s * 4.0, .05), 'chrome', sub=2, sc=(1.2, 1.2, .5)); ball(.16, (c * 4.33, s * 4.33, 2.6), 'aglow', sub=1, sc=(1, 1, 2.5))
    ring(3.25, .1, (0, 0, 6.6), (rad(9), rad(4), 0), 'chrome', n=6, seg=30, flat=2.2)
    for i in range(6): a = i * pi / 3; ball(.14, (cos(a) * 3.25, sin(a) * 3.25, 6.6 + sin(a) * .5 - cos(a) * .22), 'aglow', sub=1)
    ring(.95, .2, (0, -2.5, 2.5), (rad(75), 0, 0), 'flesh_d', n=7, seg=14, flat=1.3); ball(.85, (0, -2.4, 2.5), 'aglow', sub=2, sc=(1, .2, 1.25), nz=.15, seed=2)
    for i in range(7):
        a = i * .9 + .5; d = rr(3.0, 4.4); ball(rr(.25, .45), (cos(a) * d, sin(a) * d, .2), 'flesh', sub=2, sc=(1, 1, 1.3), nz=.1, seed=i); ball(.1, (cos(a) * d, sin(a) * d, .65), 'aglow', sub=1)
    ball(.5, (0, 0, 8.4), 'aglow', sub=2, sc=(1, 1, 1.3))

HQS = {'human': hq_human, 'elf': hq_elf, 'slime': hq_slime, 'demon': hq_demon, 'reptile': hq_reptile, 'goblin': hq_goblin, 'spirit': hq_spirit, 'alien': hq_alien}

# ================================================================ TURRETS (base in root, rotating part in group 'turret', front = -Y)
def t_human():
    cyl(1.2, .3, m='concrete', n=10, bev=.06); cyl(.95, .5, (0,0,.3), m='concrete', n=10, r2=.8, bev=.05); cyl(.62, .12, (0,0,.8), m='steel_d', n=14, bev=.03)
    for i in range(5): a = i * 1.257 + .6; bag(.6, .32, .22, (cos(a) * 1.12, sin(a) * 1.12, .0), (0, 0, a + pi / 2), 'canvas', i); bag(.55, .3, .2, (cos(a + .3) * 1.1, sin(a + .3) * 1.1, .18), (0, 0, a + .3 + pi / 2), 'sand', i + 5)
    group('turret', (0, 0, .92))
    cyl(.55, .16, (0,0,.92), m='steel_d', n=14, bev=.03); box(.95, 1.15, .62, (0, .1, 1.05), m='olive', bev=.07, tx=.82, ty=.85)
    box(1.25, .1, .85, (0, -.52, 1.0), (rad(-12), 0, 0), 'olive', bev=.03); box(.3, .14, .4, (0, -.56, 1.2), (rad(-12), 0, 0), 'black', bev=.02)
    for sx in (-1, 1):
        cyl(.055, 1.35, (sx * .2, -.5, 1.36), (rad(90), 0, 0), 'steel_d', n=8, bev=.01); cyl(.085, .4, (sx * .2, -.55, 1.36), (rad(90), 0, 0), 'steel', n=8, bev=.015)
        cyl(.08, .16, (sx * .2, -1.72, 1.36), (rad(90), 0, 0), 'steel_d', n=8, bev=.015)
        box(.28, .5, .42, (sx * .62, .15, 1.15), m='steel_d', bev=.04); tube([(sx * .55, 0, 1.4), (sx * .4, -.3, 1.45), (sx * .2, -.45, 1.4)], .035, 'brass', n=5)
    box(.3, .3, .12, (0, .35, 1.67), m='steel_d', bev=.03); cyl(.02, .7, (.3, .5, 1.6), m='steel', n=4, bev=0); ball(.05, (0, -.2, 1.72), 'hell', sub=1)
    empty('muzzle', (0, -1.9, 1.36))
def t_elf():
    cyl(.9, .2, m='elfw', n=20, bev=.05); ring(.72, .04, (0,0,.21), m='jade', n=5, seg=20)
    tube([(0,0,.2), (0,0,.7), (0,0,1.15)], .3, 'elfw', radii=[1.3, .55, .8], n=12)
    for i in range(3): a = i * 2.094; tube([(cos(a) * .75, sin(a) * .75, .2), (cos(a) * .5, sin(a) * .5, .75), (cos(a) * .2, sin(a) * .2, 1.1)], .1, 'elfw', radii=[1, .7, .4], n=6, flat=.4)
    group('turret', (0, 0, 1.2))
    ball(.3, (0, 0, 1.35), 'gold', sub=2, sc=(1, 1, .7))
    for sx in (-1, 1):
        tube([(sx * .15, .25, 1.4), (sx * .5, 0, 1.75), (sx * .42, -.8, 1.8), (sx * .12, -1.5, 1.7)], .12, 'elfw', radii=[1, 1, .7, .1], n=8, flat=.4)
        tube([(sx * .15, .25, 1.4), (sx * .45, .5, 1.2), (sx * .3, .9, 1.5)], .09, 'elfw', radii=[1, .8, .1], n=6, flat=.4)
    shard(.16, 1.5, (0, .35, 1.72), (rad(90), 0, 0), 'crystal'); ball(.2, (0, .25, 1.72), 'jade', sub=2)
    ring(.3, .03, (0, -.5, 1.72), (rad(90), 0, 0), 'gold', n=5, seg=14); ring(.22, .025, (0, -.85, 1.72), (rad(90), 0, 0), 'gold', n=5, seg=12)
    empty('muzzle', (0, -1.2, 1.72))
def t_slime():
    ball(1.2, (0,0,-.05), 'slime_d', sub=2, sc=(1, 1, .45), nz=.25, seed=2)
    for i in range(5): a = i * 1.257; tube([(cos(a) * .4, sin(a) * .4, .4), (cos(a) * 1.0, sin(a) * 1.0, .25), (cos(a) * 1.45, sin(a) * 1.45, -.05)], .16, 'slime_d', radii=[1, .8, .3], n=6); ball(.15, (cos(a + .6) * .85, sin(a + .6) * .85, .3), 'tox', sub=1)
    tube([(0,0,.3), (0,0,.75), (0,0,1.0)], .42, 'slime_d', radii=[1.2, .8, .9], n=10)
    group('turret', (0, 0, 1.0))
    ball(.62, (0, .1, 1.4), 'slime', sub=3, sc=(1, 1.15, .95), nz=.1, seed=4)
    tube([(0, -.3, 1.45), (0, -.8, 1.5), (0, -1.25, 1.48), (0, -1.5, 1.5)], .26, 'slime_d', radii=[1.2, .85, .8, 1.05], n=10)
    ring(.27, .07, (0, -1.5, 1.5), (rad(90), 0, 0), 'slime', n=6, seg=12); ball(.2, (0, -1.46, 1.5), 'tox', sub=1, sc=(1, .4, 1))
    for i in range(5): a = i * 1.257; ball(.16, (cos(a) * .5, .15 + sin(a) * .5, 1.75), 'tox', sub=1)
    for s in (-1, 1): tube([(s * .5, .2, 1.3), (s * .8, .4, 1.0), (s * .6, .3, .7)], .07, 'slime', n=5)
    empty('muzzle', (0, -1.6, 1.5))
def t_demon():
    rock(2.0, 2.0, .5, (0,0,-.05), 'obsidian', 4, sub=2, cuts=8); box(.9, .9, 1.0, (0,0,.2), m='obsidian', bev=.07, taper=.65)
    for i in range(6): a = i * 1.047; horn((cos(a) * .55, sin(a) * .55, .35), (cos(a), sin(a), .5), .9, .1, 'iron', .7, 5)
    for k in range(4): box(.08, .5, .05, P((0,0,0), (0,0,k * pi / 2), (0, -.48, .7)), (rad(75), 0, k * pi / 2), 'hell', bev=0)
    group('turret', (0, 0, 1.2))
    cyl(.4, .12, (0,0,1.2), m='iron', n=10, bev=.03); skull((0, .1, 1.3), (rad(-5), 0, 0), 5.2, 'obsidian')
    ball(.2, (0, -.42, 1.56), 'hell', sub=1, sc=(1.6, .5, 1.2))
    for sx in (-1, 1): horn((sx * .4, .2, 2.0), (sx, .1, .4), 1.2, .15, 'bone', .9, 7); ball(.09, (sx * .22, -.44, 1.9), 'hell', sub=1)
    cyl(.17, 1.0, (0, -.4, 1.5), (rad(90), 0, 0), 'iron', n=8, bev=.02); cyl(.22, .15, (0, -1.3, 1.5), (rad(90), 0, 0), 'obsidian', n=8, bev=.03)
    for i in range(4): a = i * pi / 2 + pi / 4; horn((cos(a) * .2, -1.38, 1.5 + sin(a) * .2), (cos(a) * .5, -1, sin(a) * .5), .4, .05, 'iron', 0, 4)
    ball(.14, (0, -1.44, 1.5), 'lava', sub=1, sc=(1, .4, 1)); empty('muzzle', (0, -1.6, 1.5))
def t_reptile():
    box(1.9, 1.9, .3, m='stone_d', bev=.05); box(1.4, 1.4, .5, (0,0,.3), m='jungle', bev=.05, taper=.85); box(1.0, 1.0, .35, (0,0,.8), m='stone_d', bev=.05)
    for k in range(4): r = (0, 0, k * pi / 2); cyl(.2, .06, P((0,0,0), r, (0, -.68, .55)), (pi / 2, 0, k * pi / 2), 'jade', n=8, bev=.015)
    ball(.4, (.7, .7, .25), 'moss', sub=1, sc=(1.2, 1, .3), nz=.4)
    group('turret', (0, 0, 1.15))
    cyl(.42, .12, (0,0,1.15), m='gold', n=12, bev=.03)
    tube([(0, .7, 1.45), (0, .1, 1.6), (0, -.6, 1.62), (0, -1.1, 1.55)], .3, 'jungle', radii=[.7, 1, .95, .8], n=10)            # serpent neck/head
    box(.5, .6, .22, (0, -1.5, 1.6), (rad(-6), 0, 0), 'jungle', bev=.08, ty=.7); box(.44, .55, .1, (0, -1.47, 1.42), (rad(14), 0, 0), 'stone_d', bev=.04, ty=.7)
    for sx in (-1, 1):
        ball(.07, (sx * .24, -1.25, 1.78), 'jade', sub=1); box(.04, .04, .16, (sx * .16, -1.72, 1.47), m='bone', bev=0, taper=.1)
        tube([(sx * .25, -.3, 1.7), (sx * .95, -.1, 1.85), (sx * 1.15, .45, 1.8)], .06, 'wood', radii=[1.2, 1, .5], n=6)               # ballista arms
        tube([(sx * 1.15, .45, 1.8), (0, .75, 1.72)], .012, 'rope', n=4, sub=1)
        for k in range(4): box(.08, .45, .4 - k * .05, (sx * .12, -.6 + k * .3, 1.85), (rad(-30), 0, 0), 'gold' if k % 2 else 'jungle', bev=.025)
    ball(.14, (0, -1.6, 1.56), 'lava', sub=1, sc=(1, .5, .6)); empty('muzzle', (0, -1.85, 1.56))
def t_goblin():
    for i in range(3): a = i * 2.094 + .5; tube([(cos(a) * 1.15, sin(a) * 1.15, -.05), (cos(a) * .6, sin(a) * .6, .55), (cos(a) * .25, sin(a) * .25, 1.05)], .1, 'wood_d', n=6); box(.45, .45, .06, (cos(a) * 1.15, sin(a) * 1.15, 0), (0, 0, a), 'rust', bev=.015)
    box(.9, .8, .14, (0, 0, 1.0), (0, rad(3), .2), 'rust_d', bev=.03); drum('rust', None, (.55, .6, 0)); box(.6, .5, .4, (-.6, .5, 0), (0, 0, .4), 'wood', bev=.03)
    tube([(.3, .2, .5), (0, -.1, .3), (-.3, .1, .6)], .03, 'rope', n=4)
    group('turret', (0, 0, 1.15))
    cyl(.34, .12, (0,0,1.14), m='steel_d', n=9, bev=.03); box(.6, 1.0, .5, (0, .15, 1.26), (0, rad(-2), 0), 'goblin_g', bev=.05)
    box(1.3, .08, .95, (.05, -.4, 1.1), (rad(-8), 0, rad(4)), 'rust', bev=.02); box(.5, .06, .4, (-.3, -.46, 1.5), (rad(-8), 0, rad(-12)), 'steel_d', bev=.015)
    bolts([(x, -.47, z) for x in (-.5, .55) for z in (1.25, 1.9)], .04, 'steel')
    tube([(0, -.3, 1.55), (0, -1.1, 1.58), (.02, -1.95, 1.54)], .11, 'steel_d', radii=[1.2, 1, 1], n=8); cyl(.17, .3, (.02, -2.25, 1.53), (rad(-91), 0, 0), 'rust', n=8, bev=.03)
    for i in range(3): ring(.14, .03, (0, -.8 - i * .3, 1.57), (rad(90), 0, 0), 'rust', n=4, seg=8)
    cyl(.3, .22, (.42, .1, 1.4), (0, rad(90), 0), 'rust_d', n=10, bev=.03); cyl(.07, .5, (-.2, .5, 1.76), m='rust', n=6, r2=.09); ball(.07, (.25, .45, 1.8), 'fire', sub=1)
    for i in range(3): tube([(-.5 + i * .5, -.42, 2.0), (-.5 + i * .5, -.5, 2.35)], .05, 'wood', radii=[1, .1], n=4, sub=1)
    empty('muzzle', (.02, -2.3, 1.53))
def t_spirit():
    box(1.7, 1.7, .25, m='stone_d', bev=.05); box(1.3, 1.3, .25, (0,0,.25), m='marble', bev=.05); box(.75, .75, .8, (0,0,.5), m='stone_d', bev=.04, taper=.8)
    for sx in (-1, 1):
        for sy in (-1, 1): cyl(.08, .9, (sx * .5, sy * .5, .5), m='marble', n=8, flute=.1, bev=0); ball(.1, (sx * .5, sy * .5, 1.45), 'ghost', sub=1)
    skull((0, -.36, .75), (0, 0, 0), 1.6, 'marble')
    group('turret', (0, 0, 1.3))
    cyl(.3, .1, (0,0,1.3), m='iron', n=10, bev=.02)
    for sx in (-1, 1): tube([(sx * .2, 0, 1.38), (sx * .62, 0, 1.6), (sx * .66, 0, 2.1), (sx * .3, 0, 2.5)], .05, 'iron', radii=[1.3, 1, 1, .3], n=6)
    ring(.5, .04, (0, 0, 1.95), (rad(90), 0, 0), 'iron', n=5, seg=18); ring(.5, .04, (0, 0, 1.95), (0, rad(90), 0), 'iron', n=5, seg=18)
    ball(.34, (0, 0, 1.95), 'ghost', sub=2, nz=.12, seed=2); flame((0, 0, 2.15), .6, .2, 'ghost', 3)
    for i in range(3): tube([(0, -.5, 1.95), (0, -.9 - i * .1, 1.95 + (i - 1) * .22)], .035, 'iron', radii=[1, .2], n=4, sub=1)
    ball(.09, (0, -.62, 1.95), 'ghost', sub=1); empty('muzzle', (0, -.75, 1.95))
def t_alien():
    for i in range(3):
        a = i * 2.094 + pi / 6; c, s = cos(a), sin(a)
        tube([(c * 1.3, s * 1.3, -.05), (c * 1.05, s * 1.05, .7), (c * .35, s * .35, 1.0)], .16, 'chrome', radii=[.5, 1, .9], n=8, flat=.55); ball(.2, (c * 1.3, s * 1.3, .02), 'chrome', sub=1, sc=(1.2, 1.2, .5))
    ball(.5, (0, 0, .25), 'flesh_d', sub=2, sc=(1.2, 1.2, .7), nz=.2, seed=3); tube([(0,0,.4), (0,0,.8), (0,0,1.05)], .22, 'flesh_d', radii=[1.3, .9, 1.1], n=8)
    group('turret', (0, 0, 1.1))
    ball(.52, (0, .15, 1.5), 'flesh', sub=3, sc=(.95, 1.35, .9), nz=.08, seed=5)
    tube([(0, -.3, 1.52), (0, -.9, 1.55), (0, -1.45, 1.52)], .2, 'chrome', radii=[1.2, .8, .9], n=10)
    for i in range(3): a = i * 2.094 + pi / 2; tube([(cos(a) * .2, -1.4, 1.52 + sin(a) * .2), (cos(a) * .32, -1.75, 1.52 + sin(a) * .32), (cos(a) * .12, -2.05, 1.52 + sin(a) * .12)], .05, 'chrome', radii=[1, .8, .1], n=5)
    ball(.15, (0, -1.5, 1.52), 'aglow', sub=1, sc=(1, 1.5, 1))
    for s in (-1, 1):
        for k in range(3): ball(.09, (s * .42, -.1 + k * .28, 1.72), 'aglow', sub=1)
        tube([(s * .3, .5, 1.5), (s * .7, .9, 1.9), (s * .5, 1.3, 2.3)], .07, 'flesh_d', radii=[1, .7, .1], n=5)
    empty('muzzle', (0, -1.8, 1.52))
TURRETS = {'human': t_human, 'elf': t_elf, 'slime': t_slime, 'demon': t_demon, 'reptile': t_reptile, 'goblin': t_goblin, 'spirit': t_spirit, 'alien': t_alien}

# ================================================================ BUILDING KIT (1.5 m grid; walls run along X, outside face = -Y)
TH = {'ind': dict(w='concrete', t='concrete_d', a='steel_d', g='lamp'), 'stone': dict(w='stone', t='stone_d', a='iron', g='lamp'), 'alien': dict(w='flesh', t='flesh_d', a='chrome', g='aglow')}
WT = .3
def panel(th, x0, x1, z0, z1, seed=0, d=WT):
    T = TH[th]; w = x1 - x0; h = z1 - z0; cx = (x0 + x1) / 2; rg = random.Random(seed * 13 + int(x0 * 10) + int(z0 * 100))
    if w < .02 or h < .02: return
    if th == 'ind':
        box(w, d, h, (cx, 0, z0), m=T['w'], bev=.015)
    elif th == 'stone':
        nr = max(1, round(h / .46)); bh = h / nr
        for r in range(nr):
            nb = max(1, round(w / .5)); off = (r + int(z0 / .46 + .5)) % 2
            xs = [x0 + w * i / nb for i in range(nb + 1)]
            if off and nb > 1: xs = [x0] + [x + w / nb / 2 for x in xs[:-1]] + [x1]
            for i in range(len(xs) - 1):
                bw = xs[i + 1] - xs[i]
                if bw < .03: continue
                box(bw - .012, d + rg.uniform(-.03, .02), bh - .012, ((xs[i] + xs[i + 1]) / 2, 0, z0 + r * bh), m=T['w'] if rg.random() < .7 else T['t'], bev=.022)
    else:
        slab(w, d * .8, h, (cx, 0, z0), m=T['w'], cuts=max(2, int(max(w, h) / .35)), nz=.035, freq=2.5, seed=seed)

def trims(th, broken=False, door=False):
    T = TH[th]
    if th == 'ind':
        if not door: box(1.5, WT + .08, .22, m=T['t'], bev=.02)
        else:
            for s in (-1, 1): box(.3, WT + .08, .22, (s * .6, 0, 0), m=T['t'], bev=.02)
        box(.14, WT + .1, 3.2 if not broken else 2.3, (-.75 + .07, 0, 0), m=T['a'], bev=.015)
        bolts([(-.68, s * (WT / 2 + .05), z) for s in (-1, 1) for z in (.4, 1.2, 2.0)] + ([] if broken else [(-.68, s * (WT / 2 + .05), 2.8) for s in (-1, 1)]), .028, 'steel')
        if not broken: box(1.5, WT + .06, .14, (0, 0, 3.06), m=T['a'], bev=.02)
        for sd in (-1, 1):
            for z in ((.95, 2.45) if not broken else (.5,)):
                if door and z < 2.2: continue
                box(1.34, .025, .04, (.07, sd * (WT / 2 + .005), z), m='concrete_d', bev=0)
    elif th == 'stone':
        if not door: box(1.5, WT + .1, .26, m=T['t'], bev=.03)
        else:
            for s in (-1, 1): box(.3, WT + .1, .26, (s * .6, 0, 0), m=T['t'], bev=.03)
        if not broken:
            box(1.5, WT + .12, .16, (0, 0, 3.04), m=T['t'], bev=.03)
            for i in range(5): box(.14, WT + .16, .1, (-.6 + i * .3, 0, 2.93), m=T['t'], bev=.015)
    else:
        for s in (-1, 1):
            tube([(-.75, s * (WT / 2 - .02), 0), (-.7, s * (WT / 2 + .03), 1.2), (-.75, s * (WT / 2 - .02), 2.3 if broken else 3.2)], .07, T['t'], radii=[1.4, .8, 1.2], n=6, sub=4)
            if not door: tube([(-.75, s * (WT / 2 - .03), .06), (0, s * (WT / 2 + .02), .1), (.75, s * (WT / 2 - .03), .06)], .07, T['t'], radii=[1.2, .9, 1.2], n=6, sub=3)
            for z in ((.75, 1.5, 2.3, 2.85) if not (broken or door) else ((2.6, 2.9) if door else (.45,))):
                tube([(-.72, s * (WT / 2 - .0), z), (-.2, s * (WT / 2 + .05), z + .08), (.3, s * (WT / 2 + .04), z - .05), (.72, s * (WT / 2 - .0), z + .03)], .045, T['t'], radii=[.6, 1.2, 1, .6], n=5, sub=3, flat=.5)
            if not broken: tube([(-.75, s * (WT / 2 - .03), 3.14), (0, s * (WT / 2 + .01), 3.1), (.75, s * (WT / 2 - .03), 3.14)], .06, T['t'], radii=[1.2, .9, 1.2], n=6, sub=3)

def k_wall(th, kind):
    T = TH[th]
    if kind == '':
        panel(th, -.75, .75, 0, 3.2, 1); trims(th)
        if th == 'ind':
            tube([(.45, -WT / 2 - .05, .22), (.45, -WT / 2 - .05, 1.6), (.2, -WT / 2 - .05, 1.9), (.2, -WT / 2 - .05, 3.06)], .035, 'rust', n=6)
            for z in (.8, 2.5): box(.12, .05, .05, (.45 if z < 1 else .2, -WT / 2 - .04, z), m='steel_d', bev=.008)
            box(.5, .02, .34, (-.2, -WT / 2 - .012, 1.5), m='concrete_d', bev=0); box(1.36, .03, .05, (.07, WT / 2 + .01, 1.6), m='concrete_d', bev=0)
        elif th == 'stone':
            box(.2, .12, 2.7, (.35, -WT / 2 - .04, .26), m=T['t'], bev=.03, ty=.4)
        else:
            for i, (x, z) in enumerate(((.25, 1.0), (-.2, 1.9), (.35, 2.6))): ball(.08, (x, -WT / 2 - .02, z), 'aglow', sub=1, sc=(1, .5, 1.4))
            tube([(-.4, -WT / 2 - .02, .1), (.1, -WT / 2 - .05, 1.3), (-.1, -WT / 2 - .04, 2.2), (.4, -WT / 2 - .02, 3.1)], .04, T['t'], radii=[1.3, .8, .8, 1.2], n=5, sub=4)
    elif kind == 'window':
        panel(th, -.75, .75, 0, 1.15, 2); panel(th, -.75, -.38, 1.15, 2.3, 3); panel(th, .38, .75, 1.15, 2.3, 4); panel(th, -.75, .75, 2.3, 3.2, 5); trims(th)
        if th == 'ind':
            box(.86, WT + .1, .08, (0, 0, 1.1), m=T['a'], bev=.015); box(.86, WT + .1, .08, (0, 0, 2.28), m=T['a'], bev=.015)
            for s in (-1, 1): box(.06, WT + .08, 1.12, (s * .4, 0, 1.17), m=T['a'], bev=.012)
            for x in (-.13, .13): box(.03, .03, 1.1, (x, 0, 1.18), m='steel_d', bev=0)
            box(.4, .04, 1.05, (.52, -WT / 2 - .14, 1.2), (0, 0, rad(-50)), 'rust', bev=.01)
        elif th == 'stone':
            box(.96, WT + .14, .1, (0, 0, 1.08), m=T['t'], bev=.025)
            poly([(-.48, 0), (-.48, .2), (0, .5), (.48, .2), (.48, 0), (.38, 0), (.38, .12), (0, .36), (-.38, .12), (-.38, 0)], WT + .08, (0, 0, 2.3 - .2 + .0), m=T['t'], bev=.015) if False else box(.96, WT + .1, .14, (0, 0, 2.26), m=T['t'], bev=.03)
            box(.035, .035, 1.1, (0, 0, 1.17), m='iron', bev=0); box(.76, .035, .035, (0, 0, 1.75), m='iron', bev=0)
        else:
            pts = [(cos(a) * .4, 0, 1.72 + sin(a) * .58) for a in [i * pi / 5 for i in range(10)]]; tube(pts + pts[:1], .07, T['t'], n=6, sub=2, cap=False)
            for a in (.5, 2.2, 3.9, 5.4): ball(.05, (cos(a) * .42, -.08, 1.72 + sin(a) * .6), 'aglow', sub=1)
    elif kind == 'door':
        panel(th, -.75, -.47, 0, 2.15, 6); panel(th, .47, .75, 0, 2.15, 7); panel(th, -.75, .75, 2.15, 3.2, 8); trims(th, door=True)
        if th == 'ind':
            for s in (-1, 1): box(.08, WT + .1, 2.15, (s * .49, 0, 0), m=T['a'], bev=.015)
            box(1.06, WT + .1, .1, (0, 0, 2.12), m=T['a'], bev=.015); box(.9, .05, 2.05, (-.3, -WT / 2 - .42, .03), (0, 0, rad(-72)), 'rust', bev=.012)
            box(.3, .03, .12, (0, -WT / 2 - .02, 2.45), m='lamp', bev=0)
        elif th == 'stone':
            for s in (-1, 1): box(.12, WT + .14, 2.1, (s * .5, 0, 0), m=T['t'], bev=.03)
            poly([(-.58, 0), (-.58, .14), (0, .5), (.58, .14), (.58, 0)], WT + .14, (0, 0, 2.1), m=T['t'], bev=.03)
            box(.86, .07, 2.0, (-.28, -WT / 2 - .4, .03), (0, 0, rad(-70)), 'wood_d', bev=.015)
        else:
            for s in (-1, 1): tube([(s * .5, 0, 0), (s * .56, 0, 1.1), (s * .4, 0, 2.0), (0, 0, 2.22)], .1, T['t'], radii=[1.3, 1, .9, .8], n=7, sub=4)
            ball(.07, (0, -.1, 2.3), 'aglow', sub=1, sc=(1.5, .6, 1))
    else:  # broken
        hs = [2.5, 2.1, 1.3, .7, 1.0]
        for i, h in enumerate(hs): panel(th, -.75 + i * .3, -.45 + i * .3, 0, h, 9 + i)
        trims(th, broken=True)
        for i, h in enumerate(hs): rock(.34, WT + .04, .3, (-.6 + i * .3, 0, h - .14), T['w'], 20 + i, sub=1)
        for i in range(3): rock(rr(.25, .5), rr(.2, .4), rr(.15, .3), (rr(-.2, .6), -WT / 2 - rr(.2, .5), 0), T['w'] if i else T['t'], 30 + i, sub=1)
        for x in (.0, .3, .55):
            tube([(x, 0, .7), (x + rr(-.08, .08), rr(-.08, .08), 1.5), (x + rr(-.2, .2), rr(-.2, .2), 1.9)], .014 if th != 'alien' else .03, 'rust' if th == 'ind' else ('iron' if th == 'stone' else T['t']), radii=[1, 1, .4], n=4)

def k_corner(th):
    T = TH[th]
    if th == 'ind':
        box(.42, .42, 3.25, m='concrete_d', bev=.03)
        for sx in (-1, 1):
            for sy in (-1, 1): box(.07, .07, 3.25, (sx * .2, sy * .2, 0), m=T['a'], bev=.01)
        for z in (.3, 1.6, 2.9): box(.48, .48, .08, (0, 0, z), m=T['a'], bev=.015)
    elif th == 'stone':
        for i in range(7): box(.5 if i % 2 else .42, .42 if i % 2 else .5, 3.2 / 7 - .012, (0, 0, i * 3.2 / 7), m=T['t'] if i % 2 else T['w'], bev=.025)
        box(.54, .54, .12, (0, 0, 3.14), m=T['t'], bev=.03)
    else:
        tube([(0, 0, 0), (.03, 0, .9), (-.03, .02, 2.2), (0, 0, 3.25)], .2, T['t'], radii=[1.4, .9, .9, 1.3], n=9, sub=4)
        for z in (.5, 1.6, 2.7): ring(.2, .03, (0, 0, z), m='chrome', n=5, seg=10)
        ball(.07, (-.12, -.12, 1.6), 'aglow', sub=1)

def k_roof(th, broken=False):
    T = TH[th]
    def plate(x0, x1, y0, y1, sd=0):
        w = x1 - x0; d = y1 - y0; cx = (x0 + x1) / 2; cy = (y0 + y1) / 2
        if th == 'ind':
            box(w, d, .14, (cx, cy, 0), m='concrete_d', bev=.015)
            n = max(1, round(w / .3))
            for i in range(n): box(.1, d - .02, .05, (x0 + (i + .5) * w / n, cy, .14), m=T['a'], bev=.012)
        elif th == 'stone':
            box(w, d, .1, (cx, cy, 0), m='wood_d', bev=.012); n = max(1, round(d / .3))
            for i in range(n): box(w - .005, d / n + .06, .04, (cx, y0 + (i + .5) * d / n, .11), (rad(7), 0, 0), 'tile', bev=.012)
        else:
            slab(w, d, .16, (cx, cy, 0), m=T['t'], cuts=4, nz=.0, seed=sd); 
            ball(min(w, d) * .5, (cx, cy, .1), T['w'], sub=2, sc=(w / min(w, d) * .9, d / min(w, d) * .9, .22), nz=.2, seed=sd)
    if not broken:
        plate(-.75, .75, -.75, .75)
        if th == 'ind': box(.36, .36, .26, (.3, .25, .14), m=T['a'], bev=.03); cyl(.1, .2, (.3, .25, .4), m='rust', n=7, bev=.02)
        if th == 'alien': ball(.08, (.2, -.3, .3), 'aglow', sub=1); tube([(-.75, 0, .12), (0, .1, .26), (.75, 0, .12)], .05, 'flesh', n=5)
    else:
        plate(-.75, -.2, -.75, .75, 1); plate(-.2, .75, .3, .75, 2); plate(.35, .75, -.75, .3, 3)
        beam = 'steel_d' if th == 'ind' else ('wood_d' if th == 'stone' else T['w'])
        box(.1, 1.0, .1, (0, -.25, -.12), (rad(-28), 0, rad(18)), beam, bev=.012); box(.1, .7, .1, (.2, -.1, -.05), (rad(-50), 0, rad(-35)), beam, bev=.012)
        for i in range(3): rock(.2, .2, .1, (-.1 + i * .15, .2 - i * .2, .0), T['t'], i, sub=1)

def k_floor(th):
    T = TH[th]; rg = random.Random(4)
    if th == 'ind':
        box(1.5, 1.5, .03, m='concrete_d', bev=0)
        for i in range(2):
            for j in range(2): box(.73, .73, .035, (-.375 + i * .75, -.375 + j * .75, .03), m=T['w'] if (i + j) % 2 else 'steel_d', bev=.012)
    elif th == 'stone':
        box(1.5, 1.5, .03, m=T['t'], bev=0)
        for i in range(3):
            for j in range(3): box(.5 - rg.uniform(.015, .04), .5 - rg.uniform(.015, .04), .03 + rg.uniform(0, .012), (-.5 + i * .5, -.5 + j * .5, .03), (0, 0, rg.uniform(-.03, .03)), T['w'] if rg.random() < .7 else T['t'], bev=.012)
    else:
        slab(1.5, 1.5, .07, m=T['t'], cuts=5, nz=0)
        for i in range(4): tube([(-.75, -.5 + i * .35, .06), (0, -.45 + i * .3, .085), (.75, -.5 + i * .35, .06)], .03, T['w'], n=4, sub=3)

def k_fort(th):
    T = TH[th]
    if th == 'ind':
        box(1.5, 1.3, 1.6, m=T['w'], bev=.03, ty=.82); box(1.5, 1.5, .14, (0, 0, 1.6), m='concrete_d', bev=.025)
        for s in (-1, 1):
            box(.75, .28, .5, (0, s * .61, 1.74), m=T['w'], bev=.03); box(.8, .04, .4, (0, s * .76, 1.78), m=T['a'], bev=.01)
            bolts([(x, s * .785, z) for x in (-.33, .33) for z in (1.84, 2.12)], .028, 'steel')
            box(.12, .05, 1.5, (-.69, s * .68, .05), (s * rad(-4.3), 0, 0), T['a'], bev=.01)
            box(1.2, .04, .5, (.1, s * .6, .75), (s * rad(-4.3), 0, 0), T['a'], bev=.012); bolts([(x, s * .615, z) for x in (-.42, .62) for z in (.82, 1.18)], .028, 'steel')
            box(1.36, .03, .05, (.07, s * .665, .35), (s * rad(-4.3), 0, 0), 'concrete_d', bev=0)
            box(.3, .28, .5, (-.6, s * .61, 1.74), m=T['w'], bev=.03) if False else None
    elif th == 'stone':
        box(1.46, 1.16, 1.6, m=T['t'], bev=0)
        for s in (-1, 1):
            g0 = len(CUR.bm.verts); panel(th, -.75, .75, 0, 1.6, 3 + s, d=.2); CUR.bm.verts.ensure_lookup_table()
            for v in CUR.bm.verts[g0:]: v.co.y += s * .58
            g1 = len(CUR.bm.verts); panel(th, -.375, .375, 1.74, 2.24, 5 + s, d=.3); CUR.bm.verts.ensure_lookup_table()
            for v in CUR.bm.verts[g1:]: v.co.y += s * .58
        box(1.5, 1.5, .14, (0, 0, 1.6), m=T['t'], bev=.03)
    else:
        slab(1.5, 1.3, 1.7, m=T['w'], cuts=5, nz=.05, seed=2)
        for s in (-1, 1):
            tube([(-.75, s * .68, 0), (-.72, s * .72, .9), (-.75, s * .66, 1.7)], .09, T['t'], radii=[1.3, .9, 1.1], n=6)
            for x in (-.3, .3): horn((x, s * .6, 1.6), (0, s * .3, 1), .7, .1, 'chrome', 0, 6)
            ball(.07, (0, s * .7, 1.0), 'aglow', sub=1, sc=(1.5, .5, 1))
        tube([(-.75, 0, 1.72), (0, .05, 1.78), (.75, 0, 1.72)], .12, T['t'], n=6, sub=3)
        for s in (-1, 1):
            for z in (.45, 1.35): tube([(-.72, s * .66, z), (-.2, s * .7, z + .08), (.3, s * .69, z - .05), (.72, s * .66, z + .03)], .05, T['t'], radii=[.6, 1.2, 1, .6], n=5, sub=3, flat=.5)

def k_fort_fix():   # stone merlon offset pass (front/back) done inline; kept for clarity
    pass

def k_sandbag(): sandbags(1.5, 4, seed=3); bag(.5, .3, .2, (0, 0, .66), (0, 0, .05), 'sand', 9)
def k_plank():
    for s in (-1, 1): box(1.5, .1, .07, (0, s * .32, 0), m='wood_d', bev=.012)
    for i in range(8): box(.16, .9 + (.04 if i % 3 == 0 else 0), .035, (-.66 + i * .188, 0, .07), (0, 0, random.Random(i).uniform(-.04, .04)), 'wood' if i % 2 else 'wood_d', bev=.008)
def k_wire():
    for s in (-1, 1): tube([(0, s * .4, 0), (0, -s * .3, .85)], .04, 'wood_d', n=5, sub=1)
    tube([(0, -.42, 0), (0, .4, .0)], .03, 'wood_d', n=4, sub=1)
    pts = [(-.75 + 1.5 * i / 36, cos(i * pi / 4.5) * .3, .4 + sin(i * pi / 4.5) * .3) for i in range(37)]
    tube(pts, .011, 'steel_d', n=3, sub=1); tube([(-.75, -.34, .1), (0, -.3, .16), (.75, -.34, .1)], .011, 'steel_d', n=3, sub=2); tube([(-.75, .32, .2), (0, .3, .12), (.75, .32, .2)], .011, 'steel_d', n=3, sub=2)
    for i in range(0, 36, 3): p = pts[i]; box(.05, .012, .012, p, (0, .6, i), 'steel', bev=0)

# ================================================================ registry / main
REG = {}   # name -> (fn, args, budget, category, key)
for k, (fn, nv) in PROPS.items():
    for v in range(nv): REG['prop_' + k + ('' if v == 0 else '_b')] = (fn, (v,), 3000, 'props', k)
for f in HQS: REG['hq_' + f] = (HQS[f], (), 20000, 'structs', 'hq_' + f)
for f in TURRETS: REG['turret_' + f] = (TURRETS[f], (), 6000, 'structs', 'turret_' + f)
REG['debris'] = (m_debris, (), 3000, 'misc', 'debris'); REG['supply'] = (m_supply, (), 3000, 'misc', 'supply'); REG['flag'] = (m_flag, (), 3000, 'misc', 'flag')
KIT_SIZE = {'bld_wall': [1.5, 3.2, .3], 'bld_corner': [.45, 3.25, .45], 'bld_roof': [1.5, .2, 1.5], 'bld_floor': [1.5, .07, 1.5], 'fort_wall': [1.5, 2.24, 1.5]}
for th in TH:
    for kind in ('', 'window', 'door', 'broken'): REG['bld_wall_' + th + ('_' + kind if kind else '')] = (k_wall, (th, kind), 3000, 'kit', 'bld_wall')
    REG['bld_corner_' + th] = (k_corner, (th,), 3000, 'kit', 'bld_corner'); REG['bld_roof_' + th] = (k_roof, (th,), 3000, 'kit', 'bld_roof')
    REG['bld_roof_' + th + '_broken'] = (k_roof, (th, True), 3000, 'kit', 'bld_roof'); REG['bld_floor_' + th] = (k_floor, (th,), 3000, 'kit', 'bld_floor')
    REG['fort_wall_' + th] = (k_fort, (th,), 3000, 'kit', 'fort_wall')
REG['sandbag_line'] = (k_sandbag, (), 3000, 'kit', 'sandbag_line'); REG['trench_plank'] = (k_plank, (), 3000, 'kit', 'trench_plank'); REG['barbwire'] = (k_wire, (), 3000, 'kit', 'barbwire')
KIT_SIZE.update({'sandbag_line': [1.5, .9, .4], 'trench_plank': [1.5, .1, .95], 'barbwire': [1.5, .85, .8]})

def build(name, outdir):
    fn, args, budget, cat, key = REG[name]; clear(); begin(sum(map(ord, name)))
    fn(*args); info = {}
    for g in GR.values():
        if g.name == 'turret': info['pivot'] = [round(g.pivot.x, 3), round(g.pivot.z, 3), round(-g.pivot.y, 3)]
        for en, ep in g.empties: info[en] = [round(ep.x, 3), round(ep.z, 3), round(-ep.y, 3)]
    tris, mn, mx = finish(name, budget); path = os.path.join(outdir, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=False, export_yup=True, export_apply=False, export_colors=True,
                              export_normals=True, export_animations=False, export_cameras=False, export_lights=False, export_extras=False)
    info.update(file=name + '.glb', tris=tris, bytes=os.path.getsize(path), height=round(mx.z, 2), radius=round(max(abs(mn.x), abs(mx.x), abs(mn.y), abs(mx.y)), 2),
                bbox=[[round(mn.x, 2), round(mn.z, 2), round(-mx.y, 2)], [round(mx.x, 2), round(mx.z, 2), round(-mn.y, 2)]])
    print('DONE %-28s tris %5d  %6.1f KB  h %.2f r %.2f' % (name, tris, info['bytes'] / 1024, info['height'], info['radius'])); return info

def write_manifest(outdir, infos):
    mp = os.path.join(outdir, 'manifest_env.json'); raw = {}
    rp = os.path.join(outdir, '.env_raw.json')
    if os.path.exists(rp): raw = json.load(open(rp))
    raw.update(infos); json.dump(raw, open(rp, 'w'))
    man = {'props': {}, 'structs': {}, 'kit': {}, 'misc': {}, 'conventions': {
        'axes': 'glTF Y up, metres, models face +Z, origin on ground at footprint centre',
        'kit': 'grid 1.5 m. Walls/sandbag_line/barbwire/trench_plank/fort_wall run along X, centred on the origin; wall outside face is +Z; wall thickness 0.3 centred on Z=0. '
               'bld_roof: 1.5x1.5 tile, underside at y=0 (place at y=3.2). bld_floor: top at y~0.07. bld_corner: 0.42 square post, 3.25 tall, origin at centre. fort_wall fills a whole 1.5x1.5 tile, 1.74 walkway, merlons to 2.24.',
        'turret': 'node "turret" yaws about Y at "pivot"; empty "muzzle" is a child of it', 'vertexColors': 'COLOR_0 holds baked AO/grime (multiply with base colour)',
        'debris': 'nodes chunk0..5 each centred at the origin', 'flag': 'node "cloth" (12x6 quad grid, 1.5x1.0 m, pivot at the pole) is meant to be waved in a vertex shader'}}
    for name, inf in sorted(raw.items()):
        if name not in REG: continue
        cat, key = REG[name][3], REG[name][4]
        if cat == 'props':
            e = man['props'].setdefault(key, {'files': [], 'height': inf['height'], 'radius': inf['radius']}); e['files'].append(inf['file']); e['files'].sort(key=len)
            if not name.endswith('_b'): e['height'] = inf['height']; e['radius'] = inf['radius']
        elif cat == 'structs':
            e = {'file': inf['file'], 'height': inf['height'], 'radius': inf['radius'], 'tris': inf['tris']}
            for k in ('pivot', 'muzzle'):
                if k in inf: e[k] = inf[k]
            man['structs'][key] = e
        elif cat == 'kit':
            man['kit'][name] = {'file': inf['file'], 'piece': key, 'size': KIT_SIZE[key], 'bbox': inf['bbox'], 'tris': inf['tris']}
        else: man['misc'][name] = {'file': inf['file'], 'height': inf['height'], 'tris': inf['tris']}
    json.dump(man, open(mp, 'w'), indent=1)

def sheet(mdir, out, names, cell=6.0, cols=6):
    clear(); sc = bpy.context.scene; rows = (len(names) + cols - 1) // cols
    for i, n in enumerate(names):
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(mdir, n + '.glb'))
        new = [o for o in bpy.data.objects if o not in before and o.parent is None]
        for j, o in enumerate(new): o.location.x += (i % cols) * cell + (j * 1.0 if n == 'debris' else 0); o.location.y += (i // cols) * cell * 1.0
    gm = bpy.data.materials.new('g'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.23, .22, .2, 1)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, -.01)); bpy.context.object.data.materials.append(gm)
    W = cols * cell; H = rows * cell; cx = W / 2 - cell / 2; cy = H / 2 - cell / 2
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    d = Vector((.45, -1, .62)).normalized(); co.location = Vector((cx, cy, cell * .3)) + d * 80; co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    resx = 1900; asp = (H * .62 + cell * .9) / (W + H * .4); cam.ortho_scale = (W + H * .42) * 1.02; sc.render.resolution_x = resx; sc.render.resolution_y = int(resx * max(.3, asp))
    sun = bpy.data.lights.new('s', 'SUN'); sun.energy = 3.2; sun.angle = .05; so = bpy.data.objects.new('s', sun); sc.collection.objects.link(so); so.rotation_euler = (rad(52), 0, rad(35))
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .58, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7; sc.world = w
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 2; sc.render.threads_mode = 'FIXED'; sc.render.threads = 4
    sc.view_settings.view_transform = 'Standard'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:]
    if argv[0] == 'sheet':
        sheet(argv[1], argv[2], argv[3].split(','), float(argv[4]) if len(argv) > 4 else 6.0, int(argv[5]) if len(argv) > 5 else 6)
    elif argv[0] == 'list': print(' '.join(REG))
    else:
        outdir = argv[0]; os.makedirs(outdir, exist_ok=True); sel = argv[1].split(',') if len(argv) > 1 else ['*']; names = []
        for s in sel:
            names += [n for n in REG if (s == '*' or n == s or (s.endswith('*') and n.startswith(s[:-1]))) and n not in names]
        infos = {}
        for n in names:
            try: infos[n] = build(n, outdir)
            except Exception as e:
                import traceback; traceback.print_exc(); print('FAIL', n, e)
        write_manifest(outdir, infos)
