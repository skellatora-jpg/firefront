# IRONVEIL v2: humanoid meshes: bodies, heads, hats, kit, weapons
from gen3d_core import *
FZ = -0.033
UA = 'UpperArm.'; LA = 'LowerArm.'; UL = 'UpperLeg.'; LL = 'LowerLeg.'; FT = 'Foot.'; HD = 'Hand.'

def torso(h, mb, mat, f=1.0, d=1.0, z0=0.84, z1=1.49, pw=2.0, n=12, cap=True, flare=0.0):
    R = [(0.84, .105, .085, 0, 'Hips'), (0.93, .165, .115, 0.005, 'Hips'), (1.02, .150, .105, 0, {'Hips': .5, 'Spine': .5}),
         (1.10, .135, .095, -0.005, 'Spine'), (1.20, .158, .108, -0.01, {'Spine': .5, 'Chest': .5}), (1.32, .19, .125, -0.015, 'Chest'),
         (1.42, .185, .11, -0.005, 'Chest'), (1.49, .075, .065, 0.0, 'Chest')]
    path = []; wx = h.wx; dd = h.B ** 0.7 * d
    def at(z):
        for i in range(len(R) - 1):
            if R[i][0] <= z <= R[i + 1][0]:
                k = (z - R[i][0]) / (R[i + 1][0] - R[i][0]); a = R[i]; b = R[i + 1]
                return (lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k), a[4] if k < 0.5 else b[4])
        return R[-1][1:]
    zs = sorted(set([z0, z1] + [r[0] for r in R if z0 < r[0] < z1]))
    for i, z in enumerate(zs):
        rx, ry, y, w = at(z); fl = flare * (1 - i / max(1, len(zs) - 1))
        path.append((V((0, y, z)), (rx * wx * f + fl, ry * dd * f + fl), w))
    tube(mb, path, mat, n=n, pw=pw, cap=cap, rnd=False)

def arms(h, mb, m_up, m_low, m_hand, fat=1.0, fatl=None, pw=2.0, sleeve=0.0):
    ra = h.B ** 0.8 * fat; rl = h.B ** 0.8 * (fatl or fat)
    for sd, sg in (('L', 1), ('R', -1)):
        x = sg * h.shw; ua = UA + sd; la = LA + sd
        tube(mb, [(V((x, 0, 1.45)), .06 * ra, ua), (V((x, 0, 1.38)), .062 * ra, ua), (V((x, 0, 1.28)), .055 * ra, ua), (V((x, 0, 1.19)), .047 * ra, ua),
                  (V((x, 0, 1.16)), .046 * ra, {ua: .5, la: .5})], m_up, n=8, pw=pw)
        tube(mb, [(V((x, 0, 1.165)), .046 * rl, {ua: .5, la: .5}), (V((x, 0, 1.12)), .049 * rl, la), (V((x, 0, 1.02)), (.042 + sleeve * .5) * rl, la),
                  (V((x, 0, 0.915)), (.032 + sleeve) * rl, la)], m_low, n=8, pw=pw)
        # hand: wrist ball + fist at grip
        hb = HD + sd; wr = h.wr if sg < 0 else h.wl; g = V((x, 0, 0.90)) - wr
        fc = g + (V((0, 0.012, -0.035)) if sg < 0 else V((0, 0, -0.03))); k = h.B ** 0.5 * h.a.get('hand', 1.0)
        sph(mb, (x, 0, 0.90), .03 * k, m_hand, la, u=8, v=5)
        tube(mb, [(V((x, 0, 0.90)), .026 * k, hb), (fc, .03 * k, hb)], m_hand, n=6)
        sph(mb, fc, (.034 * k, .044 * k, .047 * k), m_hand, hb, u=8, v=6)
        box(mb, fc + V((0, -0.034 * k, 0.004)), (.06 * k, .03 * k, .07 * k), m_hand, hb, bev=.012)
        sph(mb, fc + V((-sg * .03 * k, -.012, .03 * k)), (.014 * k, .03 * k, .016 * k), m_hand, hb, u=6, v=4)

def legs(h, mb, m_th, m_sh, m_boot, fat=1.0, digi=False, pw=2.0, boot=True, claws=None):
    r = h.B ** 0.8 * fat
    for sd, sg in (('L', 1), ('R', -1)):
        x = sg * h.hipw; ul = UL + sd; ll = LL + sd; ft = FT + sd
        if not digi:
            tube(mb, [(V((x * .9, 0, .96)), .092 * r, {'Hips': .6, ul: .4}), (V((x, -.005, .86)), .09 * r, ul), (V((x, -.005, .70)), .077 * r, ul),
                      (V((x, 0, .55)), .061 * r, ul), (V((x, -.005, .50)), .058 * r, {ul: .5, ll: .5})], m_th, n=10, pw=pw)
            tube(mb, [(V((x, -.005, .505)), .058 * r, {ul: .5, ll: .5}), (V((x, .012, .42)), .062 * r, ll), (V((x, .01, .28)), .051 * r, ll),
                      (V((x, 0, .14)), .04 * r, ll), (V((x, 0, .08)), .041 * r, {ll: .5, ft: .5})], m_sh, n=10, pw=pw)
            if boot:
                tube(mb, [(V((x, .055, .045)), (.046 * r, .04)), (V((x, -.02, .052)), (.052 * r, .05)), (V((x, -.10, .042)), (.05 * r, .038)),
                          (V((x, -.165, .03)), (.042 * r, .027))], m_boot, n=8, w=ft)
        else:
            tube(mb, [(V((x * .9, 0, .96)), .098 * r, {'Hips': .6, ul: .4}), (V((x, -.03, .82)), .094 * r, ul), (V((x, -.06, .64)), .072 * r, ul),
                      (V((x, -.055, .50)), .058 * r, {ul: .5, ll: .5})], m_th, n=10)
            tube(mb, [(V((x, -.055, .505)), .058 * r, {ul: .5, ll: .5}), (V((x, .05, .38)), .052 * r, ll), (V((x, .095, .27)), .04 * r, ll),
                      (V((x, .04, .14)), .034 * r, ll), (V((x, 0, .075)), .037 * r, {ll: .5, ft: .5})], m_sh, n=10)
            tube(mb, [(V((x, .03, .05)), (.04 * r, .036)), (V((x, -.08, .045)), (.052 * r, .034)), (V((x, -.17, .03)), (.05 * r, .024))], m_boot, n=8, w=ft)
            cm = claws or m_boot
            for dx in (-.03, 0, .03):
                tube(mb, [(V((x + dx * r, -.16, .028)), .013), (V((x + dx * 1.5 * r, -.215, .022)), .009), (V((x + dx * 1.7 * r, -.25, .006)), .003)], cm, n=5, w=ft)
            tube(mb, [(V((x, .06, .04)), .014), (V((x, .10, .025)), .004)], cm, n=5, w=ft)

def skw(h, k):
    def f(c):
        z = c.z - h.zo; t = clamp(0.5 + c.x / 0.16); lo = clamp((0.60 - z) / 0.22)
        return {'Hips': 1 - k, UL + 'L': k * t * (1 - lo), UL + 'R': k * (1 - t) * (1 - lo), LL + 'L': k * t * lo, LL + 'R': k * (1 - t) * lo}
    return f
def skirt(h, mb, mat, z0, z1, r0, r1, n=14, trim=None, front_open=False, depth=0.72):
    path = []; N = max(3, int((z0 - z1) / 0.13) + 1); wx = h.wx
    for i in range(N + 1):
        k = i / N; z = lerp(z0, z1, k); rr = lerp(r0, r1, k ** 0.8)
        path.append((V((0, 0.01, z)), (rr * wx, rr * depth * h.B ** 0.6), skw(h, min(0.9, k * 1.5 + 0.1))))
    tube(mb, list(reversed(path)), mat, n=n, cap=False, rnd=False)
    if trim:
        rr = r1 * 1.02
        tube(mb, [(V((0, .01, z1)), (rr * wx, rr * depth * h.B ** .6), skw(h, .9)), (V((0, .01, z1 + .04)), (rr * wx * .99, rr * .99 * depth * h.B ** .6), skw(h, .9))], trim, n=n, cap=False, rnd=False)

def cape(h, mb, mat, z1=0.52, wide=1.0):
    rows = 6; cols = 5; vs = []; ws = []; fs = []
    for i in range(rows):
        k = i / (rows - 1); z = lerp(1.455, z1, k); hw = lerp(0.165, 0.27, k) * h.wx * wide
        for j in range(cols):
            u = j / (cols - 1) * 2 - 1
            vs.append(V((u * hw, 0.125 * h.B ** .6 + 0.05 * k - 0.035 * abs(u) + 0.02 * sin(u * 5 + k * 4) * k, z)))
            c = clamp(k * 2.2); ws.append({'Chest': 1 - c, 'Cape': c})
    for i in range(rows - 1):
        for j in range(cols - 1):
            a = i * cols + j; fs.append((a, a + 1, a + cols + 1, a + cols))
    mb.add(vs, fs, mat, ws)
    for sg in (-1, 1): sph(mb, (sg * .13 * h.wx, .09, 1.46), (.03, .03, .025), METAL(h.a.get('metal', '#888888')), 'Chest', u=6, v=4)

def tail(h, mb, mat, r0=0.075, spikes=None, tip=None):
    tp = h.tp; r = h.B ** 0.6
    P = [V((0, 0.04, 0.97))] + [V(p) for p in tp]
    path = [(P[0], r0 * r, 'Hips'), (P[1], r0 * .95 * r, {'Hips': .5, 'Tail1': .5}), ((P[1] + P[2]) / 2, r0 * .78 * r, 'Tail1'), (P[2], r0 * .6 * r, {'Tail1': .5, 'Tail2': .5}),
            ((P[2] + P[3]) / 2, r0 * .45 * r, 'Tail2'), (P[3], r0 * .32 * r, {'Tail2': .5, 'Tail3': .5}), ((P[3] + P[4]) / 2, r0 * .2 * r, 'Tail3'), (P[4], r0 * .07 * r, 'Tail3')]
    tube(mb, path, mat, n=8)
    if spikes:
        for i, (a, b, wn) in enumerate(((P[1], P[2], 'Tail1'), (P[2], P[3], 'Tail2'))):
            for k in (0.25, 0.7):
                c = a.lerp(b, k); rr = r0 * (0.8 - 0.3 * i - 0.2 * k)
                blade(mb, [(-.03, 0), (0, .06 - .015 * i), (.03, 0)], .012, spikes, wn, z0=0, loc=c + V((0, 0, rr)))
    if tip == 'spade':
        blade(mb, [(-.02, 0), (.03, .045), (.10, 0), (.03, -.045)], .014, mat, 'Tail3', z0=0, loc=P[4], rot=Rx(rad(160)))

def wings(h, mb, bone_m, mem_m, size=1.0):
    for sd, sg in (('L', 1), ('R', -1)):
        wn = 'Wing.' + sd; o = V((sg * 0.07, 0.115, 1.40)); s = size
        out = [(0, 0), (.30, .34), (.72, .50), (.98, .30), (.86, .06), (.80, -.26), (.60, -.04), (.50, -.42), (.33, -.08), (.22, -.40), (.08, -.12)]
        vs, fs = g_slab([(sg * x * s, z * s) for x, z in out], 0.012, 0.9)
        mb.add(vs, fs, mem_m, wn, T(o + V((0, 0.012, 0))))
        for a, b in (((0, 0), (.30, .34)), ((.30, .34), (.72, .50)), ((.72, .50), (.98, .30)), ((.30, .34), (.80, -.26)), ((.30, .34), (.50, -.42)), ((.30, .34), (.22, -.40))):
            tube(mb, [(o + V((sg * a[0] * s, 0, a[1] * s)), .02 * s if a == (0, 0) else .012 * s), (o + V((sg * b[0] * s, 0, b[1] * s)), .007 * s)], bone_m, n=5, w=wn, ref=(0, 1, 0))
        tube(mb, [(o + V((sg * .72 * s, 0, .50 * s)), .008), (o + V((sg * .74 * s, -.02, .58 * s)), .002)], bone_m, n=4, w=wn, ref=(0, 1, 0))

def shield(h, mb, col, metal, kind='kite'):
    w = LA + 'L'; c = V((h.shw + 0.085, -0.02, 1.02)); m = M(col, 0.5, 0.45); r = Rz(rad(-90)) 
    out = [(-.19, .26), (0, .32), (.19, .26), (.21, 0), (.14, -.24), (0, -.38), (-.14, -.24), (-.21, 0)] if kind == 'kite' else [(.24 * cos(i * pi / 5), .24 * sin(i * pi / 5)) for i in range(10)]
    vs, fs = g_slab(out, 0.03, 0.86); mb.add(vs, fs, m, w, T(c, r))
    vs, fs = g_slab([(x * .55, z * .55) for x, z in out], 0.05, 0.6); mb.add(vs, fs, METAL(metal), w, T(c + V((.012, 0, 0)), r))
    sph(mb, c + V((.03, 0, 0)), (.03, .05, .05), GLOW(h.a.get('glow', '#ffd040'), 2.0), w, u=8, v=4)

def pack(h, mb, a, kind):
    c2 = M(shade(a['c2'], -0.2), 0, 0.8); mt = METAL(a['metal']); y = 0.15 * h.B ** .6
    if kind == 'tank':
        for sg in (-1, 1):
            tube(mb, [(V((sg * .075, y + .03, 1.14)), .06), (V((sg * .075, y + .03, 1.44)), .06)], mt, n=8, w='Chest')
            sph(mb, (sg * .075, y + .03, 1.48), (.025, .025, .03), M('#aa2a1a', 0.3, 0.5), 'Chest', u=6, v=4)
        box(mb, (0, y, 1.28), (.2, .05, .2), c2, 'Chest')
        tube(mb, [(V((-.12, y, 1.12)), .014), (V((-.22, .04, 1.02)), .014), (V((-.2, -.06, 1.0)), .014)], M('#1a1a1a', 0, 0.6), n=5, w='Chest')
    else:
        box(mb, (0, y + .035, 1.27), (.26, .11, .30), c2, 'Chest', bev=.03)
        tube(mb, [(V((-.14, y + .04, 1.45)), .045), (V((.14, y + .04, 1.45)), .045)], M(shade(a['c1'], -0.25), 0, 0.9), n=8, w='Chest', ref=(0, 1, 0))
        box(mb, (.0, y + .10, 1.22), (.16, .04, .14), M(shade(a['c2'], -0.35), 0, 0.8), 'Chest', bev=.015)
        box(mb, (-.15, y + .03, 1.18), (.05, .07, .12), mt, 'Chest', bev=.015)
        if a.get('body') in ('armor', 'heavy'):
            for sg in (-1, 1): box(mb, (sg * .09, y + .095, 1.36), (.05, .02, .08), GLOW(a['glow'], 3), 'Chest', bev=.006)

# ---------------- bodies ----------------
def body(h, mb, a):
    bt = a.get('body', 'light'); digi = a.get('legs') == 'digi'; robe = a.get('legs') == 'robe' or bt == 'robe'
    skin = M(a.get('skin', '#c99878'), 0, 0.62); c1 = M(a['c1'], 0, 0.82); c1d = M(shade(a['c1'], -0.28), 0, 0.85); c2 = M(a['c2'], 0, 0.75)
    c2d = M(shade(a['c2'], -0.3), 0, 0.8); mt = METAL(a['metal']); arm = M(a['c1'], 0.55, 0.42); glow = GLOW(a.get('glow', '#ffffff'), 3.0)
    dark = M('#17171a', 0.2, 0.6); w = h.shw; B = h.B
    scaly = a.get('head') == 'lizard'
    if bt == 'coat':
        torso(h, mb, c1, f=1.07, z0=0.90)
        skirt(h, mb, c1, 1.00, 0.70, .168, .205, n=12, depth=.74)
        torso(h, mb, c2, f=1.12, z0=1.005, z1=1.055, pw=2.6, cap=False); box(mb, (0, -.118 * B ** .7, 1.03), (.06, .02, .05), mt, 'Hips')
        for x, y in ((-.11, -.085), (.11, -.085), (-.16, .02), (.16, .02)): box(mb, (x * h.wx, y * 1.15 * B ** .7, 0.975), (.062, .04, .075), c2d, 'Hips', bev=.014)
        tube(mb, [(V((0, .0, 1.455)), (.078, .072)), (V((0, .005, 1.52)), (.07, .066))], c1d, n=10, w='Chest', cap=False, rnd=False)
        box(mb, (.06, -.118 * B ** .7, 1.33), (.07, .02, .08), c1d, 'Chest', bev=.01); box(mb, (-.07, -.12 * B ** .7, 1.36), (.05, .015, .03), mt, 'Chest', bev=.006)
        for sg in (-1, 1):
            box(mb, (sg * (w - .02), 0, 1.495), (.11, .07, .022), c2, 'Shoulder.' + ('L' if sg > 0 else 'R'), bev=.01)
            sph(mb, (sg * h.hipw, -.055, .50), (.05, .035, .055), mt if a.get('hat') != 'cap' else c2d, LL + ('L' if sg > 0 else 'R'), u=8, v=5)
            box(mb, (sg * (h.hipw + .07), 0, .80), (.035, .09, .11), c2d, UL + ('L' if sg > 0 else 'R'), bev=.014)
        arms(h, mb, c1, c1, dark, fat=1.1); legs(h, mb, c1d, c1d, dark, fat=1.04)
        for sg in (-1, 1):  # tall boots
            x = sg * h.hipw; ll = LL + ('L' if sg > 0 else 'R')
            tube(mb, [(V((x, .012, .36)), .058), (V((x, .01, .28)), .056), (V((x, 0, .13)), .046)], dark, n=10, w=ll, rnd=False)
    elif bt == 'armor':
        torso(h, mb, c2d, f=1.0); torso(h, mb, arm, f=1.14, z0=1.16, z1=1.47, pw=2.7)
        torso(h, mb, arm, f=1.10, z0=1.04, z1=1.14, pw=2.6); torso(h, mb, mt, f=1.13, z0=0.985, z1=1.04, pw=2.6)
        box(mb, (0, -.135 * B ** .7, 1.34), (.10, .03, .07), mt, 'Chest', bev=.012); sph(mb, (0, -.15 * B ** .7, 1.34), (.02, .012, .02), glow, 'Chest', u=6, v=4)
        tube(mb, [(V((0, 0, 1.46)), (.09, .085)), (V((0, 0, 1.535)), (.078, .075))], arm, n=10, w='Chest', cap=False, rnd=False, pw=2.5)
        arms(h, mb, c2d, c2d, dark, fat=1.0); legs(h, mb, c2d, c2d, dark, fat=1.0)
        for sd, sg in (('L', 1), ('R', -1)):
            x = sg * w; hx = sg * h.hipw
            sph(mb, (x + sg * .015, 0, 1.455), (.092 * B ** .5, .095, .075), arm, UA + sd, u=10, v=6); ring(mb, (x + sg * .015, 0, 1.42), .088, .012, mt, UA + sd, n=10, scl=(1, 1.05, 1))
            tube(mb, [(V((x, 0, 1.125)), .056), (V((x, 0, 1.03)), .05), (V((x, 0, .94)), .042)], arm, n=8, w=LA + sd, pw=2.6, rnd=False)
            sph(mb, (x, .03, 1.16), (.04, .045, .045), mt, LA + sd, u=6, v=4)
            tube(mb, [(V((hx, .005, .46)), .07), (V((hx, .008, .30)), .062), (V((hx, 0, .15)), .05)], arm, n=10, w=LL + sd, pw=2.6, rnd=False)
            sph(mb, (hx, -.05, .50), (.058, .045, .065), mt, LL + sd, u=8, v=5)
            taper(mb, (hx + sg * .02, -.03, .74), (.13, .11, .24), arm, UL + sd, tx=1.1, ty=1.1, bev=.03)
            box(mb, (hx, -.05, .045), (.1, .2, .07), arm, FT + sd, bev=.025)
        for sg in (-1, 0, 1): taper(mb, (sg * .12 * h.wx, -.07 * (1 - abs(sg)) + .0, .93), (.1, .05 if sg == 0 else .12, .13), arm, 'Hips', tx=.8, bev=.02)
    elif bt == 'heavy':
        torso(h, mb, dark, f=1.02)
        torso(h, mb, arm, f=1.26, d=1.12, z0=1.12, z1=1.49, pw=3.0); torso(h, mb, mt, f=1.16, z0=0.94, z1=1.12, pw=2.8)
        for sg in (-1, 1): box(mb, (sg * .075 * h.wx, -.15 * B ** .7, 1.36), (.09, .035, .10), mt, 'Chest', bev=.014); box(mb, (sg * .075 * h.wx, -.165 * B ** .7, 1.36), (.05, .012, .05), glow, 'Chest', bev=.004)
        tube(mb, [(V((0, .01, 1.47)), (.12, .11)), (V((0, .02, 1.60)), (.105, .10))], arm, n=10, w='Chest', cap=False, rnd=False, pw=2.6)
        arms(h, mb, arm, arm, mt, fat=1.3, pw=2.8); legs(h, mb, arm, arm, mt, fat=1.3, digi=digi, pw=2.8 if not digi else 2.0)
        for sd, sg in (('L', 1), ('R', -1)):
            x = sg * w; hx = sg * h.hipw
            sph(mb, (x + sg * .03, 0, 1.47), (.13, .125, .10), arm, UA + sd, u=10, v=6); ring(mb, (x + sg * .03, 0, 1.425), .122, .016, mt, UA + sd, n=10)
            box(mb, (x + sg * .04, 0, 1.56), (.07, .06, .04), mt, UA + sd, bev=.012)
            tube(mb, [(V((x, 0, 1.12)), .075), (V((x, 0, .95)), .068)], mt, n=8, w=LA + sd, pw=3, rnd=False)
            sph(mb, (hx, -.06, .50), (.07, .05, .075), mt, LL + sd, u=8, v=5)
            taper(mb, (hx + sg * .03, -.02, .76), (.16, .15, .26), arm, UL + sd, tx=1.1, bev=.03)
        skirt(h, mb, c2d, 1.0, 0.72, .17, .2, n=10, depth=.75)
    elif bt == 'robe':
        torso(h, mb, c1, f=1.08, z0=0.95)
        skirt(h, mb, c1, 1.04, 0.07, .155, .25, n=14, trim=c2, depth=.78)
        torso(h, mb, c2, f=1.13, z0=1.02, z1=1.08, pw=2.4, cap=False)
        vs, fs = g_slab([(-.05, 0), (.05, 0), (.06, -.42), (0, -.50), (-.06, -.42)], .02, .85); mb.add(vs, fs, c2, 'Hips', T((0, -.135 * B ** .7, 1.04)))
        tube(mb, [(V((0, .01, 1.44)), (.20 * h.wx, .125)), (V((0, .005, 1.50)), (.085, .075))], c2, n=12, w='Chest', rnd=False)
        arms(h, mb, c1, c1, skin, fat=1.12, sleeve=0.045)
        for sd, sg in (('L', 1), ('R', -1)):
            x = sg * h.hipw; tube(mb, [(V((x, .03, .045)), (.045, .04)), (V((x, -.10, .042)), (.05, .038)), (V((x, -.165, .03)), (.04, .027))], c2d, n=8, w=FT + sd)
            ring(mb, (sg * w, 0, .93), .075, .012, c2, LA + sd, n=8)
    elif bt in ('bare', 'scale'):
        torso(h, mb, skin, f=1.03)
        for sg in (-1, 1): sph(mb, (sg * .08 * h.wx, -.085 * B ** .7, 1.34), (.085 * h.wx, .05, .07), skin, 'Chest', u=8, v=5)
        for i in range(3): sph(mb, (0, -.088 * B ** .7, 1.20 - i * .065), (.075, .03, .034), skin, 'Spine', u=8, v=4)
        arms(h, mb, skin, skin, skin, fat=1.12 if bt == 'bare' else 1.05); legs(h, mb, skin, skin, skin, fat=1.08, digi=digi, claws=M('#e8dcc0', 0, 0.4))
        torso(h, mb, c2, f=1.1, z0=0.97, z1=1.03, pw=2.4, cap=False)
        vs, fs = g_slab([(-.09, 0), (.09, 0), (.07, -.30), (0, -.36), (-.07, -.30)], .02, .85); mb.add(vs, fs, c1, 'Hips', T((0, -.125 * B ** .7, .99)))
        vs, fs = g_slab([(-.10, 0), (.10, 0), (.08, -.28), (-.08, -.28)], .02, .85); mb.add(vs, fs, c1, 'Hips', T((0, .13 * B ** .7, .99)))
        sph(mb, (0, -.13 * B ** .7, 1.0), (.04, .02, .04), mt, 'Hips', u=8, v=4)
        for sd, sg in (('L', 1), ('R', -1)):
            tube(mb, [(V((sg * w, 0, 1.06)), .05 * B ** .8), (V((sg * w, 0, .96)), .042 * B ** .8)], mt if bt == 'bare' else c2, n=8, w=LA + sd, rnd=False)
            ring(mb, (sg * h.hipw, .03, .2), .045, .012, c2, LL + sd, n=8)
        if bt == 'scale':
            for i in range(4):
                z = 1.42 - i * .095; torso(h, mb, arm if i % 2 == 0 else M(a['c1'], 0.6, 0.35), f=1.10 + .015 * i, z0=z - .11, z1=z, pw=2.3, cap=False, flare=.012)
            for sd, sg in (('L', 1), ('R', -1)):
                for i in range(3): sph(mb, (sg * (w + .01 + .012 * i), 0, 1.47 - i * .05), (.085 - .008 * i, .09 - .008 * i, .05), arm, UA + sd, u=8, v=5)
                for j in (-1, 0, 1): taper(mb, (sg * (h.hipw + .04) + j * .0, j * .09, .90), (.09, .03 if j else .1, .15), arm, 'Hips' if j == 0 else UL + sd, tx=.7, bev=.012) if j != 0 or True else None
        else:
            box(mb, (0, -.1 * B ** .7, 1.3), (.32 * h.wx, .02, .04), c2d, 'Chest', rot=Ry(rad(32)), bev=.008)
            box(mb, (0, .11 * B ** .7, 1.3), (.32 * h.wx, .02, .04), c2d, 'Chest', rot=Ry(rad(-32)), bev=.008)
            sph(mb, (-w - .015, 0, 1.465), (.075, .08, .06), mt, UA + 'R', u=8, v=5)
            if a.get('magma'):
                for (x, y, z, bn) in ((.06, -.125, 1.33, 'Chest'), (-.07, -.12, 1.25, 'Chest'), (0, -.10, 1.12, 'Spine'), (w, -.05, 1.3, UA + 'L'), (-w, -.05, 1.3, UA + 'R'), (h.hipw, -.085, .75, UL + 'L'), (-h.hipw, -.085, .72, UL + 'R'), (0, .125, 1.3, 'Chest')):
                    sph(mb, (x * h.wx if bn in ('Chest', 'Spine') else x, y * B ** .7, z), (.035, .02, .05), GLOW(a['c1'], 5), bn, u=6, v=4)
    else:  # light
        under = skin if a.get('head') in ('goblin', 'lizard', 'succubus') else c1d
        torso(h, mb, under, f=1.0)
        if a.get('head') == 'succubus':
            for sg in (-1, 1): sph(mb, (sg * .065, -.095, 1.33), (.06, .055, .058), c1, 'Chest', u=8, v=6)
            torso(h, mb, c1, f=1.05, z0=0.88, z1=1.0, pw=2.2); torso(h, mb, c2, f=1.08, z0=1.0, z1=1.035, cap=False)
            arms(h, mb, skin, c1, skin, fat=.92); legs(h, mb, skin, c1, c1, fat=.98)
            for sg in (-1, 1): ring(mb, (sg * h.hipw, 0, .56), .062, .01, METAL(a['metal']), UL + ('L' if sg > 0 else 'R'), n=8)
        else:
            torso(h, mb, c1, f=1.06, z0=0.97, z1=1.46)
            skirt(h, mb, c1, 0.99, 0.84, .16, .18, n=10)
            torso(h, mb, c2d, f=1.11, z0=1.0, z1=1.045, pw=2.4, cap=False); box(mb, (0, -.115 * B ** .7, 1.022), (.05, .02, .045), mt, 'Hips')
            box(mb, (0, -.112 * B ** .7, 1.28), (.34 * h.wx, .02, .045), c2, 'Chest', rot=Ry(rad(-35)), bev=.008)
            box(mb, (0, .112 * B ** .7, 1.28), (.34 * h.wx, .02, .045), c2, 'Chest', rot=Ry(rad(35)), bev=.008)
            box(mb, (.13 * h.wx, -.06, .96), (.06, .05, .08), c2d, 'Hips', bev=.014)
            arms(h, mb, skin if under is skin else c1, skin, skin, fat=1.0); legs(h, mb, c1d, c1d if not digi else skin, c2d, fat=1.02, digi=digi)
            for sd, sg in (('L', 1), ('R', -1)):
                tube(mb, [(V((sg * w, 0, 1.07)), .05), (V((sg * w, 0, .95)), .04)], c2, n=8, w=LA + sd, rnd=False)
                sph(mb, (sg * (w + .01), 0, 1.46), (.075, .075, .055), c2 if a.get('head') != 'goblin' else mt, UA + sd, u=8, v=5)
                if not digi: tube(mb, [(V((sg * h.hipw, .01, .30)), .055), (V((sg * h.hipw, 0, .13)), .045)], c2d, n=8, w=LL + sd, rnd=False)
    # neck
    tube(mb, [(V((0, 0, 1.46)), .052 * B ** .5), (V((0, -.005, 1.60)), .048 * B ** .5)], skin, n=8, w='Neck', rnd=False)

# ---------------- heads ----------------
def head(h, mb, a):
    kind = a.get('head', 'human'); skin = M(a.get('skin', '#c99878'), 0, 0.6); w = 'Head'; glow = GLOW(a.get('glow', '#ffffff'), 5)
    dark = M('#0c0c10', 0.1, 0.25); bone = M('#e8dcc0', 0, 0.45); hairc = M(a.get('hair', '#2a1a12'), 0, 0.7)
    hs = (1.28 if a.get('bighead') else 1.0) * dict(goblin=1.22, imp=1.25, grey=1.08).get(kind, 1.0)
    base = mb.xf if mb.xf is not None else Matrix.Identity(4)
    mb.xf = base @ T((0, 0, 1.57), scl=(hs, hs, hs)) @ T((0, 0, -1.57)); mb.bone = w
    def eyes(x, y, z, r, m, rz=None):
        for sg in (-1, 1): sph(mb, (sg * x, y, z), r if rz is None else (r, r * .6, rz), m, w, u=6, v=4)
    if kind in ('human', 'elf', 'succubus'):
        nx = .083 if kind != 'human' else .09
        sph(mb, (0, 0, 1.70), (nx, .10, .105), skin, w, u=12, v=8); sph(mb, (0, -.028, 1.635), (nx * .8, .075, .065), skin, w, u=10, v=6)
        taper(mb, (0, -.103, 1.672), (.024, .03, .045), skin, w, tx=.6, ty=.5, bev=.008)
        box(mb, (0, -.088, 1.708), (.13 * nx / .09, .03, .018), skin, w, bev=.007); eyes(.034, -.089, 1.692, .0115, dark if kind != 'succubus' else glow)
        if kind == 'human':
            eyes(nx, .0, 1.675, .014, skin, .028)
        else:
            for sg in (-1, 1):
                vs, fs = g_slab([(0, -.03), (.03, -.02), (.10, .075), (.02, .03)], .012, .8); mb.add(vs, fs, skin, w, T((sg * (nx - .005), .01, 1.675), Ry(rad(-90 + sg * 62)) @ Rx(rad(8))))
        if kind == 'succubus' or a.get('hair') or kind == 'elf' and a.get('hat') == 'none':
            sph(mb, (0, .018, 1.725), (nx * 1.08, .108, .095), hairc, w, u=10, v=6)
            tube(mb, [(V((0, .085, 1.70)), (.085, .04)), (V((0, .115, 1.54)), (.09, .035)), (V((0, .125, 1.36)), (.06, .02))], hairc, n=8, w={'Head': .5, 'Chest': .5})
    elif kind in ('goblin', 'imp'):
        sph(mb, (0, 0, 1.69), (.098, .10, .09), skin, w, u=12, v=8); sph(mb, (0, -.04, 1.63), (.085, .075, .05), skin, w, u=10, v=6)
        tube(mb, [(V((0, -.085, 1.675)), .02), (V((0, -.135, 1.655)), .016), (V((0, -.17 if kind == 'goblin' else -.14, 1.625)), .007)], skin, n=6)
        box(mb, (0, -.085, 1.71), (.16, .035, .022), skin, w, rot=Rx(rad(-12)), bev=.008); eyes(.042, -.088, 1.693, .014, GLOW('#ff3a1a' if kind == 'goblin' else '#ffd040', 5))
        for sg in (-1, 1):
            vs, fs = g_slab([(0, -.035), (.05, -.03), (.21 if kind == 'goblin' else .14, .06), (.03, .035)], .014, .8)
            mb.add(vs, fs, skin, w, T((sg * .088, .01, 1.685), Ry(rad(-90 + sg * 72)) @ Rx(rad(14))))
            tube(mb, [(V((sg * .035, -.098, 1.618)), .008), (V((sg * .04, -.105, 1.648)), .003)], bone, n=4)
    elif kind == 'demon':
        sph(mb, (0, 0, 1.70), (.097, .108, .105), skin, w, u=12, v=8); sph(mb, (0, -.04, 1.63), (.085, .085, .065), skin, w, u=10, v=6)
        box(mb, (0, -.09, 1.715), (.17, .045, .03), skin, w, rot=Rx(rad(-14)), bev=.01); eyes(.04, -.094, 1.692, .013, glow)
        taper(mb, (0, -.108, 1.668), (.04, .03, .04), skin, w, tx=.7, ty=.5, bev=.008)
        for sg in (-1, 1):
            tube(mb, [(V((sg * .04, -.10, 1.605)), .01), (V((sg * .047, -.112, 1.65)), .003)], bone, n=4)
            vs, fs = g_slab([(0, -.03), (.03, -.02), (.10, .06), (.02, .03)], .012, .8); mb.add(vs, fs, skin, w, T((sg * .09, .01, 1.68), Ry(rad(-90 + sg * 65))))
    elif kind == 'lizard':
        sph(mb, (0, .01, 1.695), (.082, .098, .085), skin, w, u=12, v=8)
        tube(mb, [(V((0, -.05, 1.69)), (.07, .058)), (V((0, -.14, 1.675)), (.052, .042)), (V((0, -.215, 1.662)), (.036, .028))], skin, n=10)
        tube(mb, [(V((0, -.03, 1.635)), (.062, .03)), (V((0, -.13, 1.632)), (.044, .022)), (V((0, -.20, 1.63)), (.03, .014))], M(shade(a['skin'], .25), 0, .6), n=8)
        for sg in (-1, 1):
            sph(mb, (sg * .062, -.055, 1.722), (.022, .03, .02), skin, w, u=6, v=4); sph(mb, (sg * .068, -.062, 1.712), (.012, .016, .013), GLOW('#ffd040', 5), w, u=6, v=4)
            sph(mb, (sg * .018, -.225, 1.675), .006, dark, w, u=4, v=3)
            for k in range(3): tube(mb, [(V((sg * (.045 - k * .008), -.10 - k * .04, 1.648)), .005), (V((sg * (.045 - k * .008), -.10 - k * .04, 1.628)), .002)], bone, n=4)
        for i in range(4): blade(mb, [(-.03, 0), (0, .05 - i * .006), (.03, 0)], .012, M(a['c2'], 0, .6), w, z0=0, loc=(0, -.02 + i * .05, 1.775 - i * i * .012), rot=Rx(rad(-i * 16)))
        tube(mb, [(V((0, .0, 1.47)), .07), (V((0, .01, 1.62)), .07)], skin, n=8, rnd=False, w='Neck')
    elif kind == 'grey':
        sph(mb, (0, .012, 1.725), (.105, .118, .105), skin, w, u=12, v=8); sph(mb, (0, -.03, 1.635), (.06, .065, .07), skin, w, u=10, v=6)
        for sg in (-1, 1): sph(mb, (sg * .047, -.085, 1.682), (.034, .016, .021), dark, w, rot=Ry(rad(sg * 28)), u=8, v=5)
        box(mb, (0, -.088, 1.615), (.03, .01, .006), dark, w, bev=.002)
    elif kind == 'xeno':
        tube(mb, [(V((0, -.08, 1.66)), (.06, .05)), (V((0, -.01, 1.70)), (.085, .085)), (V((0, .14, 1.77)), (.07, .06)), (V((0, .28, 1.80)), (.035, .03))], skin, n=10)
        sph(mb, (0, -.05, 1.625), (.06, .07, .05), skin, w, u=8, v=5)
        for sg in (-1, 1):
            eyes_ = [(sg * .04, -.105, 1.69), (sg * .062, -.08, 1.715)]
            for e in eyes_: sph(mb, e, .011, glow, w, u=6, v=4)
            tube(mb, [(V((sg * .045, -.08, 1.61)), .012), (V((sg * .05, -.14, 1.59)), .008), (V((sg * .015, -.17, 1.60)), .003)], bone, n=5)
    elif kind == 'skull':
        sph(mb, (0, 0, 1.70), (.088, .10, .10), bone, w, u=12, v=8); box(mb, (0, -.04, 1.615), (.085, .07, .06), bone, w, bev=.02)
        eyes(.035, -.082, 1.695, .02, glow); taper(mb, (0, -.095, 1.655), (.022, .012, .03), dark, w, tx=.3, bev=.004)
    hat(h, mb, a)
    mb.xf = base; mb.bone = None
    return hs

def hat(h, mb, a):
    k = a.get('hat', 'none'); w = 'Head'; c1 = M(a.get('c1', '#555555'), 0, 0.8); c2 = M(a.get('c2', '#333333'), 0, 0.75); mt = METAL(a.get('metal', '#888888'))
    arm = M(a.get('c1', '#555555'), 0.55, 0.42); glow = GLOW(a.get('glow', '#ffffff'), 5); dark = M('#121214', 0.2, 0.5); bone = M('#e0d4b8', 0, 0.45)
    S = (1, 1.12, 1)
    def dome(m, z0=1.675, top=1.825, r=.118, rim=True):
        lathe(mb, (0, .008, 0), [(r, z0), (r, z0 + .03), (r * .95, lerp(z0, top, .5)), (r * .78, lerp(z0, top, .78)), (r * .45, top - .012), (0, top)], m, w, n=12, scl=S)
        if rim: lathe(mb, (0, .008, 0), [(r, z0 + .012), (r + .02, z0 - .004), (r + .02, z0 - .014), (r, z0 - .006)], m, w, n=12, scl=S, cap=False)
    def horn(pts, m=bone):
        for sg in (-1, 1): tube(mb, [(V((sg * x, y, z)), r) for (x, y, z, r) in pts], m, n=6, w=w, ref=(0, 1, 0))
    if k == 'helmet':
        dome(arm); box(mb, (0, -.125, 1.74), (.04, .012, .035), mt, w, bev=.005)
        for sg in (-1, 1): box(mb, (sg * .095, -.03, 1.62), (.012, .02, .11), dark, w, rot=Rx(rad(-20)), bev=.004)
    elif k == 'visor':
        lathe(mb, (0, .008, 0), [(.085, 1.575), (.112, 1.60), (.12, 1.68), (.118, 1.75), (.095, 1.80), (.05, 1.825), (0, 1.83)], arm, w, n=12, scl=S)
        box(mb, (0, -.125, 1.695), (.16, .03, .035), glow, w, bev=.008); taper(mb, (0, -.125, 1.625), (.07, .05, .06), dark, w, tx=.8, bev=.012)
        for sg in (-1, 1): tube(mb, [(V((sg * .06, -.11, 1.61)), .018), (V((sg * .1, -.04, 1.60)), .018)], mt, n=6, w=w)
        blade(mb, [(-.12, 0), (-.06, .035), (.10, .02), (.12, 0)], .016, mt, w, z0=0, loc=(0, 0, 1.82))
    elif k == 'gasmask':
        dome(arm); sph(mb, (0, -.065, 1.655), (.078, .07, .078), dark, w, u=10, v=6)
        for sg in (-1, 1):
            lathe(mb, (sg * .036, -.128, 1.69), [(.0, 0), (.022, 0), (.024, .01), (.0, .012)], glow, w, rot=Rx(rad(90)), n=8)
            tube(mb, [(V((sg * .05, -.10, 1.625)), .026), (V((sg * .085, -.13, 1.60)), .026)], mt, n=8, w=w)
        tube(mb, [(V((0, -.12, 1.615)), .02), (V((0, -.15, 1.56)), .018), (V((.08, -.14, 1.46)), .018)], dark, n=6, w={'Head': .5, 'Chest': .5})
    elif k == 'cap':
        lathe(mb, (0, .005, 0), [(.102, 1.745), (.106, 1.775), (.132, 1.815), (.125, 1.84), (0, 1.845)], c1, w, n=12, scl=(1, 1.1, 1))
        lathe(mb, (0, .005, 0), [(.104, 1.742), (.108, 1.742), (.109, 1.772), (.105, 1.772)], c2, w, n=12, scl=(1, 1.1, 1), cap=False)
        vs, fs = g_slab([(-.09, 0), (-.07, -.07), (0, -.10), (.07, -.07), (.09, 0)], .012, .9); mb.add(vs, fs, dark, w, T((0, -.10, 1.748), Rx(rad(-78))))
        sph(mb, (0, -.125, 1.795), (.022, .008, .026), mt, w, u=8, v=4)
    elif k in ('elfhelm', 'crest'):
        tube(mb, [(V((0, .0, 1.665)), (.10, .112)), (V((0, .01, 1.76)), (.098, .112)), (V((0, .05, 1.85)), (.062, .085)), (V((0, .13, 1.92)), (.03, .05)), (V((0, .22, 1.95)), (.008, .016))], arm if k == 'crest' else M(a['c2'], 0.5, 0.35), n=10, w=w, rnd=False)
        for sg in (-1, 1):
            vs, fs = g_slab([(0, 0), (.05, -.01), (.045, -.12), (.015, -.14)], .012, .85); mb.add(vs, fs, mt, w, T((sg * .092, -.07, 1.70), Rz(rad(sg * 80))))
        sph(mb, (0, -.108, 1.76), (.014, .008, .02), glow, w, u=6, v=4)
        if k == 'crest':
            blade(mb, [(.10, -.01), (.06, .12), (-.10, .26), (-.26, .24), (-.20, .10), (-.12, .02)], .016, M(a.get('cape', a['c2']), 0, 0.6), w, z0=0, loc=(0, 0, 1.83))
    elif k == 'hood':
        col = M(shade(a.get('cape', a['c1']), -0.1), 0, 0.9); gh = a.get('ghosthood')
        tube(mb, [(V((0, .03, 1.52)), (.135, .12)), (V((0, .035, 1.66)), (.125, .125)), (V((0, .04, 1.78)), (.108, .118)), (V((0, .07, 1.85)), (.05, .07))], col, n=10, w=w)
        tube(mb, [(V((0, -.03, 1.74)), (.118, .09)), (V((0, -.085, 1.76)), (.10, .06))], col, n=10, w=w, ref=(1, 0, 0), cap=False, rnd=False)
    elif k == 'horns':
        horn([(.06, -.03, 1.775, .022), (.10, -.05, 1.84, .016), (.105, -.09, 1.90, .005)], M('#2a1a1a', 0.1, 0.4))
    elif k == 'bighorns':
        horn([(.075, 0, 1.765, .042), (.19, -.01, 1.80, .038), (.27, -.05, 1.89, .026), (.26, -.12, 1.99, .007)], M('#2a2020', 0.1, 0.4))
        for sg in (-1, 1): ring(mb, (sg * .135, -.005, 1.782), .04, .008, mt, w, rot=Ry(rad(90)), n=8)
    elif k == 'feather':
        lathe(mb, (0, .008, 0), [(.092, 1.735), (.096, 1.735), (.096, 1.765), (.092, 1.765)], c2, w, n=12, scl=(.9, 1.12, 1), cap=False)
        for i, (ang, col) in enumerate(((-25, a['c2']), (0, '#d83a2a'), (25, a.get('glow', '#ffffff')))):
            blade(mb, [(.02, 0), (.0, .03), (-.10, .16), (-.16, .20), (-.12, .10), (-.03, 0)], .008, M(col, 0, .7), w, z0=0, loc=(sin(rad(ang)) * .07, .07, 1.76), rot=Rz(rad(ang * 1.2)))
    elif k == 'crown':
        gold = METAL(a.get('metal', '#ffd040'), 0.3)
        lathe(mb, (0, .008, 0), [(.094, 1.74), (.10, 1.74), (.108, 1.80), (.10, 1.80)], gold, w, n=12, scl=(.92, 1.1, 1), cap=False)
        for i in range(7):
            an = i / 7 * 2 * pi; taper(mb, (sin(an) * .095, .008 - cos(an) * .112, 1.835), (.025, .012, .09), gold, w, rot=Rz(an), tx=.15, bev=.004)
        vs, fs = g_slab([(.17 * cos(i * pi / 6), .17 * sin(i * pi / 6)) for i in range(12)], .014, .85); mb.add(vs, fs, gold, w, T((0, .115, 1.80)))
        sph(mb, (0, .105, 1.80), (.06, .012, .06), glow, w, u=8, v=4)
        if a.get('bulk', 1) > 1.4: horn([(.08, 0, 1.76, .04), (.2, -.03, 1.80, .034), (.28, -.12, 1.84, .02), (.27, -.24, 1.86, .006)], bone)
    elif k == 'mohawk':
        blade(mb, [(.11, 0), (.09, .07), (0, .11), (-.09, .09), (-.14, .0)], .022, M(a.get('hair', '#ff3a1a'), 0, .7), w, z0=0, loc=(0, 0, 1.775))
    elif k == 'goggles':
        lathe(mb, (0, .005, 0), [(.10, 1.68), (.105, 1.68), (.105, 1.715), (.10, 1.715)], dark, w, n=12, scl=(1, 1.02, 1), cap=False)
        for sg in (-1, 1): lathe(mb, (sg * .043, -.092, 1.697), [(.0, 0), (.03, 0), (.032, .025), (.024, .03), (0, .028)], mt, w, rot=Rx(rad(90)), n=8); sph(mb, (sg * .043, -.122, 1.697), (.022, .006, .022), glow, w, u=6, v=4)
        lathe(mb, (0, .01, 0), [(.10, 1.73), (.092, 1.78), (.05, 1.81), (0, 1.815)], M('#5a4030', 0, .8), w, n=10)
    elif k == 'boss':
        dome(M('#4a4a48', 0.85, 0.5), r=.115, top=1.82); horn([(.10, 0, 1.76, .034), (.20, -.02, 1.83, .028), (.23, -.05, 1.94, .008)], bone)
        taper(mb, (0, -.075, 1.60), (.17, .09, .075), M('#55555a', 0.85, 0.45), w, tx=.9, ty=.8, bev=.014)
        for sg in (-1, 1): taper(mb, (sg * .05, -.118, 1.645), (.022, .014, .04), bone, w, tx=.2, bev=.004)
        blade(mb, [(.10, 0), (.06, .06), (-.08, .07), (-.12, 0)], .02, M('#c83a2a', 0, .7), w, z0=0, loc=(0, 0, 1.815))
    elif k == 'psyhalo':
        ring(mb, (0, .13, 1.75), .17, .011, glow, w, rot=Rx(rad(90)), n=16)
        for i in range(3): sph(mb, (sin(i * 2.1) * .17, .13, 1.75 + cos(i * 2.1) * .17), .022, glow, w, u=6, v=4)
        sph(mb, (0, -.105, 1.755), (.012, .006, .02), glow, w, u=6, v=4)

# ---------------- weapons (gun space: origin at right-hand grip, forward -Y, up +Z) ----------------
def weapon(h, a):
    """returns (mbR, mbL, info). info: style, stock, fore, muzzle, left(bool weapon lives in left hand)"""
    k = a.get('weapon', 'none'); R = MB('weapon', skinned=False); L = None
    mt = METAL(a.get('metal', '#777777')); dk = M('#1c1c20', 0.6, 0.45); c1 = M(a.get('c1', '#555555'), 0.2, 0.6); c2 = M(a.get('c2', '#555555'), 0.2, 0.6)
    wood = M('#5a3a22', 0, 0.7); gl = GLOW(a.get('glow', '#ffffff'), 6); gc = a.get('glow', '#ffffff'); bone = M('#e0d4b8', 0, 0.5)
    info = dict(style='rifle', stock=(0, .25, .03), fore=(0, -.22, -.005), muzzle=(0, -.52, .035), left=False)
    def grip(mb=R): box(mb, (0, .022, -.04), (.03, .036, .085), dk, rot=Rx(rad(-14)), bev=.008)
    def handle(mb, y0=.09, y1=-.07, m=dk, r=.016):
        tube(mb, [(V((0, y0, FZ)), r), (V((0, y1, FZ)), r)], m, n=6, ref=(1, 0, 0)); sph(mb, (0, y0 + .01, FZ), r * 1.5, mt, u=6, v=4)
    if k in ('lasrifle', 'hellgun'):
        hg = k == 'hellgun'
        box(R, (0, -.06, .035), (.046, .30, .07), dk, bev=.012); taper(R, (0, .155, .022), (.036, .20, .075), c1 if not hg else dk, tx=1, ty=1, bev=.012); box(R, (0, .255, .02), (.04, .014, .09), mt, bev=.004)
        grip(); box(R, (0, -.225, .028), (.052, .17, .058), c1, bev=.014); cylY(R, -.20, -.49, .0115, mt, z=.04); cylY(R, -.455, -.525, .018, dk, z=.04, n=8)
        cylY(R, .03, -.12, .017, dk, z=.092, n=8); box(R, (0, -.045, .072), (.02, .10, .02), mt, bev=.004); sph(R, (0, -.125, .092), (.013, .004, .013), gl, u=6, v=4)
        box(R, (0, -.075, -.03), (.032, .065, .075), mt, bev=.01); box(R, (.024, -.075, -.03), (.006, .04, .05), gl, bev=.002)
        if hg:
            box(R, (0, -.30, .0), (.03, .16, .03), mt, bev=.008)
            for i in range(3): ring(R, (0, -.33 - i * .045, .04), .022, .006, gl, rot=Rx(rad(90)), n=8)
            tube(R, [(V((0, .06, -.02)), .012), (V((.04, .16, -.12)), .012), (V((.06, .26, -.10)), .012)], dk, n=5)
    elif k == 'shurikencat':
        tube(R, [(V((0, .22, .03)), (.014, .03)), (V((0, .10, .04)), (.02, .035)), (V((0, -.10, .045)), (.026, .042)), (V((0, -.34, .04)), (.02, .03)), (V((0, -.54, .04)), (.008, .012))], M(a['c2'], 0.4, 0.3), n=8)
        grip(); lathe(R, (0, -.10, -.005), [(0, -.012), (.06, -.012), (.065, 0), (.06, .012), (0, .012)], M(a['c1'], 0.5, 0.35), n=12)
        blade(R, [(.16, .05), (.30, .085), (.20, .10), (.02, .075)], .012, mt, z0=0); sph(R, (0, -.10, .0), (.012, .012, .016), gl, u=6, v=4)
        blade(R, [(.36, .0), (.50, -.03), (.40, .02)], .01, mt, z0=0.03); sph(R, (0, -.545, .04), .012, gl, u=6, v=4)
        info.update(stock=(0, .22, .03), muzzle=(0, -.55, .04))
    elif k == 'shotgun':
        box(R, (0, -.04, .03), (.05, .22, .07), mt, bev=.012); taper(R, (0, .15, .012), (.04, .2, .07), wood, bev=.014); grip()
        for sg in (-1, 1): cylY(R, -.14, -.46, .019, dk, x=sg * .02, z=.04, n=8)
        box(R, (0, -.24, .005), (.06, .14, .04), wood, bev=.014); box(R, (0, -.38, .04), (.085, .02, .05), mt, bev=.006)
        blade(R, [(.40, .06), (.50, .075), (.44, .11)], .01, mt, z0=0)
        info.update(muzzle=(0, -.47, .04))
    elif k in ('flamer', 'plasmacannon'):
        pc = k == 'plasmacannon'
        box(R, (0, -.10, .02), (.08, .36, .10), dk if pc else mt, bev=.02); grip(); box(R, (0, -.22, .11), (.03, .14, .03), dk, bev=.008)
        for y in (-.16, -.28): box(R, (0, y, .085), (.02, .02, .05), dk, bev=.004)
        if pc:
            for i in range(4): ring(R, (0, -.32 - i * .05, .02), .045, .012, gl, rot=Rx(rad(90)), n=10)
            cylY(R, -.26, -.56, .03, mt, z=.02, n=8); sph(R, (0, -.57, .02), .036, gl, u=8, v=5); box(R, (0, .12, .03), (.07, .12, .09), mt, bev=.02)
        else:
            cylY(R, -.26, -.60, .022, dk, z=.035, n=8); cylY(R, -.55, -.64, .034, mt, z=.035, n=8, r1=.028); sph(R, (0, -.63, -.01), .012, GLOW('#66aaff', 6), u=6, v=4)
            tube(R, [(V((0, -.05, -.06)), .045), (V((0, -.26, -.06)), .045)], M('#8a2a1a', 0.4, 0.5), n=8); tube(R, [(V((0, .08, .0)), .014), (V((.05, .2, -.08)), .014), (V((.08, .3, .0)), .014)], dk, n=5)
        info.update(style='hip', fore=(0, -.22, .14), muzzle=(0, -.62, .03), stock=(0, .2, .03))
    elif k in ('launcher', 'rokkit'):
        rk = k == 'rokkit'; big = a.get('bulk', 1) > 1.5
        tube(R, [(V((0, .42, .13)), .062), (V((0, .36, .13)), .054), (V((0, -.45, .13)), .054), (V((0, -.52, .13)), .064)], c1 if not rk else M('#6a5a48', 0.7, 0.6), n=10, rnd=False)
        grip(); box(R, (0, 0, .06), (.035, .12, .05), dk, bev=.01); box(R, (0, -.22, .04), (.03, .03, .09), dk, bev=.008); box(R, (-.05, -.08, .20), (.02, .08, .05), dk, bev=.006)
        lathe(R, (0, -.52, .13), [(0, .16), (.03, .12), (.05, .03), (.05, 0), (0, 0)], M('#b8322a', 0.3, 0.5) if rk else M('#3a4a2a', 0.3, 0.5), rot=Rx(rad(90)), n=8)
        if rk:
            for an in range(4): blade(R, [(.50, 0), (.42, .07), (.36, .07), (.38, 0)], .008, mt, z0=0, loc=(0, 0, .13), rot=Ry(an * pi / 2 + .5))
            box(R, (0, .2, .2), (.05, .1, .03), mt, bev=.006)
        else: ring(R, (0, .40, .13), .058, .012, mt, rot=Rx(rad(90)), n=10)
        info.update(style='shoulder', stock=(0, .08, .11), fore=(0, -.22, .0), muzzle=(0, -.68, .13))
    elif k == 'longbow':
        L = MB('weapon', skinned=False); R = None
        pth = []
        for i in range(9):
            z = -.72 + i * .18; pth.append((V((0, -.03 + .22 * (z / .72) ** 2, z + FZ * 0)), .012 + .008 * (1 - abs(z) / .72)))
        tube(L, pth, wood, n=6); tube(L, [(V((0, .19, -.72)), .003), (V((0, .19, .72)), .003)], bone, n=4, rnd=False)
        tube(L, [(V((0, -.03, -.06)), .02), (V((0, -.03, .06)), .02)], c2, n=6)
        cylY(L, .19, -.50, .006, bone, z=.02, n=5); blade(L, [(.48, 0), (.50, .022), (.58, 0), (.50, -.022)], .008, mt, z0=.02)
        for an in (0, 1): blade(L, [(-.19, 0), (-.17, .03), (-.10, .03), (-.08, 0)], .004, M(a.get('glow', '#ffffff'), 0, .6), z0=0, loc=(0, 0, .02), rot=Ry(an * pi / 2))
        info.update(style='bow', muzzle=(0, -.58, .02), left=True)
    elif k == 'blowpipe':
        cylY(R, .03, -.78, .015, wood, z=0, n=8)
        for y in (-.1, -.4, -.7): ring(R, (0, y, 0), .016, .007, c2, rot=Rx(rad(90)), n=8)
        for an in range(3): blade(R, [(.30, .015), (.26, .07), (.20, .08), (.22, .015)], .006, M('#d83a2a', 0, .7), z0=0, rot=Ry(an * 2.1))
        info.update(style='mouth', stock=(0, .03, 0), fore=(0, -.30, .03), muzzle=(0, -.78, 0))
    elif k in ('pistol', 'plasmapistol', 'pistolsword'):
        pp = k == 'plasmapistol'; big = 1.25 if k == 'pistolsword' else 1.0
        box(R, (0, -.07 * big, .035), (.036 * big, .2 * big, .06 * big), dk if not pp else M(a['metal'], 0.8, 0.3), bev=.01); grip()
        cylY(R, -.15 * big, -.22 * big, .012 * big, mt, z=.04, n=6)
        if pp:
            sph(R, (0, -.04, .04), (.034, .05, .04), gl, u=8, v=5); sph(R, (0, -.225, .04), .016, gl, u=6, v=4)
        elif k == 'pistolsword':
            box(R, (0, -.06, -.02), (.03, .05, .06), mt, bev=.008); box(R, (0, -.2, .04), (.045, .05, .05), mt, bev=.008)
        else:
            box(R, (0, -.19, .04), (.05, .04, .05), mt, bev=.008); box(R, (0, -.02, .075), (.012, .03, .02), mt, bev=.003)
        info.update(style='pistol', muzzle=(0, -.23 * big, .04))
        if k == 'pistolsword':
            L = MB('weapon_l', skinned=False); handle(L, .10, -.05)
            box(L, (0, -.065, FZ), (.03, .02, .14), mt, bev=.006)
            blade(L, [(.07, .028), (.80, .022), (.92, 0), (.80, -.022), (.07, -.028)], .014, M('#c8d0d8', 0.9, 0.2), z0=FZ); blade(L, [(.10, .006), (.84, .004), (.84, -.004), (.10, -.006)], .018, gl, z0=FZ)
    elif k in ('twinblades', 'knives'):
        kn = k == 'knives'; L = MB('weapon_l', skinned=False)
        for mb in (R, L):
            handle(mb, .09, -.05, c2 if not kn else dk)
            if kn:
                blade(mb, [(.05, .03), (.20, .035), (.36, 0), (.20, -.012), (.05, -.022)], .012, mt, z0=FZ)
            else:
                box(mb, (0, -.06, FZ), (.03, .018, .09), mt, bev=.005)
                blade(mb, [(.065, .022), (.40, .034), (.62, .055), (.74, .085), (.60, .01), (.40, -.014), (.065, -.022)], .012, M('#d8e0e8', 0.9, 0.2), z0=FZ)
                sph(mb, (0, -.06, FZ), (.018, .012, .018), gl, u=6, v=4)
        info.update(style='dual', muzzle=(0, -.5, 0))
    elif k in ('cleaver', 'choppa'):
        handle(R, .14, -.10, wood, .02); box(R, (0, -.11, FZ), (.04, .03, .07), mt, bev=.008)
        if k == 'cleaver': blade(R, [(.10, .02), (.14, .15), (.62, .20), (.80, .10), (.74, -.04), (.10, -.04)], .028, M('#6a6a6e', 0.9, 0.4), z0=FZ)
        else:
            blade(R, [(.10, .03), (.20, .17), (.50, .22), (.70, .16), (.64, .05), (.74, -.03), (.44, -.05), (.10, -.03)], .03, M('#77777a', 0.9, 0.45), z0=FZ)
            for y in (-.3, -.5): sph(R, (0.018, y, FZ + .08), .014, mt, u=5, v=3)
        info.update(style='melee', muzzle=(0, -.6, 0))
    elif k == 'flamesword':
        handle(R, .20, -.10, dk, .02); box(R, (0, -.11, FZ), (.045, .035, .30), mt, bev=.012)
        blade(R, [(.12, .05), (.50, .06), (.90, .075), (1.18, 0), (.90, -.075), (.50, -.06), (.12, -.05)], .03, M('#2a2a2e', 0.9, 0.3), z0=FZ)
        blade(R, [(.16, .018), (.60, .028), (1.10, 0), (.60, -.028), (.16, -.018)], .04, GLOW(gc, 7), z0=FZ)
        info.update(style='melee', muzzle=(0, -1.0, 0))
    elif k == 'spear':
        tube(R, [(V((0, .78, FZ)), .014), (V((0, -.95, FZ)), .014)], wood, n=6, ref=(1, 0, 0))
        blade(R, [(.92, .02), (1.02, .06), (1.32, 0), (1.02, -.06), (.92, -.02)], .016, mt, z0=FZ)
        for y in (-.84, -.90): ring(R, (0, y, FZ), .018, .008, c2, rot=Rx(rad(90)), n=6)
        blade(R, [(.80, 0), (.72, -.10), (.66, -.12), (.74, 0)], .006, M('#d83a2a', 0, .7), z0=FZ); sph(R, (0, .79, FZ), .022, mt, u=6, v=4)
        info.update(style='spear', muzzle=(0, -1.3, 0))
    elif k == 'whip':
        handle(R, .10, -.08, dk, .018); pts = []
        for i in range(12):
            t = i / 11; pts.append((V((.10 * sin(t * 7) * t, -.08 - 1.45 * t, FZ + .16 * sin(t * 5.5) * (1 - t * .4) - .1 * t)), .012 * (1 - t * .85)))
        tube(R, pts, M(a['c2'], 0.1, 0.5), n=5); sph(R, pts[-1][0], .014, gl, u=5, v=3)
        info.update(style='melee', muzzle=(0, -1.4, 0))
    elif k == 'claws':
        L = MB('weapon_l', skinned=False)
        for mb in (R, L):
            for dx in (-.022, 0, .022): tube(mb, [(V((dx, -.03, FZ)), .008), (V((dx * 1.3, -.09, FZ + .01)), .006), (V((dx * 1.5, -.14, FZ - .02)), .002)], M('#1a1010', 0.2, 0.3), n=4)
        sph(R, (0, -.07, FZ + .0), .03, GLOW(gc, 6), u=8, v=5)
        info.update(style='cast', muzzle=(0, -.1, 0))
    elif k == 'fireball':
        sph(R, (0, -.03, FZ + .02), .06, GLOW(gc, 7), u=10, v=6); sph(R, (0, -.03, FZ + .09), (.035, .035, .06), GLOW('#ffe080', 7), u=8, v=5)
        info.update(style='cast', muzzle=(0, -.06, 0))
    elif k == 'none':
        sph(R, (0, -.02, FZ), .03, GLOW(gc, 6), u=8, v=5); info.update(style='cast', muzzle=(0, -.05, 0))
    elif k == 'staff':
        tube(R, [(V((0, 1.04, FZ)), .015), (V((0, -.62, FZ)), .017)], wood if a.get('head') != 'grey' else mt, n=6, ref=(1, 0, 0))
        hk = a.get('head')
        if hk == 'lizard':
            vs, fs = g_slab([(.13 * cos(i * pi / 6), .13 * sin(i * pi / 6)) for i in range(12)], .02, .8); R.add(vs, fs, METAL('#ffd040', .3), None, T((0, -.74, FZ), Rx(rad(90)) @ Rz(rad(90))))
            sph(R, (0, -.74, FZ), (.028, .06, .06), gl, u=8, v=5)
            for i in range(8):
                an = i / 8 * 2 * pi; blade(R, [(0, .012), (.07, 0), (0, -.012)], .008, METAL('#ffd040', .3), z0=0, loc=(0, -.74 - .12 * cos(an), FZ + .12 * sin(an)), rot=Rx(-an))
        elif hk == 'grey':
            ring(R, (0, -.72, FZ), .07, .012, mt, rot=Ry(rad(90)), n=12); sph(R, (0, -.72, FZ), .035, gl, u=8, v=6)
            for y in (-.3, -.5): ring(R, (0, y, FZ), .02, .008, gl, rot=Rx(rad(90)), n=6)
        else:
            for sg in (-1, 1): tube(R, [(V((0, -.60, FZ)), .014), (V((0, -.68, FZ + sg * .07)), .012), (V((0, -.80, FZ + sg * .06)), .008), (V((0, -.86, FZ + sg * .015)), .004)], mt, n=5)
            sph(R, (0, -.74, FZ), .04, gl, u=8, v=6)
        sph(R, (0, 1.05, FZ), .022, mt, u=6, v=4)
        info.update(style='staff', muzzle=(0, -.74, 0))
    elif k in ('grenade', 'stikkbomb', 'sling'):
        if k == 'grenade':
            sph(R, (0, 0, FZ), (.034, .034, .046), M('#3a4a2a', 0.5, 0.5), u=8, v=6); lathe(R, (0, 0, FZ + .04), [(0, 0), (.016, 0), (.016, .025), (0, .025)], mt, n=6); ring(R, (.02, 0, FZ + .06), .012, .003, mt, rot=Rx(rad(90)), n=6)
        elif k == 'stikkbomb':
            tube(R, [(V((0, .12, FZ)), .013), (V((0, -.14, FZ)), .013)], wood, n=6, ref=(1, 0, 0)); tube(R, [(V((0, -.12, FZ)), .04), (V((0, -.26, FZ)), .04)], M('#8a3a2a', 0.5, 0.5), n=8, ref=(1, 0, 0))
            for an in range(3): blade(R, [(.14, .04), (.20, .075), (.24, .04)], .008, mt, z0=0, loc=(0, 0, FZ), rot=Ry(an * 2.1))
        else:
            tube(R, [(V((0, 0, FZ)), .008), (V((0, -.02, FZ - .2)), .006), (V((0, -.03, FZ - .36)), .006)], wood, n=4); sph(R, (0, -.03, FZ - .42), .065, M('#7a7468', 0, 0.9), u=8, v=5)
        info.update(style='throw', muzzle=(0, 0, 0))
    elif k == 'scythe':
        tube(R, [(V((0, .95, FZ)), .018), (V((0, -.95, FZ)), .018)], M('#2a2a30', 0.3, 0.5), n=6, ref=(1, 0, 0))
        blade(R, [(.86, .0), (.96, .05), (.90, -.45), (.70, -.80), (.52, -.98), (.76, -.56), (.80, -.10)], .016, M('#c8d8e0', 0.9, 0.2, emit=gc, estr=0.8), z0=FZ)
        info.update(style='two', fore=(0, .42, 0), muzzle=(0, -.8, 0))
    elif k == 'greatsword':
        handle(R, .30, -.10, dk, .018); box(R, (0, -.11, FZ), (.04, .03, .26), mt, bev=.01)
        blade(R, [(.12, .045), (.95, .04), (1.12, 0), (.95, -.04), (.12, -.045)], .024, M('#a8c0d0', 0.9, 0.25, emit=gc, estr=0.6), z0=FZ)
        info.update(style='melee', muzzle=(0, -1.0, 0))
    elif k == 'lantern':
        tube(R, [(V((0, 0, FZ)), .008), (V((0, 0, FZ - .12)), .006)], dk, n=4); lathe(R, (0, 0, FZ - .34), [(0, 0), (.05, 0), (.065, .04), (.065, .16), (.04, .21), (0, .22)], mt, n=8)
        sph(R, (0, 0, FZ - .24), (.058, .058, .075), GLOW(gc, 8), u=8, v=6)
        info.update(style='lantern', muzzle=(0, 0, -.28))
    elif k == 'armgun':
        pass
    if R is not None and not R.bm.verts: sph(R, (0, 0, FZ), .01, dk, u=4, v=3)
    return R, L, info
