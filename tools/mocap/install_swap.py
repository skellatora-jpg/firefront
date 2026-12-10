"""Install a mesh_swap output: python3 install_swap.py out.glb key tris [scale] [kind]
Recompresses textures into assets/models/<key>.glb and updates its manifest entry (sizes scale with the extra fit scale)."""
import sys, json, os, subprocess
src, key, tris = sys.argv[1], sys.argv[2], int(sys.argv[3]); sc = float(sys.argv[4]) if len(sys.argv) > 4 else 1.0
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
dst = f'{ROOT}/assets/models/{key}.glb'
subprocess.check_call(['python3', f'{ROOT}/tools/glb_shrink.py', src, dst, '1024', '80'], stdout=subprocess.DEVNULL)
mp = f'{ROOT}/assets/models/manifest_units.json'; M = json.load(open(mp))
# sizes always derive from the committed (pre-swap) entry, so re-running never compounds the scale
base = json.loads(subprocess.check_output(['git', '-C', ROOT, 'show', 'HEAD:assets/models/manifest_units.json']))
e = dict(base.get(key, M[key])); sc = sc / e.pop('swapScale', 1.0)   # undo an earlier swap's scale
M[key] = e
if sc != 1.0:
    hv = e.get('hover', 0)
    e['height'] = round((e['height'] - hv) * sc + hv, 2); e['radius'] = round(e['radius'] * sc, 2)
    for n in ('eye', 'muzzle', 'muzzle2'):
        if n in e: e[n] = [round(e[n][0] * sc, 3), round((e[n][1] - hv) * sc + hv, 3), round(e[n][2] * sc, 3)]
if len(sys.argv) > 5: e['kind'] = sys.argv[5]
mz = os.environ.get('MUZZLE')   # blender coords of the new muzzle node -> manifest (glTF x, z, -y)
if mz:
    x, y, z = map(float, mz.split(',')); e['muzzle'] = [round(x, 3), round(z, 3), round(-y, 3)]
e['tris'] = tris; e['source'] = 'meshy-swap'
if len(sys.argv) > 4 and float(sys.argv[4]) != 1.0: e['swapScale'] = float(sys.argv[4])
json.dump(M, open(mp, 'w'), indent=1, sort_keys=True)
print('installed', key, e['height'], tris, os.path.getsize(dst) // 1024, 'KB')
