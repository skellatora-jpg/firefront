# Install a retargeted unit into the game: blender -b --python install.py -- out.blend out.glb key '{"style":..,"hover":..}'
# copies the glb (textures recompressed) to assets/models/<key>.glb and writes its manifest_units.json entry
import bpy, sys, json, os, subprocess
blend, glb, key, extra = sys.argv[-4], sys.argv[-3], sys.argv[-2], json.loads(sys.argv[-1])
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bpy.ops.wm.open_mainfile(filepath=blend)
ao = bpy.data.objects['rig']; body = bpy.data.objects['body']
for tr in ao.animation_data.nla_tracks: tr.mute = True
ao.animation_data.action = None
for b in ao.pose.bones: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0)
bpy.context.view_layer.update()
def g(v): return [round(v.x, 3), round(v.z, 3), round(-v.y, 3)]
E = {o.name: o for o in bpy.data.objects if o.type == 'EMPTY'}
hov = extra.get('hover', 0.0)
zs = [(body.matrix_world @ v.co).z for v in body.data.vertices]; xs = [(body.matrix_world @ v.co) for v in body.data.vertices]
import math
rad = sorted(math.hypot(p.x, p.y) for p in xs)[int(len(xs) * 0.9)]
ent = {'file': key + '.glb', 'kind': extra.get('kind', 'hum'), 'height': round(max(zs) - min(zs) + hov, 2), 'hover': hov,
       'radius': round(extra.get('radius', max(0.22, rad * 0.8)), 2), 'style': extra.get('style', 'melee'), 'fireAt': extra.get('fireAt', 0.3),
       'tris': sum(len(p.vertices) - 2 for p in body.data.polygons), 'source': 'meshy-tpose', 'nodes': []}
for n in ('eye', 'muzzle', 'muzzle2'):
    if n in E: p = E[n].matrix_world.to_translation().copy(); p.z += hov; ent[n] = g(p)
ent['bones'] = {b.name.replace('.', ''): b.name for b in ao.data.bones if not b.name.endswith(('End.L', 'End.R')) and b.name != 'HeadEnd'}
ent['clips'] = {tr.name: round((tr.strips[0].frame_end - tr.strips[0].frame_start) / 24, 2) for tr in ao.animation_data.nla_tracks}
dst = f'{ROOT}/assets/models/{key}.glb'
subprocess.check_call(['python3', f'{ROOT}/tools/glb_shrink.py', glb, dst, '1024', '80'])
mp = f'{ROOT}/assets/models/manifest_units.json'; M = json.load(open(mp)); old = M.get(key, {})
for k in ('style', 'fireAt'):
    if k not in extra and k in old: ent[k] = old[k]
M[key] = ent; json.dump(M, open(mp, 'w'), indent=1, sort_keys=True)
print('installed', key, ent['height'], ent['tris'], os.path.getsize(dst) // 1024, 'KB')
