# IRONVEIL v2 unit generator: rigged + animated GLB per unit.
# usage: blender -b --factory-startup -P tools/gen3d.py -- <outdir> <keys|prefix*|*> [sheetdir]
import bpy, sys, os, json, math, time
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from gen3d_core import *
import gen3d_hum, gen3d_humesh, gen3d_misc
from gen3d_hum import Hum
from gen3d_humesh import body, head, weapon, pack, cape, tail, wings, shield

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = argv[0] if argv else os.path.join(HERE, '..', 'assets', 'models')
FILT = argv[1] if len(argv) > 1 else '*'
SHEET = argv[2] if len(argv) > 2 else None
os.makedirs(OUT, exist_ok=True)
UNITS = json.load(open(os.path.join(HERE, 'units.json')))
HOVER = dict(demon_imp=1.5, reptile_drake=2.6)   # metres above ground for flying humanoids
BUDGET = lambda u: 5000 if (u['size'] <= 8 and not u['hero']) else (8000 if u['size'] <= 12 else 14000)

def gl(v): return [round(v[0], 3), round(v[2], 3), round(-v[1], 3)]

def finish_hum(h, a, mb, info, hs=1.0, extra_objs=()):
    rig = h.rig; sk = SK[0]
    ob = mb.finish(); rig.skin(ob)
    R, L = info['_R'], info['_L']; objs = [ob]
    gr = rig.h['Hand.R'] - h.wr; glf = rig.h['Hand.L'] - h.wl
    if R is not None:
        o = R.finish(); rig.attach(o, 'Hand.R', Matrix.Translation(gr * sk)); objs.append(o)
    if L is not None:
        o = L.finish(); rig.attach(o, 'Hand.L', Matrix.Translation(glf * sk)); objs.append(o)
    mzb = 'Hand.L' if info.get('left') else 'Hand.R'; mg = glf if info.get('left') else gr
    rig.empty('muzzle', mzb, mg + V(info['muzzle']))
    eye = V((0, -0.10 * hs, 1.57 + 0.12 * hs)) + h.Z; rig.empty('eye', 'Head', eye)
    h.make_clips(info.get('durs'))
    P, B, H, Dm = rig.world(h.solve(h.aim_params))
    mw = P[mzb] @ rig.R[mzb].inverted() @ ((mg + V(info['muzzle'])) * sk)
    ew = P['Head'] @ rig.R['Head'].inverted() @ (eye * sk)
    top = (1.57 + 0.27 * hs + (0.1 if a.get('hat') in ('bighorns', 'crest', 'crown', 'elfhelm', 'boss') else 0)) + h.zo
    return dict(kind='hum', height=round(top * sk, 2), radius=round(0.30 * h.wx * sk, 2), muzzle=gl(mw), eye=gl(ew), fireAt=h.fireAt,
                hover=round(h.zo * sk, 2), style=h.style, objs=objs)

def build_hum(u):
    a = dict(u['art']); key = u['key']
    if a.get('head') == 'goblin': a['bulk'] = a.get('bulk', 1.0) * 1.18; a['hand'] = 1.25
    sk = a.get('scale', 1.0) * a.get('build', 1.0); SK[0] = sk
    R, L, info = weapon(None, a); info['_R'] = R; info['_L'] = L
    zo = HOVER.get(key, 0) / sk
    h = Hum(key, a, zo=zo, style=info['style'], tailn=3 if a.get('tail') else 0, wings=bool(a.get('wings')), cape=bool(a.get('cape')))
    h.fore = V(info['fore']); h.stock = V(info['stock']); h.mouth = V((0, -0.26, 0.41)) if a.get('head') == 'lizard' else V((0, -0.13, 0.40))
    h.rig.build()
    mb = MB('body'); mb.xf = T(h.Z) if zo else None
    body(h, mb, a); hs = head(h, mb, a)
    if a.get('pack'): pack(h, mb, a, 'tank' if a['pack'] == 'tank' else 'pack')
    if a.get('cape'): cape(h, mb, M(a['cape'], 0, 0.85), z1=0.42 if u['hero'] else 0.62)
    if a.get('tail'): tail(h, mb, M(a['tail'], 0, 0.62), spikes=M(a['c2'], 0, .6) if a.get('head') == 'lizard' else None, tip='spade' if a.get('head') in ('imp', 'succubus', 'demon') else None)
    if a.get('wings'): wings(h, mb, M(shade(a['skin'], -0.3), 0, 0.6), M(shade(a.get('c1', a['skin']), -0.1), 0, 0.7), size=1.15 if h.fly else 0.95)
    if a.get('shield'): shield(h, mb, a['shield'], a['metal'])
    if a.get('banner'):
        tube(mb, [(V((0.08, 0.16, 1.2)), .014), (V((0.08, 0.2, 2.35)), .012)], METAL(a['metal']), n=5, w='Chest')
        vs, fs = g_slab([(0, 0), (.34, -.03), (.30, -.22), (.36, -.44), (0, -.40)], .01, .9); mb.add(vs, fs, M(a['banner'], 0, .8), 'Chest', T((0.09, 0.2, 2.32)))
        sph(mb, (0.08, 0.2, 2.37), (.05, .03, .06), M('#e0d4b8', 0, .5), 'Chest', u=6, v=4)
    if a.get('weapon') == 'longbow':
        tube(mb, [(V((-.10, .15, 1.10)), .04), (V((-.02, .16, 1.50)), .045)], M('#5a3a22', 0, .7), n=6, w='Chest')
        for i in range(3): tube(mb, [(V((-.03 + i * .02, .16, 1.5)), .005), (V((-.01 + i * .025, .165, 1.62)), .005)], M('#e0d4b8', 0, .5), n=4, w='Chest', rnd=False)
    return finish_hum(h, a, mb, info, hs)

def tris_of(objs):
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs if o.type == 'MESH')

# ---------- contact sheet ----------
def setup_render():
    scn = bpy.context.scene; scn.render.engine = 'CYCLES'; scn.cycles.samples = 10; scn.cycles.use_denoising = False
    scn.render.resolution_x = 400; scn.render.resolution_y = 400; scn.render.film_transparent = False
    scn.render.image_settings.file_format = 'PNG'
    w = scn.world or bpy.data.worlds.new('W'); scn.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.36, 0.40, 0.46, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.5; so = bpy.data.objects.new('sun', sun); scn.collection.objects.link(so)
    so.rotation_euler = (math.radians(50), 0, math.radians(-40))
    cd = bpy.data.cameras.new('cam'); cd.type = 'ORTHO'; cam = bpy.data.objects.new('cam', cd); scn.collection.objects.link(cam); scn.camera = cam
    return cam, so
RAD = [0.3]
def sheet(rig, key, height, shots):
    cam, so = setup_render(); scn = bpy.context.scene; ad = rig.ob.animation_data
    for tr in ad.nla_tracks: tr.mute = True
    hgt = max(height, 0.6); cam.data.ortho_scale = max(hgt, RAD[0] * 2.4) * 1.55
    d = V((0.9, -1.6, 0.8)).normalized(); tgt = V((0, 0, hgt * 0.5))
    cam.location = tgt + d * 30; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    for i, (cl, fr) in enumerate(shots):
        if cl not in rig.clips: continue
        act, dur = rig.clips[cl]; ad.action = act; scn.frame_set(int(round(fr * dur * FPS)))
        scn.render.filepath = os.path.join(SHEET, '%s_%d.png' % (key, i)); bpy.ops.render.render(write_still=True)
    ad.action = None
    for tr in ad.nla_tracks: tr.mute = False
    for o in (cam, so): bpy.data.objects.remove(o, do_unlink=True)

import gen3d_core
def gen3d_core_rigs(): return list(gen3d_core.RIGS)
manifest = {}
mpath = os.path.join(OUT, 'manifest_units.json')
if os.path.exists(mpath):
    try: manifest = json.load(open(mpath))
    except Exception: manifest = {}
sel = [u for u in UNITS if FILT == '*' or any((f.endswith('*') and u['key'].startswith(f[:-1])) or u['key'] == f for f in FILT.split(','))]
for u in sel:
    t0 = time.time(); reset_scene(); key = u['key']; kind = u['art']['kind']
    bpy.context.scene.render.fps = FPS; bpy.context.scene.frame_start = 0
    if kind == 'hum': info = build_hum(u); rig = None
    else: info = gen3d_misc.build(u, finish_hum)
    objs = info.pop('objs'); rigo = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
    for r_ in gen3d_core_rigs(): r_.commit()
    tr = tris_of(objs); bud = BUDGET(u)
    if tr > bud:   # decimate the skinned body to fit the budget
        body_o = max(objs, key=lambda o: len(o.data.polygons)); rest = tr - tris_of([body_o])
        md = body_o.modifiers.new('Dec', 'DECIMATE'); md.ratio = max(0.2, (bud - rest) * 0.97 / tris_of([body_o]))
        bpy.context.view_layer.objects.active = body_o; bpy.ops.object.modifier_move_to_index(modifier='Dec', index=0); bpy.ops.object.modifier_apply(modifier='Dec')
        tr = tris_of(objs)
    rr = gen3d_core_rig = info.pop('rig', None)
    path = os.path.join(OUT, key + '.glb'); export_glb(path)
    R = info.pop('_rigobj', None)
    clips = {tk.name: round(tk.strips[0].action.frame_range[1] / FPS, 3) for tk in rigo.animation_data.nla_tracks}
    info.update(file=key + '.glb', tris=tr, clips=clips, bones={b.name.replace('.', ''): b.name for b in rigo.data.bones},
                nodes=[b.name for b in rigo.data.bones if b.name.startswith(('turret', 'rotor', 'wheel', 'barrel'))])
    manifest[key] = info
    if SHEET:
        os.makedirs(SHEET, exist_ok=True)
        class _R: pass
        r = _R(); r.ob = rigo; r.clips = {tk.name: (tk.strips[0].action, tk.strips[0].action.frame_range[1] / FPS) for tk in rigo.animation_data.nla_tracks}
        RAD[0] = info['radius']
        sheet(r, key, info['height'] + info.get('hover', 0) * 0, [('idle', 0), ('walk', 0.25), ('run', 0.1), ('aim', 0), ('attack', min(0.95, info.get('fireAt', 0.3) + 0.04)), ('death', 0.5), ('death', 1.0), ('death2', 1.0)])
    sz = os.path.getsize(path)
    print('DONE %s tris=%d size=%dKB budget=%d %s t=%.1fs' % (key, tr, sz // 1024, bud, 'OVER' if tr > bud else 'ok', time.time() - t0)); sys.stdout.flush()
json.dump(manifest, open(mpath, 'w'), indent=1, sort_keys=True)
