# Retarget Meshy/mixamo mocap clips onto a FireFront rig (rig.blend: armature 'rig', mesh 'body', bones per ASSET_SPEC),
# with weapons placed independently of the arms and both hands IK-locked onto their grips.
# blender -b --python retarget.py -- config.json
import bpy, sys, json, math
from mathutils import Vector, Matrix, Quaternion
cfg = json.load(open(sys.argv[-1]))
bpy.ops.wm.open_mainfile(filepath=cfg['rig'])
sc = bpy.context.scene; sc.render.fps = 24; FPS = 24
ao = bpy.data.objects['rig']; body = bpy.data.objects['body']; A = ao.data
MOCAP = cfg.get('mocap', '/tmp/claude-0/s/570087963266/scratchpad/mocap')
style = cfg['style']
# unweighted verts -> Chest
for v in body.data.vertices:
    if not any(g.weight > 0 for g in v.groups): body.vertex_groups['Chest'].add([v.index], 1.0, 'REPLACE')
OW = ao.matrix_world.copy()
def dseg(p, a, b):
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / max(1e-9, ab.length_squared))); return (a + ab * t - p).length
def skirt_fix(strength, r0):
    # coats/robes skinned to one thigh stretch like sails: cloth far from the leg bones follows both legs + hips instead
    vg = {g.index: g.name for g in body.vertex_groups}; BW = body.matrix_world
    hipz = (OW @ A.bones['Hips'].head_local).z; ank = max((OW @ A.bones['Foot.L'].head_local).z, (OW @ A.bones['Foot.R'].head_local).z)
    segs = [((OW @ A.bones[a + s].head_local), (OW @ A.bones[a + s].tail_local)) for s in ('.L', '.R') for a in ('UpperLeg', 'LowerLeg')]
    for n in ('Hips', 'UpperLeg.L', 'UpperLeg.R'):
        if n not in body.vertex_groups: body.vertex_groups.new(name=n)
    cnt = 0
    for v in body.data.vertices:
        co = BW @ v.co
        if not (ank + 0.12 < co.z < hipz + 0.02): continue
        ws = {vg[g.group]: g.weight for g in v.groups if g.weight > 0}
        legs = {n: w for n, w in ws.items() if n.startswith(('UpperLeg', 'LowerLeg'))}; lw = sum(legs.values())
        if lw < 0.25: continue
        d = min(dseg(co, a, b) for a, b in segs); x = max(0, min(1, (d - r0) / 0.07)); f = x * x * (3 - 2 * x) * strength
        if f <= 0.01: continue
        for n, w in legs.items(): body.vertex_groups[n].add([v.index], w * (1 - f), 'REPLACE')
        for n, k in (('Hips', 0.3), ('UpperLeg.L', 0.35), ('UpperLeg.R', 0.35)):
            body.vertex_groups[n].add([v.index], ws.get(n, 0) * (1 - f if n in legs else 1) + f * lw * k, 'REPLACE')
        cnt += 1
    print('skirt verts', cnt)
order = sorted(A.bones, key=lambda b: len(b.parent_recursive))
REST = {b.name: OW @ b.matrix_local for b in A.bones}
LREST = {b.name: (REST[b.parent.name].inverted() @ REST[b.name]) if b.parent else REST[b.name] for b in A.bones}
PAR = {b.name: (b.parent.name if b.parent else None) for b in A.bones}
def head(n): return REST[n].to_translation()
def tail(n): return OW @ A.bones[n].tail_local
def LR(p, q): return Matrix.LocRotScale(p, q, None)
def frame(a, up):
    x = a.normalized(); z = (up - x * up.dot(x)).normalized(); y = z.cross(x)
    m = Matrix((x, y, z)).transposed(); return m.to_quaternion()
def rot_about(p, q): return Matrix.Translation(p) @ q.to_matrix().to_4x4() @ Matrix.Translation(-p)
EMP = {o.name: o for o in bpy.data.objects if o.type == 'EMPTY'}
WEAPONS = [n for n in ('Weapon', 'Weapon2') if n in A.bones]
MAP = {'Hips': ('Hips', 'Hips', 'Spine'), 'Spine': ('Spine1', 'Spine', 'Spine2'), 'Chest': ('Spine2', 'Spine2', 'Neck'), 'Neck': ('Neck', 'Neck', 'Head'), 'Head': ('Head', 'Head', 'HeadTop_End')}
for s, S in (('L', 'Left'), ('R', 'Right')):
    MAP.update({'Shoulder.' + s: (S + 'Shoulder', S + 'Shoulder', S + 'Arm'), 'UpperArm.' + s: (S + 'Arm', S + 'Arm', S + 'ForeArm'), 'LowerArm.' + s: (S + 'ForeArm', S + 'ForeArm', S + 'Hand'),
                'Hand.' + s: (S + 'Hand', S + 'Hand', S + 'HandMiddle4'), 'UpperLeg.' + s: (S + 'UpLeg', S + 'UpLeg', S + 'Leg'), 'LowerLeg.' + s: (S + 'Leg', S + 'Leg', S + 'Foot'), 'Foot.' + s: (S + 'Foot', S + 'Foot', S + 'Toe_End')})
if 'Spine1' in A.bones:   # Meshy auto-rig (mixamo skeleton, renamed by build_meshy.py): drive every bone by its own source bone
    MAP.update({'Spine': ('Spine', 'Spine', 'Spine1'), 'Spine1': ('Spine1', 'Spine1', 'Spine2'), 'Hand.L': ('LeftHand', 'LeftHand', 'LeftHandMiddle4'),
                'Toe.L': ('LeftToeBase', 'LeftToeBase', 'LeftToe_End'), 'Toe.R': ('RightToeBase', 'RightToeBase', 'RightToe_End')})
    MAP['Foot.L'] = ('LeftFoot', 'LeftFoot', 'LeftToeBase'); MAP['Foot.R'] = ('RightFoot', 'RightFoot', 'RightToeBase')
MAP = {k: v for k, v in MAP.items() if k in A.bones}
# ---------- source loading ----------
_src_cache = {}
def load_src(name):
    if name in _src_cache: return _src_cache[name]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{MOCAP}/{name}.glb')
    new = [o for o in bpy.data.objects if o not in before]
    sa = [o for o in new if o.type == 'ARMATURE'][0]; SOW = sa.matrix_world.copy()
    act = sa.animation_data.action; f0, f1 = map(int, act.frame_range)
    rest = {b.name.split(':')[-1]: SOW @ b.matrix_local for b in sa.data.bones}
    frames = []
    for f in range(f0, f1 + 1):
        sc.frame_set(f)
        frames.append({pb.name.split(':')[-1]: SOW @ pb.matrix for pb in sa.pose.bones})
    for o in new: bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        if a.users == 0: bpy.data.actions.remove(a)
    _src_cache[name] = (rest, frames); return rest, frames
SREST, _ = load_src('idle')
# alignment per mapped bone: rotate target rest bone dir onto source rest dir
Q = {}
for n, (d, fa, fb) in MAP.items():
    dt = tail(n) - head(n); ds = SREST[fb].to_translation() - SREST[fa].to_translation()
    Q[n] = dt.rotation_difference(ds)
SRQ = {k: m.to_quaternion() for k, m in SREST.items()}
hip_s = SREST['Hips'].to_translation(); foot_t = min(head('Foot.L').z, tail('Foot.L').z)
SCALE = (head('Hips').z - foot_t) / max(0.05, hip_s.z - min(SREST['LeftFoot'].to_translation().z, SREST['LeftToe_End'].to_translation().z))
if cfg.get('skirt', 0): skirt_fix(cfg['skirt'], cfg.get('legR', 0.085 * (max(v.co.z for v in body.data.vertices)) / 1.8))
ANK = {s: (head('Foot.' + s).z, tail('Foot.' + s).z) for s in 'LR'}
# ---------- FK ----------
def fk(sf, hips_pos, extra=None, ov=None):
    M = {}
    for b in order:
        n = b.name; p = PAR[n]
        Mpre = (M[p] @ LREST[n]) if p else REST[n]
        if n in MAP:
            d = MAP[n][0]; src = ov if (ov is not None and n in OVB) else sf
            Ds = src[d].to_quaternion() @ SRQ[d].inverted(); r = Ds @ Q[n] @ REST[n].to_quaternion()
        else: r = Mpre.to_quaternion()
        if n in REPL: r = REPL[n] @ REST[n].to_quaternion()   # designed pose, ignores the source clip (flying legs)
        if extra and n in extra: r = extra[n] @ r
        M[n] = LR(hips_pos if not p else Mpre.to_translation(), r)
    return M
def ground_shift(M, mode):
    if mode == 'none': return 0
    d = min(min(M['Foot.' + s].to_translation().z - ANK[s][0], (M['Foot.' + s] @ Vector((0, A.bones['Foot.' + s].length, 0))).z - ANK[s][1]) for s in 'LR')
    if mode == 'snap': return -d
    return max(0, -d)
# ---------- IK ----------
def ik(M, s, target, w=1.0, keep_rot=False):
    ua, la, ha = 'UpperArm.' + s, 'LowerArm.' + s, 'Hand.' + s
    S = M[ua].to_translation(); E0 = M[la].to_translation(); H0 = M[ha].to_translation()
    Ht = H0.lerp(target.to_translation(), w)
    a = LREST[la].to_translation().length; b = LREST[ha].to_translation().length
    v = Ht - S; d = max(abs(a - b) + 1e-3, min(a + b - 1e-4, v.length)); u = v.normalized()
    pole = E0 - S; nrm = pole - u * pole.dot(u)
    if nrm.length < 1e-5: nrm = u.orthogonal()
    nrm.normalize(); x = (a * a - b * b + d * d) / (2 * d); h = math.sqrt(max(0, a * a - x * x))
    E = S + u * x + nrm * h; Hr = S + u * d
    Ru = M[ua].to_quaternion(); wv = Ru @ LREST[la].to_translation(); Ru = wv.rotation_difference(E - S) @ Ru
    M[ua] = LR(S, Ru)
    Mp = M[ua] @ LREST[la]; Rl = M[la].to_quaternion(); wv = Rl @ LREST[ha].to_translation(); Rl = wv.rotation_difference(Hr - Mp.to_translation()) @ Rl
    M[la] = LR(Mp.to_translation(), Rl)
    Mp = M[la] @ LREST[ha]; rh = M[ha].to_quaternion() if keep_rot else M[ha].to_quaternion().slerp(target.to_quaternion(), w)
    M[ha] = LR(Mp.to_translation(), rh)
    # recompute children of hand that are not weapons (none in spec)
# ---------- weapon rest info ----------
WI = {}
for wn in WEAPONS:
    Wr = REST[wn]; mz = EMP.get('muzzle' if wn == 'Weapon' else 'muzzle2')
    a0 = ((mz.matrix_world.to_translation() if mz else tail(wn)) - head(wn)).normalized()
    hand = PAR[wn]; side = hand[-1]
    WI[wn] = dict(Wr=Wr, a0=a0, up0=(Wr.to_quaternion() @ Vector((0, 0, 1))) if 'Spine1' in A.bones else Vector((0, 0, 1)), hand=hand, side=side, HinW=Wr.inverted() @ REST[hand], a0l=Wr.to_quaternion().inverted() @ a0)
FWD = Vector((0, -1, 0)); UP = Vector((0, 0, 1))
def barrel(wn, Wm): return Wm.to_quaternion() @ WI[wn]['a0l']
def stab(wn, Wm, pivot, k, fwd=FWD):
    if k <= 0: return Wm
    q = barrel(wn, Wm).rotation_difference(fwd); q = Quaternion().slerp(q, k)
    return rot_about(pivot, q) @ Wm
def lh_on(wn):
    W = WI[wn]; p = head('Hand.L'); a = head(wn); b = a + W['a0'] * 2.0
    ab = b - a; t = max(0, min(1, (p - a).dot(ab) / ab.length_squared)); return (a + ab * t - p).length < 0.16
LHT = (WI['Weapon']['Wr'].inverted() @ EMP['lh_t'].matrix_world) if ('lh_t' in EMP and 'Weapon' in WI) else None
LH2 = style in ('rifle2h',) and 'Weapon' in WI and PAR['Weapon'] == 'Hand.R' and (LHT is not None or lh_on('Weapon'))
print('style', style, 'scale', round(SCALE, 3), 'lefthand-on-weapon', LH2)
# reference placement (rifle aim frame) computed lazily
REF = {}
HS = 1.0; OVB = set(); REPL = {}; YAW0 = [0.0]
def hips_for(sf, srest_h, base, inplace_line, i):
    p = sf['Hips'].to_translation()
    if inplace_line: lx, ly = inplace_line(i); dx, dy = p.x - lx, p.y - ly
    else: dx, dy = (p.x - base.x) * HS, (p.y - base.y) * HS
    return head('Hips') + Vector((dx, dy, p.z - srest_h.z)) * SCALE
def src_hand_frame(sf):
    a = sf['LeftHand'].to_translation() - sf['RightHand'].to_translation(); up = sf['Neck'].to_translation() - sf['Spine2'].to_translation()
    return frame(a, up)
FT = frame(head('Hand.L') - head('Hand.R'), head('Neck') - head('Chest'))
def ostar(wn): return frame(FWD, UP) @ frame(WI[wn]['a0'], WI[wn]['up0']).inverted() @ WI[wn]['Wr'].to_quaternion()
def setup_ref():
    if REF: return
    rest, frames = load_src('rifleaim'); sf = frames[cfg.get('refFrame', 2)]
    M = fk(sf, hips_for(sf, SREST['Hips'].to_translation(), sf['Hips'].to_translation(), None, 0)); M['Hips'] = M['Hips']
    if 'Weapon' in WI:
        W = WI['Weapon']; Fs = src_hand_frame(sf)
        REF['Cf'] = Fs.inverted() @ ostar('Weapon') @ W['Wr'].to_quaternion().inverted() @ FT
        Wm = place_mocap('Weapon', M, sf)
        REF['K'] = M['Chest'].inverted() @ Wm
        g = M['Hand.R'].to_translation(); k = barrel('Weapon', Wm).cross(UP).normalized()
        REF['Klow'] = M['Chest'].inverted() @ rot_about(g, Quaternion(k, math.radians(-cfg.get('lowAngle', 38)))) @ Wm
def place_mocap(wn, M, sf):
    W = WI[wn]; R = src_hand_frame(sf) @ REF['Cf'] @ FT.inverted() @ W['Wr'].to_quaternion()
    p = M[W['hand']].to_translation() - R @ W['HinW'].to_translation() - (R @ W['a0l']) * cfg.get('gunBack', 0)
    return LR(p, R)
# shoulder-mounted placement (launcher): tube along chest-forward, contact point on top of right shoulder
if style == 'shoulder':
    W = WI['Weapon']; a0 = W['a0']; L = (EMP['muzzle'].matrix_world.to_translation() - head('Weapon')).length
    Rfix = frame(FWD, UP) @ frame(a0, W['up0']).inverted()
    c0 = head('Weapon') + a0 * (L * cfg.get('contact', 0.34))
    sh = tail('Shoulder.R'); Pc = Vector((sh.x + cfg.get('sx', 0.03), sh.y + 0.02, sh.z + cfg.get('sz', 0.12)))
    Wnew = Matrix.Translation(Pc) @ Rfix.to_matrix().to_4x4() @ Matrix.Translation(-c0) @ W['Wr']
    KSH = REST['Chest'].inverted() @ Wnew
    BS = max(0.5, (tail('Shoulder.R').z - head('Hips').z) / 0.52)   # body scale vs a 1.8 m human
    # left hand supports the tube well forward of the shoulder, under it and toward the body midline
    # tube rests ON the shoulder (axis one radius above it); both hands sit under the tube, right on the grip just ahead of
    # the shoulder, left supporting it well forward, so nothing reaches into the face or into thin air
    TR = cfg.get('tubeR', 0.07) * BS
    # measure the real tube from the weapon's vertices (rest pose, weighted to the Weapon bone), placed on the shoulder
    _gi = body.vertex_groups.get('Weapon'); _WV = []
    if _gi is not None:
        _mw = body.matrix_world; _T = Wnew @ W['Wr'].inverted()
        for v in body.data.vertices:
            for g_ in v.groups:
                if g_.group == _gi.index and g_.weight > 0.5: _WV.append(_T @ (_mw @ v.co)); break
    def tube_under(dfwd, half=0.05):   # lowest weapon point within a slice dfwd metres ahead of Pc, near the axis
        rs = sorted(math.hypot(q.x - Pc.x, q.z - Pc.z) for q in _WV if abs((Pc.y - q.y) - dfwd) < half)
        return (Pc.z - rs[len(rs) // 2]) if rs else None   # median radius ignores pipes on top and handles below
    if _WV:
        _rs = sorted(math.hypot(q.x - Pc.x, q.z - Pc.z) for q in _WV if abs(q.y - Pc.y) < 0.06)
        if _rs: TR = max(0.03, _rs[len(_rs) // 2])   # tube radius at the shoulder
    print('tube verts', len(_WV), 'TR', round(TR, 3))
    Pc = Pc + Vector((0, 0, TR)); Wnew = Matrix.Translation(Pc) @ Rfix.to_matrix().to_4x4() @ Matrix.Translation(-c0) @ W['Wr']; KSH = REST['Chest'].inverted() @ Wnew
    _sf = cfg.get('support', 0.40) * BS; _u = tube_under(_sf); _u = (_u + TR) if _u is not None else (Pc.z - TR)   # shifted with Pc
    sup = Vector((Pc.x - cfg.get('supx', 0.0) * BS, Pc.y - _sf, _u - 0.025 * BS)); SUPL = Wnew.inverted() @ sup
    # left hand cradles the tube from below: palm up, fingers reaching across toward the tube's outer side and a little forward
    _R0 = REST['Hand.L'].to_quaternion(); _yr = _R0 @ Vector((0, 1, 0)); _pr = Vector((0, 0, -1)); _pr = (_pr - _yr * _pr.dot(_yr)).normalized()
    _f = Vector((-1.0, -0.45, 0.25)).normalized(); _pu = Vector((0, 0, 1)); _pu = (_pu - _f * _pu.dot(_f)).normalized()
    _Rt = frame(_f, _pu) @ frame(_yr, _pr).inverted() @ _R0
    _wr = sup - _f * 0.075 * BS - _pu * 0.03 * BS
    SUPM = Wnew.inverted() @ LR(_wr, _Rt)
    _gf = cfg.get('gripF', 0.17) * BS; _ug = tube_under(_gf); _ug = (_ug + TR) if _ug is not None else (Pc.z - TR)
    grp = Vector((Pc.x, Pc.y - _gf, _ug - 0.06 * BS)); GRIPL = Matrix.Translation(Wnew.inverted() @ grp) @ Matrix.Translation(-W['HinW'].to_translation()) @ W['HinW']
    PCL = Wnew.inverted() @ Pc
def place(wn, M, sf, spec, t):
    mode = spec.get('w', 'mocap'); W = WI[wn]
    if style == 'shoulder' and wn == 'Weapon':
        Wm = M['Chest'] @ KSH; pv = Wm @ PCL
        if spec.get('pitch'): Wm = rot_about(pv, Quaternion(barrel(wn, Wm).cross(UP).normalized(), math.radians(spec['pitch']))) @ Wm
        return stab(wn, Wm, pv, spec.get('stab', 0.8) if mode != 'free' else 0)
    if style == 'dual' or (style == 'hand' and spec.get('fwd') and wn in spec['fwd']):
        if mode == 'free': return M[W['hand']] @ W['HinW'].inverted()
        d = FWD.copy(); conv = math.radians(4) * (1 if W['side'] == 'R' else -1)
        d = Quaternion(UP, -conv) @ d; d = Quaternion(Vector((1, 0, 0)), math.radians(spec.get('pitch', 0))) @ d
        # blend with chest heading so the gun turns with the torso a little
        ch = M['Chest'].to_quaternion() @ REST['Chest'].to_quaternion().inverted() @ d
        d = d.lerp(ch, 0.3).normalized()
        R = frame(d, UP) @ frame(W['a0'], W['up0']).inverted() @ W['Wr'].to_quaternion()
        p = M[W['hand']].to_translation() - R @ W['HinW'].to_translation(); return LR(p, R)
    if style == 'hand': return M[W['hand']] @ W['HinW'].inverted()
    setup_ref()
    if mode == 'mocap': Wm = place_mocap(wn, M, sf)
    elif mode == 'low': Wm = M['Chest'] @ REF['Klow']
    elif mode == 'free': return M[W['hand']] @ W['HinW'].inverted()
    else: Wm = M['Chest'] @ REF['K']
    g = (Wm @ W['HinW']).to_translation()
    return stab(wn, Wm, g, spec.get('stab', 0))
def recoil_e(t): return t / 0.05 if t < 0.05 else math.exp(-(t - 0.05) * 9)
# ---------- clip builder ----------
for tr in list(ao.animation_data.nla_tracks if ao.animation_data else []): ao.animation_data.nla_tracks.remove(tr)
ao.animation_data_create()
for pb in ao.pose.bones: pb.rotation_mode = 'QUATERNION'
def build(name, spec):
    rest, frames = load_src(spec['src'])
    a, b = spec.get('range', [0, len(frames) - 1]); b = min(b, len(frames) - 1)
    if 'hold' in spec:   # attack: hold one frame with procedural recoil
        n = round(spec.get('len', 0.42) * FPS); idx = [spec['hold']] * (n + 1)
    elif 'pingpong' in spec:
        n = round(spec['pingpong'] * FPS); idx = [a + (b - a) * (0.5 - 0.5 * math.cos(2 * math.pi * i / n)) for i in range(n + 1)]
    else: idx = list(range(a, b + 1))
    def sfi(x):
        i0 = int(math.floor(x)); i1 = min(i0 + 1, len(frames) - 1); f = x - i0
        if f < 1e-4: return frames[i0]
        return {k: Matrix.LocRotScale(frames[i0][k].to_translation().lerp(frames[i1][k].to_translation(), f), frames[i0][k].to_quaternion().slerp(frames[i1][k].to_quaternion(), f), None) for k in frames[i0]}
    inplace = spec.get('inplace', True); line = None
    if inplace:
        xs = [frames[int(i)]['Hips'].to_translation() for i in range(a, b + 1)]; m = len(xs)
        if m > 2:
            ts = list(range(m)); tm = sum(ts) / m
            def fit(c):
                ym = sum(p[c] for p in xs) / m; sl = sum((ts[i] - tm) * (xs[i][c] - ym) for i in range(m)) / max(1e-9, sum((t - tm) ** 2 for t in ts)); return ym, sl
            (mx, sx), (my, sy) = fit(0), fit(1)
            line = lambda x: (mx + sx * (x - a - tm), my + sy * (x - a - tm))
        else: line = lambda x: (xs[0].x, xs[0].y)
    base = frames[a]['Hips'].to_translation(); global HS; HS = spec.get('hscale', 1.0)
    act = bpy.data.actions.new(name); ao.animation_data.action = act
    prevq = {}; nfr = len(idx); loop = spec.get('loop', True)
    global OVB; ovf = None
    if spec.get('overlay'): OVB = set(spec['overlay']['bones']); ovf = load_src(spec['overlay']['src'])[1]
    else: OVB = set()
    for fi, x in enumerate(idx):
        sf = sfi(x); t = fi / FPS
        hp = hips_for(sf, SREST['Hips'].to_translation(), base, line, x)
        hv = spec.get('hover', cfg.get('hover', 0))
        if hv: hp = hp + Vector((0, 0, hv + spec.get('bob', cfg.get('bob', 0.04)) * math.sin(2 * math.pi * fi / max(1, nfr - 1) * max(1, round(nfr / FPS * 0.7)))))
        extra = {}
        pst = spec.get('posture', cfg.get('posture'))
        if pst:   # straighten a hunched source: lean the upper body back by pst[0] deg (spread over the spine) and lift the head pst[1]
            k = sf['Hips'].to_quaternion() @ SRQ['Hips'].inverted() @ Vector((1, 0, 0)); k.z = 0; k.normalize()
            a0, a1 = math.radians(pst[0]) / 3, math.radians(pst[1]) / 2
            cum = {'Spine': a0, 'Spine1': 2 * a0, 'Chest': 3 * a0, 'Neck': 3 * a0 + a1, 'Head': 3 * a0 + 2 * a1}
            for s in 'LR':
                for n in ('Shoulder.', 'UpperArm.', 'LowerArm.', 'Hand.'): cum[n + s] = 3 * a0
            for n, ang in cum.items():
                if n in A.bones: extra[n] = Quaternion(k, -ang)
        if spec.get('yawLock'):   # cancel most of the source's body turn (throws that spin the whole body round)
            kx = sf['Hips'].to_quaternion() @ SRQ['Hips'].inverted() @ Vector((1, 0, 0)); yw = math.atan2(kx.y, kx.x)
            if fi == 0: YAW0[0] = yw
            dy = (yw - YAW0[0] + math.pi) % (2 * math.pi) - math.pi; qy = Quaternion(UP, -spec['yawLock'] * dy)
            for n in MAP: extra[n] = qy @ extra.get(n, Quaternion())
        if spec.get('yaw'):   # source shot side-on (e.g. archery): turn the whole pose so the action faces forward
            qy = Quaternion(UP, math.radians(spec['yaw']))
            for n in MAP: extra[n] = qy @ extra.get(n, Quaternion())
        # soft parts: tail sway, wing flap / fold breathing, dangling legs for flyers (all loop-seamless)
        ph = 2 * math.pi * fi / max(1, nfr - 1) if loop else 2 * math.pi * t
        TB = [n for n in A.bones.keys() if n.startswith('Tail')]
        if TB:
            amp = math.radians(spec.get('tailAmp', cfg.get('tailAmp', 7))); cyc = max(1, round((nfr / FPS) * spec.get('tailHz', 0.6))) if loop else 1
            for i, n in enumerate(sorted(TB)):
                extra[n] = Quaternion(UP, amp * math.sin(cyc * ph - i * 0.7)) @ Quaternion(Vector((1, 0, 0)), math.radians(cfg.get('tailLift', 0)) / len(TB))
        for side, sg in (('L', 1), ('R', -1)):
            if 'Wing1.' + side not in A.bones: continue
            fl = spec.get('flap', cfg.get('flap'))
            if fl: amp, hz, off = math.radians(fl[0]), fl[1], math.radians(fl[2] if len(fl) > 2 else 10)
            else: amp, hz, off = math.radians(3), 0.5, 0
            cyc = max(1, round((nfr / FPS) * hz)) if loop else max(1, round((nfr / FPS) * hz))
            a1 = off + amp * math.sin(cyc * ph); a2 = 0.5 * amp * math.sin(cyc * ph - 0.9)
            extra['Wing1.' + side] = Quaternion(Vector((0, 1, 0)), -sg * a1)
            extra['Wing2.' + side] = Quaternion(Vector((0, 1, 0)), -sg * a2)
        af = spec.get('armflap', cfg.get('armflap') if spec.get('fly') else None)
        if af:   # bat-winged flyers: the membranes are skinned to the arms, so the arms themselves spread and beat
            cyc = max(1, round((nfr / FPS) * af[2])); a = math.radians(af[0] + af[1] * math.sin(cyc * ph))
            for s_, sg in (('L', 1), ('R', -1)):
                q = Quaternion(Vector((0, 1, 0)), -sg * a) @ Quaternion(Vector((1, 0, 0)), math.radians(af[3] if len(af) > 3 else 0))
                for n in ('UpperArm.', 'LowerArm.', 'Hand.'):
                    if n + s_ in A.bones: extra[n + s_] = q @ extra.get(n + s_, Quaternion())
        REPL.clear()
        if spec.get('fly'):
            # flight pose: body leans into travel, legs trail behind with relaxed knees, toes pointed (never a standing stance)
            fl = cfg.get('flyPose', {}); kind = spec.get('flyKind', 'idle')
            lean = math.radians(fl.get(kind, {'idle': 8, 'aim': 12, 'walk': 26, 'run': 38, 'attack': 14}[kind]))
            kx = Vector((1, 0, 0)); cyc = max(1, round(nfr / FPS * fl.get('drift', 0.45))) if loop else 1
            for n in MAP:
                if not n.startswith(('UpperLeg', 'LowerLeg', 'Foot', 'Toe')): extra[n] = Quaternion(kx, lean) @ extra.get(n, Quaternion())
            for n in ('Neck', 'Head'):   # keep the eyes on the horizon
                if n in A.bones: extra[n] = Quaternion(kx, -lean * (0.35 if n == 'Neck' else 0.3)) @ extra[n]
            trail = math.radians(fl.get('trail', 14)); kn = fl.get('knee', [34, 58]); pt = math.radians(fl.get('point', 62))
            for s_, sg, i in (('L', 1, 0), ('R', -1, 1)):
                dr = math.radians(fl.get('dangle', 5)) * math.sin(cyc * ph + i * 2.1)
                th = lean + trail + math.radians(-6 if i == 0 else 9) + dr   # thigh: back from vertical (positive = trailing)
                sh_ = th + math.radians(kn[i]) + 0.6 * dr                     # shin swings further back: knee bent, foot behind
                ft = sh_ + pt                                                 # foot nearly in line with the shin: pointed toes
                for n, a in (('UpperLeg.' + s_, th), ('LowerLeg.' + s_, sh_), ('Foot.' + s_, ft), ('Toe.' + s_, ft + math.radians(12))):
                    if n in A.bones: REPL[n] = Quaternion(kx, a)
                if 'UpperLeg.' + s_ in A.bones:   # a touch of splay so the legs don't fuse into one silhouette
                    REPL['UpperLeg.' + s_] = Quaternion(UP.cross(kx).normalized(), sg * math.radians(fl.get('splay', 4))) @ REPL['UpperLeg.' + s_]
        kn_ = spec.get('kneel')
        if kn_:   # kneeling in cover: designed legs (left foot planted forward, right knee on the ground), upper body from the source
            kx = Vector((1, 0, 0)); kc = cfg.get('kneelPose', {})
            L_ = kc.get('L', [-82, -4, 0, 0]); R_ = kc.get('R', [-12, 104, 80, 10])
            for s_, sg, ang in (('L', 1, L_), ('R', -1, R_)):
                for n, a in zip(('UpperLeg.', 'LowerLeg.', 'Foot.', 'Toe.'), ang):
                    if n + s_ in A.bones: REPL[n + s_] = Quaternion(kx, math.radians(a))
                sp_ = Quaternion(UP, sg * math.radians(kc.get('splay', 10)))
                for n in ('UpperLeg.', 'LowerLeg.', 'Foot.', 'Toe.'):
                    if n + s_ in REPL: REPL[n + s_] = sp_ @ REPL[n + s_]
            hp = hp + Vector((0, kc.get('back', 0.06) * head('Hips').z / 0.95, 0))
        e = recoil_e(t) if 'hold' in spec else 0
        if e: extra['Chest'] = Quaternion(Vector((1, 0, 0)), -math.radians(spec.get('kickChest', 3)) * e) @ extra.get('Chest', Quaternion())
        ov = ovf[fi % len(ovf)] if ovf else None
        M = fk(sf, hp, extra, ov)
        gs = ground_shift(M, spec.get('ground', 'none' if hv else 'snap'))
        if abs(gs) > 1e-5: hp = hp + Vector((0, 0, gs)); M = fk(sf, hp, extra, ov)
        # weapon release for deaths: IK weight fades out after the release point, gun then rides the hand
        wIK = 1.0; rel = spec.get('release')
        if rel is not None: wIK = max(0.0, min(1.0, 1 - (fi - rel * (nfr - 1)) / 4.0))
        Wm = {}
        for wn in WEAPONS:
            Wm[wn] = place(wn, M, sf, spec, t)
            if e:
                bb = barrel(wn, Wm[wn]); g = (Wm[wn] @ WI[wn]['HinW']).to_translation(); k = bb.cross(UP).normalized()
                Wm[wn] = Matrix.Translation(-bb * spec.get('kick', 0.05) * e) @ rot_about(g, Quaternion(k, math.radians(spec.get('kickRot', 6)) * e)) @ Wm[wn]
        for wn in WEAPONS:
            W = WI[wn]
            if style == 'hand' and not (spec.get('fwd') and wn in spec['fwd']): continue
            if wIK > 0: ik(M, W['side'], Wm[wn] @ (GRIPL if style == 'shoulder' and wn == 'Weapon' else W['HinW']), wIK)
            if style != 'shoulder': Wm[wn] = M[W['hand']] @ W['HinW'].inverted()   # gun always sits in the hand
        if style == 'hand' and LHT is not None and wIK > 0 and spec.get('lh', True):
            ik(M, 'L', Wm['Weapon'] @ LHT, wIK * spec.get('lw', 1.0))
        if style == 'rifle2h' and LH2 and wIK > 0:
            ik(M, 'L', Wm['Weapon'] @ (LHT if LHT is not None else WI['Weapon']['Wr'].inverted() @ REST['Hand.L']), wIK)
        if style == 'shoulder' and wIK > 0:
            _t = Wm['Weapon'] @ SUPM; ik(M, 'L', _t, wIK * spec.get('lw', 1.0))
        if rel is not None:
            for wn in WEAPONS: Wm[wn] = M[WI[wn]['hand']] @ WI[wn]['HinW'].inverted()
        # to basis + keys
        for b in order:
            n = b.name; p = PAR[n]
            Mw = Wm[n] if n in Wm else M[n]
            Mpre = (M[p] @ LREST[n]) if p else REST[n]
            B = Mpre.inverted() @ Mw
            q = B.to_quaternion()
            if n in prevq and q.dot(prevq[n]) < 0: q = -q
            prevq[n] = q; pb = ao.pose.bones[n]
            pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=fi + 1)
            if n == 'Hips' or n in Wm:
                pb.location = B.to_translation(); pb.keyframe_insert('location', frame=fi + 1)
    trk = ao.animation_data.nla_tracks.new(); trk.name = name; trk.strips.new(name, 1, act); ao.animation_data.action = None
    print('clip', name, spec['src'], nfr, 'frames')
for name, spec in cfg['clips'].items(): build(name, spec)
for b in ao.pose.bones: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0)
bpy.ops.wm.save_as_mainfile(filepath=cfg['out'].replace('.glb', '.blend'))
kw = dict(filepath=cfg['out'], export_format='GLB', export_animations=True, export_nla_strips=True, export_image_format='JPEG', export_apply=False, export_yup=True,
          export_skins=True, export_def_bones=False, export_force_sampling=True, export_frame_range=False)
try: bpy.ops.export_scene.gltf(export_jpeg_quality=82, **kw)
except TypeError: bpy.ops.export_scene.gltf(**kw)
print('wrote', cfg['out'])
