# IRONVEIL v2: non-humanoid units (vehicles, aircraft, slimes, spirits, walkers, beasts)
from gen3d_core import *
from gen3d_hum import Hum, keyp, mixp
import gen3d_humesh as HM
from gen3d_humesh import FZ

def gl(v): return [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]
def fin(rig, mb, kind, height, radius, mzb, mz, eyb, ey, fireAt, hover=0.0, extra=None):
    ob = mb.finish(); rig.skin(ob); sk = SK[0]
    rig.empty('muzzle', mzb, mz); rig.empty('eye', eyb, ey)
    d = dict(kind=kind, height=round(height * sk, 2), radius=round(radius * sk, 2), muzzle=gl(V(mz) * sk), eye=gl(V(ey) * sk), fireAt=fireAt, hover=round(hover * sk, 2), objs=[ob])
    if extra: d.update(extra)
    return d
def wob(t, k=1): return sin(2 * pi * t * k)
def rec(t, at, rate=9.0):
    k = t - at; return math.exp(-k * rate) * min(1.0, k / 0.05) if k >= 0 else 0.0

# ======================= flyers / vehicles =======================
def fly_clips(rig, H, fireAt=0.2, bob=0.10, kick=0.05, ground=0.8, spin=300, dur_attack=0.5, extra=None, tilt=8):
    h0 = rig.h['Body']
    def P(dz=0, pitch=0, yaw=0, roll=0, dy=0, t=0, mode=0):
        p = {'Body': E(pitch, yaw, roll), '@pos': {'Body': h0 + V((0, dy, dz))}}
        if extra: extra(p, t, mode)
        return p
    clip(rig, 'idle', 3.0, lambda t, ts: P(bob * wob(t), 1.5 * wob(t, 2), 0, 2.5 * wob(t + .2), t=t))
    clip(rig, 'walk', 1.5, lambda t, ts: P(bob * .6 * wob(t), tilt + 1.5 * wob(t, 2), 0, 3 * wob(t), t=t, mode=1))
    clip(rig, 'run', 1.0, lambda t, ts: P(bob * .5 * wob(t), tilt * 1.8 + 1.5 * wob(t, 2), 0, 3 * wob(t), t=t, mode=1))
    clip(rig, 'aim', 2.0, lambda t, ts: P(bob * .5 * wob(t), 3, 0, 1.5 * wob(t), t=t, mode=2))
    clip(rig, 'attack', dur_attack, lambda t, ts: P(0.02 * rec(t, fireAt), 3 - 40 * kick * rec(t, fireAt), 0, 0, dy=kick * rec(t, fireAt), t=t, mode=3))
    clip(rig, 'hit', 0.3, lambda t, ts: P(-.06 * sin(pi * t), 3 - 5 * sin(pi * t), 0, 7 * sin(pi * t), t=t, mode=2))
    def death(t, ts):
        k = ss(t / 0.8) if t < 0.8 else 1.0; f = t * t / 0.64 if t < 0.8 else 1.0; b = sin(pi * min(1, (t - 0.8) / 0.2)) * 0.06 if t > 0.8 else 0
        return P(-(H - ground) * min(1, f) + b * H * 0.2, 22 * k, spin * k, 38 * k, t=t, mode=4)
    clip(rig, 'death', 1.5, death)
    clip(rig, 'death2', 1.2, lambda t, ts: P(-(H - ground) * min(1, (t / 0.75) ** 2), -30 * ss(min(1, t / .75)), -spin * 0.5 * ss(min(1, t / .75)), -55 * ss(min(1, t / .75)), t=t, mode=4))

def tank(u):
    a = u['art']; SK[0] = 1.0; rig = Rig(u['key'])
    rig.bone('Root', (0, 0, 0), (0, 0, .4)); rig.bone('Body', (0, 0, .9), (0, 0, 1.4), 'Root'); rig.bone('turret', (0, .25, 1.6), (0, .25, 2.2), 'Body')
    rig.bone('barrel', (0, -.9, 1.98), (0, -1.9, 1.98), 'turret'); rig.build()
    mb = MB('body'); c1 = M(a['c1'], 0.35, 0.6); c2 = M(a['c2'], 0.35, 0.65); mt = METAL(a['metal'], .5); dk = M('#1a1a1c', 0.5, 0.7); gl_ = GLOW(a['glow'], 5)
    mb.bone = 'Body'
    for sg in (-1, 1):
        tube(mb, [(V((sg * 1.22, 2.75, .62)), (.30, .34)), (V((sg * 1.22, 2.3, .5)), (.30, .5)), (V((sg * 1.22, -2.2, .5)), (.30, .5)), (V((sg * 1.22, -2.8, .66)), (.30, .36))], dk, n=10, pw=3.5)
        for i in range(6):
            lathe(mb, (sg * 1.5, -2.0 + i * .82, .42), [(0, -.04), (.33, -.04), (.33, .04), (.2, .07), (0, .07)], mt, rot=Ry(rad(90 * sg)), n=10)
        for y in (2.5, -2.55): lathe(mb, (sg * 1.5, y, .68), [(0, -.04), (.26, -.04), (.26, .05), (0, .07)], mt, rot=Ry(rad(90 * sg)), n=10)
        box(mb, (sg * 1.25, 0, 1.06), (.72, 5.5, .07), c1, bev=.02); taper(mb, (sg * 1.25, -2.85, .98), (.72, .5, .08), c1, rot=Rx(rad(-35)), bev=.02)
        box(mb, (sg * 1.3, 1.0, 1.2), (.5, 1.2, .26), c2, bev=.04); box(mb, (sg * .75, -2.72, 1.12), (.16, .1, .14), gl_, bev=.03)
        tube(mb, [(V((sg * .7, 2.55, 1.25)), .09), (V((sg * .7, 2.9, 1.3)), .09), (V((sg * .7, 2.95, 1.6)), .08)], dk, n=6)
    taper(mb, (0, 0, .78), (2.0, 5.3, .7), c1, tx=1.0, ty=.94, bev=.06); taper(mb, (0, .25, 1.3), (2.35, 4.3, .5), c1, tx=.86, ty=.84, bev=.06)
    box(mb, (0, -2.25, 1.1), (2.0, 1.2, .1), c2, rot=Rx(rad(-24)), bev=.03); box(mb, (0, 2.3, 1.25), (1.7, .5, .4), c2, bev=.05)
    for x in (-.5, 0, .5): box(mb, (x, -2.72, .8), (.3, .12, .16), mt, bev=.03)
    box(mb, (.6, -1.5, 1.42), (.5, .5, .12), c2, bev=.03); box(mb, (-.9, 2.0, 1.52), (.3, .9, .1), dk, bev=.02)
    mb.bone = 'turret'
    tube(mb, [(V((0, .25, 1.52)), (1.0, 1.25)), (V((0, .25, 1.8)), (1.05, 1.32)), (V((0, .3, 2.14)), (.82, 1.05)), (V((0, .3, 2.2)), (.6, .8))], c1, n=12, pw=3.2, rnd=False)
    box(mb, (0, -1.0, 1.95), (.9, .5, .52), c2, bev=.08); box(mb, (0, 1.55, 1.85), (1.4, .5, .42), c2, bev=.06)
    lathe(mb, (.42, .5, 2.2), [(.28, 0), (.3, .12), (.24, .2), (0, .22)], c2, n=10); box(mb, (.42, .28, 2.36), (.2, .05, .1), dk, bev=.01)
    tube(mb, [(V((.42, .2, 2.4)), .04), (V((.42, -.5, 2.44)), .025)], dk, n=5); box(mb, (-.45, -.2, 2.25), (.3, .3, .12), dk, bev=.03); sph(mb, (-.45, -.37, 2.27), (.08, .03, .04), gl_, u=6, v=4)
    tube(mb, [(V((-.7, 1.2, 2.1)), .012), (V((-.7, 1.3, 3.3)), .006)], dk, n=4)
    for sg in (-1, 1): box(mb, (sg * 1.02, .3, 1.85), (.1, 1.0, .3), c2, bev=.03)
    mb.bone = 'barrel'
    tube(mb, [(V((0, -1.0, 1.98)), .16), (V((0, -1.5, 1.98)), .13), (V((0, -2.2, 1.98)), .115), (V((0, -3.5, 1.98)), .105)], mt, n=10, rnd=False)
    tube(mb, [(V((0, -2.1, 1.98)), .16), (V((0, -2.5, 1.98)), .16)], c2, n=10); box(mb, (0, -3.6, 1.98), (.34, .36, .26), dk, bev=.05)
    h0 = rig.h['Body']; b0 = rig.h['barrel']; t0 = rig.h['turret']
    def P(dz=0, pitch=0, roll=0, rc=0, tp=None, td=None):
        p = {'Body': E(pitch, 0, roll), '@pos': {'Body': h0 + V((0, 0, dz))}}
        if rc or tp is None: pass
        B = E(pitch, 0, roll)
        tpos = h0 + V((0, 0, dz)) + B @ (t0 - h0) + (tp or V((0, 0, 0))); Dt = B @ (td or I3)
        if tp is not None or td is not None: p['turret'] = Dt; p['@pos']['turret'] = tpos
        if rc: p['@pos']['barrel'] = tpos + Dt @ (b0 - t0 + V((0, rc, 0)))
        return p
    clip(rig, 'idle', 2.0, lambda t, ts: P(.006 * wob(t, 6), .15 * wob(t, 2)))
    clip(rig, 'walk', 1.0, lambda t, ts: P(.02 * wob(t, 2), 1.0 * wob(t), .5 * wob(t, 2)))
    clip(rig, 'run', 0.8, lambda t, ts: P(.03 * wob(t, 2), 1.6 * wob(t), .8 * wob(t, 2)))
    clip(rig, 'aim', 2.0, lambda t, ts: P(.005 * wob(t, 6), 0))
    clip(rig, 'attack', 0.9, lambda t, ts: P(-.03 * rec(t, .1, 6), -3.2 * rec(t, .1, 5) * cos(t * 9), 0, rc=.55 * rec(t, .1, 5) + 1e-4))
    clip(rig, 'hit', 0.3, lambda t, ts: P(-.02 * sin(pi * t), 1.5 * sin(pi * t), 1.5 * sin(2 * pi * t)))
    def death(t, ts):
        k = min(1, t / .5); up = sin(pi * min(1, t / .7)) * 1.1; s = ss(min(1, t / .8))
        return P(-.12 * s, 2 * s, 4 * s, tp=V((0.25 * s, .3 * s, up + .12 * s)), td=E(-14 * s, 35 * s, 16 * s))
    clip(rig, 'death', 1.4, death)
    return fin(rig, mb, 'vehicle', 2.5, 2.2, 'barrel', (0, -3.8, 1.98), 'turret', (0, -.6, 2.4), 0.1)

def gunship(u):
    a = u['art']; kop = a.get('sub') == 'kopta'; SK[0] = 1.0; H = 3.4 if kop else 5.0
    rig = Rig(u['key']); rig.bone('Root', (0, 0, 0), (0, 0, .4)); rig.bone('Body', (0, 0, H), (0, 0, H + .5), 'Root')
    c1 = M(a['c1'], 0.4, 0.55); c2 = M(a['c2'], 0.4, 0.5); dk = M('#1c1c20', 0.6, 0.5); mt = METAL('#6a6a6a', .5); gw = GLOW(a['glow'], 6)
    glass = M('#20384a', 0.2, 0.1, alpha=0.75); mb = MB('body'); mb.bone = 'Body'
    if kop:
        rig.bone('rotor', (0, .1, H + 1.15), (0, .1, H + 1.5), 'Body'); rig.bone('rotor.T', (.12, 2.6, H + .35), (.5, 2.6, H + .35), 'Body'); rig.build()
        skin = M('#7ab83a', 0, .6); rust = M('#6a4a30', 0.6, 0.7)
        taper(mb, (0, -.1, H), (.8, 1.5, .6), c1, tx=.9, ty=.7, bev=.08); taper(mb, (0, -.95, H + .0), (.6, .5, .45), c2, ty=.5, tx=.7, bev=.06)
        tube(mb, [(V((0, .6, H + .1)), .2), (V((0, 1.6, H + .25)), .11), (V((0, 2.7, H + .35)), .07)], rust, n=8)
        blade(mb, [(-2.5, 0), (-2.9, .5), (-3.05, .5), (-2.85, -.1)], .03, c2, z0=0, loc=(0, 0, H + .35))
        tube(mb, [(V((0, .1, H + .3)), .09), (V((0, .1, H + 1.15)), .06)], mt, n=6, rnd=False); box(mb, (0, .45, H + .45), (.5, .5, .4), rust, bev=.06)
        for sg in (-1, 1):
            tube(mb, [(V((sg * .25, .5, H + .5)), .05), (V((sg * .32, .9, H + .8)), .05), (V((sg * .32, 1.0, H + 1.0)), .06)], dk, n=6)
            tube(mb, [(V((sg * .5, -.9, H - .62)), .035), (V((sg * .5, .8, H - .62)), .035)], mt, n=5); 
            for y in (-.5, .4): tube(mb, [(V((sg * .35, y, H - .3)), .025), (V((sg * .5, y, H - .62)), .025)], mt, n=4, rnd=False)
            box(mb, (sg * .62, -.2, H - .1), (.3, .9, .26), rust, bev=.04)
            for i in range(2): lathe(mb, (sg * (.55 + i * .14), -.72, H - .1), [(0, .2), (.05, .1), (.06, 0), (0, 0)], M('#b8322a', .3, .5), rot=Rx(rad(90)), n=6)
        tube(mb, [(V((0, -1.1, H - .12)), .05), (V((0, -1.6, H - .12)), .04)], dk, n=6)   # nose gun
        # goblin pilot
        sph(mb, (0, -.2, H + .45), (.2, .16, .22), M('#5a4a2a', 0, .8), u=8, v=5); sph(mb, (0, -.24, H + .78), (.15, .15, .14), skin, u=10, v=6)
        for sg in (-1, 1):
            vs, fs = g_slab([(0, -.04), (.06, -.03), (.26, .07), (.03, .04)], .016, .8); mb.add(vs, fs, skin, 'Body', T((sg * .13, -.22, H + .78), Ry(rad(-90 + sg * 72))))
            sph(mb, (sg * .06, -.375, H + .8), .035, gw, u=6, v=4); tube(mb, [(V((sg * .22, -.2, H + .5)), .05), (V((sg * .2, -.55, H + .35)), .04)], skin, n=5)
        lathe(mb, (0, -.24, H + .84), [(.16, 0), (.15, .06), (.08, .1), (0, .11)], M('#5a4030', 0, .8), n=8)
        box(mb, (0, -.6, H + .32), (.3, .06, .2), dk, bev=.02)
        mb.bone = 'rotor'
        lathe(mb, (0, .1, H + 1.12), [(0, 0), (.1, 0), (.1, .1), (0, .14)], mt, n=8)
        for an in (0, 180): blade(mb, [(.05, .09), (2.5, .11), (2.6, 0), (2.5, -.11), (.05, -.09)], .02, dk, z0=0, loc=(0, .1, H + 1.2), rot=Rz(rad(an)) @ Ry(rad(90)))
        mb.bone = 'rotor.T'
        for an in (0, 90): blade(mb, [(-.5, .05), (.5, .05), (.5, -.05), (-.5, -.05)], .015, dk, z0=0, loc=(.16, 2.6, H + .35), rot=Rx(rad(an)))
        fly_clips(rig, H, fireAt=.2, bob=.14, kick=.05, ground=.75, tilt=10)
        return fin(rig, mb, 'aircraft', H + 1.4, 1.6, 'Body', (0, -1.65, H - .12), 'Body', (0, -.45, H + .8), 0.2, hover=H)
    rig.bone('rotor.L', (2.1, .3, H + .1), (2.1, .3, H + .5), 'Body'); rig.bone('rotor.R', (-2.1, .3, H + .1), (-2.1, .3, H + .5), 'Body')
    rig.bone('turret', (0, -2.2, H - .55), (0, -2.2, H - .2), 'Body'); rig.build()
    tube(mb, [(V((0, -3.3, H - .1)), (.2, .18)), (V((0, -2.6, H)), (.55, .5)), (V((0, -1.2, H + .1)), (.8, .75)), (V((0, .8, H + .1)), (.8, .7)), (V((0, 2.2, H + .2)), (.4, .4)), (V((0, 3.8, H + .4)), (.14, .16))], c1, n=12, pw=2.6)
    tube(mb, [(V((0, -2.75, H + .25)), (.3, .16)), (V((0, -2.0, H + .5)), (.48, .32)), (V((0, -1.1, H + .55)), (.46, .28)), (V((0, -.5, H + .45)), (.3, .16))], glass, n=10)
    box(mb, (0, 0, H + .72), (.9, 1.6, .3), c1, bev=.1); 
    for sg in (-1, 1):
        vs, fs = g_slab([(0, .5), (1.9, .2), (1.9, -.5), (0, -.9)], .16, .8); mb.add(vs, fs, c1, 'Body', T((sg * .7, .3, H + .15), Rx(rad(90)) @ Ry(rad(0 if sg > 0 else 180)) ))
        lathe(mb, (sg * 2.1, .3, H - .2), [(.5, 0), (.62, .1), (.62, .5), (.52, .62), (.5, .0)], c2, n=12, cap=False); tube(mb, [(V((sg * 2.1, .3, H - .1)), .12), (V((sg * 2.1, .3, H + .45)), .08)], dk, n=6)
        for j in (0, 1):
            tube(mb, [(V((sg * (1.1 + j * .45), -.5, H - .2)), .12), (V((sg * (1.1 + j * .45), .5, H - .2)), .12)], dk, n=8)
            lathe(mb, (sg * (1.1 + j * .45), -.55, H - .2), [(0, .22), (.07, .1), (.09, 0), (0, 0)], M('#b8322a', .3, .5), rot=Rx(rad(90)), n=6)
        vs, fs = g_slab([(0, 0), (.3, 1.0), (.75, 1.0), (.9, 0)], .08, .8); mb.add(vs, fs, c1, 'Body', T((sg * .5, 3.75, H + .4), Rz(rad(-90)) @ Ry(rad(sg * 25))))
        tube(mb, [(V((sg * .6, -1.5, H - 1.0)), .05), (V((sg * .6, .9, H - 1.0)), .05)], dk, n=5)
        for y in (-1.0, .5): tube(mb, [(V((sg * .5, y, H - .5)), .04), (V((sg * .6, y, H - 1.0)), .04)], dk, n=4, rnd=False)
        box(mb, (sg * .82, -.3, H + .1), (.06, 1.0, .5), c2, bev=.02); sph(mb, (sg * 2.72, .3, H + .1), .06, gw, u=6, v=4)
        tube(mb, [(V((sg * .5, 1.2, H + .3)), .16), (V((sg * .55, 2.0, H + .32)), .12)], dk, n=8)
    box(mb, (0, 3.6, H + .5), (1.2, .5, .06), c1, bev=.02); sph(mb, (0, 3.9, H + .45), .07, GLOW('#ff3020', 6), u=6, v=4)
    mb.bone = 'turret'
    sph(mb, (0, -2.2, H - .58), (.26, .3, .2), dk, u=10, v=6)
    for sg in (-1, 1): tube(mb, [(V((sg * .07, -2.3, H - .66)), .04), (V((sg * .07, -3.2, H - .66)), .032)], mt, n=6, rnd=False)
    box(mb, (0, -3.22, H - .66), (.22, .1, .1), dk, bev=.02)
    for sd, sg in (('L', 1), ('R', -1)):
        mb.bone = 'rotor.' + sd
        for an in range(5): blade(mb, [(.08, .07), (.48, .12), (.5, 0), (.48, -.12), (.08, -.07)], .02, mt, z0=0, loc=(sg * 2.1, .3, H + .12), rot=Rz(rad(an * 72)) @ Ry(rad(90)) @ Rx(rad(20)))
        sph(mb, (sg * 2.1, .3, H + .15), (.1, .1, .08), dk, u=6, v=4)
    fly_clips(rig, H, fireAt=.2, bob=.12, kick=.03, ground=1.05, dur_attack=.3)
    return fin(rig, mb, 'aircraft', H + 1.0, 2.8, 'turret', (0, -3.3, H - .66), 'Body', (0, -2.4, H + .4), 0.2, hover=H)

def skimmer(u):
    a = u['art']; SK[0] = 1.0; H = 1.5; rig = Rig(u['key'])
    rig.bone('Root', (0, 0, 0), (0, 0, .4)); rig.bone('Body', (0, 0, H), (0, 0, H + .5), 'Root'); rig.bone('turret', (0, -1.0, H - .28), (0, -1.0, H + .1), 'Body'); rig.build()
    c1 = M(a['c1'], 0.5, 0.3); c2 = M(a['c2'], 0.5, 0.3); mt = METAL(a['metal'], .25); gw = GLOW(a['glow'], 6); glass = M('#1a3a4a', 0.3, 0.08, alpha=0.75)
    mb = MB('body'); mb.bone = 'Body'
    tube(mb, [(V((0, -3.6, H - .05)), (.05, .04)), (V((0, -2.6, H)), (.4, .16)), (V((0, -1.0, H + .08)), (.85, .32)), (V((0, .8, H + .1)), (.95, .34)), (V((0, 2.2, H + .12)), (.5, .2)), (V((0, 3.0, H + .2)), (.1, .06))], c1, n=12)
    tube(mb, [(V((0, -1.7, H + .26)), (.28, .1)), (V((0, -.9, H + .42)), (.42, .2)), (V((0, 0, H + .42)), (.4, .16)), (V((0, .6, H + .34)), (.2, .06))], glass, n=10)
    for sg in (-1, 1):
        vs, fs = g_slab([(0, 1.2), (.9, .4), (2.3, -1.6), (1.5, -.9), (.6, -1.3), (0, -1.0)], .14, .7); mb.add(vs, fs, c2, 'Body', T((sg * .6, .2, H + .08), Rx(rad(90)) @ Ry(rad(0 if sg > 0 else 180))))
        tube(mb, [(V((sg * 1.3, .2, H + .02)), (.22, .18)), (V((sg * 1.35, 1.3, H + .05)), (.26, .2)), (V((sg * 1.35, 2.0, H + .05)), (.16, .14))], c1, n=8); sph(mb, (sg * 1.35, 2.1, H + .05), (.13, .1, .11), gw, u=8, v=5)
        blade(mb, [(-1.4, 0), (-2.4, .7), (-2.8, .75), (-2.3, .0)], .05, c1, z0=0, loc=(sg * .45, 0, H + .2), rot=Ry(rad(sg * 28)))
        sph(mb, (sg * .5, -1.9, H + .0), (.08, .2, .05), gw, u=6, v=4)
    for y in (-.6, .6, 1.5): sph(mb, (0, y, H - .28), (.3, .34, .08), gw, u=8, v=4)
    mb.bone = 'turret'
    sph(mb, (0, -1.0, H - .32), (.24, .34, .18), c2, u=10, v=6)
    tube(mb, [(V((0, -1.2, H - .38)), .07), (V((0, -2.6, H - .38)), .045), (V((0, -3.9, H - .38)), .02)], mt, n=8, rnd=False)
    for i in range(4): ring(mb, (0, -1.7 - i * .45, H - .38), .09 - i * .012, .02, gw, rot=Rx(rad(90)), n=8)
    fly_clips(rig, H, fireAt=.2, bob=.07, kick=.06, ground=.4, spin=120, dur_attack=.8, tilt=5)
    return fin(rig, mb, 'aircraft', H + .6, 2.4, 'turret', (0, -3.95, H - .38), 'Body', (0, -1.6, H + .45), 0.2, hover=H)

def saucer(u):
    a = u['art']; SK[0] = 1.0; H = 6.0; rig = Rig(u['key'])
    rig.bone('Root', (0, 0, 0), (0, 0, .4)); rig.bone('Body', (0, 0, H), (0, 0, H + .5), 'Root'); rig.bone('rotor', (0, 0, H - .1), (0, 0, H + .3), 'Body'); rig.build()
    c1 = M(a['c1'], 0.85, 0.25); c2 = M(a['c2'], 0.6, 0.35); gw = GLOW(a['glow'], 6); glass = M('#2a5a60', 0.2, 0.08, emit=a['glow'], estr=0.6, alpha=0.6)
    mb = MB('body'); mb.bone = 'Body'
    lathe(mb, (0, 0, H), [(0, -.75), (.9, -.7), (1.6, -.45), (2.9, -.12), (3.3, 0), (2.8, .2), (1.5, .5), (1.2, .62), (0, .66)], c1, n=20)
    lathe(mb, (0, 0, H + .58), [(1.15, 0), (1.1, .35), (.8, .7), (.35, .88), (0, .92)], glass, n=14)
    sph(mb, (0, -.2, H + .85), (.28, .3, .36), M('#a8b8c0', 0, .5), u=8, v=6); 
    for sg in (-1, 1): sph(mb, (sg * .12, -.45, H + .92), (.1, .05, .07), M('#050508', .1, .1), u=6, v=4, rot=Ry(rad(sg * 25)))
    lathe(mb, (0, 0, H - 1.0), [(0, 0), (.25, 0), (.55, .3), (.9, .32)], c2, n=12); sph(mb, (0, 0, H - 1.0), (.3, .3, .2), gw, u=10, v=5)
    for i in range(3):
        an = i * 2.094 + .5; tube(mb, [(V((1.7 * cos(an), 1.7 * sin(an), H - .45)), .16), (V((2.1 * cos(an), 2.1 * sin(an), H - .95)), .1)], c2, n=6); sph(mb, (2.15 * cos(an), 2.15 * sin(an), H - 1.0), .16, gw, u=6, v=4)
    for i in range(4):
        an = i * pi / 2 + .78; box(mb, (1.9 * cos(an), 1.9 * sin(an), H + .36), (.5, .3, .1), c2, rot=Rz(an), bev=.04)
    mb.bone = 'rotor'
    ring(mb, (0, 0, H - .02), 3.05, .2, c2, n=20, rz=.1)
    for i in range(10):
        an = i * pi / 5; sph(mb, (3.25 * cos(an), 3.25 * sin(an), H - .02), (.16, .16, .1), gw, u=6, v=4)
    fly_clips(rig, H, fireAt=.3, bob=.2, kick=0.0, ground=.9, spin=200, dur_attack=.6, tilt=6)
    return fin(rig, mb, 'aircraft', H + 1.5, 3.3, 'Body', (0, 0, H - 1.1), 'Body', (0, -.5, H + .95), 0.3, hover=H)

def drone(u):
    a = u['art']; SK[0] = 1.0; H = 2.0; rig = Rig(u['key'])
    rig.bone('Root', (0, 0, 0), (0, 0, .2)); rig.bone('Body', (0, 0, H), (0, 0, H + .2), 'Root'); rig.bone('rotor', (0, 0, H), (0, 0, H + .15), 'Body'); rig.build()
    c1 = M(a['c1'], 0.8, 0.3); gw = GLOW(a['glow'], 6); dk = M('#14181e', 0.6, 0.35); mb = MB('body'); mb.bone = 'Body'
    sph(mb, (0, 0, H), (.3, .36, .26), c1, u=14, v=8); sph(mb, (0, -.3, H + .02), (.14, .1, .14), dk, u=10, v=6); sph(mb, (0, -.37, H + .02), (.085, .05, .085), gw, u=8, v=5)
    for sg in (-1, 1):
        blade(mb, [(-.1, .0), (-.5, .32), (-.72, .3), (-.42, -.04)], .03, c1, z0=0, loc=(sg * .2, 0, H + .1), rot=Ry(rad(sg * 55)))
        tube(mb, [(V((sg * .2, -.15, H - .2)), .035), (V((sg * .2, -.62, H - .24)), .022)], dk, n=6, rnd=False); sph(mb, (sg * .2, -.63, H - .24), .028, gw, u=6, v=4)
        sph(mb, (sg * .29, .05, H), (.03, .12, .06), gw, u=6, v=4)
    blade(mb, [(-.15, .2), (-.5, .5), (-.6, .46), (-.3, .18)], .03, c1, z0=0, loc=(0, 0, H))
    tube(mb, [(V((0, .0, H - .24)), .06), (V((0, .0, H - .5)), .015)], dk, n=6)
    mb.bone = 'rotor'; ring(mb, (0, 0, H - .05), .46, .028, dk, n=14)
    for i in range(3): sph(mb, (.46 * cos(i * 2.094), .46 * sin(i * 2.094), H - .05), .05, gw, u=6, v=4)
    fly_clips(rig, H, fireAt=.2, bob=.08, kick=.04, ground=.3, spin=400, dur_attack=.4, tilt=12)
    return fin(rig, mb, 'aircraft', H + .5, .5, 'Body', (0, -.66, H - .24), 'Body', (0, -.4, H + .02), 0.2, hover=H)

# ======================= slimes =======================
def blob(u):
    a = u['art']; sub = a.get('sub', 'small'); jelly = a['kind'] == 'jelly'
    size = dict(small=.55, spitter=1.0, bulwark=1.5, nucleus=1.6, colossus=3.6).get(sub, 1.0); SK[0] = size
    H = (1.7 / size) if jelly else 0.0
    if jelly: SK[0] = 0.9; H = 1.9
    rig = Rig(u['key']); rig.bone('Root', (0, 0, 0), (0, 0, .2)); rig.bone('Body', (0, 0, H), (0, 0, H + .5), 'Root'); rig.bone('Top', (0, 0, H + .55), (0, 0, H + 1.0), 'Body')
    arms = sub in ('bulwark', 'colossus', 'nucleus')
    if arms:
        for sd, sg in (('L', 1), ('R', -1)): rig.bone('Arm.' + sd, (sg * .5, -.05, .62), (sg * .9, -.3, .4), 'Body'); rig.bone('Fore.' + sd, (sg * .9, -.3, .4), (sg * 1.05, -.6, .15), 'Arm.' + sd)
    if jelly:
        tp = [(0, 0, H + .1), (0, .05, H - .45), (0, .12, H - .95), (0, .2, H - 1.45)]
        for i in range(3): rig.bone('Tail%d' % (i + 1), tp[i], tp[i + 1], 'Body' if i == 0 else 'Tail%d' % i)
    rig.build()
    c = a['c1']; g = a['glow']; sl = M(c, 0, 0.12, emit=c, estr=0.35, alpha=0.8); core = GLOW(g, 5); dk = M('#0a0a0c', 0, 0.2); wh = M('#f0f0e8', 0, 0.3, emit='#ffffff', estr=.4)
    deep = M(shade(c, -0.45), 0, 0.2, emit=c, estr=.2); mb = MB('body')
    def bw(z): k = clamp((z - .35) / .45); return {'Body': 1 - k, 'Top': k}
    wf = lambda cc: bw(cc.z - H)
    def eyeball(x, y, z, r):
        sph(mb, (x, y, z), r, wh, wf, u=8, v=6); sph(mb, (x, y - r * .75, z), r * .5, dk, wf, u=6, v=4)
    if jelly:
        lathe(mb, (0, 0, H), [(.0, .0), (.5, .02), (.62, .12), (.6, .32), (.45, .55), (.22, .68), (0, .72)], M(c, 0, 0.1, emit=c, estr=.6, alpha=.6), wf, n=14)
        ring(mb, (0, 0, H + .08), .6, .06, M(g, 0, .2, emit=g, estr=2, alpha=.8), 'Body', n=14)
        sph(mb, (0, 0, H + .36), (.26, .26, .2), core, 'Top', u=10, v=6)
        for i in range(4): sph(mb, (.2 * cos(i * 1.57), .2 * sin(i * 1.57), H + .26), (.1, .1, .08), GLOW('#ffffff', 3), 'Body', u=6, v=4)
        for i in range(7):
            an = i / 7 * 2 * pi; r0 = .42 if i % 2 else .3; L = 1.5 if i % 2 == 0 else 1.1
            pts = []
            for j in range(6):
                k = j / 5; z = H + .08 - L * k; wn = 'Body' if j == 0 else 'Tail%d' % min(3, 1 + int(k * 2.99))
                pts.append((V((r0 * cos(an) * (1 - .3 * k) + .04 * sin(k * 9 + i), r0 * sin(an) * (1 - .3 * k) + .12 * k + .04 * cos(k * 8 + i), z)), .035 * (1 - k * .75), wn))
            tube(mb, pts, M(g, 0, .2, emit=g, estr=1.5, alpha=.85), n=5)
        def P(dz=0, pitch=0, sq=0.0, tl=(0, 0, 0), roll=0):
            D = E(pitch, 0, roll); p = {'Body': D, '@pos': {'Body': rig.h['Body'] + V((0, 0, dz))}, '@scl': {'Body': (1 + sq, 1 - sq * 1.2, 1 + sq)}}
            Dt = D
            for i in range(3): Dt = Dt @ Rx(rad(tl[i])); p['Tail%d' % (i + 1)] = Dt
            return p
        clip(rig, 'idle', 2.0, lambda t, ts: P(.1 * wob(t), 0, .10 * wob(t, 2), (5 * wob(t, 2), 8 * wob(t - .15, 2), 10 * wob(t - .3, 2))))
        clip(rig, 'walk', 1.0, lambda t, ts: P(.08 * wob(t), 18, .16 * wob(t, 2), (-14 + 8 * wob(t, 2), -8 + 10 * wob(t - .15, 2), 12 * wob(t - .3, 2))))
        clip(rig, 'run', 0.7, lambda t, ts: P(.08 * wob(t), 28, .18 * wob(t, 2), (-20 + 8 * wob(t, 2), -10 + 10 * wob(t - .15, 2), 12 * wob(t - .3, 2))))
        clip(rig, 'aim', 1.6, lambda t, ts: P(.06 * wob(t), -6, .06 * wob(t, 2), (10, 8 * wob(t), 8 * wob(t - .2))))
        clip(rig, 'attack', 0.8, lambda t, ts: P(.1 * rec(t, .4, 5), -6 - 16 * rec(t, .4, 5), .25 * rec(t, .4, 6) - .12 * ss(t / .4) * (t < .4), (10 + 50 * rec(t, .4, 5), 40 * rec(t, .4, 5), 20 * rec(t, .4, 5))))
        clip(rig, 'hit', 0.3, lambda t, ts: P(-.1 * sin(pi * t), 10 * sin(pi * t), -.15 * sin(pi * t)))
        clip(rig, 'death', 1.3, lambda t, ts: P(-(H - .12) * ss(t / .85), 20 * ss(t / .5), .9 * ss(max(0, t - .5) / .5) - .1 * sin(pi * min(1, t / .5)), (30 * ss(t), 40 * ss(t), 40 * ss(t)), roll=14 * ss(t)))
        return fin(rig, mb, 'slime', H + .75, .6, 'Body', (0, -.3, H), 'Top', (0, -.4, H + .3), 0.4, hover=H)
    prof = [(0, .62, .58), (.05, .68, .64), (.12, .70, .66), (.22, .68, .65), (.34, .63, .61), (.46, .57, .55), (.58, .5, .48), (.70, .42, .41), (.80, .34, .34), (.89, .25, .25), (.95, .16, .16), (1.0, .05, .05)]
    wide = dict(bulwark=1.25, colossus=1.2, nucleus=1.05, spitter=.85).get(sub, 1.0); tall = dict(spitter=1.25, nucleus=1.1, bulwark=.9).get(sub, 1.0)
    path = [(V((.02 * sin(z * 9), -.03 * z + .02 * cos(z * 7), z * tall)), (rx * wide * (1 + .05 * sin(z * 13)), ry * wide), bw(z)) for (z, rx, ry) in prof]
    tube(mb, path, sl, n=20, rnd=False)
    sph(mb, (0, 0, .03), (.82 * wide, .8 * wide, .05), deep, 'Body', u=20, v=4)
    for i in range(5):
        an = i * 1.3 + .4; sph(mb, (.6 * wide * cos(an), .6 * wide * sin(an), .14), (.2, .2, .14), sl, 'Body', u=12, v=8)
    for (x, y, z, r) in ((.3, -.3, .5, .1), (-.35, .2, .6, .08), (.1, .35, .75, .07), (-.2, -.35, .3, .06)): sph(mb, (x * wide, y * wide, z * tall), r, M(shade(c, .35), 0, .1, emit=c, estr=.5, alpha=.7), wf, u=10, v=6)
    T_ = tall; fy = -.42 * wide
    if sub == 'small':
        sph(mb, (0, .02, .42), (.2, .2, .18), core, wf, u=14, v=10); eyeball(-.17, fy * .92, .6, .1); eyeball(.17, fy * .92, .6, .1)
        sph(mb, (0, fy - .02, .38), (.14, .05, .05), dk, wf, u=6, v=4)
    elif sub == 'spitter':
        sph(mb, (0, .02, .5), (.2, .2, .26), core, wf, u=14, v=10); eyeball(-.2, fy * .8, .8, .09); eyeball(.2, fy * .8, .8, .09)
        tube(mb, [(V((0, -.1, 1.0)), .2, 'Top'), (V((0, -.3, 1.22)), .17, 'Top'), (V((0, -.5, 1.3)), .2, 'Top')], sl, n=10, rnd=False)
        ring(mb, (0, -.52, 1.3), .17, .05, M(shade(c, -.3), 0, .2, emit=g, estr=1), 'Top', rot=Rx(rad(80)), n=10); sph(mb, (0, -.5, 1.3), (.13, .06, .13), core, 'Top', u=8, v=4)
        for sg in (-1, 1): sph(mb, (sg * .32, .1, .5), (.14, .16, .2), M(g, 0, .2, emit=g, estr=1.2, alpha=.8), wf, u=8, v=5)
    else:
        big = sub == 'colossus'
        for (x, z, r) in ((-.2, .68, .09), (.2, .68, .09)) + (((0, .86, .07), (-.36, .5, .06), (.38, .46, .07)) if big else ()): eyeball(x * wide, fy * (1.05 - z * .45), z * T_, r)
        sph(mb, (0, fy * .9, .36), (.2 * wide, .06, .07), dk, wf, u=8, v=4)
        if sub == 'nucleus':
            for (x, y, z, r) in ((0, 0, .62, .24), (-.14, .05, .76, .15), (.15, .02, .74, .16), (0, -.1, .8, .13), (0, .12, .5, .16)): sph(mb, (x, y, z * T_), r, GLOW(g, 4), wf, u=8, v=6)
            for i in range(5): an = i * 1.257; sph(mb, (.5 * cos(an), .5 * sin(an), 1.3), .07, core, 'Top', u=6, v=4)
            ring(mb, (0, 0, 1.3), .5, .015, core, 'Top', n=14)
        else:
            sph(mb, (0, .03, .45), (.26, .26, .22), core, wf, u=14, v=10)
            rust = M('#6a5a48', 0.7, 0.6); bone = M('#e0d4b8', 0, .5)
            for (x, y, z, s, rz) in ((.3, -.38, .62, .18, 20), (-.42, -.2, .4, .22, -30), (.1, .42, .7, .16, 50), (-.2, -.46, .2, .14, 10)) + (((.5, .1, .8, .2, 70), (-.1, -.3, .95, .14, 0)) if big else ()):
                box(mb, (x * wide, y * wide, z * T_), (s, s * .5, s * 1.1), rust, wf, rot=Rz(rad(rz)) @ Rx(rad(rz)), bev=.02)
            sph(mb, (.34 * wide, .3 * wide, .5), (.09, .1, .1), bone, wf, u=8, v=5); sph(mb, (-.3 * wide, .38 * wide, .7), (.07, .08, .08), bone, wf, u=8, v=5)
        for sd, sg in (('L', 1), ('R', -1)):
            an = 'Arm.' + sd; fn = 'Fore.' + sd
            tube(mb, [(V((sg * .45, -.02, .66)), .2, {'Body': .6, an: .4}), (V((sg * .7, -.18, .52)), .17, an), (V((sg * .9, -.3, .4)), .15, {an: .5, fn: .5}), (V((sg * 1.0, -.48, .24)), .16, fn), (V((sg * 1.05, -.6, .15)), .2, fn)], sl, n=8)
            if sub != 'nucleus': sph(mb, (sg * 1.05, -.62, .15), (.1, .1, .1), M('#6a5a48', 0.7, 0.6) if big else core, fn, u=6, v=4)
            else: sph(mb, (sg * 1.05, -.62, .15), .08, core, fn, u=6, v=4)
    ranged = u['key'] in ('slime_spitter', 'slime_nucleusmind')
    def P(sq=0.0, pitch=0, tp=0, roll=0, arm=(0, 0), dy=0.0):
        """sq>0: squash (wider, shorter)"""
        D = E(pitch, 0, roll); p = {'Body': D, 'Top': D @ E(tp, 0, 0), '@scl': {'Body': (1 + sq, 1 - sq * .9, 1 + sq)}, '@pos': {'Body': rig.h['Body'] + V((0, dy, 0))}}
        if arms:
            for sd, sg, av in (('L', 1, arm[0]), ('R', -1, arm[1])):
                p['Arm.' + sd] = D @ Rz(rad(-sg * av * .5)) @ Rx(rad(-av)); p['Fore.' + sd] = p['Arm.' + sd] @ Rx(rad(-av * .5))
        return p
    clip(rig, 'idle', 2.4, lambda t, ts: P(.045 * wob(t), 2 * wob(t, 2), 4 * wob(t + .2), 1.5 * wob(t), (6 * wob(t), 6 * wob(t + .5))))
    clip(rig, 'walk', 0.9, lambda t, ts: P(.13 * wob(t), 7 - 9 * wob(t + .2), 8 * wob(t + .3), 0, (20 * wob(t), -20 * wob(t)), dy=-.05 * wob(t + .25)))
    clip(rig, 'run', 0.6, lambda t, ts: P(.17 * wob(t), 10 - 12 * wob(t + .2), 10 * wob(t + .3), 0, (26 * wob(t), -26 * wob(t)), dy=-.07 * wob(t + .25)))
    clip(rig, 'aim', 1.6, lambda t, ts: P(-.05 + .03 * wob(t), -4, -6 + 3 * wob(t), 0, (14, 14)))
    fa = 0.45 if ranged else 0.5
    def attack(t, ts):
        w = ss(t / fa) if t < fa else 0.0; r = rec(t, fa, 5)
        if ranged: return P(-.12 * w + .16 * r, -12 * w + 20 * r, -22 * w + 34 * r, 0, (10 + 20 * w, 10 + 20 * w))
        return P(-.2 * w + .2 * r, -16 * w + 30 * r, -14 * w + 22 * r, 0, (14 + 70 * w - 60 * r, 14 + 70 * w - 60 * r), dy=.1 * w - .3 * r)
    clip(rig, 'attack', 0.8, attack)
    clip(rig, 'hit', 0.3, lambda t, ts: P(.14 * sin(pi * t) * cos(t * 12), -8 * sin(pi * t), -10 * sin(pi * t)))
    clip(rig, 'death', 1.2, lambda t, ts: P(-.18 * sin(pi * min(1, t / .3)) + 1.1 * ss(max(0, t - .25) / .75), 0, 30 * ss(t), 6 * ss(t), (-30 * ss(t), -30 * ss(t))))
    clip(rig, 'death2', 1.0, lambda t, ts: P(-.3 * sin(pi * min(1, t / .25)) + 1.25 * ss(max(0, t - .2) / .6), 12 * ss(t), -20 * ss(t), -10 * ss(t), (-40 * ss(t), -20 * ss(t))))
    mz = (0, -.56, 1.3) if sub == 'spitter' else (0, fy - .1, .6 * T_)
    return fin(rig, mb, 'slime', 1.0 * T_ + (.35 if sub in ('spitter', 'nucleus') else 0), .7 * wide, 'Top', mz, 'Top', (0, fy, .7 * T_), fa)

# ======================= spirits =======================
def wisp(u):
    a = u['art']; SK[0] = 0.8; H = 1.6; rig = Rig(u['key']); rig.bone('Root', (0, 0, 0), (0, 0, .2)); rig.bone('Body', (0, 0, H), (0, 0, H + .3), 'Root')
    tp = [(0, .1, H - .05), (0, .3, H - .45), (0, .6, H - .85), (0, .95, H - 1.15)]
    for i in range(3): rig.bone('Tail%d' % (i + 1), tp[i], tp[i + 1], 'Body' if i == 0 else 'Tail%d' % i)
    rig.build(); c = a['c1']; g = a['glow']; gh = M(c, 0, .3, emit=g, estr=2.0, alpha=.7); core = GLOW(g, 7); dk = M('#020408', 0, .3); mb = MB('body')
    sph(mb, (0, 0, H), (.32, .34, .36), gh, 'Body', u=14, v=8); sph(mb, (0, .02, H), .2, core, 'Body', u=10, v=6)
    for sg in (-1, 1): sph(mb, (sg * .12, -.29, H + .06), (.06, .04, .09), dk, 'Body', u=6, v=4, rot=Ry(rad(sg * 20)))
    sph(mb, (0, -.3, H - .12), (.07, .04, .09), dk, 'Body', u=6, v=4)
    P_ = [V((0, .05, H - .1))] + [V(p) for p in tp[1:]]
    tube(mb, [(P_[0], .28, 'Body'), ((P_[0] + P_[1]) / 2, .22, {'Body': .5, 'Tail1': .5}), (P_[1], .16, {'Tail1': .5, 'Tail2': .5}), ((P_[1] + P_[2]) / 2, .11, 'Tail2'), (P_[2], .07, {'Tail2': .5, 'Tail3': .5}), (P_[3], .012, 'Tail3')], gh, n=10)
    for i in range(3): an = i * 2.094; sph(mb, (.5 * cos(an), .5 * sin(an), H + .1 * sin(i * 2)), .06, core, 'Body', u=6, v=4)
    for sg in (-1, 1): tube(mb, [(V((sg * .28, -.05, H - .05)), .07), (V((sg * .42, -.2, H - .2)), .04), (V((sg * .46, -.36, H - .16)), .012)], gh, n=6, w='Body')
    def P(dz=0, pitch=0, yaw=0, tl=(0, 0, 0), s=1.0, lift=0):
        D = E(pitch, yaw, 0); p = {'Body': D, '@pos': {'Body': rig.h['Body'] + V((0, 0, dz))}}
        Dt = D @ Rx(rad(lift))
        for i in range(3): Dt = Dt @ Rz(rad(tl[i])); p['Tail%d' % (i + 1)] = Dt
        if s != 1.0: p['@scl'] = {'Body': (s, s, s)}
        return p
    tl = lambda t, k=1.0: (12 * k * wob(t), 18 * k * wob(t - .15), 24 * k * wob(t - .3))
    clip(rig, 'idle', 2.0, lambda t, ts: P(.1 * wob(t), 0, 20 * wob(t), tl(t)))
    clip(rig, 'walk', 1.0, lambda t, ts: P(.08 * wob(t), 12, 0, tl(t, 1.2), lift=20))
    clip(rig, 'run', 0.7, lambda t, ts: P(.08 * wob(t), 20, 0, tl(t, 1.3), lift=30))
    clip(rig, 'aim', 1.6, lambda t, ts: P(.05 * wob(t), 0, 0, tl(t, .6)))
    clip(rig, 'attack', 0.8, lambda t, ts: P(.05 * rec(t, .4), -14 * ss(t / .4) * (t < .4) + 22 * rec(t, .4, 6), 0, tl(t, .6), s=1 + .25 * rec(t, .4, 6) - .1 * ss(t / .4) * (t < .4)))
    clip(rig, 'hit', 0.3, lambda t, ts: P(0, -12 * sin(pi * t), 20 * sin(pi * t), tl(t, .5), s=1 - .15 * sin(pi * t)))
    clip(rig, 'death', 1.2, lambda t, ts: P(.5 * ss(t) - .2 * sin(pi * t), 0, 360 * ss(t), tl(t, 2), s=1 + .3 * sin(pi * min(1, t / .3)) * (t < .3) - .95 * ss(max(0, t - .3) / .7)))
    return fin(rig, mb, 'spirit', H + .4, .4, 'Body', (0, -.36, H), 'Body', (0, -.3, H + .06), 0.4, hover=H)

def ghost(u, finish_hum):
    a = dict(u['art']); sub = a['sub']; c = a['c1']; g = a['glow']; mtc = a.get('metal', '#8a9aa0')
    cfg = dict(knight=dict(scale=1.1, bulk=1.2, weapon='greatsword', zo=.3), banshee=dict(scale=1.0, bulk=.85, weapon='none', zo=1.0),
               lantern=dict(scale=1.1, bulk=1.0, weapon='lantern', zo=.3), reaper=dict(scale=1.45, bulk=1.05, weapon='scythe', zo=.35),
               titan=dict(scale=3.4, bulk=1.6, weapon='none', zo=.2))[sub]
    a.update(bulk=cfg['bulk'], weapon=cfg['weapon'], metal=mtc, c2=shade(c, -.3), skin=c, glow=g); SK[0] = cfg['scale']
    R, L, info = HM.weapon(None, a); info['_R'] = R; info['_L'] = L
    h = Hum(u['key'], a, zo=cfg['zo'], style=info['style'], tailn=3, cape=sub == 'reaper', ghost=True, tail_down=True)
    h.fore = V(info['fore']); h.stock = V(info['stock']); h.mouth = V((0, -.13, .4)); h.rig.build()
    mb = MB('body'); mb.xf = T(h.Z)
    gh = M(c, 0, .4, emit=g, estr=1.2, alpha=.72); ghd = M(shade(c, -.4), 0, .5, emit=g, estr=.5, alpha=.8); arm = M(mtc, .85, .35, emit=g, estr=.25); core = GLOW(g, 6)
    black = M('#0c0c14', 0, .85); w = h.shw; B = h.B
    cloth = black if sub == 'reaper' else (M(c, 0, .8, emit=g, estr=.3) if sub == 'lantern' else gh)
    # shroud / lower body following tail bones
    tp = [V(p) for p in h.tp]; P_ = [V((0, 0, 1.0))] + tp
    def ring_w(i): return [{'Hips': 1}, {'Hips': .6, 'Tail1': .4}, {'Tail1': .6, 'Tail2': .4}, {'Tail2': .6, 'Tail3': .4}, {'Tail3': 1}][i]
    rr = [(.165, .115), (.2, .15), (.19, .15), (.13, .11), (.02, .02)]
    path = []
    for i in range(5):
        path.append((P_[i], (rr[i][0] * h.wx, rr[i][1] * B ** .6), ring_w(i)))
        if i < 4: path.append(((P_[i] + P_[i + 1]) / 2 + V((0, 0, 0)), ((rr[i][0] + rr[i + 1][0]) / 2 * h.wx * 1.05, (rr[i][1] + rr[i + 1][1]) / 2 * B ** .6 * 1.05), ring_w(i)))
    tube(mb, path, cloth, n=12)
    for i in range(5):
        an = i * 1.3; b0 = P_[2] + V((.15 * cos(an) * h.wx, .1 * sin(an), 0))
        tube(mb, [(b0, .05, 'Tail2'), (b0 + V((.05 * cos(an), .12, -.3)), .03, 'Tail3'), (b0 + V((.08 * cos(an), .3, -.5)), .006, 'Tail3')], cloth, n=5)
    if sub in ('knight', 'titan'):
        HM.torso(h, mb, ghd, f=1.0, z0=.95); HM.torso(h, mb, arm, f=1.16, z0=1.14, z1=1.47, pw=2.8); HM.torso(h, mb, arm, f=1.1, z0=1.0, z1=1.12, pw=2.6)
        sph(mb, (0, -.14 * B ** .7, 1.32), (.07, .03, .09), core, 'Chest', u=8, v=5)
        HM.arms(h, mb, ghd, arm, arm, fat=1.05, pw=2.4)
        for sd, sg in (('L', 1), ('R', -1)):
            sph(mb, (sg * (w + .02), 0, 1.46), (.1 * B ** .5, .1, .08), arm, 'UpperArm.' + sd, u=10, v=6)
            blade(mb, [(-.06, 0), (0, .12), (.06, 0)], .02, arm, 'UpperArm.' + sd, z0=0, loc=(sg * (w + .04), 0, 1.52))
            for j in range(3): taper(mb, (sg * .1 * h.wx + (j - 1) * .0, -.1 + j * .1, .9), (.13, .04, .2), arm, 'Hips', tx=.7, bev=.012)
        a.update(head='skull', hat='none'); hs = HM.head(h, mb, a)
        lathe(mb, (0, .008, 0), [(.085, 1.60), (.112, 1.62), (.118, 1.70), (.112, 1.77), (.08, 1.82), (0, 1.84)], arm, 'Head', n=12, scl=(1, 1.1, 1))
        box(mb, (0, -.118, 1.69), (.13, .03, .035), core, 'Head', bev=.008)
        if sub == 'titan':
            for sg in (-1, 1): tube(mb, [(V((sg * .09, 0, 1.78)), .04), (V((sg * .2, -.02, 1.86)), .032), (V((sg * .24, -.08, 2.0)), .008)], arm, n=6, w='Head')
            for (x, y, z, bn) in ((0, -.02, 1.2, 'Spine'), (0, .0, 1.3, 'Chest')): sph(mb, (x, y, z), (.13, .1, .12), core, bn, u=8, v=5)
            for sd, sg in (('L', 1), ('R', -1)): sph(mb, (sg * w, 0, .86), .06, core, 'Hand.' + sd, u=8, v=5)
        else:
            blade(mb, [(.08, 0), (.04, .1), (-.1, .16), (-.16, .1), (-.1, 0)], .016, M(g, 0, .4, emit=g, estr=2, alpha=.8), 'Head', z0=0, loc=(0, 0, 1.83))
    else:
        HM.torso(h, mb, cloth, f=1.06 if sub != 'banshee' else .95, z0=.95)
        HM.arms(h, mb, cloth, cloth, gh if sub != 'reaper' else M('#d8d0c0', 0, .5, emit=g, estr=.3), fat=1.1 if sub != 'banshee' else .85, sleeve=.05 if sub != 'banshee' else .02)
        if sub == 'banshee':
            a.update(head='skull', hat='none'); hs = HM.head(h, mb, a)
            hair = M('#e8e8ff', 0, .5, emit=g, estr=1.0, alpha=.8)
            sph(mb, (0, .02, 1.72), (.1, .11, .1), hair, 'Head', u=10, v=6)
            for i in range(7):
                x = (i - 3) * .035; tube(mb, [(V((x, .08, 1.74)), .03, 'Head'), (V((x * 1.8, .26, 1.66 + .03 * sin(i))), .026, {'Head': .5, 'Chest': .5}), (V((x * 2.6, .5, 1.5 + .05 * cos(i * 2))), .018, 'Chest'), (V((x * 3.2, .74, 1.42)), .004, 'Chest')], hair, n=5)
            sph(mb, (0, -.085, 1.615), (.035, .03, .05), M('#020206', 0, .3), 'Head', u=6, v=4)
            for sg in (-1, 1): sph(mb, (sg * .06, -.1, 1.33), (.06, .05, .06), cloth, 'Chest', u=8, v=5)
        else:
            a.update(head='skull', hat='hood', cape='#101018' if sub == 'reaper' else c); hs = HM.head(h, mb, a)
            if sub == 'reaper':
                HM.cape(h, mb, black, z1=.25, wide=1.25)
                for sg in (-1, 1): sph(mb, (sg * (w + .01), 0, 1.47), (.09, .09, .07), M('#2a2a34', .7, .4), 'UpperArm.' + ('L' if sg > 0 else 'R'), u=8, v=5)
                ring(mb, (0, -.02, 1.44), .12, .012, M('#8a8a94', .9, .3), 'Chest', n=12, scl=(1.4, 1, 1))
            else:
                tube(mb, [(V((0, .01, 1.42)), (.2 * h.wx, .13)), (V((0, .005, 1.5)), (.09, .08))], ghd, n=12, w='Chest', rnd=False)
    info['durs'] = dict(walk=1.3, run=0.9) if sub != 'titan' else dict(walk=1.8, run=1.3, attack=1.2, death=1.8)
    d = finish_hum(h, a, mb, info, hs); d['kind'] = 'spirit'
    return d

# ======================= walkers (humanoid rig, mechanical bodies) =======================
def walker(u, finish_hum):
    a = dict(u['art']); st = a['sub'] == 'stompa'
    a.update(bulk=1.75 if st else 1.0, weapon='armgun', skin=a['metal']); SK[0] = 2.3 if st else 2.9
    R = MB('weapon', skinned=False); mt = METAL(a['metal'], .45); dk = M('#18181c', .6, .5); gw = GLOW(a['glow'], 6)
    c1 = M(a['c1'], .5, .4 if not st else .65); c2 = M(a['c2'], .5, .4)
    if st:
        tube(R, [(V((0, .12, FZ)), .09), (V((0, -.12, FZ)), .1)], c1, n=8, ref=(1, 0, 0), rnd=False)
        for i in range(5): an = i * 1.257; tube(R, [(V((.045 * cos(an), -.1, FZ + .045 * sin(an))), .02), (V((.045 * cos(an), -.55, FZ + .045 * sin(an))), .02)], dk, n=5, ref=(1, 0, 0), rnd=False)
        ring(R, (0, -.5, FZ), .06, .018, mt, rot=Rx(rad(90)), n=8); box(R, (0, 0, FZ + .12), (.1, .16, .1), c2, bev=.02)
        mz = (0, -.57, FZ)
    else:
        tube(R, [(V((0, .14, FZ)), (.05, .06)), (V((0, -.1, FZ)), (.07, .08)), (V((0, -.36, FZ)), (.04, .05)), (V((0, -.6, FZ)), (.02, .025))], c1, n=10, ref=(1, 0, 0))
        for i in range(3): ring(R, (0, -.2 - i * .12, FZ), .07 - i * .012, .012, gw, rot=Rx(rad(90)), n=8)
        sph(R, (0, -.62, FZ), .035, gw, u=8, v=5); mz = (0, -.64, FZ)
    info = dict(style='armgun', stock=(0, .24, .03), fore=(0, -.2, 0), muzzle=mz, left=False, _R=R, _L=None, durs=dict(walk=1.7, run=1.2, attack=.6 if st else .9, death=1.8, death2=1.6, idle=3.5))
    h = Hum(u['key'], a, style='armgun'); h.rig.build(); mb = MB('body'); w = h.shw; B = h.B; hw = h.hipw
    a['hand'] = 1.5
    if st:
        rust = M(shade(a['c1'], -.15), .6, .7)
        HM.torso(h, mb, c1, f=1.25, d=1.5, z0=.92, z1=1.5, pw=3.2); HM.torso(h, mb, dk, f=.9, z0=.84, z1=.95)
        HM.arms(h, mb, rust, c1, mt, fat=1.3, pw=3); HM.legs(h, mb, rust, c1, mt, fat=1.5, pw=3.2)
        sph(mb, (0, -.2, 1.16), (.12, .05, .1), gw, 'Spine', u=8, v=5); ring(mb, (0, -.21, 1.16), .12, .02, mt, 'Spine', rot=Rx(rad(90)), n=10)
        for i in range(4): box(mb, (0, -.215, 1.10 + i * .04), (.2, .02, .012), dk, 'Spine', bev=.004)
        for sg in (-1, 1):
            sd = 'L' if sg > 0 else 'R'
            tube(mb, [(V((sg * .14, .2, 1.3)), .04), (V((sg * .16, .25, 1.62)), .04), (V((sg * .16, .25, 1.78)), .05)], dk, n=6, w='Chest')
            sph(mb, (sg * (w + .03), 0, 1.47), (.12, .13, .1), c2, 'UpperArm.' + sd, u=10, v=6); box(mb, (sg * hw, -.08, .05), (.16, .3, .1), mt, 'Foot.' + sd, bev=.03)
            sph(mb, (sg * hw, -.08, .5), (.09, .06, .09), mt, 'LowerLeg.' + sd, u=8, v=5)
            for z in (1.0, 1.2, 1.4): sph(mb, (sg * .2 * h.wx, -.14, z), .016, mt, 'Chest' if z > 1.2 else 'Spine', u=5, v=3)
        # goblin head hatch
        lathe(mb, (0, 0, 1.5), [(.16, 0), (.17, .08), (.13, .16), (0, .19)], c2, 'Head', n=10)
        box(mb, (0, -.14, 1.57), (.2, .04, .05), dk, 'Head', bev=.01)
        for sg in (-1, 1): sph(mb, (sg * .05, -.16, 1.57), (.025, .012, .018), GLOW('#ff3a1a', 6), 'Head', u=6, v=4)
        for sg in (-1, 1): tube(mb, [(V((sg * .13, 0, 1.6)), .03), (V((sg * .22, -.02, 1.7)), .02), (V((sg * .24, -.05, 1.8)), .005)], M('#e0d4b8', 0, .5), n=5, w='Head')
        taper(mb, (0, -.15, 1.49), (.22, .06, .07), mt, 'Head', tx=.9, bev=.012)
        # left claw
        for dx in (-.03, .03): blade(mb, [(.02, .01), (.16, .03), (.22, 0), (.16, -.02)], .016, mt, 'Hand.L', z0=0, loc=V((w, 0, .9)) - h.wl + V((dx, 0, -.03)), rot=Ry(rad(dx * 600)))
        box(mb, (0, .2, 1.3), (.3, .14, .3), rust, 'Chest', bev=.03)
        hs = 1.0; top_extra = 0
    else:
        HM.torso(h, mb, c1, f=.9, d=1.0, z0=.88, z1=1.5, pw=2.2); HM.torso(h, mb, c2, f=1.0, z0=1.3, z1=1.45, pw=2.4)
        HM.arms(h, mb, c1, c1, c2, fat=.8); HM.legs(h, mb, c1, c1, c2, fat=.8)
        sph(mb, (0, -.115, 1.36), (.035, .02, .05), gw, 'Chest', u=8, v=5)
        for i in range(3): sph(mb, (0, -.09, 1.2 - i * .07), (.02, .012, .025), gw, 'Spine', u=6, v=4)
        for sg in (-1, 1):
            sd = 'L' if sg > 0 else 'R'
            sph(mb, (sg * (w + .02), 0, 1.47), (.085, .1, .1), c1, 'UpperArm.' + sd, u=10, v=6)
            blade(mb, [(-.02, 0), (.02, .1), (-.14, .34), (-.2, .30), (-.1, .0)], .03, c1, 'Chest', z0=0, loc=(sg * .1, .1, 1.42), rot=Ry(rad(sg * 30)))
            sph(mb, (sg * hw, -.05, .5), (.05, .04, .07), c2, 'LowerLeg.' + sd, u=8, v=5); sph(mb, (sg * hw, -.065, .74), (.02, .012, .03), gw, 'UpperLeg.' + sd, u=6, v=4)
            tube(mb, [(V((sg * hw, .01, .44)), .066), (V((sg * hw, .008, .3)), .05)], c2, n=8, w='LowerLeg.' + sd, rnd=False)
        tube(mb, [(V((0, -.03, 1.56)), (.07, .08)), (V((0, 0, 1.68)), (.085, .11)), (V((0, .08, 1.82)), (.06, .09)), (V((0, .2, 1.92)), (.02, .03))], c1, n=10, w='Head')
        sph(mb, (0, -.1, 1.67), (.03, .015, .045), gw, 'Head', u=8, v=5)
        blade(mb, [(.06, 0), (.0, .1), (-.2, .3), (-.3, .28), (-.2, .06)], .02, c2, 'Head', z0=0, loc=(0, 0, 1.76))
        for dx in (-.025, .025): blade(mb, [(.02, .012), (.3, .02), (.4, 0), (.3, -.015)], .012, c2, 'Hand.L', z0=0, loc=V((w, 0, .9)) - h.wl + V((dx, 0, -.03)))
        hs = 1.0
    tube(mb, [(V((0, 0, 1.46)), .05), (V((0, -.005, 1.58)), .05)], dk, n=8, w='Neck', rnd=False)
    d = finish_hum(h, a, mb, info, hs); d['kind'] = 'walker'; d['height'] = round((1.95 if not st else 1.85) * SK[0], 2)
    return d

# ======================= quadruped behemoth =======================
def quad(u):
    a = u['art']; SK[0] = 1.0; rig = Rig(u['key']); r = rig
    r.bone('Root', (0, 0, 0), (0, 0, .4)); r.bone('Body', (0, 1.3, 2.2), (0, 1.3, 2.8), 'Root'); r.bone('Chest', (0, -.5, 2.3), (0, -.5, 2.9), 'Body')
    r.bone('Neck', (0, -1.5, 2.45), (0, -2.2, 2.4), 'Chest'); r.bone('Head', (0, -2.2, 2.4), (0, -3.2, 2.2), 'Neck'); r.bone('Jaw', (0, -2.35, 2.1), (0, -3.1, 1.9), 'Head')
    tp = [(0, 2.2, 2.2), (0, 3.0, 1.9), (0, 3.7, 1.5), (0, 4.3, 1.3)]
    for i in range(3): r.bone('Tail%d' % (i + 1), tp[i], tp[i + 1], 'Body' if i == 0 else 'Tail%d' % i)
    LEG = {}
    for nm, par, x, y in (('Front', 'Chest', .8, -1.0), ('Hind', 'Body', .75, 1.5)):
        for sd, sg in (('L', 1), ('R', -1)):
            r.bone(nm + 'Upper.' + sd, (sg * x, y, 1.9), (sg * x, y, 1.05), par); r.bone(nm + 'Lower.' + sd, (sg * x, y, 1.05), (sg * x, y, .2), nm + 'Upper.' + sd)
            r.bone(nm + 'Foot.' + sd, (sg * x, y, .2), (sg * x, y - .35, .05), nm + 'Lower.' + sd); LEG[nm + sd] = (nm, sd, sg, par)
    r.build()
    hide = M(a['c1'], 0, .7); dark = M(a['c2'], .2, .6); mt = METAL(a['metal'], .5); gw = GLOW(a['glow'], 6); bone = M('#d8c8a8', 0, .5); mb = MB('body')
    tube(mb, [(V((0, 2.5, 2.1)), (.6, .6), 'Body'), (V((0, 1.6, 2.2)), (1.0, .95), 'Body'), (V((0, .5, 2.3)), (1.1, 1.0), {'Body': .5, 'Chest': .5}), (V((0, -.7, 2.4)), (1.2, 1.15), 'Chest'),
              (V((0, -1.5, 2.45)), (.85, .85), {'Chest': .5, 'Neck': .5}), (V((0, -2.1, 2.4)), (.6, .62), 'Neck')], hide, n=14)
    for i in range(6):
        y = -1.4 + i * .7; wn = 'Chest' if y < .2 else 'Body'; s = 1 - abs(i - 1.5) * .12
        taper(mb, (0, y, 3.35 - abs(i - 1.2) * .06), (1.3 * s, .75, .3), dark, wn, tx=.5, ty=.7, bev=.06, rot=Rx(rad(-8)))
        blade(mb, [(-.2, 0), (-.05, .6 * s), (.2, 0)], .12, bone, wn, z0=0, loc=(0, y, 3.45 - abs(i - 1.2) * .06))
        for sg in (-1, 1): sph(mb, (sg * 1.0 * s, y, 2.5), (.1, .3, .24), gw, wn, u=6, v=4)
    # head
    mb.bone = 'Head'
    tube(mb, [(V((0, -2.0, 2.4)), (.6, .55)), (V((0, -2.6, 2.4)), (.55, .5)), (V((0, -3.2, 2.3)), (.4, .32)), (V((0, -3.55, 2.25)), (.28, .2))], hide, n=12)
    box(mb, (0, -2.5, 2.85), (1.0, .6, .25), dark, bev=.08)
    for sg in (-1, 1):
        tube(mb, [(V((sg * .45, -2.3, 2.7)), .2), (V((sg * 1.0, -2.5, 2.95)), .16), (V((sg * 1.3, -3.0, 3.2)), .1), (V((sg * 1.2, -3.5, 3.5)), .02)], bone, n=8, ref=(0, 0, 1))
        sph(mb, (sg * .38, -2.95, 2.62), (.1, .12, .08), gw, u=8, v=5); tube(mb, [(V((sg * .2, -3.5, 2.4)), .07), (V((sg * .2, -3.7, 2.6)), .015)], bone, n=5)
        for k in range(3): tube(mb, [(V((sg * (.3 - k * .05), -2.9 - k * .2, 2.1)), .05), (V((sg * (.3 - k * .05), -2.9 - k * .2, 1.92)), .012)], bone, n=4)
    mb.bone = 'Jaw'
    tube(mb, [(V((0, -2.3, 2.05)), (.45, .2)), (V((0, -3.0, 2.0)), (.36, .16)), (V((0, -3.45, 2.02)), (.24, .1))], dark, n=10)
    sph(mb, (0, -2.9, 2.08), (.25, .4, .06), gw, u=8, v=4)
    for sg in (-1, 1):
        for k in range(3): tube(mb, [(V((sg * (.28 - k * .05), -2.95 - k * .18, 2.08)), .045), (V((sg * (.28 - k * .05), -2.95 - k * .18, 2.25)), .01)], bone, n=4)
    mb.bone = None
    P_ = [V((0, 2.3, 2.15))] + [V(p) for p in tp[1:]]
    tube(mb, [(P_[0], .5, 'Body'), ((P_[0] + P_[1]) / 2, .36, 'Tail1'), (P_[1], .26, {'Tail1': .5, 'Tail2': .5}), (P_[2], .18, {'Tail2': .5, 'Tail3': .5}), (P_[3], .14, 'Tail3')], hide, n=8)
    sph(mb, P_[3] + V((0, .2, 0)), (.34, .4, .3), dark, 'Tail3', u=8, v=6)
    for i in range(5): an = i * 1.257; tube(mb, [(P_[3] + V((.25 * cos(an), .2, .25 * sin(an))), .07), (P_[3] + V((.5 * cos(an), .3, .5 * sin(an))), .01)], bone, n=4, w='Tail3')
    for key, (nm, sd, sg, par) in LEG.items():
        x = sg * (.8 if nm == 'Front' else .75); y = -1.0 if nm == 'Front' else 1.5; U = nm + 'Upper.' + sd; Lw = nm + 'Lower.' + sd; F = nm + 'Foot.' + sd
        bk = .25 if nm == 'Hind' else -.1
        tube(mb, [(V((x * .9, y, 2.3)), .5, {par: .6, U: .4}), (V((x, y + bk * .3, 1.75)), .42, U), (V((x, y + bk, 1.15)), .3, U), (V((x, y + bk * .6, 1.02)), .27, {U: .5, Lw: .5})], hide, n=10)
        tube(mb, [(V((x, y + bk * .6, 1.06)), .27, {U: .5, Lw: .5}), (V((x, y, .7)), .23, Lw), (V((x, y, .3)), .2, Lw)], hide, n=10)
        tube(mb, [(V((x, y + .1, .16)), (.26, .17)), (V((x, y - .25, .14)), (.3, .15))], dark, n=8, w=F)
        for dx in (-.16, 0, .16): tube(mb, [(V((x + dx, y - .35, .12)), .07), (V((x + dx * 1.2, y - .62, .04)), .015)], bone, n=5, w=F)
        sph(mb, (x + sg * .1, y + bk, 1.1), (.2, .24, .26), dark, U, u=8, v=5); sph(mb, (x + sg * .25, y, 1.9), (.25, .4, .45), dark, U, u=8, v=6)
        blade(mb, [(-.15, 0), (0, .4), (.15, 0)], .1, bone, U, z0=0, loc=(x + sg * .3, y, 2.2), rot=Ry(rad(sg * 50)))
    h = rig.h
    def P(bz=0, bp=0, by=0.0, roll=0, cp=0, np_=0, hp=0, hy=0, jaw=0, feet=None, tl=(0, 0, 0), rel=0.0, tlift=0, bx=0.0):
        Db = E(bp, 0, roll); bpos = h['Body'] + V((bx, by, bz)); Dc = Db @ E(cp, 0, 0); Dn = Dc @ E(np_, hy * .5, 0); Dh = Dn @ E(hp, hy * .5, 0)
        p = {'Body': Db, 'Chest': Dc, 'Neck': Dn, 'Head': Dh, 'Jaw': Dh @ E(jaw, 0, 0), '@pos': {'Body': bpos}}
        cpos = bpos + Db @ (h['Chest'] - h['Body']); Dt = Db @ Rx(rad(tlift))
        for i in range(3): Dt = Dt @ Rz(rad(tl[i])); p['Tail%d' % (i + 1)] = Dt
        for key, (nm, sd, sg, par) in LEG.items():
            U = nm + 'Upper.' + sd; ppos = cpos if par == 'Chest' else bpos; Dp = Dc if par == 'Chest' else Db
            hj = ppos + Dp @ (h[U] - h[par]); f = (feet or {}).get(key, (0, 0, 0, 0))
            ank = h[nm + 'Foot.' + sd] + V(f[:3])
            if rel > 0: ank = ank.lerp(ppos + Dp @ (h[nm + 'Foot.' + sd] - h[par] + V((sg * .3, 0, .5))), rel)
            pole = Dp @ (V((sg * .2, 1, 0)) if nm == 'Front' else V((sg * .2, -1, .2)))
            j, e, perp = ik2(hj, ank, .85, .85, pole)
            fr = perp if nm == 'Hind' else -perp
            p[U] = limbD(j - hj, fr); p[nm + 'Lower.' + sd] = limbD(e - j, fr); p[nm + 'Foot.' + sd] = (Dp if rel > .5 else I3) @ E(f[3], 0, 0)
        return p
    def step(ph, L=.9, lift=.35, duty=.6):
        ph = ph % 1.0
        if ph < duty: q = ph / duty; return (0, -L / 2 + L * q, 0, 0)
        q = (ph - duty) / (1 - duty); return (0, L / 2 - L * ss(q), lift * sin(pi * q), 30 * sin(pi * q))
    def trot(t, L=.9, lift=.35):
        return {'FrontL': step(t, L, lift), 'HindR': step(t + .05, L, lift), 'FrontR': step(t + .5, L, lift), 'HindL': step(t + .55, L, lift)}
    tl = lambda t, k=1.0: (8 * k * wob(t), 12 * k * wob(t - .15), 16 * k * wob(t - .3))
    clip(rig, 'idle', 3.0, lambda t, ts: P(-.08 + .03 * wob(t, 2), .5 * wob(t, 2), 0, 0, 1 * wob(t, 2), 3 * wob(t), 4 * wob(t), 14 * wob(t), 4 + 3 * wob(t, 2), None, tl(t)))
    clip(rig, 'walk', 1.3, lambda t, ts: P(-.12 + .05 * wob(t, 2), 1.5 * wob(t, 2), 0, 2.5 * wob(t), 1.5 * wob(t + .2, 2), 4 * wob(t, 2), 3 * wob(t + .3, 2), 0, 3, trot(t), tl(t), bx=.04 * wob(t)))
    clip(rig, 'run', 0.9, lambda t, ts: P(-.14 + .1 * wob(t, 2), 3 * wob(t, 2), 0, 3 * wob(t), 3 * wob(t + .2, 2), 6 + 4 * wob(t, 2), 4 * wob(t + .3, 2), 0, 6, trot(t, 1.4, .5), tl(t, 1.3), tlift=10, bx=.04 * wob(t)))
    clip(rig, 'aim', 2.0, lambda t, ts: P(-.15 + .02 * wob(t), 2, 0, 0, 2, 8, 4 + 2 * wob(t), 0, 10 + 4 * wob(t), None, tl(t, .6)))
    def attack(t, ts):
        w = ss(t / .35) if t < .35 else max(0, 1 - (t - .35) * 4); f = ss((t - .3) / .15) if t > .3 else 0; f *= 1 - ss((t - .8) / .2)
        return P(-.15 + .1 * w - .2 * f, 2 - 6 * w + 8 * f, -.25 * w + .5 * f, 0, 2 - 6 * w + 6 * f, 8 - 22 * w + 16 * f, 4 - 14 * w + 6 * f, 0, 8 + 34 * f + 10 * w, None, tl(t, .5), tlift=-10 * f)
    clip(rig, 'attack', 1.0, attack)
    clip(rig, 'hit', 0.3, lambda t, ts: P(-.1 - .08 * sin(pi * t), -3 * sin(pi * t), .1 * sin(pi * t), 3 * sin(pi * t), 0, -8 * sin(pi * t), -6 * sin(pi * t), 10 * sin(pi * t), 20 * sin(pi * t)))
    def death(t, ts):
        a1 = ss(t / .45); a2 = ss((t - .35) / .5)
        return P(-.1 - .75 * a1 - .5 * a2, 3 * a1, 0, 78 * a2, 4 * a1, 14 * a1 - 10 * a2, 20 * a1, 30 * a2, 30 * a1, None, (20 * a2, 20 * a2, 20 * a2), rel=a2, tlift=14 * a1, bx=.5 * a2)
    clip(rig, 'death', 1.6, death)
    return fin(rig, mb, 'beast', 3.6, 2.4, 'Head', (0, -3.6, 2.15), 'Head', (0, -3.3, 2.7), 0.42)

def build(u, finish_hum):
    k = u['art']['kind']
    if k == 'tank': return tank(u)
    if k == 'gunship': return gunship(u)
    if k == 'skimmer': return skimmer(u)
    if k == 'saucer': return saucer(u)
    if k == 'drone': return drone(u)
    if k in ('blob', 'jelly'): return blob(u)
    if k == 'ghost': return wisp(u) if u['art']['sub'] == 'wisp' else ghost(u, finish_hum)
    if k == 'walker': return walker(u, finish_hum)
    if k == 'quad': return quad(u)
    raise NotImplementedError(k)
