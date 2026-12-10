# IRONVEIL v2: humanoid rig, IK pose solver and procedural animation clips
from gen3d_core import *

def mixp(a, b, t):
    if t <= 0: return dict(a)
    if t >= 1: return dict(b)
    o = {}
    for k in set(a) | set(b):
        x = a.get(k, b.get(k)); y = b.get(k, a.get(k))
        o[k] = tuple(lerp(u, v, t) for u, v in zip(x, y)) if isinstance(x, tuple) else lerp(x, y, t)
    return o
def addp(p, k, d):
    v = p[k]; p[k] = tuple(a + b for a, b in zip(v, tuple(d) + (0,) * (len(v) - len(d))))
def keyp(keys, t):
    """keys: [(time01, params)], eased segment interpolation"""
    if t <= keys[0][0]: return dict(keys[0][1])
    for i in range(len(keys) - 1):
        t0, a = keys[i]; t1, b = keys[i + 1]
        if t <= t1: return mixp(a, b, ss((t - t0) / (t1 - t0)))
    return dict(keys[-1][1])

class Hum:
    def __init__(s, name, a, zo=0.0, style='rifle', legs=True, tailn=0, wings=False, cape=False, ghost=False, tail_down=False):
        B = a.get('bulk', 1.0) * (0.88 if a.get('slim') else 1.0)
        s.a = a; s.B = B; s.wx = 1 + 0.55 * (B - 1); s.shw = 0.19 * s.wx; s.hipw = 0.095 * s.wx
        s.zo = zo; Z = V((0, 0, zo)); s.Z = Z; s.style = style; s.ghost = ghost; s.fly = zo > 0.6
        s.wr = V((0, 0.06, -0.045)); s.wl = V((0, 0.05, -0.055)); s.fore = V((0, -0.2, 0)); s.stock = V((0, 0.24, 0.03))
        s.tailn = tailn; s.wings = wings; s.cape = cape
        r = Rig(name); w = s.shw; hw = s.hipw
        def b(n, h, t=None, p=None): r.bone(n, V(h) + Z, (V(t) + Z) if t is not None else None, p)
        b('Hips', (0, 0, 0.96), (0, 0, 1.08)); b('Spine', (0, 0, 1.08), (0, 0, 1.24), 'Hips'); b('Chest', (0, 0, 1.24), (0, 0, 1.49), 'Spine')
        b('Neck', (0, 0, 1.49), (0, 0, 1.57), 'Chest'); b('Head', (0, 0, 1.57), (0, 0, 1.80), 'Neck')
        for sd, sg in (('L', 1), ('R', -1)):
            b('Shoulder.' + sd, (sg * 0.03, 0, 1.44), (sg * w, 0, 1.44), 'Chest')
            b('UpperArm.' + sd, (sg * w, 0, 1.44), (sg * w, 0, 1.16), 'Shoulder.' + sd)
            b('LowerArm.' + sd, (sg * w, 0, 1.16), (sg * w, 0, 0.90), 'UpperArm.' + sd)
            b('Hand.' + sd, (sg * w, 0, 0.90), (sg * w, 0, 0.80), 'LowerArm.' + sd)
            b('UpperLeg.' + sd, (sg * hw, 0, 0.92), (sg * hw, 0, 0.50), 'Hips')
            b('LowerLeg.' + sd, (sg * hw, 0, 0.50), (sg * hw, 0, 0.08), 'UpperLeg.' + sd)
            b('Foot.' + sd, (sg * hw, 0, 0.08), (sg * hw, -0.17, 0.02), 'LowerLeg.' + sd)
        if tailn:
            if tail_down: tp = [(0, 0.02, 0.92), (0, 0.10, 0.62), (0, 0.24, 0.34), (0, 0.44, 0.10)]
            else: tp = [(0, 0.10, 0.95), (0, 0.38, 0.80), (0, 0.66, 0.62), (0, 0.95, 0.45)]
            s.tp = tp
            for i in range(3): b('Tail%d' % (i + 1), tp[i], tp[i + 1], 'Hips' if i == 0 else 'Tail%d' % i)
        if wings:
            for sd, sg in (('L', 1), ('R', -1)): b('Wing.' + sd, (sg * 0.07, 0.11, 1.40), (sg * 0.5, 0.2, 1.65), 'Chest')
        if cape: b('Cape', (0, 0.12, 1.42), (0, 0.16, 0.8), 'Chest')
        s.rig = r; s.l_ua = 0.28; s.l_la = 0.26; s.l_ul = 0.42; s.l_ll = 0.42
        s.hang_r = (-w - 0.03, -0.03, -0.36, 90, 0, 0); s.hang_l = (w + 0.03, -0.03, -0.36, 90, 0, 0)

    # ------------- solver -------------
    def base(s):
        return dict(hip=(0, 0, -0.03), hipr=(0, 0, 0), spine=(0, 0, 0), chest=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0),
            fr=(-0.01, 0, 0, 0, -8), fl=(0.01, 0, 0, 0, 8), rh=s.hang_r, lh=s.hang_l, rho=0.0, lho=0.0, lhg=0.0,
            er=(-0.7, 0.6, -0.4), el=(0.7, 0.6, -0.4), shr=0.0, shl=0.0, tail=(0, 0, 0, 0), wing=(6, 26), cape=5.0,
            fmode=1.0 if (s.fly or s.ghost) else 0.0, scl=1.0)
    def solve(s, p):
        h = s.rig.h; pose = {}; pos = {}
        Dh = E(*p['hipr']); hp = h['Hips'] + V(p['hip']); pose['Hips'] = Dh; pos['Hips'] = hp
        Ds = Dh @ E(*p['spine']); Dc = Ds @ E(*p['chest']); Dn = Dc @ E(*p['neck']); Dd = Dn @ E(*p['head'])
        pose['Spine'] = Ds; pose['Chest'] = Dc; pose['Neck'] = Dn; pose['Head'] = Dd
        sp = hp + Dh @ (h['Spine'] - h['Hips']); cp = sp + Ds @ (h['Chest'] - h['Spine'])
        rh = p['rh']; G = Dc @ E(*rh[3:]); gp = cp + Dc @ V(rh[:3]); rho = p['rho']
        lh = p['lh']; Gl = Dc @ E(*lh[3:]); lp = cp + Dc @ V(lh[:3]); lhg = p['lhg']; lho = max(p['lho'], lhg)
        if lhg > 0: lp = lp.lerp(gp + G @ s.fore, lhg); Gl = slerpM(Gl, G, lhg)
        for sd, sg, gpos, GG, o, wof, pole in (('R', -1, gp, G, rho, s.wr, p['er']), ('L', 1, lp, Gl, lho, s.wl, p['el'])):
            Dsh = Dc @ Ry(rad(sg * p['sh' + sd.lower()])); pose['Shoulder.' + sd] = Dsh
            shp = cp + Dc @ (h['Shoulder.' + sd] - h['Chest']); ua = shp + Dsh @ (h['UpperArm.' + sd] - h['Shoulder.' + sd])
            wrist = gpos + (GG @ wof) * o
            j, e, perp = ik2(ua, wrist, s.l_ua, s.l_la, Dc @ V(pole))
            Dla = limbD(e - j, -perp)
            pose['UpperArm.' + sd] = limbD(j - ua, -perp); pose['LowerArm.' + sd] = Dla
            pose['Hand.' + sd] = slerpM(Dla @ Rx(rad(90)), GG, o)
        fm = p['fmode'] > 0.5; fwd = Dh @ V((0, -1, 0))
        for sd, sg, f in (('R', -1, p['fr']), ('L', 1, p['fl'])):
            hj = hp + Dh @ (h['UpperLeg.' + sd] - h['Hips'])
            if fm: ank = hp + Dh @ (h['Foot.' + sd] - h['Hips'] + V(f[:3])); Df = Dh @ E(f[3], f[4], 0)
            else: ank = h['Foot.' + sd] + V(f[:3]); Df = E(f[3], f[4], 0)
            pole = (Rz(rad(f[4])) @ V((sg * 0.12, -1, 0))) * 0.5 + fwd * 0.6
            j, e, perp = ik2(hj, ank, s.l_ul, s.l_ll, pole)
            pose['UpperLeg.' + sd] = limbD(j - hj, perp); pose['LowerLeg.' + sd] = limbD(e - j, perp); pose['Foot.' + sd] = Df
        if s.tailn:
            t = p['tail']; D = Dh @ Rx(rad(t[3]))
            for i in range(3):
                D = D @ Rz(rad(t[i])) @ Rx(rad(t[3] * 0.5)); pose['Tail%d' % (i + 1)] = D
        if s.wings:
            fl, fo = p['wing']
            pose['Wing.L'] = Dc @ Rz(rad(fo)) @ Ry(rad(-fl)); pose['Wing.R'] = Dc @ Rz(rad(-fo)) @ Ry(rad(fl))
        if s.cape: pose['Cape'] = Dc @ Rx(rad(p['cape']))
        pose['@pos'] = pos
        if p['scl'] != 1.0: pose['@scl'] = {'Hips': (p['scl'],) * 3}
        return pose

    # ------------- style poses (upper body) -------------
    def gun_at(s, S, pitch, yaw, roll=0, pt=None):
        """grip frame such that weapon point pt (default stock) sits at chest-local S"""
        g = V(S) - E(pitch, yaw, roll) @ (pt if pt is not None else s.stock)
        return (g.x, g.y, g.z, pitch, yaw, roll)
    def stance_yaw(s):
        return dict(rifle=-30, hip=-25, shoulder=-22, pistol=-15, melee=-20, spear=-22, dual=-8, two=-25, bow=-65, cast=-10,
                    staff=-10, throw=-20, mouth=0, armgun=-8, lantern=-8)[s.style]
    def carry(s, mv=0):
        """mv 0 idle/walk, 1 run. returns upper-body param overrides"""
        w = s.shw; st = s.style; u = dict(rho=1.0, lho=0.0, lhg=0.0, lh=s.hang_l, swr=0.0, swl=1.0)
        if st == 'rifle':
            u.update(rh=(-0.12, -0.14, 0.02, -35, 55, 0) if mv else (-0.11, -0.17, -0.07, 24, 42, 0), lhg=1.0, swl=0.0)
        elif st == 'hip':
            u.update(rh=(-0.15, -0.08, -0.21, 14, 14, 0), lhg=1.0, swl=0.0)
        elif st == 'shoulder':
            u.update(rh=s.gun_at((-w + 0.03, 0.0, 0.335), -22, 4), lhg=1.0, swl=0.0)
        elif st == 'mouth':
            u.update(rh=(-0.16, -0.16, -0.10, -20, 40, 0), lhg=1.0, swl=0.0)
        elif st == 'pistol':
            u.update(rh=(-w - 0.05, -0.10, -0.30, 55, 0, 0), swr=0.6)
            if s.a.get('weapon') == 'pistolsword': u.update(lh=(w + 0.07, -0.10, -0.30, -35, -10, 0), lho=1.0, swl=0.5)
        elif st in ('melee', 'spear'):
            u.update(rh=(-w - 0.06, -0.10, -0.30, -40 if st == 'melee' else 8, 6, 0), swr=0.5)
            if s.a.get('shield'): u.update(lh=(0.10, -0.26, -0.04, 90, 0, 0), swl=0.0)
        elif st == 'dual':
            u.update(rh=(-w - 0.06, -0.12, -0.30, -30, 8, 0), lh=(w + 0.06, -0.12, -0.30, -30, -8, 0), lho=1.0, swr=0.6, swl=0.6)
        elif st == 'two':
            u.update(rh=(-0.14, -0.18, -0.06, -60, -25, 0), lhg=1.0, swl=0.0)
        elif st == 'bow':
            u.update(rh=s.hang_r, rho=0.0, lh=(w + 0.06, -0.08, -0.30, 25, 0, 0), lho=1.0, swr=1.0, swl=0.4)
        elif st in ('cast', 'throw'):
            u.update(rh=(-w - 0.04, -0.06, -0.33, 70, 0, 0), swr=1.0)
        elif st == 'staff':
            u.update(rh=(-w - 0.07, -0.14, -0.08, -86, 0, 0), swr=0.0)
        elif st == 'lantern':
            u.update(rh=(-w - 0.05, -0.30, 0.10, 0, 0, 0), swr=0.0)
        elif st == 'armgun':
            u.update(rh=(-w - 0.02, -0.34, -0.10, 22, 0, 0), swr=0.2, lh=(w + 0.04, -0.2, -0.2, 20, 0, 0), lho=1.0, swl=0.3)
        return u
    def aimpose(s):
        w = s.shw; st = s.style; y = -s.stance_yaw(); u = dict(rho=1.0, lho=0.0, lhg=0.0, lh=s.hang_l, head=(6, y * 0.85, 0))
        if st == 'rifle':
            u.update(rh=s.gun_at((-w + 0.085, -0.085, 0.225), 0, y), lhg=1.0, head=(9, y * 0.8, -12), chest=(5, 0, -4), shr=6.0)
        elif st == 'hip':
            u.update(rh=(-0.15, -0.12, -0.20, 0, y, 0), lhg=1.0)
        elif st == 'shoulder':
            u.update(rh=s.gun_at((-w + 0.03, 0.0, 0.335), -4, y), lhg=1.0, head=(4, y * 0.8, -10))
        elif st == 'mouth':
            u.update(rh=s.gun_at(s.mouth, -4, 0), lhg=1.0, head=(-4, 0, 0))
        elif st == 'pistol':
            u.update(rh=(-0.13, -0.50, 0.29, 0, y, 0), er=(-0.6, 0.2, -0.8))
            if s.a.get('weapon') == 'pistolsword': u.update(lh=(w + 0.12, -0.02, -0.16, -70, -20, 0), lho=1.0)
            else: u.update(lh=(0.10, -0.18, -0.06, 90, 0, 0))
        elif st == 'melee':
            u.update(rh=(-0.25, -0.24, -0.06, -55, 12, 0), lh=(0.16, -0.26, 0.0, 90, 0, 0))
        elif st == 'spear':
            u.update(rh=(-0.25, -0.08, 0.02, -6, y * 0.6, 0), lh=(0.08, -0.30, 0.0, 90, 0, 0))
        elif st == 'dual':
            u.update(rh=(-0.23, -0.26, -0.04, -55, 14, 0), lh=(0.23, -0.26, -0.04, -55, -14, 0), lho=1.0)
        elif st == 'two':
            u.update(rh=(-0.16, -0.26, 0.0, -50, -20, 0), lhg=1.0)
        elif st == 'bow':
            f = E(0, y, 0) @ V((0, -1, 0)); sh = V((w, 0, 0.26)); bp = sh + f * 0.50; an = bp - f * 0.42
            u.update(lh=(bp.x, bp.y, bp.z, 0, y, 8), lho=1.0, rh=(an.x, an.y - 0.02, an.z + 0.02, 0, y, 0), rho=0.0, er=(-0.8, 0.5, 0.15), head=(0, y * 0.9, 0))
        elif st == 'cast':
            u.update(rh=(-0.20, -0.26, 0.04, -35, 0, 0), lh=(0.20, -0.26, 0.04, 60, 0, 0))
        elif st == 'staff':
            u.update(rh=(-0.24, -0.26, -0.02, -62, 0, 0), lh=(0.20, -0.28, 0.10, 40, 0, 0))
        elif st == 'throw':
            u.update(rh=(-0.14, -0.22, 0.04, -60, 0, 0), lh=(0.06, -0.26, 0.06, 60, 0, 0))
        elif st == 'lantern':
            u.update(rh=(-w - 0.02, -0.42, 0.22, 0, 0, 0), lh=(0.2, -0.3, 0.1, 40, 0, 0))
        elif st == 'armgun':
            u.update(rh=(-w - 0.01, -0.46, 0.10, 0, y, 0), er=(-0.5, 0.3, -0.8), lh=(w + 0.08, -0.26, -0.10, 0, 0, 0), lho=1.0)
        return u
    def attack_u(s, t):
        """upper pose during attack clip (starts and ends at aim). returns (params, extra dict)"""
        A = s.aimpose(); st = s.style; x = {}
        def K(**kw): d = dict(A); d.update(kw); return d
        if st in ('rifle', 'hip', 'shoulder', 'pistol', 'mouth', 'armgun'):
            k = t - s.fireAt; rec = 0.0
            if k >= 0: rec = math.exp(-k * 9) * min(1.0, k / 0.06)
            amp = dict(rifle=1.0, hip=0.7, shoulder=1.6, pistol=1.5, mouth=0.25, armgun=1.4)[st]
            rh = A['rh']; g = E(*rh[3:]) @ V((0, 1, 0))
            u = dict(A); kick = 0.045 * amp * rec
            u['rh'] = (rh[0] + g.x * kick, rh[1] + g.y * kick, rh[2] + g.z * kick + 0.012 * amp * rec, rh[3] - 6 * amp * rec, rh[4], rh[5])
            u['chest'] = tuple(a + b for a, b in zip(A.get('chest', (0, 0, 0)), (-3.5 * amp * rec, 0, 0)))
            u['shr'] = A.get('shr', 0) + 5 * rec
            if st == 'mouth':
                pre = ss(t / s.fireAt) if t < s.fireAt else max(0, 1 - (t - s.fireAt) * 5)
                u['chest'] = (-5 * pre + 6 * rec, 0, 0)
            x['hipy'] = 0.02 * amp * rec
            return u, x
        if st == 'melee':
            u = keyp([(0, A), (0.30, K(rh=(-0.32, 0.04, 0.40, -125, -12, -12), chest=(-8, -32, 0), lh=(0.20, -0.30, 0.10, 90, 0, 0))),
                      (0.50, K(rh=(-0.02, -0.52, 0.02, 28, 28, 10), chest=(16, 30, 0), lh=(0.26, -0.05, -0.10, 90, 0, 0))),
                      (0.66, K(rh=(0.06, -0.40, -0.16, 55, 40, 10), chest=(18, 34, 0))), (1.0, A)], t)
            x['lunge'] = keyp([(0, dict(v=0.0)), (0.3, dict(v=-0.3)), (0.5, dict(v=1.0)), (0.7, dict(v=0.8)), (1, dict(v=0.0))], t)['v']
            return u, x
        if st == 'spear':
            y = A['rh'][4]
            u = keyp([(0, A), (0.32, K(rh=(-0.27, 0.16, 0.10, -4, y, 0), chest=(-4, -22, 0))),
                      (0.48, K(rh=(-0.12, -0.56, 0.14, 4, y + 6, 0), chest=(12, 26, 0))), (0.62, K(rh=(-0.12, -0.52, 0.14, 4, y + 6, 0), chest=(12, 24, 0))), (1.0, A)], t)
            x['lunge'] = keyp([(0, dict(v=0.0)), (0.32, dict(v=-0.3)), (0.48, dict(v=1.0)), (0.66, dict(v=0.8)), (1, dict(v=0.0))], t)['v']
            return u, x
        if st == 'dual':
            u = keyp([(0, A), (0.16, K(rh=(-0.34, 0.0, 0.30, -115, -20, 0), chest=(-4, -26, 0))),
                      (0.34, K(rh=(0.02, -0.50, 0.0, 20, 35, 20), chest=(10, 26, 0), lh=(0.34, 0.0, 0.30, -115, 20, 0))),
                      (0.52, K(rh=(0.0, -0.36, -0.14, 50, 40, 20), lh=(0.34, 0.02, 0.32, -120, 20, 0), chest=(8, 28, 0))),
                      (0.68, K(lh=(-0.02, -0.50, 0.0, 20, -35, -20), chest=(10, -26, 0), rh=(-0.26, -0.10, -0.10, -40, 10, 0))), (1.0, A)], t)
            x['lunge'] = keyp([(0, dict(v=0.0)), (0.34, dict(v=1.0)), (0.7, dict(v=0.8)), (1, dict(v=0.0))], t)['v']
            return u, x
        if st == 'two':
            u = keyp([(0, A), (0.32, K(rh=(-0.32, -0.02, 0.28, -75, -85, -25), chest=(-6, -38, 0))),
                      (0.52, K(rh=(0.10, -0.42, -0.02, 6, 55, 10), chest=(14, 34, 0))), (0.68, K(rh=(0.16, -0.34, -0.10, 20, 80, 10), chest=(14, 38, 0))), (1.0, A)], t)
            x['lunge'] = keyp([(0, dict(v=0.0)), (0.32, dict(v=-0.3)), (0.52, dict(v=1.0)), (0.7, dict(v=0.7)), (1, dict(v=0.0))], t)['v']
            return u, x
        if st == 'bow':
            f = E(0, A['lh'][4], 0) @ V((0, -1, 0)); an = V(A['rh'][:3]); nock = an + f * 0.36
            N = K(rh=(nock.x, nock.y, nock.z) + A['rh'][3:]); R = K(rh=(an.x - f.x * 0.07, an.y - f.y * 0.07 + 0.03, an.z, 0, 0, 0))
            u = keyp([(0, A), (0.5, A), (0.56, R), (0.72, R), (0.9, N), (1.0, A)], t)
            return u, x
        if st in ('cast', 'staff', 'lantern'):
            if st == 'staff':
                Wd = K(rh=(-0.27, -0.06, 0.16, -102, 0, 0), lh=(0.22, -0.20, 0.36, 0, 0, 0), chest=(-8, -10, 0))
                Th = K(rh=(-0.20, -0.36, 0.14, -42, 8, 0), lh=(0.12, -0.48, 0.28, 0, 0, 0), chest=(12, 14, 0))
            elif st == 'lantern':
                Wd = K(rh=(-0.2, -0.2, 0.42, 0, 0, 0), lh=(0.25, -0.1, 0.3, 0, 0, 0), chest=(-10, 0, 0))
                Th = K(rh=(-0.16, -0.52, 0.3, 20, 0, 0), lh=(0.2, -0.45, 0.2, 0, 0, 0), chest=(14, 0, 0))
            else:
                Wd = K(rh=(-0.28, 0.06, 0.30, -80, 0, 0), lh=(0.12, -0.36, 0.20, 0, 0, 0), chest=(-8, -30, 0))
                Th = K(rh=(-0.06, -0.56, 0.24, 0, 10, 0), lh=(0.26, -0.06, -0.06, 90, 0, 0), chest=(12, 26, 0))
            u = keyp([(0, A), (0.34, Wd), (0.5, Th), (0.68, Th), (1.0, A)], t)
            x['lunge'] = keyp([(0, dict(v=0.0)), (0.34, dict(v=-0.2)), (0.5, dict(v=0.5)), (0.7, dict(v=0.4)), (1, dict(v=0.0))], t)['v']
            return u, x
        if st == 'throw':
            u = keyp([(0, A), (0.36, K(rh=(-0.34, 0.28, 0.40, -150, 0, 0), lh=(0.16, -0.42, 0.30, 0, 0, 0), chest=(-10, -44, 0), er=(-0.9, 0.3, -0.2))),
                      (0.52, K(rh=(-0.14, -0.44, 0.52, -25, 0, 0), lh=(0.24, -0.16, 0.0, 60, 0, 0), chest=(14, 28, 0))),
                      (0.68, K(rh=(0.06, -0.42, -0.10, 60, 20, 0), lh=(0.26, 0.0, -0.16, 90, 0, 0), chest=(26, 42, 0))), (1.0, A)], t)
            x['lunge'] = keyp([(0, dict(v=0.0)), (0.36, dict(v=-0.5)), (0.52, dict(v=0.8)), (0.7, dict(v=1.0)), (1, dict(v=0.0))], t)['v']
            return u, x
        return dict(A), x

    # ------------- lower body -------------
    def stance(s, p, k=1.0):
        y = s.stance_yaw() * k
        p['hipr'] = (4 * k, y * 0.65, 0); p['chest'] = (0, y * 0.35, 0); p['hip'] = (0, -0.01 * k, -0.03 - 0.045 * k)
        p['fr'] = (-0.03 * k, 0.15 * k, 0, 0, -8 + y * 0.9); p['fl'] = (0.03 * k, -0.15 * k, 0, 0, 8 + y * 0.1)
    def foot(s, ph, duty, L, lift, run=False):
        ph = ph % 1.0
        if ph < duty:
            q = ph / duty; y = -L / 2 + L * q; z = 0.0; pitch = 0.0
            if q < 0.14: pitch = -16 * (1 - q / 0.14)
            if q > 0.66: k = (q - 0.66) / 0.34; pitch = 42 * k * k; z = 0.085 * sin(rad(pitch)); y -= 0.03 * k
        else:
            q = (ph - duty) / (1 - duty); e = ss(q)
            y = (L / 2 - 0.03) - (L - 0.03) * e
            z = 0.057 * (1 - e) + lift * sin(pi * q) ** (1.0 if run else 1.3)
            pitch = lerp(42, -16, e) + (30 if run else 12) * sin(pi * min(1, q * 1.6))
            if run: y += 0.18 * sin(pi * q) * (1 - q)
        return y, z, pitch
    def gait(s, p, ph, run=False):
        a = 2 * pi * ph; c = cos(a); sn = sin(a)
        if s.fly or s.ghost:
            p['hip'] = (0, 0, 0.03 * sin(2 * a)); p['hipr'] = (14 if not run else 24, 0, 0)
            p['fr'] = (0, 0.10 + 0.03 * sn, 0.10, 35, 0); p['fl'] = (0, 0.16 - 0.03 * sn, 0.14, 40, 0); return
        if run:
            L = 0.98; yr, zr, pr = s.foot(ph, 0.36, L, 0.20, True); yl, zl, pl = s.foot(ph + 0.5, 0.36, L, 0.20, True)
            p['hip'] = (0.012 * -sn, -0.03, -0.075 + 0.04 * cos(2 * a - 2.3)); p['hipr'] = (10, 9 * c, 3.5 * sn)
            p['spine'] = (5, -7 * c, -3 * sn); p['chest'] = (3, -9 * c, -1.5 * sn); p['neck'] = (-8, 3 * c, 0); p['head'] = (-6, 4 * c, 0)
        else:
            L = 0.60; yr, zr, pr = s.foot(ph, 0.62, L, 0.07); yl, zl, pl = s.foot(ph + 0.5, 0.62, L, 0.07)
            p['hip'] = (-0.022 * sn, 0, -0.045 - 0.018 * cos(2 * a)); p['hipr'] = (3, 6 * c, 3 * sn)
            p['spine'] = (1, -4 * c, -3 * sn); p['chest'] = (1, -6 * c, -0.5 * sn); p['neck'] = (-2, 2 * c, 0); p['head'] = (-2, 2 * c, 0.5 * sn)
        p['fr'] = (-0.005, yr, zr, pr, -6); p['fl'] = (0.005, yl, zl, pl, 6)
    def extras(s, p, tsec, mv=0, ph=0.0):
        """tail / wings / cape secondary motion"""
        a = 2 * pi * ph
        if s.tailn:
            amp = (5, 9, 14)[mv] if not s.ghost else 8; f = a if mv else 2 * pi * tsec / 3.0 * 2
            p['tail'] = (amp * sin(f), amp * 1.3 * sin(f - 0.9), amp * 1.6 * sin(f - 1.8), (-4, -2, 6)[mv] if not s.ghost else (6 * mv))
        if s.wings:
            if s.fly: p['wing'] = (18 + 34 * sin(2 * pi * tsec * 2.5), 8)
            else: p['wing'] = (6 + 3 * sin(2 * pi * tsec / 3.0), 26 - 6 * (mv > 0))
        if s.cape: p['cape'] = (5 + 2 * sin(2 * pi * tsec / 3.0), 16 + 5 * sin(2 * a), 30 + 6 * sin(2 * a))[mv]
    def swing(s, p, u, ph, amp):
        c = cos(2 * pi * ph)
        for k, sw, sg in (('rh', u.get('swr', 0), -1.0), ('lh', u.get('swl', 0), 1.0)):
            if sw > 0:
                v = sg * c * sw; r = p[k]
                p[k] = (r[0], r[1] - amp * v, r[2] + amp * 0.35 * abs(v) + (0.10 * sw if amp > 0.2 else 0), r[3] - 50 * v * amp, r[4], r[5])

    # ------------- clips -------------
    def make_clips(s, durs=None):
        st = s.style; rig = s.rig
        melee = st in ('melee', 'spear', 'dual', 'two')
        s.fireAt = dict(rifle=0.2, hip=0.15, shoulder=0.25, pistol=0.22, mouth=0.4, armgun=0.22, melee=0.5, spear=0.48, dual=0.34, two=0.52, bow=0.56,
                        cast=0.5, staff=0.5, lantern=0.5, throw=0.52)[st]
        D = dict(idle=3.0, walk=1.0, run=0.7, attack=0.5 if st in ('rifle', 'hip', 'pistol', 'armgun') else (0.7 if st in ('shoulder', 'mouth') else 0.9), aim=1.6, hit=0.3, death=1.3, death2=1.1)
        if durs: D.update(durs)
        s.durs = D
        def up(p, u):
            for k, v in u.items():
                if k in ('swr', 'swl'): continue
                if k in ('chest', 'head') and k in p and any(p[k]): addp(p, k, v)
                else: p[k] = v
        def idle(t, ts):
            p = s.base(); a = 2 * pi * t; u = s.carry(0)
            p['hip'] = (0.018 * sin(a), 0.004 * sin(2 * a), -0.03 - 0.004 * cos(2 * a)); p['hipr'] = (0, 2 * sin(a), 1.5 * sin(a))
            p['spine'] = (1 + 1.2 * sin(2 * a), 0, -1.5 * sin(a)); p['chest'] = (1.2 * sin(2 * a + 0.5), 0, 0)
            p['head'] = (2 * sin(2 * a), 16 * sin(a + 0.6), 0); p['shr'] = 2 + 2 * sin(2 * a + 0.5); p['shl'] = 2 + 2 * sin(2 * a + 0.5)
            if s.fly or s.ghost: s.gait(p, t); p['hipr'] = (6, 0, 0)
            up(p, u); addp(p, 'rh', (0, 0, 0.006 * sin(2 * a + 0.5))); s.extras(p, ts, 0, t)
            return s.solve(p)
        def walk(t, ts):
            p = s.base(); u = s.carry(0); s.gait(p, t); up(p, u); s.swing(p, u, t, 0.17); s.extras(p, ts, 1, t)
            addp(p, 'rh', (0, 0, 0.008 * cos(4 * pi * t))); return s.solve(p)
        def run(t, ts):
            p = s.base(); u = s.carry(1); s.gait(p, t, True); up(p, u); s.swing(p, u, t, 0.26); s.extras(p, ts, 2, t)
            addp(p, 'rh', (0, 0, 0.012 * cos(4 * pi * t))); return s.solve(p)
        def aimp(t=0.0):
            p = s.base(); s.stance(p); up(p, s.aimpose()); return p
        def aim(t, ts):
            p = aimp(); a = 2 * pi * t
            addp(p, 'chest', (0.8 * sin(a), 0.5 * sin(a + 1), 0)); addp(p, 'hip', (0.004 * sin(a), 0, -0.004 * cos(a))); s.extras(p, ts, 0, t)
            if s.fly or s.ghost: p['hip'] = (0, 0, 0.03 * sin(a))
            return s.solve(p)
        def attack(t, ts):
            p = s.base(); s.stance(p); u, x = s.attack_u(t); up(p, u)
            if 'lunge' in x:
                v = x['lunge']; addp(p, 'hip', (0, -0.13 * v, -0.05 * abs(v))); f = p['fl']; p['fl'] = (f[0], f[1] - 0.12 * max(0, v), 0.03 * sin(pi * clamp(v)) if 0 < v < 1 and t < 0.5 else 0, f[3], f[4])
                addp(p, 'hipr', (6 * v, 0, 0))
            if 'hipy' in x: addp(p, 'hip', (0, x['hipy'], 0))
            s.extras(p, ts, 0, t); return s.solve(p)
        def hit(t, ts):
            p = aimp(); b = sin(pi * min(1, t * 1.25)) ** 0.8 if t < 0.8 else 0
            addp(p, 'chest', (-14 * b, 9 * b, 0)); addp(p, 'head', (-10 * b, -8 * b, 4 * b)); addp(p, 'hip', (0, 0.05 * b, -0.04 * b))
            p['shr'] = 9 * b; p['shl'] = 9 * b; addp(p, 'spine', (-6 * b, 0, 0)); s.extras(p, ts, 0, t); return s.solve(p)
        w = s.shw; zo = s.zo
        def dkeys(fwd):
            P0 = aimp(); P0['wing'] = (10, 30)
            def K(src, **kw): d = dict(src); d.update(kw); return d
            limp = dict(rh=(-w - 0.10, -0.10, -0.30, 60, 0, 0), lh=(w + 0.10, -0.10, -0.28, 90, 0, 0), lhg=0.0, lho=0.0, rho=1.0)
            fm = s.fly or s.ghost
            if not fwd:
                P1 = K(P0, hip=(0, 0.05, -0.08), hipr=(-6, P0['hipr'][1], 0), spine=(-8, 0, 0), chest=(-14, 0, 0), head=(-22, 0, 6), shr=10.0, shl=10.0, **limp)
                P2 = K(P1, hip=(0.02, 0.10, -0.40 - zo * 0.45), hipr=(-14, -10, 5), spine=(-4, 0, 0), chest=(4, 0, 4), head=(10, 0, 8),
                       rh=(-w - 0.16, -0.16, -0.22, 40, 0, 0), lh=(w + 0.18, -0.14, -0.20, 90, 0, 0), wing=(30, 20), cape=30.0)
                P3 = K(P2, hip=(0.03, 0.32, -0.70 - zo * 0.8), hipr=(-55, -6, 4), spine=(-6, 0, 0), chest=(-8, 0, 0), head=(-14, 0, 0),
                       rh=(-0.42, -0.20, 0.10, 0, 0, 0), lh=(0.44, -0.18, 0.02, 90, 0, 0), fl=(0.06, -0.22, 0.02, -30, 10), fr=(-0.05, 0.02, 0.0, -10, -20), wing=(20, 10), tail=(10, 14, 18, 10))
                P4 = K(P3, hip=(0.03, 0.50, -0.845 - zo), hipr=(-87, -4, 3), spine=(-2, 0, 2), chest=(-1, 0, 4), neck=(4, 10, 0), head=(4, 24, 0),
                       rh=(-0.46, 0.06, 0.16, -20, 0, 60), lh=(0.48, 0.07, 0.0, 90, 0, 0), el=(0.6, 0.2, -0.8), er=(-0.6, 0.2, -0.8),
                       fl=(0.10, -0.36, -0.02, -72, 18), fr=(-0.12, -0.28, -0.02, -66, -26), wing=(2, 4), tail=(14, 20, 26, 12), cape=80.0, shr=0.0, shl=0.0)
                if fm:
                    for P in (P2, P3, P4): P['fmode'] = 1.0
                    P3.update(fl=(0.04, 0.0, 0.10, 20, 0), fr=(-0.04, 0.06, 0.16, 30, 0)); P4.update(fl=(0.08, -0.02, 0.0, 10, 14), fr=(-0.06, 0.02, 0.10, 20, -20))
                P5 = K(P4, hip=(0.03, 0.51, -0.85 - zo))
                return [(0, P0), (0.14, P1), (0.42, P2), (0.66, P3), (0.86, P4), (1.0, P5)]
            P1 = K(P0, hip=(-0.03, -0.06, -0.06), hipr=(8, 30, 0), spine=(8, 14, 0), chest=(12, 20, 0), head=(14, 20, 0), shr=12.0, shl=6.0, **limp)
            P2 = K(P1, hip=(-0.10, -0.30, -0.22 - zo * 0.4), hipr=(48, 62, 10), spine=(10, 10, 0), chest=(8, 14, 0), head=(-10, 10, 0),
                   rh=(-0.40, -0.26, 0.20, 0, 0, 0), lh=(0.42, -0.30, 0.24, 90, 0, 0), fl=(0.05, 0.10, 0.10, 30, 40), fr=(-0.12, 0.26, 0.24, 50, 30), wing=(40, 10), cape=40.0, tail=(-12, -16, -20, 0))
            P3 = K(P2, hip=(-0.20, -0.52, -0.80 - zo), hipr=(84, 68, 0), spine=(-3, 0, 0), chest=(-4, 6, 0), neck=(-8, 0, 0), head=(-10, 40, 0),
                   rh=(-0.38, -0.02, 0.42, 0, 0, 80), lh=(0.44, -0.04, 0.30, 90, 0, 0), el=(0.7, 0.5, 0.3), er=(-0.7, 0.5, 0.3),
                   fl=(-0.88, -0.02, 0.0, 78, 60), fr=(-0.86, -0.26, 0.0, 74, 78), wing=(4, 6), cape=-60.0, tail=(8, 12, 16, -6), shr=0.0, shl=0.0)
            if fm:
                for P in (P2, P3): P['fmode'] = 1.0
                P3.update(fl=(0.06, 0.04, 0.02, 60, 10), fr=(-0.08, 0.0, 0.06, 50, -14))
            P4 = K(P3, hip=(-0.21, -0.55, -0.815 - zo))
            return [(0, P0), (0.16, P1), (0.50, P2), (0.80, P3), (1.0, P4)]
        k1 = dkeys(False); k2 = dkeys(True)
        fade = 0.0 if not s.ghost else 1.0
        def death(t, ts):
            p = keyp(k1, t)
            if s.ghost: p['scl'] = 1.0 - 0.82 * ss(max(0, t - 0.35) / 0.65)
            return s.solve(p)
        def death2(t, ts):
            p = keyp(k2, t)
            if s.ghost: p['scl'] = 1.0 - 0.82 * ss(max(0, t - 0.3) / 0.7)
            return s.solve(p)
        for nm, fn in (('idle', idle), ('walk', walk), ('run', run), ('attack', attack), ('aim', aim), ('hit', hit), ('death', death), ('death2', death2)):
            clip(rig, nm, D[nm], fn)
        s.aim_params = aimp()
